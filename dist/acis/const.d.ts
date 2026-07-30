export declare const ACIS_VERSION: Readonly<Record<number, string>>;
export declare const ASM_VERSION: Readonly<Record<number, string>>;
export declare const EZDXF_BUILDER_ID = "ezdxf v1.4.4 ACIS Builder";
export declare const MIN_EXPORT_VERSION = 700;
export declare const DEFAULT_SAT_VERSION = 700;
export declare const DEFAULT_SAB_VERSION = 21800;
export declare const DATE_FMT = "%a %b %d %H:%M:%S %Y";
export declare const END_OF_ACIS_DATA_SAT = "End-of-ACIS-data";
export declare const END_OF_ACIS_DATA_SAB: Uint8Array<ArrayBuffer>;
export declare const END_OF_ASM_DATA_SAT = "End-of-ASM-data";
export declare const END_OF_ASM_DATA_SAB: Uint8Array<ArrayBuffer>;
export declare const BEGIN_OF_ACIS_HISTORY_DATA = "Begin-of-ACIS-History-data";
export declare const END_OF_ACIS_HISTORY_DATA = "End-of-ACIS-History-data";
export declare const DATA_END_MARKERS: readonly string[];
export declare const NULL_PTR_NAME = "null-ptr";
export declare const NONE_ENTITY_NAME = "none-entity";
export declare const NOR_TOL = 1e-10;
export declare const RES_TOL = 0.000001;
export declare const BOOL_SPECIFIER: Readonly<Record<string, boolean>>;
export declare const ACIS_SIGNATURE: Uint8Array<ArrayBuffer>;
export declare const ASM_SIGNATURE: Uint8Array<ArrayBuffer>;
export declare const SIGNATURES: readonly Uint8Array[];
export declare function isValidExportVersion(version: number): boolean;
/** ACIS SAB value type tags. Reverse lookup (`Tags[value]`) matches Python's
 * `Tags(value).name` used by the debugger. */
export declare enum Tags {
    NO_TYPE = 0,
    BYTE = 1,// not used in files!
    CHAR = 2,// not used in files!
    SHORT = 3,// not used in files!
    INT = 4,// 32-bit signed integer
    FLOAT = 5,// not used in files!
    DOUBLE = 6,// 64-bit double precision floating point value
    STR = 7,// count is the following 8-bit uchar
    STR2 = 8,// not used in files!
    STR3 = 9,// not used in files!
    BOOL_TRUE = 10,
    BOOL_FALSE = 11,
    POINTER = 12,
    ENTITY_TYPE = 13,
    ENTITY_TYPE_EX = 14,
    SUBTYPE_START = 15,
    SUBTYPE_END = 16,
    RECORD_END = 17,
    LITERAL_STR = 18,// count is a 32-bit uint, see transform entity
    LOCATION_VEC = 19,// vector (3 doubles)
    DIRECTION_VEC = 20,// vector (3 doubles)
    ENUM = 21,
    UNKNOWN_0x17 = 23
}
export declare enum Flags {
    HAS_HISTORY = 1
}
export declare class AcisException extends Error {
    constructor(message?: string);
}
export declare class InvalidLinkStructure extends AcisException {
    constructor(message?: string);
}
export declare class ParsingError extends AcisException {
    constructor(message?: string);
}
export declare class ExportError extends AcisException {
    constructor(message?: string);
}
export declare class EndOfAcisData extends AcisException {
    constructor(message?: string);
}
/** ACIS feature availability by version number (see const.py Features). */
export declare const Features: {
    readonly LAW_SPL: 400;
    readonly CONE_SCALING: 400;
    readonly LOFT_LAW: 400;
    readonly REF_MIN_UV_GRID: 400;
    readonly VBLEND_AUTO: 400;
    readonly BL_ENV_SF: 400;
    readonly ELLIPSE_OFFSET: 500;
    readonly TOL_MODELING: 500;
    readonly APPROX_SUMMARY: 500;
    readonly TAPER_SCALING: 500;
    readonly LAZY_B_SPLINE: 500;
    readonly DM_MULTI_SURF: 500;
    readonly GA_COPY_ACTION: 600;
    readonly DM_MULTI_SURF_COLOR: 600;
    readonly RECAL_SKIN_ERROR: 520;
    readonly TAPER_U_RULED: 600;
    readonly DM_60: 600;
    readonly LOFT_PCURVE: 600;
    readonly EELIST_OWNER: 600;
    readonly ANNO_HOOKED: 700;
    readonly PATTERN: 700;
    readonly ENTITY_TAGS: 700;
    readonly AT: 700;
    readonly NET_LAW: 700;
    readonly STRINGLESS_HISTORY: 700;
};
/**
 * PORT: Python `f"{value:g}"` — general float format, 6 significant digits,
 * trailing zeros stripped. Used by the SAT text exporter for doubles.
 */
export declare function floatToStr(value: number, precision?: number): string;
