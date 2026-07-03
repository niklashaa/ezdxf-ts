// Port of upstream/src/ezdxf/addons/drawing/frontend.py
// Copyright (c) 2020-2025, Matthew Broadway
// License: MIT License
//
// PORT deviations:
// - Image loading/enhancement uses PIL upstream; not ported. `draw_image_entity`
//   never loads pixel data (loadedImage stays null), so images render as the
//   filename placeholder / boundary outline. Not exercised by the ported tests.
import * as bbox from "../../bboxRoot.js";
import {
  Configuration,
  ProxyGraphicPolicy,
  HatchPolicy,
  ImagePolicy,
  BackgroundPolicy,
  TextPolicy,
} from "./config.js";
import { BackendInterface } from "./backend.js";
import {
  RenderContext,
  OLE2FRAME_COLOR,
  Properties,
  Filling,
  LayoutProperties,
  MODEL_SPACE_BG_COLOR,
  PAPER_SPACE_BG_COLOR,
} from "./properties.js";
import { simplifiedTextChunks } from "./text.js";
import type { FilterFunc, Color } from "./typeHints.js";
import { DXFGraphicProxy } from "./gfxproxy.js";
import { complexMtextRenderer } from "./mtextComplex.js";
import {
  Insert,
  MText,
  Text,
  Polyface,
  Wipeout,
  Solid,
  Face3d,
  OLE2Frame,
  Point,
  Viewport,
  Image,
  BaseAttrib,
} from "../../entities/index.js";
import type { DXFEntity } from "../../entities/dxfentity.js";
import { DXFGraphic as DXFGraphicClass } from "../../entities/dxfgfx.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
import { DXFPolygon } from "../../entities/polygon.js";
import type { AbstractBoundaryPath } from "../../entities/boundaryPaths.js";
import { getTextstyle } from "../../entities/textstyle.js";
import { Layout } from "../../layouts/layout.js";
import {
  Vec2,
  Vec3,
  OCS,
  NULLVEC,
  Matrix44,
} from "../../math/index.js";
import { isClose as mathIsClose } from "../../python.js";
import {
  type Path,
  makePath,
  fromHatchBoundaryPath,
  fromVertices,
} from "../../path/index.js";
import { MeshBuilder } from "../../render/index.js";
import { TraceBuilder } from "../../render/trace.js";
import * as hatching from "../../render/hatching.js";
import * as reorder from "../../reorder.js";
import { ProxyGraphic, ProxyGraphicError } from "../../proxygraphic.js";
import {
  supportsVirtualEntities,
  virtualEntities as queryVirtualEntities,
} from "../../protocols.js";
import { hasInlineFormattingCodes, MIN_CAP_HEIGHT } from "../../tools/text.js";
import { LayoutError } from "../../tools/textLayout.js";
import * as constNs from "../../lldxf/const.js";
import * as fonts from "../../fonts/index.js";
import {
  findBestClippingShape,
  makeInvertedClippingShape,
} from "../../tools/clippingPortal.js";
import { XClip } from "../../xclip.js";
import type { AbstractPipeline } from "./pipeline.js";

export type TEntityFunc = (entity: DXFGraphic, properties: Properties) => void;
type TDispatchTable = Map<string, TEntityFunc>;

const POST_ISSUE_MSG =
  "Please post sample DXF file at https://github.com/mozman/ezdxf/issues.";

/**
 * Drawing frontend, responsible for decomposing entities into graphic
 * primitives and resolving entity properties. Supports 2D and 3D backends.
 */
export class UniversalFrontend {
  ctx: RenderContext;
  pipeline: AbstractPipeline;
  config: Configuration;
  parentStack: DXFGraphic[] = [];
  private _dispatch: TDispatchTable;
  private _proxyGraphicOnlyEntities: Set<string>;
  private _bboxCache: bbox.Cache | null;
  private _propertyOverrideFunctions: TEntityFunc[] = [];

