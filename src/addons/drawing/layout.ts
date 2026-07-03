// Port of upstream/src/ezdxf/addons/drawing/layout.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { Vec2, BoundingBox2d, Matrix44 } from "../../math/index.js";
import { pyRound } from "../../python.js";
import type { Layout as DXFLayout } from "../../layouts/layout.js";

/** Page units as enum. */
export enum Units {
  inch = 1,
  px = 2, // no equivalent DXF unit; 1/96 inch
  pt = 3, // no equivalent DXF unit; 1/72 inch
  mm = 4,
  cm = 5,
}

/** All page sizes in landscape orientation: [width, height, units]. */
export const PAGE_SIZES: Record<string, [number, number, Units]> = {
  "ISO A0": [1189, 841, Units.mm],
  "ISO A1": [841, 594, Units.mm],
  "ISO A2": [594, 420, Units.mm],
  "ISO A3": [420, 297, Units.mm],
  "ISO A4": [297, 210, Units.mm],
  "ANSI A": [11, 8.5, Units.inch],
  "ANSI B": [17, 11, Units.inch],
  "ANSI C": [22, 17, Units.inch],
  "ANSI D": [34, 22, Units.inch],
  "ANSI E": [44, 34, Units.inch],
  "ARCH C": [24, 18, Units.inch],
  "ARCH D": [36, 24, Units.inch],
  "ARCH E": [48, 36, Units.inch],
  "ARCH E1": [42, 30, Units.inch],
  Letter: [11, 8.5, Units.inch],
  Legal: [14, 8.5, Units.inch],
};

const UNITS_TO_MM: Record<number, number> = {
  [Units.mm]: 1.0,
  [Units.cm]: 10.0,
  [Units.inch]: 25.4,
  [Units.px]: 25.4 / 96.0,
  [Units.pt]: 25.4 / 72.0,
};

/** Page alignment of content as enum. */
export enum PageAlignment {
  TOP_LEFT = 1,
  TOP_CENTER = 2,
  TOP_RIGHT = 3,
  MIDDLE_LEFT = 4,
  MIDDLE_CENTER = 5,
  MIDDLE_RIGHT = 6,
  BOTTOM_LEFT = 7,
  BOTTOM_CENTER = 8,
  BOTTOM_RIGHT = 9,
}

/** Page margins definition. */
export class Margins {
  constructor(
    readonly top: number,
    readonly right: number,
    readonly bottom: number,
    readonly left: number,
  ) {}

  /** Returns page margins with four equal margins. */
  static all(margin: number): Margins {
    return new Margins(margin, margin, margin, margin);
  }

  /** Returns page margins with equal top-bottom and left-right margins. */
  static all2(topBottom: number, leftRight: number): Margins {
    return new Margins(topBottom, leftRight, topBottom, leftRight);
  }

  scale(factor: number): Margins {
    return new Margins(
      this.top * factor,
      this.right * factor,
      this.bottom * factor,
      this.left * factor,
    );
  }
}

/** Page definition. */
export class Page {
  width: number;
  height: number;
  units: Units;
  margins: Margins;
  maxWidth: number;
  maxHeight: number;

  constructor(
    width: number,
    height: number,
    units: Units = Units.mm,
    margins: Margins = Margins.all(0),
    maxWidth = 0.0,
    maxHeight = 0.0,
  ) {
    this.width = width;
    this.height = height;
    this.units = units;
    this.margins = margins;
    this.maxWidth = maxWidth;
    this.maxHeight = maxHeight;
  }

  get toMmFactor(): number {
    return UNITS_TO_MM[this.units]!;
  }

  /** Returns the page width in mm. */
  get widthInMm(): number {
    return pyRound(this.width * this.toMmFactor, 1);
  }

  /** Returns max page width in mm. */
  get maxWidthInMm(): number {
    return pyRound(this.maxWidth * this.toMmFactor, 1);
  }

  /** Returns the page height in mm. */
  get heightInMm(): number {
    return pyRound(this.height * this.toMmFactor, 1);
  }

  /** Returns max page height in mm. */
  get maxHeightInMm(): number {
    return pyRound(this.maxHeight * this.toMmFactor, 1);
  }

  /** Returns the page margins in mm. */
  get marginsInMm(): Margins {
    return this.margins.scale(this.toMmFactor);
  }

