// Port of upstream/src/ezdxf/addons/drawing/pipeline.py
// Copyright (c) 2023-2024, Manfred Moitzi
// License: MIT License
//
// PORT: upstream masks clipped images with PIL (ImageDraw). Image masking is not
// ported (browser/node has no PIL); the image clipping path in ClippingStage2d
// passes images through unmasked. Images are not exercised by the ported tests.
import { RGB } from "../../colors.js";
import * as bbox from "../../bboxRoot.js";
import * as fonts from "../../fonts/index.js";
import {
  Vec2,
  Matrix44,
  BoundingBox2d,
  type UVec,
} from "../../math/index.js";
import { makePath, type Path } from "../../path/index.js";
import { LineTypeRenderer } from "../../render/linetypes.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
import { Viewport } from "../../entities/index.js";
import { replaceNonPrintableCharacters } from "../../tools/text.js";
import {
  ClippingPortal,
  type ClippingShape,
  findBestClippingShape,
} from "../../tools/clippingPortal.js";
import { Layout } from "../../layouts/layout.js";
import {
  BackendInterface,
  BkPath2d,
  BkPoints2d,
  type ImageData,
} from "./backend.js";
import {
  LinePolicy,
  TextPolicy,
  ColorPolicy,
  Configuration,
} from "./config.js";
import {
  BackendProperties,
  Filling,
  type Properties,
  type RenderContext,
} from "./properties.js";
import type { Color } from "./typeHints.js";
import { UnifiedTextRenderer } from "./unifiedTextRenderer.js";

type PatternKey = string; // (name, scale) joined
export type DrawEntitiesCallback = (
  ctx: RenderContext,
  entities: Iterable<DXFGraphic>,
) => void;

/**
 * The drawing pipeline separates the frontend from the backend and implements
 * automatic linetype rendering, font rendering, VIEWPORT rendering and
 * foreground color mapping. Organized as concatenated render stages.
 */
export abstract class AbstractPipeline {
  textEngine: UnifiedTextRenderer = new UnifiedTextRenderer();
  defaultFontFace: fonts.FontFace = new fonts.FontFace();
  draw_entities!: DrawEntitiesCallback;

  abstract setDrawEntitiesCallback(callback: DrawEntitiesCallback): void;
  abstract setConfig(config: Configuration): void;
  abstract setCurrentEntityHandle(handle: string): void;
  abstract pushClippingShape(
    shape: ClippingShape,
    transform: Matrix44 | null,
  ): void;
  abstract popClippingShape(): void;
  abstract drawViewport(
    vp: Viewport,
    layoutCtx: RenderContext,
    bboxCache?: bbox.Cache | null,
  ): void;
  abstract drawPoint(pos: UVec, properties: Properties): void;
  abstract drawLine(start: UVec, end: UVec, properties: Properties): void;
  abstract drawSolidLines(
    lines: Iterable<readonly [UVec, UVec]>,
    properties: Properties,
  ): void;
  abstract drawPath(path: Path, properties: Properties): void;
  abstract drawFilledPaths(paths: Iterable<Path>, properties: Properties): void;
  abstract drawFilledPolygon(
    points: Iterable<UVec>,
    properties: Properties,
  ): void;
  abstract drawText(
    text: string,
    transform: Matrix44,
    properties: Properties,
    capHeight: number,
    dxftype?: string,
  ): void;
  abstract drawImage(imageData: ImageData, properties: Properties): void;
  abstract finalize(): void;
  abstract setBackground(color: Color): void;
  abstract enterEntity(entity: DXFGraphic, properties: Properties): void;
  abstract exitEntity(entity: DXFGraphic): void;
}

abstract class RenderStage2d {
  next_stage!: RenderStage2d;

  setConfig(_config: Configuration): void {}