  constructor(
    ctx: RenderContext,
    pipeline: AbstractPipeline,
    config: Configuration = new Configuration(),
    bboxCache: bbox.Cache | null = null,
  ) {
    this.ctx = ctx;
    this.pipeline = pipeline;
    pipeline.setDrawEntitiesCallback((c, entities) =>
      this.drawEntitiesCallback(c, entities),
    );

    this.config = ctx.updateConfiguration(config);
    pipeline.setConfig(this.config);

    if (this.config.pdsize === null || this.config.pdsize <= 0) {
      this.logMessage("relative point size is not supported");
      this.config = this.config.withChanges({ pdsize: 1 });
    }

    this._dispatch = this._buildDispatchTable();
    this._proxyGraphicOnlyEntities = new Set([
      "MLEADER",
      "MULTILEADER",
      "ACAD_PROXY_ENTITY",
    ]);
    this._bboxCache = bboxCache;
    this.pushPropertyOverrideFunction((e, p) => this.overrideProperties(e, p));
  }

  get textEngine() {
    return this.pipeline.textEngine;
  }

  private _buildDispatchTable(): TDispatchTable {
    const t: TDispatchTable = new Map();
    t.set("POINT", (e, p) => this.drawPointEntity(e, p));
    t.set("HATCH", (e, p) => this.drawHatchEntity(e, p));
    t.set("MPOLYGON", (e, p) => this.drawMpolygonEntity(e, p));
    t.set("MESH", (e, p) => this.drawMeshEntity(e, p));
    t.set("WIPEOUT", (e, p) => this.drawWipeoutEntity(e, p));
    t.set("MTEXT", (e, p) => this.drawMtextEntity(e, p));
    t.set("OLE2FRAME", (e, p) => this.drawOle2frameEntity(e, p));
    t.set("IMAGE", (e, p) => this.drawImageEntity(e, p));
    for (const dxftype of ["LINE", "XLINE", "RAY"]) {
      t.set(dxftype, (e, p) => this.drawLineEntity(e, p));
    }
    for (const dxftype of ["TEXT", "ATTRIB", "ATTDEF"]) {
      t.set(dxftype, (e, p) => this.drawTextEntity(e, p));
    }
    for (const dxftype of ["CIRCLE", "ARC", "ELLIPSE", "SPLINE"]) {
      t.set(dxftype, (e, p) => this.drawCurveEntity(e, p));
    }
    for (const dxftype of ["3DFACE", "SOLID", "TRACE"]) {
      t.set(dxftype, (e, p) => this.drawSolidEntity(e, p));
    }
    for (const dxftype of ["POLYLINE", "LWPOLYLINE"]) {
      t.set(dxftype, (e, p) => this.drawPolylineEntity(e, p));
    }
    return t;
  }

  logMessage(_message: string): void {
    // Override to alter behavior.
  }

  skipEntity(_entity: DXFEntity, _msg: string): void {
    // Override to alter behavior.
  }

  execPropertyOverride(entity: DXFGraphic, properties: Properties): void {
    for (const overrideFn of this._propertyOverrideFunctions) {
      overrideFn(entity, properties);
    }
  }

  overrideProperties(_entity: DXFGraphic, _properties: Properties): void {
    // This method can change the resolved properties of a DXF entity.
  }

  pushPropertyOverrideFunction(overrideFn: TEntityFunc): void {
    this._propertyOverrideFunctions.push(overrideFn);
  }

  popPropertyOverrideFunction(): void {
    if (this._propertyOverrideFunctions.length) {
      this._propertyOverrideFunctions.pop();
    }
  }

  /** Draw all entities of the given `layout`. */
  drawLayout(
    layout: Layout,
    finalize = true,
    opts: {
      filterFunc?: FilterFunc;
      layoutProperties?: LayoutProperties | null;
    } = {},
  ): void {
    if (opts.layoutProperties != null) {
      this.ctx.currentLayoutProperties = opts.layoutProperties;
    } else {
      this.ctx.setCurrentLayout(layout);
    }
    this.setBackground(this.ctx.currentLayoutProperties.backgroundColor);
    this.parentStack = [];
    const handleMapping = [...layout.getRedrawOrder()];
    if (handleMapping.length) {
      this.drawEntities(reorder.ascending(layout, handleMapping), {
        filterFunc: opts.filterFunc,
      });
    } else {
      this.drawEntities(layout as unknown as Iterable<DXFGraphic>, {
        filterFunc: opts.filterFunc,
      });
    }
    if (finalize) {
      this.pipeline.finalize();
    }
  }