  /** Returns `true` if the page has landscape orientation. */
  get isLandscape(): boolean {
    return this.width > this.height;
  }

  /** Returns `true` if the page has portrait orientation. (square is portrait) */
  get isPortrait(): boolean {
    return this.width <= this.height;
  }

  /** Converts the page to landscape orientation. */
  toLandscape(): void {
    if (this.isPortrait) {
      [this.width, this.height] = [this.height, this.width];
    }
  }

  /** Converts the page to portrait orientation. */
  toPortrait(): void {
    if (this.isLandscape) {
      [this.width, this.height] = [this.height, this.width];
    }
  }

  /**
   * Returns the bottom-left and top-right corner of the page margins in mm.
   * The origin (0, 0) is the top-left corner if `topOrigin`, else bottom-left.
   */
  getMarginRect(topOrigin = true): [Vec2, Vec2] {
    const margins = this.marginsInMm;
    const rightMargin = this.widthInMm - margins.right;
    const pageHeight = this.heightInMm;
    let bottomLeft: Vec2, topRight: Vec2;
    if (topOrigin) {
      bottomLeft = new Vec2(margins.left, margins.top);
      topRight = new Vec2(rightMargin, pageHeight - margins.bottom);
    } else {
      bottomLeft = new Vec2(margins.left, margins.bottom);
      topRight = new Vec2(rightMargin, pageHeight - margins.top);
    }
    return [bottomLeft, topRight];
  }

  /** Returns the Page based on the DXF attributes stored in the LAYOUT entity. */
  static fromDxfLayout(layout: DXFLayout): Page {
    const d = layout.dxf;
    const width = pyRound(d.paper_width as number, 1);
    const height = pyRound(d.paper_height as number, 1);
    const top = pyRound(d.top_margin as number, 1);
    const right = pyRound(d.right_margin as number, 1);
    const bottom = pyRound(d.bottom_margin as number, 1);
    const left = pyRound(d.left_margin as number, 1);

    const rotation = d.plot_rotation as number;
    if (rotation === 1) {
      // 90 degrees
      return new Page(
        height,
        width,
        Units.mm,
        new Margins(right, bottom, left, top),
      );
    } else if (rotation === 2) {
      // 180 degrees
      return new Page(
        width,
        height,
        Units.mm,
        new Margins(bottom, left, top, right),
      );
    } else if (rotation === 3) {
      // 270 degrees
      return new Page(
        height,
        width,
        Units.mm,
        new Margins(left, top, right, bottom),
      );
    }
    // 0 degrees
    return new Page(
      width,
      height,
      Units.mm,
      new Margins(top, right, bottom, left),
    );
  }
}

/** The Layout settings. */
export class Settings {
  contentRotation: number;
  fitPage: boolean;
  scale: number;
  pageAlignment: PageAlignment;
  cropAtMargins: boolean;
  maxStrokeWidth: number;
  minStrokeWidth: number;
  fixedStrokeWidth: number;
  outputCoordinateSpace: number;
  outputLayers: boolean;

  constructor(
    fields: {
      contentRotation?: number;
      fitPage?: boolean;
      scale?: number;
      pageAlignment?: PageAlignment;
      cropAtMargins?: boolean;
      maxStrokeWidth?: number;
      minStrokeWidth?: number;
      fixedStrokeWidth?: number;
      outputCoordinateSpace?: number;
      outputLayers?: boolean;
    } = {},
  ) {
    this.contentRotation = fields.contentRotation ?? 0;
    this.fitPage = fields.fitPage ?? true;
    this.scale = fields.scale ?? 1.0;
    this.pageAlignment = fields.pageAlignment ?? PageAlignment.MIDDLE_CENTER;
    this.cropAtMargins = fields.cropAtMargins ?? false;
    this.maxStrokeWidth = fields.maxStrokeWidth ?? 0.001;
    this.minStrokeWidth = fields.minStrokeWidth ?? 0.05;
    this.fixedStrokeWidth = fields.fixedStrokeWidth ?? 0.15;
    this.outputCoordinateSpace = fields.outputCoordinateSpace ?? 1_000_000;
    this.outputLayers = fields.outputLayers ?? true;

    if (![0, 90, 180, 270].includes(this.contentRotation)) {
      throw new Error(
        `invalid content rotation ${this.contentRotation}, expected: 0, 90, 180, 270`,
      );
    }
  }