  abstract drawPoint(pos: Vec2, properties: Properties): void;
  abstract drawLine(start: Vec2, end: Vec2, properties: Properties): void;
  abstract drawSolidLines(
    lines: [Vec2, Vec2][],
    properties: Properties,
  ): void;
  abstract drawPath(path: BkPath2d, properties: Properties): void;
  abstract drawFilledPaths(paths: BkPath2d[], properties: Properties): void;
  abstract drawFilledPolygon(points: BkPoints2d, properties: Properties): void;
  abstract drawImage(imageData: ImageData, properties: Properties): void;
}

/** Render pipeline for 2D backends. */
export class RenderPipeline2d extends AbstractPipeline {
  backend: BackendInterface;
  config: Configuration = new Configuration();
  clippingPortal: ClippingPortal;
  currentVpScale = 1.0;
  private _currentEntityHandle = "";
  private _colorMapping: Map<string, string> = new Map();
  private _pipeline: RenderStage2d;

  constructor(backend: BackendInterface) {
    super();
    this.backend = backend;
    try {
      this.defaultFontFace = fonts.fontManager.getFontFace("");
    } catch (e) {
      if (!(e instanceof fonts.FontNotFoundError)) throw e;
      // last resort MonospaceFont which renders only "tofu"
    }
    this.clippingPortal = new ClippingPortal();
    this._pipeline = this.buildRenderPipeline();
  }

  buildRenderPipeline(): RenderStage2d {
    const backendStage = new BackendStage2d(this.backend, (p) =>
      this.getBackendProperties(p),
    );
    const linetypeStage = new LinetypeStage2d(
      this.config,
      () => this.getVpLtypeScale(),
      backendStage,
    );
    const clippingStage = new ClippingStage2d(
      this.config,
      this.clippingPortal,
      linetypeStage,
    );
    return clippingStage;
  }

  getVpLtypeScale(): number {
    return 1.0 / Math.max(this.currentVpScale, 0.0001); // max out at 1:10000
  }

  getBackendProperties(properties: Properties): BackendProperties {
    let color = this._colorMapping.get(properties.color);
    if (color === undefined) {
      color = applyColorPolicy(
        properties.color,
        this.config.colorPolicy,
        this.config.customFgColor,
      );
      this._colorMapping.set(properties.color, color);
    }
    return new BackendProperties(
      color,
      properties.lineweight,
      properties.layer,
      properties.pen,
      this._currentEntityHandle,
    );
  }

  override setDrawEntitiesCallback(callback: DrawEntitiesCallback): void {
    this.draw_entities = callback;
  }

  override setConfig(config: Configuration): void {
    this.backend.configure(config);
    this.config = config;
    let stage: RenderStage2d = this._pipeline;
    for (;;) {
      stage.setConfig(config);
      if (!(stage instanceof BackendStage2d) && stage.next_stage) {
        stage = stage.next_stage;
      } else {
        return;
      }
    }
  }

  override setCurrentEntityHandle(handle: string): void {
    this._currentEntityHandle = handle;
  }

  override pushClippingShape(
    shape: ClippingShape,
    transform: Matrix44 | null,
  ): void {
    this.clippingPortal.push(shape, transform);
  }

  override popClippingShape(): void {
    this.clippingPortal.pop();
  }

  override drawViewport(
    vp: Viewport,
    layoutCtx: RenderContext,
    bboxCache: bbox.Cache | null = null,
  ): void {
    if (vp.doc === null) {
      return;
    }
    let mspLimits: [number, number, number, number];
    try {
      mspLimits = vp.getModelspaceLimits();
    } catch {
      return; // modelspace limits not detectable
    }
    if (this.enterViewport(vp)) {
      this.draw_entities(
        layoutCtx.fromViewport(vp),
        filterVpEntities(
          (vp.doc as unknown as { modelspace(): Iterable<DXFGraphic> }).modelspace(),
          mspLimits,
          bboxCache,
        ),
      );
      this.exitViewport();
    }
  }