  setBackground(color: Color): void {
    const policy = this.config.backgroundPolicy;
    let override = true;
    if (policy === BackgroundPolicy.DEFAULT) {
      override = false;
    } else if (policy === BackgroundPolicy.OFF) {
      color = "#ffffff00"; // white, fully transparent
    } else if (policy === BackgroundPolicy.WHITE) {
      color = "#ffffff";
    } else if (policy === BackgroundPolicy.BLACK) {
      color = "#000000";
    } else if (policy === BackgroundPolicy.PAPERSPACE) {
      color = PAPER_SPACE_BG_COLOR;
    } else if (policy === BackgroundPolicy.MODELSPACE) {
      color = MODEL_SPACE_BG_COLOR;
    } else if (policy === BackgroundPolicy.CUSTOM) {
      color = this.config.customBgColor;
    }
    if (override) {
      this.ctx.currentLayoutProperties.setColors(color);
    }
    this.pipeline.setBackground(color);
  }

  drawEntities(
    entities: Iterable<DXFGraphic>,
    opts: { filterFunc?: FilterFunc } = {},
  ): void {
    drawEntitiesImpl(this, this.ctx, entities, opts.filterFunc);
  }

  drawEntitiesCallback(
    ctx: RenderContext,
    entities: Iterable<DXFGraphic>,
  ): void {
    drawEntitiesImpl(this, ctx, entities);
  }

  /** Draw a single DXF entity. */
  drawEntity(entity: DXFGraphic, properties: Properties): void {
    this.pipeline.enterEntity(entity, properties);
    if (!entity.isVirtual) {
      this.pipeline.setCurrentEntityHandle(entity.dxf.handle as string);
    }
    if (
      entity.proxyGraphic &&
      this.config.proxyGraphicPolicy === ProxyGraphicPolicy.PREFER
    ) {
      this.drawProxyGraphic(entity.proxyGraphic, entity.doc);
    } else {
      const drawMethod = this._dispatch.get(entity.dxftype());
      if (drawMethod !== undefined) {
        drawMethod(entity, properties);
      } else if (isSupportsVirtualEntities(entity)) {
        if (
          this.config.proxyGraphicPolicy !== ProxyGraphicPolicy.IGNORE ||
          !this._proxyGraphicOnlyEntities.has(entity.dxftype())
        ) {
          this.drawCompositeEntity(entity, properties);
        }
      } else {
        this.skipEntity(entity, "unsupported");
      }
    }
    this.pipeline.exitEntity(entity);
  }

  drawLineEntity(entity: DXFGraphic, properties: Properties): void {
    const d = entity.dxf;
    const dxftype = entity.dxftype();
    if (dxftype === "LINE") {
      this.pipeline.drawLine(d.start as Vec3, d.end as Vec3, properties);
    } else if (dxftype === "XLINE" || dxftype === "RAY") {
      const start = d.start as Vec3;
      const delta = (d.unit_vector as Vec3).mul(this.config.infiniteLineLength);
      if (dxftype === "XLINE") {
        this.pipeline.drawLine(
          start.sub(delta.div(2)),
          start.add(delta.div(2)),
          properties,
        );
      } else if (dxftype === "RAY") {
        this.pipeline.drawLine(start, start.add(delta), properties);
      }
    } else {
      throw new TypeError(dxftype);
    }
  }

  drawTextEntity(entity: DXFGraphic, properties: Properties): void {
    if (this.config.textPolicy === TextPolicy.IGNORE) {
      return;
    }
    if ((entity.dxf.height as number) < MIN_CAP_HEIGHT) {
      this.skipEntity(entity, "text height too small");
      return;
    }
    if (entity instanceof BaseAttrib && entity.hasEmbeddedMtextEntity) {
      this.drawMtextEntity(entity.virtualMtextEntity() as unknown as DXFGraphic, properties);
    } else if (isSpatialText(new Vec3(entity.dxf.extrusion as Vec3))) {
      this.drawTextEntity3d(entity, properties);
    } else {
      this.drawTextEntity2d(entity, properties);
    }
  }

  getFontFace(properties: Properties): fonts.FontFace {
    const fontFace = properties.font;
    if (fontFace === null) {
      return this.pipeline.defaultFontFace;
    }
    return fontFace;
  }

  drawTextEntity2d(entity: DXFGraphic, properties: Properties): void {
    if (entity instanceof Text) {
      for (const [line, transform, capHeight] of simplifiedTextChunks(
        entity,
        this.textEngine,
        this.getFontFace(properties),
      )) {
        this.pipeline.drawText(
          line,
          transform,
          properties,
          capHeight,
          entity.dxftype(),
        );
      }
    } else {
      throw new TypeError(entity.dxftype());
    }
  }

