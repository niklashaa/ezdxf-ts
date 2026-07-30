import { type TextIO } from "./tagger.js";
import { DXFTag } from "./types.js";
import { Vec3 } from "../math/index.js";
/** DXF Info Record. */
export declare class DXFInfo {
    static readonly EXPECTED_COUNT = 5;
    release: string;
    version: string;
    encoding: string;
    handseed: string;
    insertUnits: number;
    insertBase: Vec3;
    toString(): string;
    dataStrings(): string[];
    setHeaderVar(name: string, value: unknown): number;
}
/**
 * Scans the HEADER section of an ASCII DXF document and returns a `DXFInfo`
 * object, which contains information about the DXF version, text encoding,
 * drawing units and insertion base point.
 */
export declare function dxfInfo(stream: string | TextIO | Iterable<string>): DXFInfo;
/**
 * Scans the HEADER section of a binary DXF document and returns a `DXFInfo`
 * object, which contains information about the DXF version, text encoding,
 * drawing units and insertion base point.
 */
export declare function binaryDxfInfo(data: Uint8Array): DXFInfo;
/**
 * Checks the tag structure of the content of the header section.
 *
 * Do not feed (0, 'SECTION') (2, 'HEADER') and (0, 'ENDSEC') tags!
 *
 * @throws DXFStructureError invalid group codes
 * @throws DXFValueError invalid header variable name
 */
export declare function headerValidator(tagger: Iterable<DXFTag>): IterableIterator<DXFTag>;
/**
 * Checks for valid DXF entity tag structure.
 *
 * - APP DATA can not be nested and every opening tag (102, '{...') needs a
 *   closing tag (102, '}')
 * - extended group codes (>=1000) allowed before XDATA section
 * - XDATA section starts with (1001, APPID) and is always at the end of an
 *   entity
 * - XDATA section: only group code >= 1000 is allowed
 * - XDATA control strings (1002, '{') and (1002, '}') have to be balanced
 * - embedded objects may follow XDATA
 *
 * XRECORD entities will not be checked.
 *
 * @throws DXFAppDataError for invalid APP DATA
 * @throws DXFXDataError for invalid XDATA
 */
export declare function entityStructureValidator(tags: DXFTag[]): IterableIterator<DXFTag>;
export declare function isDxfFile(content: string | TextIO | Iterable<string>): boolean;
export declare function isBinaryDxfFile(data: Uint8Array): boolean;
export declare function isDwgFile(data: Uint8Array): boolean;
export declare function dwgVersion(data: Uint8Array): string | null;
export declare function isDxfStream(stream: string | TextIO | Iterable<string>): boolean;
export declare function isValidTableName(name: string): boolean;
/** Make unified table entry key. */
export declare function makeTableKey(name: string): string;
export declare function isValidLayerName(name: string): boolean;
export declare function isAdskSpecialLayer(name: string): boolean;
export declare function isValidBlockName(name: string): boolean;
export declare function isValidVportName(name: string): boolean;
export declare function isValidLineweight(lineweight: number): boolean;
export declare function fixLineweight(lineweight: number): number;
export declare function isValidAciColor(aci: number): boolean;
export declare function isValidRgb(rgb: unknown): boolean;
/** Range of integer values, excluding the `end` value. */
export declare function isInIntegerRange(start: number, end: number): (value: number) => boolean;
export declare function fitIntoIntegerRange(start: number, end: number): (value: number) => number;
export declare function fitIntoFloatRange(start: number, end: number): (value: number) => number;
/** Range of float values, including the `end` value. */
export declare function isInFloatRange(start: number, end: number): (value: number) => boolean;
export declare function isNotNullVector(v: unknown): boolean;
export declare function isNotZero(v: number): boolean;
export declare function isNotNegative(v: number): boolean;
export declare const isGreaterOrEqualZero: typeof isNotNegative;
export declare function isPositive(v: number): boolean;
export declare const isGreaterZero: typeof isPositive;
export declare function isValidBitmask(mask: number): (value: number) => boolean;
export declare function fixBitmask(mask: number): (value: number) => number;
export declare function isIntegerBool(v: unknown): boolean;
export declare function fixIntegerBool(v: unknown): number;
export declare function isOneOf<T>(values: ReadonlySet<T>): (v: T) => boolean;
export declare function isValidOneLineText(text: string): boolean;
export declare function fixOneLineText(text: string): string;
export declare function isValidAttribTag(tag: string): boolean;
export declare function fixAttribTag(tag: string): string;
export declare function isHandle(handle: unknown): boolean;
export declare function isTransparency(value: unknown): boolean;
