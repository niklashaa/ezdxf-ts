import { FontMeasurements } from "./fontMeasurements.js";
import { GlyphPath, Glyphs } from "./glyphs.js";
export declare function loads(s: string): LCFont;
export declare class LCFont {
    name: string;
    letterSpacing: number;
    wordSpacing: number;
    private _glyphs;
    constructor(name?: string, letterSpacing?: number, wordSpacing?: number);
    get length(): number;
    getItem(item: number): Glyph;
    has(item: number): boolean;
    add(glyph: Glyph, parentCode?: number): void;
    get(code: number): Glyph | null;
}
export type Polyline = readonly (readonly number[])[];
export declare class Glyph {
    code: number;
    polylines: readonly Polyline[];
    constructor(code: number, polylines: readonly Polyline[]);
    extend(glyph: Glyph): Glyph;
    toPath(): GlyphPath;
}
export declare function convertBulgeValues(polyline: Polyline): IterableIterator<readonly number[]>;
export declare function parseProperties(lines: string[]): [string, number, number];
export declare function scanGlyphs(lines: Iterable<string>): IterableIterator<string[]>;
export declare function stripClutter(lines: string[]): IterableIterator<string>;
export declare function scanIntEx(s: string): number;
export declare function parseGlyphs(lines: string[]): IterableIterator<[Glyph, number]>;
export declare function parsePolylines(lines: Iterable<string>): IterableIterator<Polyline>;
export declare function toFloats(values: Iterable<string>): number[];
export declare class GlyphCache extends Glyphs {
    font: LCFont;
    private _glyphCache;
    private _advanceWidthCache;
    spaceWidth: number;
    emptyBox: GlyphPath;
    fontMeasurements: FontMeasurements;
    constructor(font: LCFont);
    getScalingFactor(capHeight: number): number;
    getEmptyBox(): GlyphPath;
    private _renderShape;
    getShape(shapeNumber: number): GlyphPath;
    getAdvanceWidth(shapeNumber: number): number;
    private _getFontMeasurements;
    getTextLength(text: string, capHeight: number, widthFactor?: number): number;
    getTextGlyphPaths(text: string, capHeight: number, widthFactor?: number): GlyphPath[];
}
