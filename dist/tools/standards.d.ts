import type { Drawing } from "../document.js";
import type { DimStyle } from "../entities/dimstyle.js";
import { type LTypeDef } from "./_standardsData.js";
export { ANSI_LINE_TYPES, PAGE_SIZES } from "./_standardsData.js";
export type { LTypeDef } from "./_standardsData.js";
export declare const ISO_LTYPE_FACTOR = 2.54;
/**
 * Setup default linetypes, text styles or dimension styles.
 *
 * @param topics "all" or `true` to setup everything, or a list of strings:
 *   - "linetypes": setup linetypes
 *   - "styles": setup text styles
 *   - "dimstyles[:all|metric|us]": setup dimension styles (us not implemented)
 *   - "visualstyles": setup 25 standard visual styles
 */
export declare function setupDrawing(doc: Drawing, topics?: string | boolean | readonly string[]): void;
export declare function setupLinetypes(doc: Drawing): void;
export declare function setupStyles(doc: Drawing): void;
export declare function setupDimstyles(doc: Drawing, domain?: string): void;
export declare class DimStyleFmt {
    static readonly DIMASZ = 2.5;
    static readonly DIMTSZ = 1.25;
    static readonly UNIT_FACTOR: Readonly<Record<string, number>>;
    readonly name: string;
    readonly drawingUnit: string;
    readonly scale: number;
    readonly height: number;
    readonly measurementUnit: string;
    constructor(fmt: string);
    get unitFactor(): number;
    get measurementFactor(): number;
    get textFactor(): number;
    get dimlfac(): number;
    get dimasz(): number;
    get dimtsz(): number;
    get dimtxt(): number;
    get dimexe(): number;
    get dimexo(): number;
    get dimdle(): number;
}
/**
 * Easy DimStyle setup. The `fmt` string defines four essential dimension
 * parameters separated by the `_` character. Tested with the metric system.
 *
 * Example: `fmt` = 'EZ_M_100_H25_CM'
 *   1. '<EZ>_M_100_H25_CM': arbitrary prefix
 *   2. 'EZ_<M>_100_H25_CM': drawing unit, valid values are 'M', 'DM', 'CM', 'MM'
 *   3. 'EZ_M_<100>_H25_CM': scale of the drawing, '100' is for 1:100
 *   4. 'EZ_M_100_<H25>_CM': text height in mm in paper space times 10, 'H25' is 2.5mm
 *   5. 'EZ_M_100_H25_<CM>': units for the measurement text, 'M', 'DM', 'CM', 'MM'
 *
 * @param style text style for measurement
 * @param blk block name of arrow head, `undefined` for oblique stroke
 * @param name dimension style name, if '', the `fmt` string is used as name
 */
export declare function setupDimstyle(doc: Drawing, fmt: string, opts?: {
    style?: string;
    blk?: string;
    name?: string;
}): DimStyle;
/**
 * Creates a list of standard line types. Imperial units have a scale factor of
 * 1.0, ISO units have a scale factor of 2.54 (`ISO_LTYPE_FACTOR`).
 */
export declare function linetypes(scale?: number): LTypeDef[];
export declare function scaleLinetype(ltype: LTypeDef, scale: number): LTypeDef;
/** Creates a list of standard styles. */
export declare function styles(): ReadonlyArray<readonly [string, string]>;
export declare function setupVisualStyles(doc: Drawing): void;
