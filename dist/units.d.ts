import { InsertUnits } from "./enums.js";
export declare const MSP_METRIC_UNITS_FACTORS: Record<string, number>;
export declare const IN = 1;
export declare const FT = 2;
export declare const MI = 3;
export declare const MM = 4;
export declare const CM = 5;
export declare const M = 6;
export declare const KM = 7;
export declare const YD = 10;
export declare const DM = 14;
export declare const IMPERIAL_UNITS: Set<InsertUnits>;
export declare const METER_FACTOR: (number | null)[];
export declare class DrawingUnits {
    base: number;
    unit: string;
    private _units;
    private _mspFactor;
    constructor(base?: number, unit?: string);
    private _getUnit;
    factor(unit?: string): number;
    /** PORT: Python `__call__`. */
    call(unit: string): number;
}
export declare class PaperSpaceUnits {
    unit: string;
    scale: number;
    private _msp;
    private _psp;
    constructor(msp?: DrawingUnits, unit?: string, scale?: number);
    fromMsp(value: number, unit: string): number;
    toMsp(value: number, unit: string): number;
}
export declare function decode(enumValue: number): string | null;
/**
 * Returns the conversion factor to represent `sourceUnits` in `targetUnits`.
 *
 * E.g. millimeter in centimeter `conversionFactor(MM, CM)` returns 0.1, because
 * 1 mm = 0.1 cm
 */
export declare function conversionFactor(sourceUnits: number, targetUnits: number): number;
/** Returns the name of the unit enum. */
export declare function unitName(enumValue: number): string;
export declare const ANGLE_UNITS: Record<number, string>;
/** Returns the name of the angle unit enum. */
export declare function angleUnitName(enumValue: number): string;
