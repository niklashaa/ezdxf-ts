// Port of upstream/src/ezdxf/addons/drawing/dxf.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import * as colors from "../../colors.js";
import { RGB } from "../../colors.js";
import { VALID_DXF_LINEWEIGHTS } from "../../lldxf/const.js";
import { Vec2, type BoundingBox2d } from "../../math/index.js";
import { toSplinesAndPolylines, toHatches } from "../../path/converter.js";
import type { BaseLayout } from "../../layouts/base.js";
import type { Drawing } from "../../document.js";
import type { Color } from "./typeHints.js";
import {
  BackendInterface,
  type BkPath2d,
  type BkPoints2d,
  type ImageData,
} from "./backend.js";
import { Configuration } from "./config.js";
import type { BackendProperties } from "./properties.js";

/** Color output mode of the {@link DXFBackend}. */
export enum ColorMode {
  ACI, // Use color index as primary color, assigned by layer
  RGB, // Use always the RGB value
}

const DARK_COLOR_THRESHOLD = 0.2;
const RGB_BLACK = new RGB(0, 0, 0);
const BYLAYER = 256;

/**
 * Creates simple DXF files of POINT, LINE, LWPOLYLINE and HATCH entities.
 */
export class DXFBackend extends BackendInterface {
  layout: BaseLayout;
  doc: Drawing;
  colorMode: ColorMode;
  bgColor: RGB = RGB_BLACK;
  isDarkBg = true;
  private _layers: Map<number, string> = new Map();
  private _dxfattribs: Map<string, Record<string, unknown>> = new Map();

  constructor(layout: BaseLayout, colorMode: ColorMode = ColorMode.RGB) {
    super();
    if (layout.doc === null || layout.doc === undefined) {
      throw new Error("valid DXF document required");
    }
    this.layout = layout;
    this.doc = layout.doc as unknown as Drawing;
    this.colorMode = colorMode;
  }

  override setBackground(color: Color): void {
    this.bgColor = RGB.fromHex(color);
    this.isDarkBg = this.bgColor.luminance < DARK_COLOR_THRESHOLD;
  }

  getLayerName(pen: number): string {
    const cached = this._layers.get(pen);
    if (cached !== undefined) {
      return cached;
    }
    const layerName = `PEN_${String(pen).padStart(3, "0")}`;
    this._layers.set(pen, layerName);
    if (!this.doc.layers.hasEntry(layerName)) {
      this.doc.layers.add(layerName, { color: pen });
    }
    return layerName;
  }

  resolveProperties(properties: BackendProperties): Record<string, unknown> {
    const key = properties.key();
    const cached = this._dxfattribs.get(key);
    if (cached !== undefined) {
      return cached;
    }

    const rgb = properties.rgb;
    let pen = properties.pen;
    if (pen < 1 || pen > 255) {
      pen = 7;
    }
    let aci = pen;
    if (this.colorMode === ColorMode.ACI) {
      aci = BYLAYER;
    }
    const attribs: Record<string, unknown> = {
      color: aci,
      layer: this.getLayerName(pen),
      lineweight: makeLineweight(properties.lineweight),
    };
    if (this.colorMode === ColorMode.RGB) {
      attribs.true_color = colors.rgb2int(rgb);
    }

    const alpha = properties.color.slice(7, 9);
    if (alpha) {
      const f = parseInt(alpha, 16);
      if (!Number.isNaN(f)) {
        attribs.transparency = colors.float2transparency(f / 255);
      }
    }
    this._dxfattribs.set(key, attribs);
    return attribs;
  }

  setSolidFill(
    hatch: { setSolidFill(color?: number, style?: number, rgb?: RGB | null): void },
    properties: BackendProperties,
  ): void {
    let rgb: RGB | null = null;
    let aci = BYLAYER;
    if (this.colorMode === ColorMode.RGB) {
      rgb = properties.rgb;
      aci = properties.pen;
    }
    hatch.setSolidFill(aci, 0, rgb);
  }

  override drawPoint(pos: Vec2, properties: BackendProperties): void {
    this.layout.addPoint(pos, this.resolveProperties(properties));
  }

  override drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void {
    this.layout.addLine(start, end, this.resolveProperties(properties));
  }

  override drawSolidLines(
    lines: Iterable<readonly [Vec2, Vec2]>,
    properties: BackendProperties,
  ): void {
    const list = [...lines];
    if (list.length === 0) {
      return;
    }
    const attribs = this.resolveProperties(properties);
    for (const [start, end] of list) {
      this.layout.addLine(start, end, attribs);
    }
  }

  override drawPath(path: BkPath2d, properties: BackendProperties): void {
    const attribs = this.resolveProperties(properties);
    if (path.hasCurves) {
      for (const entity of toSplinesAndPolylines(path.toPath(), {
        dxfattribs: attribs,
      })) {
        this.layout.addEntity(entity);
      }
    } else {
      this.layout.addLwpolyline(path.controlVertices(), "xyseb", {
        dxfattribs: attribs,
      });
    }
  }

  override drawFilledPaths(
    paths: Iterable<BkPath2d>,
    properties: BackendProperties,
  ): void {
    const attribs = this.resolveProperties(properties);
    const pyPaths = [...paths].map((p) => p.toPath());
    for (const hatch of toHatches(pyPaths, { dxfattribs: attribs })) {
      this.layout.addEntity(hatch);
      this.setSolidFill(hatch, properties);
    }
  }

  override drawFilledPolygon(
    points: BkPoints2d,
    properties: BackendProperties,
  ): void {
    const hatch = this.layout.addHatch(7, this.resolveProperties(properties));
    hatch.paths.addPolylinePath(
      points.vertices().map((v) => [v.x, v.y]),
      true,
    );
    this.setSolidFill(hatch, properties);
  }

  override drawImage(_imageData: ImageData, _properties: BackendProperties): void {
    // TODO: not implemented
  }

  override configure(_config: Configuration): void {}
  override clear(): void {}
  override finalize(): void {}
  override enterEntity(): void {}
  override exitEntity(): void {}
}

export function alphaToTransparency(alpha: number): number {
  return colors.float2transparency(alpha / 255);
}

const lineweightCache = new Map<number, number>();

export function makeLineweight(width: number): number {
  const cached = lineweightCache.get(width);
  if (cached !== undefined) {
    return cached;
  }
  const widthInt = Math.trunc(width * 100);
  let result = VALID_DXF_LINEWEIGHTS[VALID_DXF_LINEWEIGHTS.length - 1]!;
  for (const lw of VALID_DXF_LINEWEIGHTS) {
    if (widthInt <= lw) {
      result = lw;
      break;
    }
  }
  lineweightCache.set(width, result);
  return result;
}

export function updateExtents(doc: Drawing, box: BoundingBox2d): void {
  doc.header.set("$EXTMIN", [box.extmin.x, box.extmin.y, 0]);
  doc.header.set("$EXTMAX", [box.extmax.x, box.extmax.y, 0]);
}

export function addBackground(
  msp: BaseLayout,
  box: BoundingBox2d,
  color: RGB,
): unknown {
  const v = box.rectVertices();
  return msp.addSolid([v[0]!, v[1]!, v[3]!, v[2]!], {
    true_color: colors.rgb2int(color),
  });
}

// PORT: `setup_paperspace` (viewport/page_setup wiring) is intentionally not
// ported here — it is untested and relies on paperspace page-setup surface that
// varies across the ported layout API.
export { Vec2 };