  /** Returns a shallow copy. */
  copy(): Settings {
    return new Settings({
      contentRotation: this.contentRotation,
      fitPage: this.fitPage,
      scale: this.scale,
      pageAlignment: this.pageAlignment,
      cropAtMargins: this.cropAtMargins,
      maxStrokeWidth: this.maxStrokeWidth,
      minStrokeWidth: this.minStrokeWidth,
      fixedStrokeWidth: this.fixedStrokeWidth,
      outputCoordinateSpace: this.outputCoordinateSpace,
      outputLayers: this.outputLayers,
    });
  }

  /** Returns the scaling factor to map page coordinates (mm) to output space. */
  pageOutputScaleFactor(page: Page): number {
    const denom = Math.max(page.widthInMm, page.heightInMm);
    if (denom === 0) {
      return 1.0;
    }
    return this.outputCoordinateSpace / denom;
  }
}

export class Layout {
  flipY: number;
  renderBox: BoundingBox2d;

  constructor(renderBox: BoundingBox2d, flipY = false) {
    this.flipY = flipY ? -1.0 : 1.0;
    this.renderBox = renderBox;
  }

  getRotation(settings: Settings): number {
    if (![0, 90, 180, 270].includes(settings.contentRotation)) {
      throw new Error("content rotation must be 0, 90, 180 or 270 degrees");
    }
    let rotation = settings.contentRotation;
    if (this.flipY === -1.0) {
      if (rotation === 90) {
        rotation = 270;
      } else if (rotation === 270) {
        rotation = 90;
      }
    }
    return rotation;
  }

  getContentSize(rotation: number): Vec2 {
    let contentSize = this.renderBox.size;
    if (rotation === 90 || rotation === 270) {
      contentSize = new Vec2(contentSize.y, contentSize.x);
    }
    return contentSize;
  }

  getFinalPage(page: Page, settings: Settings): Page {
    const rotation = this.getRotation(settings);
    const contentSize = this.getContentSize(rotation);
    return finalPageSize(contentSize, page, settings);
  }

  getPlacementMatrix(
    page: Page,
    settings: Settings = new Settings(),
    topOrigin = true,
  ): Matrix44 {
    const rotation = this.getRotation(settings);
    const contentSize = this.getContentSize(rotation);
    let contentSizeMm = contentSize.mul(settings.scale);
    if (settings.fitPage) {
      contentSizeMm = contentSizeMm.mul(fitToPage(contentSizeMm, page));
    }
    let scaleDxfToMm: number;
    if (contentSize.x === 0) {
      scaleDxfToMm = 1.0;
    } else {
      scaleDxfToMm = contentSizeMm.x / contentSize.x;
    }
    const scaleMmToOutputSpace = settings.pageOutputScaleFactor(page);
    const scale = scaleDxfToMm * scaleMmToOutputSpace;
    return placementMatrix(
      this.renderBox,
      scale,
      scale * this.flipY,
      rotation,
      page,
      settings.outputCoordinateSpace,
      settings.pageAlignment,
      topOrigin,
    );
  }
}

export function finalPageSize(
  contentSize: Vec2,
  page: Page,
  settings: Settings,
): Page {
  const scale = settings.scale;
  let width = page.widthInMm;
  let height = page.heightInMm;
  const margins = page.marginsInMm;
  if (width === 0.0) {
    width = scale * contentSize.x + margins.left + margins.right;
  }
  if (height === 0.0) {
    height = scale * contentSize.y + margins.top + margins.bottom;
  }
  [width, height] = limitPageSize(
    width,
    height,
    page.maxWidthInMm,
    page.maxHeightInMm,
  );
  return new Page(pyRound(width, 1), pyRound(height, 1), Units.mm, margins);
}

export function limitPageSize(
  width: number,
  height: number,
  maxWidth: number,
  maxHeight: number,
): [number, number] {
  if (height === 0) {
    return [width, height];
  }
  const ar = width / height;
  if (maxHeight) {
    height = Math.min(maxHeight, height);
    width = height * ar;
  }
  if (maxWidth && width > maxWidth) {
    width = Math.min(maxWidth, width);
    height = width / ar;
  }
  return [width, height];
}