  /** Set current viewport, returns `true` for valid viewports. */
  enterViewport(vp: Viewport): boolean {
    this.currentVpScale = vp.getScale();
    const m = vp.getTransformationMatrix();
    const clippingPath = makePath(vp);
    if (clippingPath.length) {
      let vertices: UVec[] = clippingPath.controlVertices();
      if (clippingPath.hasCurves) {
        const layout = vp.getLayout();
        if (layout instanceof Layout) {
          const units = (layout.dxf.get("plot_paper_units", 1) as number) ?? 1;
          const maxSagitta = units === 0 ? 1.0 / 254.0 : 0.1;
          vertices = [...clippingPath.flattening(maxSagitta)];
        }
      }
      const clippingShape = findBestClippingShape(vertices);
      this.clippingPortal.push(clippingShape, m);
      return true;
    }
    return false;
  }

  exitViewport(): void {
    this.clippingPortal.pop();
    this.currentVpScale = 1.0;
  }

  /** Render text as filled paths. */
  override drawText(
    text: string,
    transform: Matrix44,
    properties: Properties,
    capHeight: number,
    dxftype = "TEXT",
  ): void {
    const textPolicy = this.config.textPolicy;
    const pipeline = this._pipeline;

    if (!text.trim() || textPolicy === TextPolicy.IGNORE) {
      return; // no point rendering empty strings
    }
    text = prepareStringForRendering(text, dxftype);
    let fontFace = properties.font;
    if (fontFace === null) {
      fontFace = this.defaultFontFace;
    }

    let glyphPaths: BkPath2d[];
    try {
      glyphPaths = this.textEngine.getTextGlyphPaths(text, fontFace, capHeight);
    } catch {
      return;
    }
    for (const p of glyphPaths) {
      p.transformInplace(transform);
    }
    const transformedPaths: BkPath2d[] = glyphPaths;

    if (textPolicy === TextPolicy.REPLACE_RECT) {
      const points: Vec2[] = [];
      for (const p of transformedPaths) {
        points.push(...p.extents());
      }
      if (points.length < 2) {
        return;
      }
      const rect = BkPath2d.fromVertices(new BoundingBox2d(points).rectVertices());
      pipeline.drawPath(rect, properties);
      return;
    }
    if (textPolicy === TextPolicy.REPLACE_FILL) {
      const points: Vec2[] = [];
      for (const p of transformedPaths) {
        points.push(...p.extents());
      }
      if (points.length < 2) {
        return;
      }
      const polygon = new BkPoints2d(new BoundingBox2d(points).rectVertices());
      if (properties.filling === null) {
        properties.filling = new Filling();
      }
      pipeline.drawFilledPolygon(polygon, properties);
      return;
    }

    if (
      this.textEngine.isStrokeFont(fontFace) ||
      textPolicy === TextPolicy.OUTLINE
    ) {
      for (const textPath of transformedPaths) {
        pipeline.drawPath(textPath, properties);
      }
      return;
    }

    if (properties.filling === null) {
      properties.filling = new Filling();
    }
    pipeline.drawFilledPaths(transformedPaths, properties);
  }

  override finalize(): void {
    this.backend.finalize();
  }

  override setBackground(color: Color): void {
    this.backend.setBackground(color);
  }

  override enterEntity(entity: DXFGraphic, properties: Properties): void {
    this.backend.enterEntity(entity, properties);
  }

  override exitEntity(entity: DXFGraphic): void {
    this.backend.exitEntity(entity);
  }

  // Enter render pipeline:
  override drawPoint(pos: UVec, properties: Properties): void {
    this._pipeline.drawPoint(new Vec2(pos), properties);
  }

  override drawLine(start: UVec, end: UVec, properties: Properties): void {
    this._pipeline.drawLine(new Vec2(start), new Vec2(end), properties);
  }

  override drawSolidLines(
    lines: Iterable<readonly [UVec, UVec]>,
    properties: Properties,
  ): void {
    this._pipeline.drawSolidLines(
      [...lines].map(([s, e]) => [new Vec2(s), new Vec2(e)] as [Vec2, Vec2]),
      properties,
    );
  }

  override drawPath(path: Path, properties: Properties): void {
    this._pipeline.drawPath(new BkPath2d(path), properties);
  }