  drawTextEntity3d(entity: DXFGraphic, _properties: Properties): void {
    this.skipEntity(entity, "3D text not supported");
  }

  drawMtextEntity(entity: DXFGraphic, properties: Properties): void {
    if (this.config.textPolicy === TextPolicy.IGNORE) {
      return;
    }
    const mtext = entity as MText;
    if (isSpatialText(new Vec3(mtext.dxf.extrusion as Vec3))) {
      this.skipEntity(mtext, "3D MTEXT not supported");
      return;
    }
    if (isComplexMtext(mtext)) {
      try {
        this.drawComplexMtext(mtext, properties);
      } catch (e) {
        if (e instanceof LayoutError) {
          console.log(`skipping ${String(mtext)} - ${String(e)}`);
        } else {
          throw e;
        }
      }
    } else {
      this.drawSimpleMtext(mtext, properties);
    }
  }

  /** Draw the content of a MTEXT entity without inline formatting codes. */
  drawSimpleMtext(mtext: MText, properties: Properties): void {
    for (const [line, transform, capHeight] of simplifiedTextChunks(
      mtext,
      this.textEngine,
      this.getFontFace(properties),
    )) {
      this.pipeline.drawText(
        line,
        transform,
        properties,
        capHeight,
        mtext.dxftype(),
      );
    }
  }

  /** Draw the content of a MTEXT entity including inline formatting codes. */
  drawComplexMtext(mtext: MText, properties: Properties): void {
    complexMtextRenderer(this.ctx, this.pipeline, mtext, properties);
  }

  drawCurveEntity(entity: DXFGraphic, properties: Properties): void {
    let path: Path;
    try {
      path = makePath(entity);
    } catch {
      throw new TypeError(`Unsupported DXF type ${entity.dxftype()}`);
    }
    this.pipeline.drawPath(path, properties);
  }

  drawPointEntity(entity: DXFGraphic, properties: Properties): void {
    const point = entity as Point;
    let pdmode = this.config.pdmode!;
    const pdsize = this.config.pdsize!;

    // Defpoints are regular POINT entities on the "defpoints" layer:
    if (properties.layer.toLowerCase() === "defpoints") {
      if (!this.config.showDefpoints) {
        return;
      } else {
        pdmode = 0;
      }
    }

    if (pdmode === 0) {
      this.pipeline.drawPoint(entity.dxf.location as Vec3, properties);
    } else {
      for (const e of point.virtualEntities(pdsize, pdmode)) {
        const dxftype = e.dxftype();
        if (dxftype === "LINE") {
          const start = e.dxf.start as Vec3;
          const end = e.dxf.end as Vec3;
          if (start.isclose(end)) {
            this.pipeline.drawPoint(start, properties);
          } else {
            this.pipeline.drawLine(start, end, properties);
          }
        } else if (dxftype === "CIRCLE") {
          this.drawCurveEntity(e, properties);
        } else {
          throw new Error(dxftype);
        }
      }
    }
  }

  drawSolidEntity(entity: DXFGraphic, properties: Properties): void {
    if (entity instanceof Face3d) {
      const dxf = entity.dxf;
      let points: Vec3[];
      try {
        points = [
          dxf.vtx0 as Vec3,
          dxf.vtx1 as Vec3,
          dxf.vtx2 as Vec3,
          dxf.vtx3 as Vec3,
          dxf.vtx0 as Vec3,
        ];
      } catch {
        this.skipEntity(entity, "missing required vertex attribute");
        return;
      }
      const edgeVisibility = entity.getEdgesVisibility();
      if (edgeVisibility.every((v) => v)) {
        this.pipeline.drawPath(fromVertices(points), properties);
      } else {
        for (let i = 0; i < edgeVisibility.length; i++) {
          if (edgeVisibility[i]) {
            this.pipeline.drawLine(points[i]!, points[i + 1]!, properties);
          }
        }
      }
    } else if (entity instanceof Solid) {
      // set solid fill type for SOLID and TRACE
      properties.filling = new Filling();
      this.pipeline.drawFilledPolygon(entity.wcsVertices(false), properties);
    } else {
      throw new TypeError("API error, requires a SOLID, TRACE or 3DFACE entity");
    }
  }

