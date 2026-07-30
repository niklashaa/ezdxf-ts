import { RGB } from "../../colors.js";
export { RGB };
/** Fill type enumeration. */
export declare enum FillType {
    NONE = 0,
    SOLID = 1,
    HATCHING = 2,
    CROSS_HATCHING = 3,
    SHADING = 4
}
/** Fill method enumeration. */
export declare enum FillMethod {
    EVEN_ODD = 0,
    NON_ZERO_WINDING = 1
}
export declare const RGB_NONE: RGB;
export declare const RGB_BLACK: RGB;
export declare const RGB_WHITE: RGB;
export declare const LIGHT_GREY: RGB;
/** Represents a pen table entry. */
export declare class Pen {
    index: number;
    width: number;
    color: RGB;
    constructor(index: number, width: number, // in mm
    color: RGB);
}
/** Consolidated display properties. */
export declare class Properties {
    static readonly DEFAULT_PEN: Pen;
    penIndex: number;
    penColor: RGB;
    penWidth: number;
    fillType: FillType;
    fillMethod: FillMethod;
    fillHatchLineAngle: number;
    fillHatchLineSpacing: number;
    fillShadingDensity: number;
    maxPenCount: number;
    penTable: Map<number, Pen>;
    constructor();
    /**
     * PORT: upstream returns a Python `int` from `hash((...))`; here a string key
     * is used to deduplicate `Properties` in the `Recorder`/`Player` maps. Only
     * the identity/equality of the key matters, not its numeric type.
     */
    hash(): string;
    /** the pen table is shared across all copies of Properties */
    copy(): Properties;
    setupDefaultPenTable(): void;
    reset(): void;
    getPen(index: number): Pen;
    setMaxPenCount(count: number): void;
    setCurrentPen(index: number): void;
    setPenWidth(index: number, width: number): void;
    setPenColor(index: number, rgb: RGB): void;
    setFillType(fillType: number, spacing: number, angle: number): void;
    setFillMethod(fillMethod: number): void;
    /** Returns the final RGB pen color. */
    resolvePenColor(): RGB;
    /** Returns the final RGB fill color. */
    resolveFillColor(): RGB;
}