  override drawFilledPaths(paths: Iterable<Path>, properties: Properties): void {
    this._pipeline.drawFilledPaths(
      [...paths].map((p) => new BkPath2d(p)),
      properties,
    );
  }

  override drawFilledPolygon(
    points: Iterable<UVec>,
    properties: Properties,
  ): void {
    this._pipeline.drawFilledPolygon(
      new BkPoints2d(points as Iterable<Vec2>),
      properties,
    );
  }

  override drawImage(imageData: ImageData, properties: Properties): void {
    this._pipeline.drawImage(imageData, properties);
  }
}

class ClippingStage2d extends RenderStage2d {
  constructor(
    public config: Configuration,
    public clippingPortal: ClippingPortal,
    public override next_stage: RenderStage2d,
  ) {
    super();
  }

  override setConfig(config: Configuration): void {
    this.config = config;
  }

  drawPoint(pos: Vec2, properties: Properties): void {
    if (this.clippingPortal.isActive) {
      const clipped = this.clippingPortal.clipPoint(pos);
      if (clipped === null) {
        return;
      }
      pos = clipped;
    }
    this.next_stage.drawPoint(pos, properties);
  }

  drawLine(start: Vec2, end: Vec2, properties: Properties): void {
    const nextStage = this.next_stage;
    const clippingPortal = this.clippingPortal;
    if (clippingPortal.isActive) {
      for (const segment of clippingPortal.clipLine(start, end)) {
        nextStage.drawLine(segment[0], segment[1], properties);
      }
      return;
    }
    nextStage.drawLine(start, end, properties);
  }

  drawSolidLines(lines: [Vec2, Vec2][], properties: Properties): void {
    const clippingPortal = this.clippingPortal;
    if (clippingPortal.isActive) {
      const cropped: [Vec2, Vec2][] = [];
      for (const [start, end] of lines) {
        cropped.push(...clippingPortal.clipLine(start, end));
      }
      lines = cropped;
    }
    this.next_stage.drawSolidLines(lines, properties);
  }

  drawPath(path: BkPath2d, properties: Properties): void {
    const clippingPortal = this.clippingPortal;
    const nextStage = this.next_stage;
    const maxSagitta = this.config.maxFlatteningDistance;
    if (clippingPortal.isActive) {
      for (const clippedPath of clippingPortal.clipPaths([path], maxSagitta)) {
        nextStage.drawPath(clippedPath, properties);
      }
      return;
    }
    nextStage.drawPath(path, properties);
  }

  drawFilledPaths(paths: BkPath2d[], properties: Properties): void {
    const clippingPortal = this.clippingPortal;
    const maxSagitta = this.config.maxFlatteningDistance;
    if (clippingPortal.isActive) {
      paths = clippingPortal.clipFilledPaths(paths, maxSagitta);
    }
    if (paths.length === 0) {
      return;
    }
    this.next_stage.drawFilledPaths(paths, properties);
  }

  drawFilledPolygon(points: BkPoints2d, properties: Properties): void {
    const clippingPortal = this.clippingPortal;
    const nextStage = this.next_stage;
    if (clippingPortal.isActive) {
      for (const clipped of clippingPortal.clipPolygon(points)) {
        if (clipped.length > 0) {
          nextStage.drawFilledPolygon(clipped, properties);
        }
      }
      return;
    }
    if (points.length > 0) {
      nextStage.drawFilledPolygon(points, properties);
    }
  }

  drawImage(imageData: ImageData, properties: Properties): void {
    // PORT: image clipping via PIL is not ported; pass through unmasked.
    this.next_stage.drawImage(imageData, properties);
  }
}

class LinetypeStage2d extends RenderStage2d {
  solidLinesOnly = false;
  patternCache: Map<PatternKey, readonly number[]> = new Map();

  constructor(
    public config: Configuration,
    public getLtypeScale: () => number,
    public override next_stage: RenderStage2d,
  ) {
    super();
    this.setConfig(config);
  }