  drawHatchPattern(
    polygon: DXFPolygon,
    paths: Path[],
    properties: Properties,
  ): void {
    if (polygon.pattern === undefined || polygon.pattern.lines.length === 0) {
      return;
    }
    const ocs = polygon.ocs();
    const elevation = (polygon.dxf.elevation as Vec3).z;
    properties.linetypePattern = [];
    const lines: [Vec2, Vec2][] = [];

    const t0 = performance.now() / 1000;
    const maxTime = this.config.hatchingTimeout;

    const timeout = (): boolean => {
      if (performance.now() / 1000 - t0 > maxTime) {
        // eslint-disable-next-line no-console
        console.log(
          `hatching timeout of ${maxTime}s reached for ${polygon.toString()} - aborting`,
        );
        return true;
      }
      return false;
    };

    for (const baseline of hatching.patternBaselines(
      polygon,
      this.config.minHatchLineDistance,
      { jiggleOrigin: true },
    )) {
      for (const line of hatching.hatchPaths(baseline, paths, timeout)) {
        const linePattern = baseline.patternRenderer(line.distance);
        for (const [s, e] of linePattern.render(line.start, line.end)) {
          if (ocs.transform) {
            lines.push([
              new Vec2(ocs.toWcs([s.x, s.y, elevation])),
              new Vec2(ocs.toWcs([e.x, e.y, elevation])),
            ]);
          } else {
            lines.push([s, e]);
          }
        }
      }
    }
    this.pipeline.drawSolidLines(lines, properties);
  }

  drawHatchEntity(
    entity: DXFGraphic,
    properties: Properties,
    opts: { loops?: Path[] | null } = {},
  ): void {
    if (properties.filling === null) {
      return;
    }
    let filling = properties.filling;
    let showOnlyOutline = false;
    const hatchPolicy = this.config.hatchPolicy;
    if (hatchPolicy === HatchPolicy.NORMAL) {
      // pass
    } else if (hatchPolicy === HatchPolicy.IGNORE) {
      return;
    } else if (hatchPolicy === HatchPolicy.SHOW_SOLID) {
      filling = new Filling();
    } else if (hatchPolicy === HatchPolicy.SHOW_OUTLINE) {
      filling = new Filling();
      showOnlyOutline = true;
    }

    const polygon = entity as DXFPolygon;
    let loops = opts.loops ?? null;
    if (filling.type === Filling.PATTERN) {
      if (loops === null) {
        loops = hatching.hatchBoundaryPaths(polygon, true);
      }
      try {
        this.drawHatchPattern(polygon, loops, properties);
        return;
      } catch (e) {
        if (!(e instanceof hatching.DenseHatchingLinesError)) {
          throw e;
        }
        // fallthrough to solid fill rendering
      }
    }

    // draw SOLID filling
    const ocs = polygon.ocs();
    const elevation = (entity.dxf.elevation as Vec3).z;
    let paths: Path[];
    if (loops !== null) {
      // only MPOLYGON
      paths = loops;
    } else {
      // only HATCH
      const boundaryPaths = [
        ...polygon.paths.rendering_paths(polygon.dxf.hatch_style as number),
      ];
      paths = closedLoops(boundaryPaths, ocs, elevation);
    }
    if (showOnlyOutline) {
      for (const p of ignoreTextBoxes(paths)) {
        this.pipeline.drawPath(p, properties);
      }
      return;
    }
    if (paths.length) {
      this.pipeline.drawFilledPaths([...ignoreTextBoxes(paths)], properties);
    }
  }

  drawMpolygonEntity(entity: DXFGraphic, properties: Properties): void {
    const polygon = entity as DXFPolygon;
    const ocs = polygon.ocs();
    const elevation: number = (polygon.dxf.elevation as Vec3).z;
    const offset = new Vec3(polygon.dxf.get("offset_vector", NULLVEC) as Vec3);
    // MPOLYGON does not support hatch styles, all paths are rendered.
    const loops = closedLoops(
      [...polygon.paths] as unknown as AbstractBoundaryPath[],
      ocs,
      elevation,
      offset,
    );

    const lineColor: string = properties.color;
    const patternName: string = properties.filling!.name;
    // 1. draw filling
    if (polygon.dxf.solid_fill) {
      properties.filling!.type = Filling.SOLID;
      if (
        polygon.gradient !== undefined &&
        polygon.gradient.number_of_colors > 0
      ) {
        properties.color = String(properties.filling!.gradientColor1);
      } else {
        properties.color = this.ctx.resolveAciColor(
          polygon.dxf.fill_color as number,
          properties.layer,
        );
      }
      this.drawHatchEntity(entity, properties, { loops });
    } else if (patternName && patternName !== "SOLID") {
      this.drawHatchEntity(entity, properties, { loops });
    }

    // 2. draw boundary paths
    properties.color = lineColor;
    for (const loop of loops) {
      this.pipeline.drawPath(loop, properties);
    }
  }

