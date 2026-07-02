// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/layouts/layout.py — the `Layout` base class and its
// `Modelspace` / `Paperspace` subclasses. See CONVENTIONS.md and
// docs/PLAN_DOCUMENT.md (wave W6).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * The VIEWPORT entity is not ported yet (phase 5). Methods that *read*
//   viewports (`viewports`, `mainViewport`, `getNextViewportId`) are faithful
//   and simply yield nothing until VIEWPORT lands; methods that *create* a
//   viewport (`addViewport` and everything reaching it: `resetViewports`,
//   `addNewMainViewport`, `resetMainViewport`, `page_setup`, `page_setup_r12`)
//   throw `Error("PORT: needs VIEWPORT, phase 5")`.
// * `new_geodata` reaches `objects.addGeodata`, which is a phase-5 PORT stub.

import { Vec2, Vec3 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import * as const_ from "../lldxf/const.js";
import { makeTableKey } from "../lldxf/validator.js";
import { BaseLayout } from "./base.js";
import type { DrawingLike } from "../graphicsfactory.js";
import type { DXFLayout, BlockRecord, DXFGraphic } from "../entities/index.js";
import type { DXFNamespace } from "../entities/index.js";
import type { EntityDB } from "../entitydb.js";

// PORT: `logging.getLogger("ezdxf")` — no-op stub like the other ported modules.
const logger = {
  info(_msg: string): void {},
};

// PORT: structural view of the (phase-5) VIEWPORT and GEODATA entities.
type ViewportLike = DXFGraphic & {
  dxf: { id: number; status?: number; [k: string]: unknown };
};
type GeoDataLike = unknown;

export function getBlockEntitySpace(
  doc: DrawingLike,
  blockRecordHandle: string,
): import("../entitydb.js").EntitySpace {
  const blockRecord = (doc.entitydb as EntityDB).getItem(
    blockRecordHandle,
  ) as unknown as BlockRecord;
  return blockRecord.entitySpace;
}

/**
 * Layout representation - base class for `Modelspace` and `Paperspace`.
 *
 * Every layout consist of a LAYOUT entity in the OBJECTS section, an associated
 * BLOCK in the BLOCKS section and a BLOCK_RECORD_TABLE entry.
 */
export class Layout extends BaseLayout {
  // plot_layout_flags of LAYOUT entity
  static readonly PLOT_VIEWPORT_BORDERS = 1;
  static readonly SHOW_PLOT_STYLES = 2;
  static readonly PLOT_CENTERED = 4;
  static readonly PLOT_HIDDEN = 8;
  static readonly USE_STANDARD_SCALE = 16;
  static readonly PLOT_PLOTSTYLES = 32;
  static readonly SCALE_LINEWEIGHTS = 64;
  static readonly PRINT_LINEWEIGHTS = 128;
  static readonly DRAW_VIEWPORTS_FIRST = 512;
  static readonly MODEL_TYPE = 1024;
  static readonly UPDATE_PAPER = 2048;
  static readonly ZOOM_TO_PAPER_ON_UPDATE = 4096;
  static readonly INITIALIZING = 8192;
  static readonly PREV_PLOT_INIT = 16384;

  dxfLayout: DXFLayout;

  constructor(layout: DXFLayout, doc: DrawingLike) {
    const handle = (layout.dxf.get("block_record_handle", "0") as string) ?? "0";
    let blockRecord: BlockRecord;
    try {
      blockRecord = (doc.entitydb as EntityDB).getItem(
        handle,
      ) as unknown as BlockRecord;
    } catch {
      const found = findLayoutBlockRecord(layout);
      if (found == null) {
        throw new const_.DXFStructureError(
          `required BLOCK_RECORD #${handle} for layout '${layout.dxf.name}' ` +
            `does not exist`,
        );
      }
      blockRecord = found;
    }
    if (blockRecord.dxftype() !== "BLOCK_RECORD") {
      throw new const_.DXFStructureError(
        `expected BLOCK_RECORD(#${handle}) for layout '${layout.dxf.name}' ` +
          `has invalid entity type: ${blockRecord.dxftype()}`,
      );
    }
    // link is maybe broken
    blockRecord.dxf.layout = layout.dxf.handle;
    super(blockRecord);
    this.dxfLayout = layout;
  }

  /**
   * Returns the required structures for a new layout: a `BlockLayout` with
   * BLOCK_RECORD, BLOCK and ENDBLK entities plus a LAYOUT entity in the objects
   * section. (internal API)
   */
  static new(
    name: string,
    blockName: string,
    doc: DrawingLike,
    dxfattribs?: Record<string, unknown>,
  ): Layout {
    const blockLayout = doc.blocks.new(blockName);
    const attribs = dxfattribs ?? {};
    Object.assign(attribs, {
      name,
      block_record_handle: blockLayout.blockRecordHandle,
    });
    const dxfLayout = doc.objects.newEntity(
      "LAYOUT",
      attribs,
    ) as unknown as DXFLayout;
    return new this(dxfLayout, doc);
  }

  /** Loading interface. (internal API) */
  static load(layout: DXFLayout, doc: DrawingLike): Layout {
    const _layout = new this(layout, doc);
    _layout._repairOwnerTags();
    return _layout;
  }

  /** Layout name as shown in tabs of CAD applications. */
  get name(): string {
    return this.dxfLayout.dxf.name as string;
  }

  /**
   * Returns the DXF name space attribute of the associated `DXFLayout` object.
   *
   * This enables direct access to the underlying LAYOUT entity, e.g.
   * `layout.dxf.layout_flags`.
   */
  get dxf(): DXFNamespace {
    return this.dxfLayout.dxf;
  }

  /** Returns the name of the associated BLOCK_RECORD as string. */
  get blockRecordName(): string {
    return this.blockRecord.dxf.name as string;
  }

  /**
   * Set `owner` and `paperspace` attributes of entities hosted by this layout
   * to correct values.
   */
  _repairOwnerTags(): void {
    const layoutKey = this.layoutKey;
    const paperspace = this.isModelspace ? 0 : 1;
    for (const entity of this) {
      if (entity.dxf.owner !== layoutKey) {
        entity.dxf.owner = layoutKey;
      }
      if (entity.dxf.paperspace !== paperspace) {
        entity.dxf.paperspace = paperspace;
      }
    }
  }

  /**
   * PORT: `__contains__`. Returns `true` if `entity` (a `DXFGraphic` object or
   * a handle hex string) is stored in this layout.
   */
  has(entity: DXFGraphic | string): boolean {
    let e: DXFGraphic;
    if (typeof entity === "string") {
      e = (this.entitydb as EntityDB).getItem(entity) as unknown as DXFGraphic;
    } else {
      e = entity;
    }
    return e.dxf.owner === this.layoutKey;
  }

  /**
   * Delete all entities and the layout itself from entity database and all
   * linked structures. (internal API)
   */
  override destroy(): void {
    this.doc.objects.deleteEntity(this.dxfLayout as unknown as never);
    // super() deletes block_record and associated entity space
    super.destroy();
  }

  get plotLayoutFlags(): number {
    return this.dxfLayout.dxf.plot_layout_flags as number;
  }

  /** Reset extents to given values or the AutoCAD default values. */
  resetExtents(
    extmin: UVec = [1e20, 1e20, 1e20],
    extmax: UVec = [-1e20, -1e20, -1e20],
  ): void {
    const dxf = this.dxfLayout.dxf;
    dxf.extmin = extmin;
    dxf.extmax = extmax;
  }

  /** Reset limits to given values or the AutoCAD default values. */
  resetLimits(limmin: UVec | null = null, limmax: UVec | null = null): void {
    const dxf = this.dxfLayout.dxf;
    let lmin = limmin;
    let lmax = limmax;
    if (lmin == null) {
      lmin = [0, 0];
    }
    if (lmax == null) {
      lmax = [dxf.paper_width as number, dxf.paper_height as number];
    }
    dxf.limmin = lmin;
    dxf.limmax = lmax;
  }

  /** Set the plot type. */
  setPlotType(value = 5): void {
    if (value >= 0 && value <= 5) {
      this.dxf.plot_type = value;
    } else {
      throw new const_.DXFValueError("Plot type value out of range (0-5).");
    }
  }

  /** Set plot style file of type `.ctb`. */
  setPlotStyle(name = "ezdxf.ctb", show = false): void {
    this.dxfLayout.dxf.current_style_sheet = name;
    this.usePlotStyles(true);
    this.showPlotStyles(show);
  }

  getPlotStyleFilename(): string {
    return this.dxfLayout.dxf.current_style_sheet as string;
  }

  /** Set plot window size in (scaled) paper space units. */
  setPlotWindow(
    lowerLeft: readonly [number, number] = [0, 0],
    upperRight: readonly [number, number] = [0, 0],
  ): void {
    const [x1, y1] = lowerLeft;
    const [x2, y2] = upperRight;
    const dxf = this.dxfLayout.dxf;
    dxf.plot_window_x1 = x1;
    dxf.plot_window_y1 = y1;
    dxf.plot_window_x2 = x2;
    dxf.plot_window_y2 = y2;
    this.setPlotType(4);
  }

  getPlotUnitScaleFactor(): number {
    const denom = this.dxf.scale_denominator as number;
    const numerator = this.dxf.scale_numerator as number;
    let scale = 1.0;
    if (denom) {
      scale = numerator / denom;
    }
    if (this.dxf.plot_paper_units === 1) {
      return scale; // mm
    }
    return scale * 25.4; // inch
  }

  // plot layout flags setter
  plotViewportBorders(state = true): void {
    this.setPlotFlags(Layout.PLOT_VIEWPORT_BORDERS, state);
  }

  showPlotStyles(state = true): void {
    this.setPlotFlags(Layout.SHOW_PLOT_STYLES, state);
  }

  plotCentered(state = true): void {
    this.setPlotFlags(Layout.PLOT_CENTERED, state);
  }

  plotHidden(state = true): void {
    this.setPlotFlags(Layout.PLOT_HIDDEN, state);
  }

  useStandardScale(state = true): void {
    this.setPlotFlags(Layout.USE_STANDARD_SCALE, state);
  }

  usePlotStyles(state = true): void {
    this.setPlotFlags(Layout.PLOT_PLOTSTYLES, state);
  }

  scaleLineweights(state = true): void {
    this.setPlotFlags(Layout.SCALE_LINEWEIGHTS, state);
  }

  printLineweights(state = true): void {
    this.setPlotFlags(Layout.PRINT_LINEWEIGHTS, state);
  }

  drawViewportsFirst(state = true): void {
    this.setPlotFlags(Layout.DRAW_VIEWPORTS_FIRST, state);
  }

  modelType(state = true): void {
    this.setPlotFlags(Layout.MODEL_TYPE, state);
  }

  updatePaper(state = true): void {
    this.setPlotFlags(Layout.UPDATE_PAPER, state);
  }

  zoomToPaperOnUpdate(state = true): void {
    this.setPlotFlags(Layout.ZOOM_TO_PAPER_ON_UPDATE, state);
  }

  plotFlagsInitializing(state = true): void {
    this.setPlotFlags(Layout.INITIALIZING, state);
  }

  prevPlotInit(state = true): void {
    this.setPlotFlags(Layout.PREV_PLOT_INIT, state);
  }

  setPlotFlags(flag: number, state = true): void {
    this.dxfLayout.setFlagState(flag, state, "plot_layout_flags");
  }
}

/**
 * `Modelspace` - not deletable, all entities of this layout are stored in the
 * ENTITIES section of the DXF file, the associated "*Model_Space" block is
 * empty, block name is fixed as "*Model_Space", the name is fixed as "Model".
 */
export class Modelspace extends Layout {
  /** Name of modelspace is fixed as "Model". */
  override get name(): string {
    return "Model";
  }

  /**
   * Creates a new `GeoData` entity and replaces existing ones.
   *
   * PORT: reaches `objects.addGeodata` (phase-5 stub).
   */
  newGeodata(dxfattribs?: Record<string, unknown>): GeoDataLike {
    if (this.doc.dxfversion < const_.DXF2010) {
      throw new const_.DXFValueError(
        "GEODATA entity requires DXF R2010 or later.",
      );
    }
    const attribs = dxfattribs ?? {};
    const xdict = this.getExtensionDict();
    const geodata = this.doc.objects.addGeodata(
      xdict.dictionary.dxf.handle,
      attribs,
    );
    xdict.setItem("ACAD_GEOGRAPHICDATA", geodata);
    return geodata;
  }

  /**
   * Returns the `GeoData` entity associated to the modelspace or `null`.
   */
  getGeodata(): GeoDataLike {
    if (!this.blockRecord.hasExtensionDict) {
      return null;
    }
    const xdict = this.blockRecord.getExtensionDict();
    try {
      return xdict.at("ACAD_GEOGRAPHICDATA");
    } catch (err) {
      if (err instanceof const_.DXFKeyError) {
        return null;
      }
      throw err;
    }
  }
}

/**
 * `Paperspace` layout. See upstream for the active/inactive layout distinction.
 */
export class Paperspace extends Layout {
  /**
   * Rename layout to `name`, changes the name displayed in tabs by CAD
   * applications, not the internal BLOCK name. (internal API)
   */
  rename(name: string): void {
    this.dxfLayout.dxf.name = name;
  }

  /** Get all VIEWPORT entities defined in this paperspace layout. */
  viewports(): ViewportLike[] {
    const result: ViewportLike[] = [];
    for (const e of this) {
      if (e.isAlive && e.dxftype() === "VIEWPORT") {
        result.push(e as unknown as ViewportLike);
      }
    }
    return result;
  }

  /**
   * Returns the main viewport of this paper space layout, or `null` if no main
   * viewport exists.
   */
  mainViewport(): ViewportLike | null {
    for (const viewport of this.viewports()) {
      const dxf = viewport.dxf;
      if (dxf.status === 1) {
        return viewport;
      }
      if (dxf.id === 1) {
        return viewport;
      }
    }
    return null;
  }

  /**
   * Add a new `Viewport` entity.
   *
   * Viewport `status`:
   *
   *   - -1 is on, but is fully off-screen, or is one of the viewports that is
   *     not active because the $MAXACTVP count is currently being exceeded.
   *   - 0 is off
   *   - any value>0 is on and active. The value indicates the order of
   *     stacking for the viewports, where 1 is the "active viewport", 2 is the
   *     next, ...
   */
  addViewport(
    center: UVec,
    size: readonly [number, number],
    viewCenterPoint: UVec,
    viewHeight: number,
    status = 2,
    dxfattribs?: Record<string, unknown>,
  ): ViewportLike {
    const [width, height] = size;
    const attribs: Record<string, unknown> = {
      center, // center in paperspace
      width, // width in paperspace
      height, // height in paperspace
      status,
      layer: "VIEWPORTS",
      // use separated layer to turn off for plotting
      view_center_point: viewCenterPoint, // in modelspace
      view_height: viewHeight, // in modelspace
      ...(dxfattribs ?? {}),
    };
    const viewport = this.newEntity(
      "VIEWPORT",
      attribs,
    ) as unknown as ViewportLike;
    viewport.dxf.id = this.getNextViewportId();
    return viewport;
  }

  getNextViewportId(): number {
    const viewports = this.viewports();
    if (viewports.length) {
      return Math.max(...viewports.map((vp) => vp.dxf.id)) + 1;
    }
    return 2;
  }

  /** Delete all existing viewports, and create a new main viewport. */
  resetViewports(): void {
    for (const viewport of this.viewports()) {
      this.deleteEntity(viewport);
    }
    this.addNewMainViewport();
  }

  /**
   * Reset the main viewport of this paper space layout to the given values, or
   * reset them to the default values, deduced from the paper settings. Creates
   * a new main viewport if none exist.
   *
   * Ezdxf does not create a main viewport by default, because CAD applications
   * don't require one.
   *
   * @param center center of the viewport in paper space units
   * @param size viewport size as (width, height) tuple in paper space units
   */
  resetMainViewport(
    center: UVec | null = null,
    size: readonly [number, number] | null = null,
  ): ViewportLike {
    let viewport = this.mainViewport();
    if (viewport === null) {
      viewport = this.addNewMainViewport();
    }
    const [defaultCenter, defaultSize] = this.defaultViewportConfig();
    if (center === null) {
      center = defaultCenter;
    }
    if (size === null) {
      size = defaultSize;
    }

    viewport.dxf.center = center;
    const [width, height] = size;
    viewport.dxf.width = width;
    viewport.dxf.height = height;
    return viewport;
  }

  defaultViewportConfig(): [
    [number, number],
    [number, number],
  ] {
    const dxf = this.dxfLayout.dxf;
    let unitFactor: number;
    if (dxf.plot_paper_units === 0) {
      unitFactor = 25.4; // inches
    } else {
      unitFactor = 1.0; // mm
    }

    const scaleFactor =
      (dxf.scale_denominator as number) / (dxf.scale_numerator as number);

    const paperUnits = (value: number): number =>
      (value / unitFactor) * scaleFactor;

    const paperWidth = paperUnits(dxf.paper_width as number);
    const paperHeight = paperUnits(dxf.paper_height as number);
    const xOffset = paperUnits(dxf.plot_origin_x_offset as number);
    const yOffset = paperUnits(dxf.plot_origin_y_offset as number);

    const printableWidth =
      paperWidth -
      paperUnits(dxf.left_margin as number) -
      paperUnits(dxf.right_margin as number);
    const printableHeight =
      paperHeight -
      paperUnits(dxf.bottom_margin as number) -
      paperUnits(dxf.top_margin as number);

    const vpWidth = paperWidth * 1.1;
    const vpHeight = paperHeight * 1.1;

    const center: [number, number] = [
      printableWidth / 2 - xOffset,
      printableHeight / 2 - yOffset,
    ];
    return [center, [vpWidth, vpHeight]];
  }

  /** Add a new main viewport. */
  addNewMainViewport(): ViewportLike {
    const [center, size] = this.defaultViewportConfig();
    const vpHeight = size[1];
    // create 'main' viewport
    const mainViewport = this.addViewport(
      center, // no influence to 'main' viewport?
      size, // I don't get it, just use paper size!
      center, // same as center
      vpHeight, // view height in paper space units
      1, // main viewport
    );
    if (this.entitySpace.length > 1) {
      // move main viewport to index 0 of entity space
      const vp = this.entitySpace.pop();
      // assert _vp is main_viewport
      this.entitySpace.insert(0, vp);
    }

    mainViewport.dxf.id = 1; // set as main viewport
    mainViewport.dxf.flags = 557088; // AutoCAD default value
    this.setCurrentViewportHandle(mainViewport.dxf.handle as string);
    return mainViewport;
  }

  setCurrentViewportHandle(handle: string): void {
    this.dxfLayout.dxf.viewport_handle = handle;
  }

  /**
   * Setup plot settings and paper size and reset viewports. All parameters in
   * given `units` (mm or inch). Reset paper limits, extents and viewports.
   */
  pageSetup(
    opts: {
      size?: readonly [number, number];
      margins?: readonly [number, number, number, number];
      units?: string;
      offset?: readonly [number, number];
      rotation?: number;
      scale?: number | readonly [number, number];
      name?: string;
      device?: string;
    } = {},
  ): void {
    const size = opts.size ?? [297, 210];
    const margins = opts.margins ?? [0, 0, 0, 0];
    let units = opts.units ?? "mm";
    const offset = opts.offset ?? [0, 0];
    const rotation = opts.rotation ?? 0;
    const scale = opts.scale ?? 16;
    const name = opts.name ?? "ezdxf";
    const device = opts.device ?? "DWG to PDF.pc3";

    if (![0, 1, 2, 3].includes(rotation)) {
      throw new const_.DXFValueError("valid rotation values: 0-3");
    }

    let standardScale: number;
    let scaleNum: number;
    let scaleDenom: number;
    if (Array.isArray(scale)) {
      standardScale = 16;
      [scaleNum, scaleDenom] = scale as readonly [number, number];
    } else if (typeof scale === "number") {
      standardScale = scale;
      [scaleNum, scaleDenom] = const_.STD_SCALES[standardScale] ?? [1.0, 1.0];
    } else {
      throw new const_.DXFTypeError(
        "Scale has to be an int or a tuple(numerator, denominator)",
      );
    }
    if (scaleNum === 0) {
      throw new const_.DXFValueError("Scale numerator can't be 0.");
    }
    if (scaleDenom === 0) {
      throw new const_.DXFValueError("Scale denominator can't be 0.");
    }
    const [paperWidth, paperHeight] = size;
    const [marginTop, marginRight, marginBottom, marginLeft] = margins;
    units = units.toLowerCase();
    let plotPaperUnits: number;
    let unitFactor: number;
    let unitsName: string;
    if (units.startsWith("inch")) {
      unitsName = "Inches";
      plotPaperUnits = 0;
      unitFactor = 25.4; // inch to mm
    } else if (units === "mm") {
      unitsName = "MM";
      plotPaperUnits = 1;
      unitFactor = 1.0;
    } else {
      throw new const_.DXFValueError('Supported units: "mm" and "inch"');
    }

    // Setup PLOTSETTINGS - all paper sizes in mm
    const dxf = this.dxfLayout.dxf;
    if (!dxf.hasattr("plot_layout_flags")) {
      dxf.plot_layout_flags = dxf.getDefault("plot_layout_flags");
    }
    this.useStandardScale(false); // works best, don't know why
    dxf.page_setup_name = "";
    dxf.plot_configuration_file = device;
    dxf.paper_size = `${name}_(${paperWidth.toFixed(2)}_x_${paperHeight.toFixed(
      2,
    )}_${unitsName})`;
    dxf.left_margin = marginLeft * unitFactor;
    dxf.bottom_margin = marginBottom * unitFactor;
    dxf.right_margin = marginRight * unitFactor;
    dxf.top_margin = marginTop * unitFactor;
    dxf.paper_width = paperWidth * unitFactor;
    dxf.paper_height = paperHeight * unitFactor;
    dxf.scale_numerator = scaleNum;
    dxf.scale_denominator = scaleDenom;
    dxf.plot_paper_units = plotPaperUnits;
    dxf.plot_rotation = rotation;

    const [xOffset, yOffset] = offset;
    dxf.plot_origin_x_offset = xOffset * unitFactor; // conversion to mm
    dxf.plot_origin_y_offset = yOffset * unitFactor; // conversion to mm
    dxf.standard_scale_type = standardScale;
    dxf.unit_factor = 1.0 / unitFactor; // 1/1 for mm; 1/25.4 ... for inch

    // Setup Layout
    this.resetPaperLimits();
    this.resetExtents();
    this.resetViewports();
  }

  /**
   * Set paper limits to default values, all values in paperspace units but
   * without plot scale (?).
   */
  resetPaperLimits(): void {
    const dxf = this.dxfLayout.dxf;
    let unitFactor: number;
    if (dxf.plot_paper_units === 0) {
      unitFactor = 25.4; // inch
    } else {
      unitFactor = 1.0; // mm
    }

    // all paper sizes are stored in mm
    const paperWidth = (dxf.paper_width as number) / unitFactor;
    const paperHeight = (dxf.paper_height as number) / unitFactor;
    const leftMargin = (dxf.left_margin as number) / unitFactor;
    const bottomMargin = (dxf.bottom_margin as number) / unitFactor;
    const xOffset = (dxf.plot_origin_x_offset as number) / unitFactor;
    const yOffset = (dxf.plot_origin_y_offset as number) / unitFactor;
    // plot origin is the lower left corner of the printable paper area
    // limits are the paper borders relative to the plot origin
    const shiftX = leftMargin + xOffset;
    const shiftY = bottomMargin + yOffset;
    dxf.limmin = [-shiftX, -shiftY]; // paper space units
    dxf.limmax = [paperWidth - shiftX, paperHeight - shiftY];
  }

  /**
   * Returns paper limits in plot paper units, relative to the plot origin.
   */
  getPaperLimits(): [Vec2, Vec2] {
    return [new Vec2(this.dxf.limmin as UVec), new Vec2(this.dxf.limmax as UVec)];
  }

  pageSetupR12(
    opts: {
      size?: readonly [number, number];
      margins?: readonly [number, number, number, number];
      units?: string;
      offset?: readonly [number, number];
      rotation?: number;
      scale?: number | readonly [number, number];
    } = {},
  ): void {
    const size = opts.size ?? [297, 210];
    const margins = opts.margins ?? [0, 0, 0, 0];
    let units = opts.units ?? "mm";
    const rotation = opts.rotation ?? 0;
    const scale = opts.scale ?? 16;

    // remove existing viewports
    for (const viewport of this.viewports()) {
      this.deleteEntity(viewport as unknown as DXFGraphic);
    }

    if (![0, 1, 2, 3].includes(rotation)) {
      throw new const_.DXFValueError("Valid rotation values: 0-3");
    }

    let scaleNum: number;
    let scaleDenom: number;
    if (typeof scale === "number") {
      [scaleNum, scaleDenom] = const_.STD_SCALES[scale] ?? [1, 1];
    } else {
      [scaleNum, scaleDenom] = scale as readonly [number, number];
    }

    if (scaleNum === 0) {
      throw new const_.DXFValueError("Scale numerator can't be 0.");
    }
    if (scaleDenom === 0) {
      throw new const_.DXFValueError("Scale denominator can't be 0.");
    }

    const scaleFactor = scaleDenom / scaleNum;

    // TODO: don't know how to set inch or mm mode in R12
    units = units.toLowerCase();
    if (units.startsWith("inch")) {
      // Inches
    } else if (units === "mm") {
      // MM
    } else {
      throw new const_.DXFValueError('Supported units: "mm" and "inch"');
    }

    // all viewport parameters are scaled paper space units
    const paperUnits = (value: number): number => value * scaleFactor;

    const marginTop = paperUnits(margins[0]);
    const marginRight = paperUnits(margins[1]);
    const marginBottom = paperUnits(margins[2]);
    const marginLeft = paperUnits(margins[3]);
    const paperWidth = paperUnits(size[0]);
    const paperHeight = paperUnits(size[1]);
    this.doc.header.set("$PLIMMIN", [0, 0]);
    this.doc.header.set("$PLIMMAX", [paperWidth, paperHeight]);
    this.doc.header.set("$PEXTMIN", [0, 0, 0]);
    this.doc.header.set("$PEXTMAX", [paperWidth, paperHeight, 0]);

    // printing area
    const printableWidth = paperWidth - marginLeft - marginRight;
    const printableHeight = paperHeight - marginBottom - marginTop;

    // AutoCAD viewport (window) size
    const vpWidth = paperWidth * 1.1;
    const vpHeight = paperHeight * 1.1;

    // center of printing area
    const center: [number, number] = [printableWidth / 2, printableHeight / 2];

    // create 'main' viewport
    const mainViewport = this.addViewport(
      center, // no influence to 'main' viewport?
      [vpWidth, vpHeight], // I don't get it, just use paper size!
      center, // same as center
      vpHeight, // view height in paper space units
      1, // main viewport
    );
    mainViewport.dxf.id = 1; // set as main viewport
    mainViewport.dxf.render_mode = 1000; // AutoDesk default (view mode?)
  }

  /** Returns paper limits in plot paper units (DXF R12). */
  getPaperLimitsR12(): [Vec2, Vec2] {
    const limmin = this.doc.header.get("$PLIMMIN", [0, 0]) as UVec;
    const limmax = this.doc.header.get("$PLIMMAX", [0, 0]) as UVec;
    return [new Vec2(limmin), new Vec2(limmax)];
  }
}

/** Find and link the lost BLOCK_RECORD for the given LAYOUT entity. */
function findLayoutBlockRecord(layout: DXFLayout): BlockRecord | null {
  const linkLayout = (blockRecord: BlockRecord): void => {
    logger.info(
      `fixing broken links for '${layout.dxf.name}' between ${String(
        layout,
      )} and ${String(blockRecord)}`,
    );
    layout.dxf.block_record_handle = blockRecord.dxf.handle;
    blockRecord.dxf.layout = layout.dxf.handle;
  };

  const doc = layout.doc as unknown as DrawingLike | null;
  if (doc == null) {
    throw new Error("assert doc is not None");
  }

  if (layout.dxf.name === "Model") {
    // modelspace layout
    const key = makeTableKey("*Model_Space");
    for (const blockRecord of doc.tables.block_records) {
      if (makeTableKey(blockRecord.dxf.name as string) === key) {
        linkLayout(blockRecord);
        return blockRecord;
      }
    }
    return null;
  }

  // paperspace layout
  const searchKey = makeTableKey("*Paper_Space");
  const paperSpaceRecords: BlockRecord[] = [];
  for (const blockRecord of doc.tables.block_records) {
    if (makeTableKey(blockRecord.dxf.name as string).startsWith(searchKey)) {
      paperSpaceRecords.push(blockRecord);
    }
  }

  const search = (target: DXFLayout | null): BlockRecord | null => {
    for (const blockRecord of paperSpaceRecords) {
      const layoutHandle = (blockRecord.dxf.get("layout", "0") as string) ?? "0";
      if (
        ((doc.entitydb as EntityDB).get(layoutHandle) as unknown) ===
        (target as unknown)
      ) {
        linkLayout(blockRecord);
        return blockRecord;
      }
    }
    return null;
  };

  // first search all records for the lost record
  let blockRecord = search(layout);
  if (blockRecord == null) {
    // link layout to the next orphaned record
    blockRecord = search(null);
  }
  return blockRecord;
}
