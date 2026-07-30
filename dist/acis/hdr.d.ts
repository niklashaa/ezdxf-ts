import { AsmHeader } from "./entities.js";
/**
 * PORT: `datetime.ctime()` — e.g. "Sat Jan  1 10:00:00 2022" (day-of-month is
 * space-padded to width 2). Uses UTC getters so it round-trips with
 * {@link strptime}; the ACIS header timestamp carries no timezone.
 */
export declare function ctime(date: Date): string;
/**
 * PORT: `datetime.strptime(s, "%a %b %d %H:%M:%S %Y")` — parses the ctime()
 * format back into a Date (interpreted as UTC). Throws on a malformed string,
 * matching Python's `ValueError`.
 */
export declare function strptime(s: string): Date;
/** PORT: `s.encode("utf8", errors="ignore")` prefixed by tag + length byte. */
export declare function encodeStr(s: string): Uint8Array;
/** PORT: `struct.pack("<Bd", Tags.DOUBLE, value)`. */
export declare function encodeDouble(value: number): Uint8Array;
/** Represents an ACIS file header. */
export declare class AcisHeader {
    version: number;
    nRecords: number;
    nEntities: number;
    flags: number;
    productId: string;
    acisVersion: string;
    creationDate: Date;
    unitsInMm: number;
    asmVersion: string;
    asmEndMarker: boolean;
    get hasAsmHeader(): boolean;
    /** Returns the SAT file header as list of strings. */
    dumps(): string[];
    /** Returns the SAB file header as bytes. */
    dumpb(): Uint8Array;
    private _headerStr;
    /** Sets the ACIS version as an integer and updates the version string. */
    setVersion(version: number): void;
    asmHeader(): AsmHeader;
    satEndMarker(): string;
    sabEndMarker(): Uint8Array;
}
