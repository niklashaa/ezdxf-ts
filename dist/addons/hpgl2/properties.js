//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/properties.py
import { RGB } from "../../colors.js";
export { RGB };
/** Fill type enumeration. */
export var FillType;
(function (FillType) {
    FillType[FillType["NONE"] = 0] = "NONE";
    FillType[FillType["SOLID"] = 1] = "SOLID";
    FillType[FillType["HATCHING"] = 2] = "HATCHING";
    FillType[FillType["CROSS_HATCHING"] = 3] = "CROSS_HATCHING";
    FillType[FillType["SHADING"] = 4] = "SHADING";
})(FillType || (FillType = {}));
/** Fill method enumeration. */
export var FillMethod;
(function (FillMethod) {
    FillMethod[FillMethod["EVEN_ODD"] = 0] = "EVEN_ODD";
    FillMethod[FillMethod["NON_ZERO_WINDING"] = 1] = "NON_ZERO_WINDING";
})(FillMethod || (FillMethod = {}));
export const RGB_NONE = new RGB(-1, -1, -1);
export const RGB_BLACK = new RGB(0, 0, 0);
export const RGB_WHITE = new RGB(255, 255, 255);
export const LIGHT_GREY = new RGB(200, 200, 200);
/** Represents a pen table entry. */
export class Pen {
    index;
    width;
    color;
    constructor(index, width, // in mm
    color) {
        this.index = index;
        this.width = width;
        this.color = color;
    }
}
/** Consolidated display properties. */
export class Properties {
    static DEFAULT_PEN = new Pen(1, 0.35, RGB_NONE);
    // hashed content
    penIndex = 1;
    penColor = RGB_NONE;
    penWidth = 0.35; // in mm
    fillType = FillType.SOLID;
    fillMethod = FillMethod.EVEN_ODD;
    fillHatchLineAngle = 0.0; // in degrees
    fillHatchLineSpacing = 40.0; // in plotter units
    fillShadingDensity = 100.0;
    // not hashed content
    maxPenCount = 2;
    penTable = new Map();
    constructor() {
        this.reset();
    }
    /**
     * PORT: upstream returns a Python `int` from `hash((...))`; here a string key
     * is used to deduplicate `Properties` in the `Recorder`/`Player` maps. Only
     * the identity/equality of the key matters, not its numeric type.
     */
    hash() {
        const c = this.penColor;
        return [
            this.penIndex,
            `${c.r},${c.g},${c.b}`,
            this.penWidth,
            this.fillType,
            this.fillMethod,
            this.fillHatchLineAngle,
            this.fillHatchLineSpacing,
            this.fillShadingDensity,
        ].join("|");
    }
    /** the pen table is shared across all copies of Properties */
    copy() {
        const p = Object.create(Properties.prototype);
        p.penIndex = this.penIndex;
        p.penColor = this.penColor;
        p.penWidth = this.penWidth;
        p.fillType = this.fillType;
        p.fillMethod = this.fillMethod;
        p.fillHatchLineAngle = this.fillHatchLineAngle;
        p.fillHatchLineSpacing = this.fillHatchLineSpacing;
        p.fillShadingDensity = this.fillShadingDensity;
        p.maxPenCount = this.maxPenCount;
        p.penTable = this.penTable; // shared (shallow copy)
        return p;
    }
    setupDefaultPenTable() {
        if (this.penTable.size) {
            return;
        }
        const pens = this.penTable;
        const width = Properties.DEFAULT_PEN.width;
        pens.set(0, new Pen(0, width, new RGB(255, 255, 255))); // white
        pens.set(1, new Pen(1, width, new RGB(0, 0, 0))); // black
        pens.set(2, new Pen(2, width, new RGB(255, 0, 0))); // red
        pens.set(3, new Pen(3, width, new RGB(0, 255, 0))); // green
        pens.set(4, new Pen(4, width, new RGB(255, 255, 0))); // yellow
        pens.set(5, new Pen(5, width, new RGB(0, 0, 255))); // blue
        pens.set(6, new Pen(6, width, new RGB(255, 0, 255))); // magenta
        pens.set(7, new Pen(6, width, new RGB(0, 255, 255))); // cyan
    }
    reset() {
        this.maxPenCount = 2;
        this.penIndex = Properties.DEFAULT_PEN.index;
        this.penColor = Properties.DEFAULT_PEN.color;
        this.penWidth = Properties.DEFAULT_PEN.width;
        this.penTable = new Map();
        this.fillType = FillType.SOLID;
        this.fillMethod = FillMethod.EVEN_ODD;
        this.fillHatchLineAngle = 0.0;
        this.fillHatchLineSpacing = 40.0;
        this.fillShadingDensity = 1.0;
        this.setupDefaultPenTable();
    }
    getPen(index) {
        return this.penTable.get(index) ?? Properties.DEFAULT_PEN;
    }
    setMaxPenCount(count) {
        this.maxPenCount = count;
    }
    setCurrentPen(index) {
        this.penIndex = index;
        const pen = this.getPen(index);
        this.penWidth = pen.width;
        this.penColor = pen.color;
    }
    setPenWidth(index, width) {
        if (index === -1) {
            this.penWidth = width;
        }
        else {
            let pen = this.penTable.get(index);
            if (pen === undefined) {
                pen = new Pen(index, width, Properties.DEFAULT_PEN.color);
                this.penTable.set(index, pen);
            }
            pen.width = width;
        }
    }
    setPenColor(index, rgb) {
        if (index === -1) {
            this.penColor = rgb;
        }
        else {
            let pen = this.penTable.get(index);
            if (pen === undefined) {
                pen = new Pen(index, Properties.DEFAULT_PEN.width, rgb);
                this.penTable.set(index, pen);
            }
            pen.color = rgb;
        }
    }
    setFillType(fillType, spacing, angle) {
        if (fillType === 3) {
            this.fillType = FillType.HATCHING;
            this.fillHatchLineSpacing = spacing;
            this.fillHatchLineAngle = angle;
        }
        else if (fillType === 4) {
            this.fillType = FillType.CROSS_HATCHING;
            this.fillHatchLineSpacing = spacing;
            this.fillHatchLineAngle = angle;
        }
        else if (fillType === 10) {
            this.fillType = FillType.SHADING;
            this.fillShadingDensity = spacing;
        }
        else {
            this.fillType = FillType.SOLID;
        }
    }
    setFillMethod(fillMethod) {
        this.fillMethod = fillMethod;
    }
    /** Returns the final RGB pen color. */
    resolvePenColor() {
        let rgb = this.penColor;
        if (rgb === RGB_NONE) {
            const pen = this.penTable.get(this.penIndex) ?? Properties.DEFAULT_PEN;
            rgb = pen.color;
        }
        if (rgb === RGB_NONE) {
            return RGB_BLACK;
        }
        return rgb;
    }
    /** Returns the final RGB fill color. */
    resolveFillColor() {
        const ft = this.fillType;
        if (ft === FillType.SOLID) {
            return this.resolvePenColor();
        }
        else if (ft === FillType.SHADING) {
            const grey = Math.min(Math.trunc(2.55 * (100.0 - this.fillShadingDensity)), 255);
            return new RGB(grey, grey, grey);
        }
        else if (ft === FillType.HATCHING || ft === FillType.CROSS_HATCHING) {
            return LIGHT_GREY;
        }
        return RGB_WHITE;
    }
}