  drawWipeoutEntity(entity: DXFGraphic, properties: Properties): void {
    const wipeout = entity as Wipeout;
    properties.filling = new Filling();
    properties.color = this.ctx.currentLayoutProperties.backgroundColor;
    const clippingPolygon = wipeout.boundaryPathWcs();
    this.pipeline.drawFilledPolygon(clippingPolygon, properties);
  }

  drawViewport(vp: Viewport): void {
    if ((vp.dxf.status as number) < 1) {
      return;
    }
    if (!vp.isTopView) {
      this.logMessage("Cannot render non top-view viewports");
      return;
    }
    this.pipeline.drawViewport(vp, this.ctx, this._bboxCache);
  }

  drawOle2frameEntity(entity: DXFGraphic, _properties: Properties): void {
    const ole2frame = entity as OLE2Frame;
    const box = ole2frame.bbox();
    if (!box.isEmpty) {
      this._drawFilledRect(box.rectVertices(), OLE2FRAME_COLOR);
    }
  }

  drawImageEntity(entity: DXFGraphic, properties: Properties): void {
    const image = entity as Image;
    const imagePolicy = this.config.imagePolicy;
    const imageDef = image.image_def!;

    if (
      imagePolicy === ImagePolicy.DISPLAY ||
      imagePolicy === ImagePolicy.RECT ||
      imagePolicy === ImagePolicy.MISSING
    ) {
      // PORT: image pixel loading (PIL) is not ported; loadedImage stays null.
      const loadedImage = null;
      let showFilenameIfMissing = true;

      if (
        imagePolicy === ImagePolicy.RECT ||
        !((image.dxf.flags as number) & Image.SHOW_IMAGE)
      ) {
        showFilenameIfMissing = false;
      }

      if (loadedImage !== null) {
        // not reachable: PIL image handling deferred
      } else if (showFilenameIfMissing) {
        const defaultCapHeight = 20;
        let text = imageDef.dxf.filename as string;
        if (!text.trim()) {
          text = "<no filename>";
        }
        const font = this.pipeline.textEngine.getFont(
          this.getFontFace(properties),
        );
        const textWidth = font.textWidthEx(text, defaultCapHeight);
        const imageSize = image.dxf.image_size as Vec3;
        const desiredWidth = imageSize.x * 0.75;
        const scale = desiredWidth / textWidth;
        const translate = Matrix44.translate(
          (imageSize.x - desiredWidth) / 2,
          (imageSize.y - defaultCapHeight * scale) / 2,
          0,
        );
        const transform = Matrix44.scale(scale)
          .mul(translate)
          .mul(image.getWcsTransform());
        this.pipeline.drawText(text, transform, properties, defaultCapHeight);
      }

      const points = image.boundaryPathWcs().map((v) => v.vec2);
      const pairs: [Vec2, Vec2][] = [];
      for (let i = 0; i + 1 < points.length; i++) {
        pairs.push([points[i]!, points[i + 1]!]);
      }
      this.pipeline.drawSolidLines(pairs, properties);
    } else if (imagePolicy === ImagePolicy.PROXY) {
      this.drawProxyGraphic(entity.proxyGraphic, entity.doc);
    } else if (imagePolicy === ImagePolicy.IGNORE) {
      // pass
    } else {
      throw new Error(String(this.config.imagePolicy));
    }
  }

  private _drawFilledRect(points: Iterable<Vec2>, color: string): void {
    const props = new Properties();
    props.color = color;
    props.filling = new Filling();
    this.pipeline.drawFilledPolygon(points, props);
  }

  drawMeshEntity(entity: DXFGraphic, properties: Properties): void {
    const builder = MeshBuilder.fromMesh(entity as never);
    this.drawMeshBuilderEntity(builder, properties);
  }