  override setConfig(config: Configuration): void {
    this.config = config;
    this.solidLinesOnly = config.linePolicy === LinePolicy.SOLID;
  }

  /** Returns simplified linetype on-off sequence. */
  pattern(properties: Properties): readonly number[] {
    const scale = this.solidLinesOnly
      ? 0.0
      : properties.linetypeScale * this.getLtypeScale();
    const key: PatternKey = `${properties.linetypeName} ${scale}`;
    let patternValue = this.patternCache.get(key);
    if (patternValue === undefined) {
      patternValue = this._createPattern(properties, scale);
      this.patternCache.set(key, patternValue);
    }
    return patternValue;
  }

  private _createPattern(
    properties: Properties,
    scale: number,
  ): readonly number[] {
    if (properties.linetypePattern.length < 2) {
      return [];
    }
    const minDashLength = this.config.minDashLength * this.getLtypeScale();
    const pattern = properties.linetypePattern.map((e) =>
      Math.max(e * scale, minDashLength),
    );
    if (pattern.length % 2) {
      pattern.pop();
    }
    return pattern;
  }

  drawPoint(pos: Vec2, properties: Properties): void {
    this.next_stage.drawPoint(pos, properties);
  }

  drawLine(start: Vec2, end: Vec2, properties: Properties): void {
    const s = new Vec2(start);
    const e = new Vec2(end);
    const nextStage = this.next_stage;

    if (this.solidLinesOnly || properties.linetypePattern.length < 2) {
      nextStage.drawLine(s, e, properties);
      return;
    }

    const renderer = new LineTypeRenderer(this.pattern(properties));
    nextStage.drawSolidLines(
      [...renderer.lineSegment(s, e)].map(
        ([a, b]) => [new Vec2(a.x, a.y), new Vec2(b.x, b.y)] as [Vec2, Vec2],
      ),
      properties,
    );
  }

  drawSolidLines(lines: [Vec2, Vec2][], properties: Properties): void {
    this.next_stage.drawSolidLines(lines, properties);
  }

  drawPath(path: BkPath2d, properties: Properties): void {
    const nextStage = this.next_stage;

    if (this.solidLinesOnly || properties.linetypePattern.length < 2) {
      nextStage.drawPath(path, properties);
      return;
    }

    const renderer = new LineTypeRenderer(this.pattern(properties));
    const vertices = path.flattening(this.config.maxFlatteningDistance, 16);
    nextStage.drawSolidLines(
      [...renderer.lineSegments(vertices)].map(
        ([s, e]) => [new Vec2(s), new Vec2(e)] as [Vec2, Vec2],
      ),
      properties,
    );
  }

  drawFilledPaths(paths: BkPath2d[], properties: Properties): void {
    this.next_stage.drawFilledPaths(paths, properties);
  }

  drawFilledPolygon(points: BkPoints2d, properties: Properties): void {
    this.next_stage.drawFilledPolygon(points, properties);
  }

  drawImage(imageData: ImageData, properties: Properties): void {
    this.next_stage.drawImage(imageData, properties);
  }
}

/** Send data to the output backend. */
class BackendStage2d extends RenderStage2d {
  constructor(
    public backend: BackendInterface,
    public converter: (properties: Properties) => BackendProperties,
  ) {
    super();
  }

  drawPoint(pos: Vec2, properties: Properties): void {
    this.backend.drawPoint(pos, this.converter(properties));
  }

  drawLine(start: Vec2, end: Vec2, properties: Properties): void {
    this.backend.drawLine(start, end, this.converter(properties));
  }

  drawSolidLines(lines: [Vec2, Vec2][], properties: Properties): void {
    this.backend.drawSolidLines(lines, this.converter(properties));
  }

  drawPath(path: BkPath2d, properties: Properties): void {
    this.backend.drawPath(path, this.converter(properties));
  }

  drawFilledPaths(paths: BkPath2d[], properties: Properties): void {
    this.backend.drawFilledPaths(paths, this.converter(properties));
  }

