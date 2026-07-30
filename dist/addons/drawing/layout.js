// Port of upstream/src/ezdxf/addons/drawing/layout.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { Vec2, BoundingBox2d, Matrix44 } from "../../math/index.js";
import { pyRound } from "../../python.js";
/** Page units as enum. */
export var Units;
(function (Units) {
    Units[Units["inch"] = 1] = "inch";
    Units[Units["px"] = 2] = "px";
    Units[Units["pt"] = 3] = "pt";
    Units[Units["mm"] = 4] = "mm";
    Units[Units["cm"] = 5] = "cm";
})(Units || (Units = {}));
/** All page sizes in landscape orientation: [width, height, units]. */
export const PAGE_SIZES = {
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
const UNITS_TO_MM = {
    [Units.mm]: 1.0,
    [Units.cm]: 10.0,
    [Units.inch]: 25.4,
    [Units.px]: 25.4 / 96.0,
    [Units.pt]: 25.4 / 72.0,
};
/** Page alignment of content as enum. */
export var PageAlignment;
(function (PageAlignment) {
    PageAlignment[PageAlignment["TOP_LEFT"] = 1] = "TOP_LEFT";
    PageAlignment[PageAlignment["TOP_CENTER"] = 2] = "TOP_CENTER";
    PageAlignment[PageAlignment["TOP_RIGHT"] = 3] = "TOP_RIGHT";
    PageAlignment[PageAlignment["MIDDLE_LEFT"] = 4] = "MIDDLE_LEFT";
    PageAlignment[PageAlignment["MIDDLE_CENTER"] = 5] = "MIDDLE_CENTER";
    PageAlignment[PageAlignment["MIDDLE_RIGHT"] = 6] = "MIDDLE_RIGHT";
    PageAlignment[PageAlignment["BOTTOM_LEFT"] = 7] = "BOTTOM_LEFT";
    PageAlignment[PageAlignment["BOTTOM_CENTER"] = 8] = "BOTTOM_CENTER";
    PageAlignment[PageAlignment["BOTTOM_RIGHT"] = 9] = "BOTTOM_RIGHT";
})(PageAlignment || (PageAlignment = {}));
/** Page margins definition. */
export class Margins {
    top;
    right;
    bottom;
    left;
    constructor(top, right, bottom, left) {
        this.top = top;
        this.right = right;
        this.bottom = bottom;
        this.left = left;
    }
    /** Returns page margins with four equal margins. */
    static all(margin) {
        return new Margins(margin, margin, margin, margin);
    }
    /** Returns page margins with equal top-bottom and left-right margins. */
    static all2(topBottom, leftRight) {
        return new Margins(topBottom, leftRight, topBottom, leftRight);
    }
    scale(factor) {
        return new Margins(this.top * factor, this.right * factor, this.bottom * factor, this.left * factor);
    }
}
/** Page definition. */
export class Page {
    width;
    height;
    units;
    margins;
    maxWidth;
    maxHeight;
    constructor(width, height, units = Units.mm, margins = Margins.all(0), maxWidth = 0.0, maxHeight = 0.0) {
        this.width = width;
        this.height = height;
        this.units = units;
        this.margins = margins;
        this.maxWidth = maxWidth;
        this.maxHeight = maxHeight;
    }
    get toMmFactor() {
        return UNITS_TO_MM[this.units];
    }
    /** Returns the page width in mm. */
    get widthInMm() {
        return pyRound(this.width * this.toMmFactor, 1);
    }
    /** Returns max page width in mm. */
    get maxWidthInMm() {
        return pyRound(this.maxWidth * this.toMmFactor, 1);
    }
    /** Returns the page height in mm. */
    get heightInMm() {
        return pyRound(this.height * this.toMmFactor, 1);
    }
    /** Returns max page height in mm. */
    get maxHeightInMm() {
        return pyRound(this.maxHeight * this.toMmFactor, 1);
    }
    /** Returns the page margins in mm. */
    get marginsInMm() {
        return this.margins.scale(this.toMmFactor);
    }
    /** Returns `true` if the page has landscape orientation. */
    get isLandscape() {
        return this.width > this.height;
    }
    /** Returns `true` if the page has portrait orientation. (square is portrait) */
    get isPortrait() {
        return this.width <= this.height;
    }
    /** Converts the page to landscape orientation. */
    toLandscape() {
        if (this.isPortrait) {
            [this.width, this.height] = [this.height, this.width];
        }
    }
    /** Converts the page to portrait orientation. */
    toPortrait() {
        if (this.isLandscape) {
            [this.width, this.height] = [this.height, this.width];
        }
    }
    /**
     * Returns the bottom-left and top-right corner of the page margins in mm.
     * The origin (0, 0) is the top-left corner if `topOrigin`, else bottom-left.
     */
    getMarginRect(topOrigin = true) {
        const margins = this.marginsInMm;
        const rightMargin = this.widthInMm - margins.right;
        const pageHeight = this.heightInMm;
        let bottomLeft, topRight;
        if (topOrigin) {
            bottomLeft = new Vec2(margins.left, margins.top);
            topRight = new Vec2(rightMargin, pageHeight - margins.bottom);
        }
        else {
            bottomLeft = new Vec2(margins.left, margins.bottom);
            topRight = new Vec2(rightMargin, pageHeight - margins.top);
        }
        return [bottomLeft, topRight];
    }
    /** Returns the Page based on the DXF attributes stored in the LAYOUT entity. */
    static fromDxfLayout(layout) {
        const d = layout.dxf;
        const width = pyRound(d.paper_width, 1);
        const height = pyRound(d.paper_height, 1);
        const top = pyRound(d.top_margin, 1);
        const right = pyRound(d.right_margin, 1);
        const bottom = pyRound(d.bottom_margin, 1);
        const left = pyRound(d.left_margin, 1);
        const rotation = d.plot_rotation;
        if (rotation === 1) {
            // 90 degrees
            return new Page(height, width, Units.mm, new Margins(right, bottom, left, top));
        }
        else if (rotation === 2) {
            // 180 degrees
            return new Page(width, height, Units.mm, new Margins(bottom, left, top, right));
        }
        else if (rotation === 3) {
            // 270 degrees
            return new Page(height, width, Units.mm, new Margins(left, top, right, bottom));
        }
        // 0 degrees
        return new Page(width, height, Units.mm, new Margins(top, right, bottom, left));
    }
}
/** The Layout settings. */
export class Settings {
    contentRotation;
    fitPage;
    scale;
    pageAlignment;
    cropAtMargins;
    maxStrokeWidth;
    minStrokeWidth;
    fixedStrokeWidth;
    outputCoordinateSpace;
    outputLayers;
    constructor(fields = {}) {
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
            throw new Error(`invalid content rotation ${this.contentRotation}, expected: 0, 90, 180, 270`);
        }
    }
    /** Returns a shallow copy. */
    copy() {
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
    pageOutputScaleFactor(page) {
        const denom = Math.max(page.widthInMm, page.heightInMm);
        if (denom === 0) {
            return 1.0;
        }
        return this.outputCoordinateSpace / denom;
    }
}
export class Layout {
    flipY;
    renderBox;
    constructor(renderBox, flipY = false) {
        this.flipY = flipY ? -1.0 : 1.0;
        this.renderBox = renderBox;
    }
    getRotation(settings) {
        if (![0, 90, 180, 270].includes(settings.contentRotation)) {
            throw new Error("content rotation must be 0, 90, 180 or 270 degrees");
        }
        let rotation = settings.contentRotation;
        if (this.flipY === -1.0) {
            if (rotation === 90) {
                rotation = 270;
            }
            else if (rotation === 270) {
                rotation = 90;
            }
        }
        return rotation;
    }
    getContentSize(rotation) {
        let contentSize = this.renderBox.size;
        if (rotation === 90 || rotation === 270) {
            contentSize = new Vec2(contentSize.y, contentSize.x);
        }
        return contentSize;
    }
    getFinalPage(page, settings) {
        const rotation = this.getRotation(settings);
        const contentSize = this.getContentSize(rotation);
        return finalPageSize(contentSize, page, settings);
    }
    getPlacementMatrix(page, settings = new Settings(), topOrigin = true) {
        const rotation = this.getRotation(settings);
        const contentSize = this.getContentSize(rotation);
        let contentSizeMm = contentSize.mul(settings.scale);
        if (settings.fitPage) {
            contentSizeMm = contentSizeMm.mul(fitToPage(contentSizeMm, page));
        }
        let scaleDxfToMm;
        if (contentSize.x === 0) {
            scaleDxfToMm = 1.0;
        }
        else {
            scaleDxfToMm = contentSizeMm.x / contentSize.x;
        }
        const scaleMmToOutputSpace = settings.pageOutputScaleFactor(page);
        const scale = scaleDxfToMm * scaleMmToOutputSpace;
        return placementMatrix(this.renderBox, scale, scale * this.flipY, rotation, page, settings.outputCoordinateSpace, settings.pageAlignment, topOrigin);
    }
}
export function finalPageSize(contentSize, page, settings) {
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
    [width, height] = limitPageSize(width, height, page.maxWidthInMm, page.maxHeightInMm);
    return new Page(pyRound(width, 1), pyRound(height, 1), Units.mm, margins);
}
export function limitPageSize(width, height, maxWidth, maxHeight) {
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
export function fitToPage(contentSizeMm, page) {
    const margins = page.marginsInMm;
    if (contentSizeMm.x === 0 || contentSizeMm.y === 0) {
        return 1.0;
    }
    const sx = (page.widthInMm - margins.left - margins.right) / contentSizeMm.x;
    const sy = (page.heightInMm - margins.top - margins.bottom) / contentSizeMm.y;
    return Math.min(sx, sy);
}
/** Returns a matrix to place the bbox in the first quadrant (+x, +y). */
export function placementMatrix(bbox, sx, sy, rotation, page, outputCoordinateSpace, pageAlignment = PageAlignment.MIDDLE_CENTER, topOrigin = true) {
    const denom = Math.max(page.widthInMm, page.heightInMm);
    const scaleMmToVb = denom === 0 ? 1.0 : outputCoordinateSpace / denom;
    const margins = page.marginsInMm;
    if (Math.abs(sx) < 1e-9)
        sx = 1.0;
    if (Math.abs(sy) < 1e-9)
        sy = 1.0;
    let m = Matrix44.scale(sx, sy, 1.0);
    if (rotation) {
        m = m.mul(Matrix44.zRotate((rotation * Math.PI) / 180));
    }
    const corners = [...m.transformVertices(bbox.rectVertices())];
    const canvas = new BoundingBox2d(corners);
    const tx = canvas.extmin.x;
    const ty = canvas.extmin.y;
    const viewBoxContentX = (page.widthInMm - margins.left - margins.right) * scaleMmToVb;
    const viewBoxContentY = (page.heightInMm - margins.top - margins.bottom) * scaleMmToVb;
    const dx = viewBoxContentX - canvas.size.x;
    const dy = viewBoxContentY - canvas.size.y;
    let offsetX = margins.left * scaleMmToVb;
    let offsetY = topOrigin
        ? margins.top * scaleMmToVb
        : margins.bottom * scaleMmToVb;
    if (isCenterAligned(pageAlignment)) {
        offsetX += dx / 2;
    }
    else if (isRightAligned(pageAlignment)) {
        offsetX += dx;
    }
    if (isMiddleAligned(pageAlignment)) {
        offsetY += dy / 2;
    }
    else if (isBottomAligned(pageAlignment)) {
        if (topOrigin) {
            offsetY += dy;
        }
    }
    else {
        // top aligned
        if (!topOrigin) {
            offsetY += dy;
        }
    }
    return m.mul(Matrix44.translate(-tx + offsetX, -ty + offsetY, 0));
}
export function isLeftAligned(align) {
    return [
        PageAlignment.TOP_LEFT,
        PageAlignment.MIDDLE_LEFT,
        PageAlignment.BOTTOM_LEFT,
    ].includes(align);
}
export function isCenterAligned(align) {
    return [
        PageAlignment.TOP_CENTER,
        PageAlignment.MIDDLE_CENTER,
        PageAlignment.BOTTOM_CENTER,
    ].includes(align);
}
export function isRightAligned(align) {
    return [
        PageAlignment.TOP_RIGHT,
        PageAlignment.MIDDLE_RIGHT,
        PageAlignment.BOTTOM_RIGHT,
    ].includes(align);
}
export function isTopAligned(align) {
    return [
        PageAlignment.TOP_LEFT,
        PageAlignment.TOP_CENTER,
        PageAlignment.TOP_RIGHT,
    ].includes(align);
}
export function isMiddleAligned(align) {
    return [
        PageAlignment.MIDDLE_LEFT,
        PageAlignment.MIDDLE_CENTER,
        PageAlignment.MIDDLE_RIGHT,
    ].includes(align);
}
export function isBottomAligned(align) {
    return [
        PageAlignment.BOTTOM_LEFT,
        PageAlignment.BOTTOM_CENTER,
        PageAlignment.BOTTOM_RIGHT,
    ].includes(align);
}