export function fitToPage(contentSizeMm: Vec2, page: Page): number {
  const margins = page.marginsInMm;
  if (contentSizeMm.x === 0 || contentSizeMm.y === 0) {
    return 1.0;
  }
  const sx = (page.widthInMm - margins.left - margins.right) / contentSizeMm.x;
  const sy = (page.heightInMm - margins.top - margins.bottom) / contentSizeMm.y;
  return Math.min(sx, sy);
}

/** Returns a matrix to place the bbox in the first quadrant (+x, +y). */
export function placementMatrix(
  bbox: BoundingBox2d,
  sx: number,
  sy: number,
  rotation: number,
  page: Page,
  outputCoordinateSpace: number,
  pageAlignment: PageAlignment = PageAlignment.MIDDLE_CENTER,
  topOrigin = true,
): Matrix44 {
  const denom = Math.max(page.widthInMm, page.heightInMm);
  const scaleMmToVb = denom === 0 ? 1.0 : outputCoordinateSpace / denom;
  const margins = page.marginsInMm;

  if (Math.abs(sx) < 1e-9) sx = 1.0;
  if (Math.abs(sy) < 1e-9) sy = 1.0;
  let m = Matrix44.scale(sx, sy, 1.0);
  if (rotation) {
    m = m.mul(Matrix44.zRotate((rotation * Math.PI) / 180));
  }

  const corners = [...m.transformVertices(bbox.rectVertices())];
  const canvas = new BoundingBox2d(corners);

  const tx = canvas.extmin.x;
  const ty = canvas.extmin.y;

  const viewBoxContentX =
    (page.widthInMm - margins.left - margins.right) * scaleMmToVb;
  const viewBoxContentY =
    (page.heightInMm - margins.top - margins.bottom) * scaleMmToVb;
  const dx = viewBoxContentX - canvas.size.x;
  const dy = viewBoxContentY - canvas.size.y;
  let offsetX = margins.left * scaleMmToVb;
  let offsetY = topOrigin
    ? margins.top * scaleMmToVb
    : margins.bottom * scaleMmToVb;

  if (isCenterAligned(pageAlignment)) {
    offsetX += dx / 2;
  } else if (isRightAligned(pageAlignment)) {
    offsetX += dx;
  }
  if (isMiddleAligned(pageAlignment)) {
    offsetY += dy / 2;
  } else if (isBottomAligned(pageAlignment)) {
    if (topOrigin) {
      offsetY += dy;
    }
  } else {
    // top aligned
    if (!topOrigin) {
      offsetY += dy;
    }
  }
  return m.mul(Matrix44.translate(-tx + offsetX, -ty + offsetY, 0));
}

export function isLeftAligned(align: PageAlignment): boolean {
  return [
    PageAlignment.TOP_LEFT,
    PageAlignment.MIDDLE_LEFT,
    PageAlignment.BOTTOM_LEFT,
  ].includes(align);
}

export function isCenterAligned(align: PageAlignment): boolean {
  return [
    PageAlignment.TOP_CENTER,
    PageAlignment.MIDDLE_CENTER,
    PageAlignment.BOTTOM_CENTER,
  ].includes(align);
}

export function isRightAligned(align: PageAlignment): boolean {
  return [
    PageAlignment.TOP_RIGHT,
    PageAlignment.MIDDLE_RIGHT,
    PageAlignment.BOTTOM_RIGHT,
  ].includes(align);
}

export function isTopAligned(align: PageAlignment): boolean {
  return [
    PageAlignment.TOP_LEFT,
    PageAlignment.TOP_CENTER,
    PageAlignment.TOP_RIGHT,
  ].includes(align);
}

export function isMiddleAligned(align: PageAlignment): boolean {
  return [
    PageAlignment.MIDDLE_LEFT,
    PageAlignment.MIDDLE_CENTER,
    PageAlignment.MIDDLE_RIGHT,
  ].includes(align);
}

export function isBottomAligned(align: PageAlignment): boolean {
  return [
    PageAlignment.BOTTOM_LEFT,
    PageAlignment.BOTTOM_CENTER,
    PageAlignment.BOTTOM_RIGHT,
  ].includes(align);
}