  drawFilledPolygon(points: BkPoints2d, properties: Properties): void {
    this.backend.drawFilledPolygon(points, this.converter(properties));
  }

  drawImage(imageData: ImageData, properties: Properties): void {
    this.backend.drawImage(imageData, this.converter(properties));
  }
}

export function invertColor(color: Color): Color {
  const { r, g, b } = RGB.fromHex(color);
  return new RGB(255 - r, 255 - g, 255 - b).toHex();
}

export function swapBw(color: string): Color {
  color = color.toLowerCase();
  if (color === "#000000") return "#ffffff";
  if (color === "#ffffff") return "#000000";
  return color;
}

export function colorToMonochrome(
  color: Color,
  scale = 1.0,
  offset = 0.0,
): Color {
  let lum = RGB.fromHex(color).luminance * scale + offset;
  if (lum < 0.0) lum = 0.0;
  else if (lum > 1.0) lum = 1.0;
  const gray = Math.round(lum * 255);
  return new RGB(gray, gray, gray).toHex();
}

export function applyColorPolicy(
  color: Color,
  policy: ColorPolicy,
  customColor: Color,
): Color {
  let alpha = color.slice(7, 9);
  color = color.slice(0, 7);
  if (policy === ColorPolicy.COLOR_SWAP_BW) {
    color = swapBw(color);
  } else if (policy === ColorPolicy.COLOR_NEGATIVE) {
    color = invertColor(color);
  } else if (policy === ColorPolicy.MONOCHROME_DARK_BG) {
    color = colorToMonochrome(color, 0.7, 0.3);
  } else if (policy === ColorPolicy.MONOCHROME_LIGHT_BG) {
    color = colorToMonochrome(color, 0.7, 0.0);
  } else if (policy === ColorPolicy.MONOCHROME) {
    color = colorToMonochrome(color);
  } else if (policy === ColorPolicy.BLACK) {
    color = "#000000";
  } else if (policy === ColorPolicy.WHITE) {
    color = "#ffffff";
  } else if (policy === ColorPolicy.CUSTOM) {
    color = customColor.slice(0, 7);
    alpha = customColor.slice(7, 9);
  }
  return color + alpha;
}

/** Yields all DXF entities that need to be processed by the viewport limits. */
export function* filterVpEntities(
  msp: Iterable<DXFGraphic>,
  limits: readonly number[],
  bboxCache: bbox.Cache | null = null,
): IterableIterator<DXFGraphic> {
  // WARNING: works only with top-view viewports
  if (bboxCache === null) {
    yield* msp;
    return;
  }

  const [minX, minY, maxX, maxY] = limits as [number, number, number, number];

  const isVisible = (e: DXFGraphic): boolean => {
    let entityBbox = bboxCache.get(e);
    if (entityBbox === null) {
      entityBbox = bbox.extents([e], { fast: true, cache: bboxCache });
    }
    if (!entityBbox.hasData) {
      return true;
    }
    if (minX >= entityBbox.extmax.x) return false;
    if (maxX <= entityBbox.extmin.x) return false;
    if (minY >= entityBbox.extmax.y) return false;
    if (maxY <= entityBbox.extmin.y) return false;
    return true;
  };

  if (!bboxCache.hasData) {
    bbox.extents(msp, { fast: true, cache: bboxCache });
  }

  for (const entity of msp) {
    if (isVisible(entity)) {
      yield entity;
    }
  }
}

export function prepareStringForRendering(
  text: string,
  dxftype: string,
): string {
  if (text.includes("\n")) {
    throw new Error("not a single line of text");
  }
  if (dxftype === "TEXT" || dxftype === "ATTRIB" || dxftype === "ATTDEF") {
    text = replaceNonPrintableCharacters(text, "?");
    text = text.replace(/\t/g, "?");
  } else if (dxftype === "MTEXT") {
    text = replaceNonPrintableCharacters(text, "▯");
    text = text.replace(/\t/g, "        ");
  } else {
    throw new TypeError(dxftype);
  }
  return text;
}