  drawMeshBuilderEntity(builder: MeshBuilder, properties: Properties): void {
    for (const face of builder.facesAsVertices()) {
      this.pipeline.drawPath(fromVertices(face, true), properties);
    }
  }

  drawPolylineEntity(entity: DXFGraphic, properties: Properties): void {
    const dxftype = entity.dxftype();
    if (dxftype === "POLYLINE") {
      const e = entity as Polyface;
      if (e.isPolygonMesh || e.isPolyFaceMesh) {
        this.drawMeshBuilderEntity(MeshBuilder.fromPolyface(e as never), properties);
        return;
      }
    }

    const e = entity as DXFGraphic & {
      hasWidth: boolean;
      ocs(): OCS;
      dxf: { elevation: unknown };
    };
    const isLwpolyline = dxftype === "LWPOLYLINE";

    if (e.hasWidth) {
      // draw banded 2D polyline
      let elevation = 0.0;
      const ocs = e.ocs();
      const transform = ocs.transform;
      if (transform) {
        if (isLwpolyline) {
          elevation = e.dxf.elevation as number;
        } else {
          elevation = new Vec3(e.dxf.elevation as Vec3).z;
        }
      }

      const trace = TraceBuilder.fromPolyline(
        entity,
        Math.trunc(this.config.circleApproximationCount / 2),
      );
      for (const polygon of trace.polygons()) {
        if (polygon.length < 3) {
          continue;
        }
        let pointsOut: Iterable<Vec3 | Vec2>;
        if (transform) {
          pointsOut = ocs.pointsToWcs(
            polygon.map((v: Vec2) => new Vec3(v.x, v.y, elevation)),
          );
        } else {
          pointsOut = polygon;
        }
        properties.filling = new Filling();
        this.pipeline.drawFilledPolygon(pointsOut, properties);
      }
      return;
    }
    const polylinePath = makePath(entity);
    if (polylinePath.length) {
      this.pipeline.drawPath(polylinePath, properties);
    }
  }

  drawCompositeEntity(entity: DXFGraphic, properties: Properties): void {
    const drawInsert = (insert: Insert): void => {
      const clip = new XClip(insert);
      const isClippingActive =
        clip.hasClippingPath && clip.isClippingEnabled;

      let boundaryPath: ReturnType<XClip["getWcsClippingPath"]> | null = null;
      if (isClippingActive) {
        boundaryPath = clip.getWcsClippingPath();
        let clippingShape;
        if (!boundaryPath.isInvertedClip) {
          clippingShape = findBestClippingShape(boundaryPath.vertices);
        } else {
          clippingShape = makeInvertedClippingShape(
            boundaryPath.innerPolygon(),
            boundaryPath.outerBounds(),
          );
        }
        this.pipeline.pushClippingShape(clippingShape, null);
      }

      // draw_entities() includes the visibility check:
      this.drawEntities(
        insert.virtualEntities({ skippedEntityCallback: (e, m) => this.skipEntity(e, m) }),
      );

      if (isClippingActive) {
        if (clip.getXclipFramePolicy()) {
          this.pipeline.drawPath(
            fromVertices(boundaryPath!.innerPolygon(), true),
            properties,
          );
        }
        this.pipeline.popClippingShape();
      }

      // Draw ATTRIB entities at last, see #1321
      this.drawEntities(insert.attribs);
    };

    if (entity instanceof Insert) {
      this.ctx.pushState(properties);
      if (entity.mcount > 1) {
        for (const virtualInsert of entity.multiInsert()) {
          drawInsert(virtualInsert);
        }
      } else {
        drawInsert(entity);
      }
      this.ctx.popState();
    } else if (isSupportsVirtualEntities(entity)) {
      try {
        this.drawEntities(queryVirtualEntities(entity));
      } catch (e) {
        if (e instanceof ProxyGraphicError) {
          console.log(String(e));
          console.log(POST_ISSUE_MSG);
        } else {
          throw e;
        }
      }
    } else {
      throw new TypeError(entity.dxftype());
    }
  }

  drawProxyGraphic(data: Uint8Array | null | undefined, doc: unknown): void {
    if (!data) {
      return;
    }
    try {
      this.drawEntities(
        queryVirtualEntities(new ProxyGraphic(data, doc as never) as never),
      );
    } catch (e) {
      if (e instanceof ProxyGraphicError) {
        console.log(String(e));
        console.log(POST_ISSUE_MSG);
      } else {
        throw e;
      }
    }
  }
}

