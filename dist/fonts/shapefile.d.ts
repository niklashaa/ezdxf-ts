import { Vec2, type UVec } from "../math/index.js";
import { Path } from "../path/index.js";
import { FontMeasurements } from "./fontMeasurements.js";
import { GlyphPath, Glyphs } from "./glyphs.js";
export declare class ShapeFileException extends Error {
}
export declare class UnsupportedShapeFile extends ShapeFileException {
}
export declare class UnsupportedShapeNumber extends ShapeFileException {
}
export declare class InvalidFontDefinition extends ShapeFileException {
}
export declare class InvalidFontParameters extends ShapeFileException {
}
export declare class InvalidShapeRecord extends ShapeFileException {
}
export declare class FileStructureError extends ShapeFileException {
}
export declare class StackUnderflow extends ShapeFileException {
}
export declare enum FontEmbedding {
    ALLOWED = 0,
    DISALLOWED = 1,
    READONLY = 2
}
export declare enum FontEncoding {
    UNICODE = 0,
    PACKED_MULTIBYTE_1 = 1,
    SHAPE_FILE = 2
}
export declare enum FontMode {
    HORIZONTAL = 0,
    BIDIRECT = 2
}
export type Bytes = Uint8Array;
/** Latin-1 encode a JS string into bytes. */
export declare function bstr(s: string): Bytes;
/** Latin-1 decode bytes into a JS string. */
export declare function bDecode(b: Bytes): string;
export declare function bEqual(a: Bytes, b: Bytes): boolean;
export declare function bStartsWith(a: Bytes, prefix: Bytes): boolean;
export declare function bEndsWith(a: Bytes, suffix: Bytes): boolean;
/** Python bytes.strip(): strips ASCII whitespace both ends by default, or the
 *  given set of byte values. */
export declare function bStrip(a: Bytes, chars?: Bytes): Bytes;
/** Python bytes.split(sep, maxsplit). */
export declare function bSplit(a: Bytes, sep: number, maxsplit?: number): Bytes[];
export declare function bConcat(...parts: Bytes[]): Bytes;
export declare class Symbol {
    number: number;
    byteCount: number;
    name: Bytes;
    data: readonly number[];
    constructor(num: number, byteCount: number, name: Bytes, data?: readonly number[]);
    exportStr(asNum?: number): Bytes[];
}
export declare function formatShapeDataString(data: readonly number[]): Bytes[];
export declare class ShapeFile {
    shapes: Map<number, Symbol>;
    name: Bytes;
    above: number;
    below: number;
    mode: FontMode;
    encoding: FontEncoding;
    embed: FontEmbedding;
    constructor(name: Bytes, above: number, below: number, mode?: FontMode, encoding?: FontEncoding, embed?: FontEmbedding);
    get capHeight(): number;
    get descender(): number;
    get isFont(): boolean;
    get isShapeFile(): boolean;
    find(name: Bytes): Symbol | null;
    get length(): number;
    get(item: number): Symbol;
    static fromAsciiRecords(records: readonly Bytes[]): ShapeFile;
    parseAsciiRecords(records: Iterable<readonly Bytes[]>): void;
    getCodes(number: number): readonly number[];
    renderShape(number: number, stacked?: boolean): GlyphPath;
    renderShapes(numbers: readonly number[], stacked?: boolean): GlyphPath;
    renderText(text: string, stacked?: boolean): GlyphPath;
    shapeString(shapeNumber: number, asNum?: number): Bytes[];
}
/**
 * Load a shape-file from raw `data`; the type is detected by the `filename`
 * extension (".shp" or ".shx").
 *
 * PORT: upstream reads the file from disk. In this browser-oriented port fonts
 * are registered as binary data (see FontManager.registerFont), so the caller
 * passes the already-read bytes together with the original filename.
 */
export declare function readfile(filename: string, data: Bytes): ShapeFile;
export declare function splitDefRecord(record: Bytes): Bytes[];
export declare function splitRecord(record: Bytes): Bytes[];
export declare function parseCodes(codes: Iterable<Bytes>): IterableIterator<number>;
export declare function shpLoad(data: Bytes): ShapeFile;
export declare function shxLoad(data: Bytes): ShapeFile;
export declare function filterNoise(lines: Iterable<Bytes>): IterableIterator<Bytes>;
export declare function mergeLines(lines: Iterable<Bytes>): IterableIterator<Bytes>;
export declare function parseStringRecords(lines: Iterable<Bytes>): Map<string, readonly Bytes[]>;
export declare function renderShapes(shapeNumbers: readonly number[], getCodes: (n: number) => readonly number[], stacked: boolean, start?: UVec, resetToBaseline?: boolean): GlyphPath;
export declare class ShapeRenderer {
    p: Path;
    vectorLength: number;
    penDown: boolean;
    stacked: boolean;
    private _locationStack;
    private _getCodes;
    private _baselineY;
    constructor(p: Path, getCodes: (n: number) => readonly number[], opts?: {
        vectorLength?: number;
        penDown?: boolean;
        stacked?: boolean;
    });
    get currentLocation(): Vec2;
    push(): void;
    pop(): void;
    render(shapeNumber: number, resetToBaseline?: boolean): void;
    drawVector(code: number): void;
    drawDisplacement(x: number, y: number): void;
    drawArcSpan(radius: number, startAngle: number, spanAngle: number, ccw: boolean): void;
    drawArcStartToEnd(radius: number, startAngle: number, endAngle: number, ccw: boolean): void;
    drawArc(center: Vec2, radius: number, startParam: number, endParam: number, ccw: boolean): void;
    drawBulge(x: number, y: number, bulge: number): void;
}
export declare function decodeOctantSpecs(specs: number): [number, number, boolean];
export declare class GlyphCache extends Glyphs {
    font: ShapeFile;
    private _glyphCache;
    private _advanceWidthCache;
    spaceWidth: number;
    emptyBox: GlyphPath;
    fontMeasurements: FontMeasurements;
    constructor(font: ShapeFile);
    getScalingFactor(capHeight: number): number;
    detectSpaceWidth(defaultWidth: number): number;
    getEmptyBox(char?: number): GlyphPath;
    private _renderShape;
    getShape(shapeNumber: number): GlyphPath;
    getAdvanceWidth(shapeNumber: number): number;
    private _getFontMeasurements;
    getTextLength(text: string, capHeight: number, widthFactor?: number): number;
    getTextGlyphPaths(text: string, capHeight?: number, widthFactor?: number): GlyphPath[];
}
