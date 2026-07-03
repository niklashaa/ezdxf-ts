//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// xplayer = cross backend player.
// Port of upstream/src/ezdxf/addons/xplayer.py
//
// DRAWING-BACKEND COUPLING (PORT note)
// ------------------------------------
// Upstream imports `BackendInterface`, `BkPath2d` and `BackendProperties` from
// `ezdxf.addons.drawing.{backend,properties}`. That add-on lives in
// `src/addons/drawing/` and is owned by a concurrent porting agent. To keep this
// module functional and type-checked standalone, it types against the STRUCTURAL
// interfaces the player actually uses (`DrawingBackend`, `BackendProperties`)
// declared below, and uses `NumpyPath2d` as `BkPath2d` (upstream aliases
// `BkPath2d = NumpyPath2d`). When the drawing add-on lands, its concrete
// `BackendInterface` implementation and `BackendProperties` satisfy these
// structural types unchanged — the record data yielded by `Player.recordings()`
// is already `NumpyPoints2d` / `NumpyPath2d[]` as the drawing backend expects.

import { pyRound } from "../python.js";
import { Vec2 } from "../math/index.js";
import { RGB } from "../colors.js";
import { NumpyPath2d, NumpyPoints2d } from "../npshapes.js";
import { Player, RecordType } from "./hpgl2/backend.js";
import type { Properties as HPGL2Properties } from "./hpgl2/properties.js";

/** Structural mirror of `ezdxf.addons.drawing.properties.BackendProperties`. */
export interface BackendProperties {
  color: string;
  lineweight: number;
  layer: string;
  pen: number;
  handle: string;
}

/**
 * Structural subset of `ezdxf.addons.drawing.backend.BackendInterface` used by
 * the HPGL/2 player.
 */
export interface DrawingBackend {
  setBackground(color: string): void;
  drawPoint(pos: Vec2, properties: BackendProperties): void;
  drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
  drawPath(path: NumpyPath2d, properties: BackendProperties): void;
  drawFilledPaths(paths: readonly NumpyPath2d[], properties: BackendProperties): void;
  finalize(): void;
}

/** Replays the recordings of the HPGL2 Recorder on a backend of the drawing add-on. */
export function hpgl2ToDrawing(
  player: Player,
  backend: DrawingBackend,
  bgColor = "#ffffff",
  override?: (p: BackendProperties) => BackendProperties,
): void {
  if (bgColor) {
    backend.setBackground(bgColor);
  }
  for (const [recordType, properties, recordData] of player.recordings()) {
    let backendProperties = makeDrawingBackendProperties(properties);
    if (override) {
      backendProperties = override(backendProperties);
    }
    if (recordType === RecordType.POLYLINE) {
      const points: Vec2[] = (recordData as NumpyPoints2d).vertices();
      const size = points.length;
      if (size === 1) {
        backend.drawPoint(points[0]!, backendProperties);
      } else if (size === 2) {
        backend.drawLine(points[0]!, points[1]!, backendProperties);
      } else {
        backend.drawPath(NumpyPath2d.fromVertices(points), backendProperties);
      }
    } else if (recordType === RecordType.FILLED_PATHS) {
      backend.drawFilledPaths(recordData as NumpyPath2d[], backendProperties);
    } else if (recordType === RecordType.OUTLINE_PATHS) {
      for (const p of recordData as NumpyPath2d[]) {
        backend.drawPath(p, backendProperties);
      }
    }
  }
  backend.finalize();
}

/** Make BackendProperties() for the drawing add-on. */
function makeDrawingBackendProperties(properties: HPGL2Properties): BackendProperties {
  return {
    color: properties.penColor.toHex(),
    lineweight: properties.penWidth,
    layer: "0",
    pen: properties.penIndex,
    handle: "",
  };
}

export function mapColor(color: string): (p: BackendProperties) => BackendProperties {
  return (properties: BackendProperties): BackendProperties => ({
    color,
    lineweight: properties.lineweight,
    layer: properties.layer,
    pen: properties.pen,
    handle: properties.handle,
  });
}

export function mapMonochrome(
  darkMode = true,
): (p: BackendProperties) => BackendProperties {
  function toGray(color: string): string {
    let gray = pyRound(RGB.fromHex(color).luminance * 255);
    if (darkMode) {
      gray = 255 - gray;
    }
    return new RGB(gray, gray, gray).toHex();
  }

  return (properties: BackendProperties): BackendProperties => {
    const color = properties.color;
    const alpha = color.slice(7, 9);
    return {
      color: toGray(color.slice(0, 7)) + alpha,
      lineweight: properties.lineweight,
      layer: properties.layer,
      pen: properties.pen,
      handle: properties.handle,
    };
  };
}