/**
 * Drawing frontend for 2D backends, responsible for decomposing entities into
 * graphic primitives and resolving entity properties.
 */
export class Frontend extends UniversalFrontend {
  constructor(
    ctx: RenderContext,
    out: BackendInterface,
    config: Configuration = new Configuration(),
    bboxCache: bbox.Cache | null = null,
  ) {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    // Deferred import to avoid a cycle (pipeline imports nothing from frontend).
    const { RenderPipeline2d } = pipelineModule();
    super(ctx, new RenderPipeline2d(out), config, bboxCache);
  }
}

// Lazy accessor for the pipeline module (mirrors upstream's local import).
import * as _pipeline from "./pipeline.js";
function pipelineModule(): typeof _pipeline {
  return _pipeline;
}

export function isSpatialText(extrusion: Vec3): boolean {
  return !mathIsClose(extrusion.x, 0) || !mathIsClose(extrusion.y, 0);
}

export function closedLoops(
  paths: AbstractBoundaryPath[],
  ocs: OCS,
  elevation: number,
  offset: Vec3 = NULLVEC,
): Path[] {
  const loops: Path[] = [];
  for (const boundary of paths) {
    const path = fromHatchBoundaryPath(boundary, ocs, elevation, offset);
    for (const subPath of path.subPaths()) {
      if (subPath.length) {
        subPath.close();
        loops.push(subPath);
      }
    }
  }
  return loops;
}

export function* ignoreTextBoxes(paths: Iterable<Path>): IterableIterator<Path> {
  for (const path of paths) {
    const ud = path.userData;
    if (ud instanceof constNs.BoundaryPathState && ud.textbox) {
      continue; // skip text box paths
    }
    yield path;
  }
}

function isSupportsVirtualEntities(entity: DXFEntity): boolean {
  return supportsVirtualEntities(entity) || entity instanceof DXFGraphicProxy;
}

function drawEntitiesImpl(
  frontend: UniversalFrontend,
  ctx: RenderContext,
  entities: Iterable<DXFGraphic>,
  filterFunc?: FilterFunc,
): void {
  let iter: Iterable<DXFGraphic> = entities;
  if (filterFunc !== undefined) {
    iter = [...entities].filter(filterFunc);
  }
  const viewports: Viewport[] = [];
  for (let entity of iter) {
    if (entity instanceof Viewport) {
      viewports.push(entity);
      continue;
    }
    if (!isDXFGraphic(entity)) {
      if (frontend.config.proxyGraphicPolicy !== ProxyGraphicPolicy.IGNORE) {
        entity = new DXFGraphicProxy(entity as DXFEntity) as unknown as DXFGraphic;
      } else {
        frontend.skipEntity(entity as DXFEntity, "Cannot parse DXF entity");
        continue;
      }
    }
    const properties = ctx.resolveAll(entity);
    frontend.execPropertyOverride(entity, properties);
    if (properties.isVisible) {
      frontend.drawEntity(entity, properties);
    } else {
      frontend.skipEntity(entity, "invisible");
    }
  }
  drawViewports(frontend, viewports);
}

function isDXFGraphic(entity: unknown): entity is DXFGraphic {
  // A DXFGraphicProxy is a DXFGraphic; a raw DXFTagStorage (proxy graphic) is
  // not. Mirrors upstream `isinstance(entity, DXFGraphic)`.
  return entity instanceof DXFGraphicClass;
}

export function drawViewports(
  frontend: UniversalFrontend,
  viewports: Viewport[],
): void {
  viewports.sort((a, b) => (a.dxf.status as number) - (b.dxf.status as number));
  viewports = viewports.filter((vp) => (vp.dxf.status as number) > 0);
  if (!viewports.length) {
    return;
  }
  if ((viewports[0]!.dxf.get("status", 1) as number) === 1) {
    viewports.shift();
  }
  for (const viewport of viewports) {
    frontend.drawViewport(viewport);
  }
}

export function isComplexMtext(mtext: MText): boolean {
  if (mtext.hasColumns) {
    return true;
  }
  if (hasInlineFormattingCodes(mtext.text)) {
    return true;
  }
  if (mtext.doc === null) {
    return false;
  }
  const textstyle = getTextstyle(mtext);
  return (
    (textstyle.dxf.width as number) !== 1 ||
    (textstyle.dxf.oblique as number) !== 0
  );
}
