//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/const.py — ACIS constants, version tables, tag/flag enums
// and the AcisException hierarchy. See CONVENTIONS.md.

import { __version__ } from "../version.js";

// SAT Export Requirements for Autodesk Products
// ---------------------------------------------
// DXF R2000-R2010: ACIS version 700 / "ACIS 32.0 NT", no asm header,
//   end-marker "End-of-ACIS-data".
// DXF R2013/R2018: ACIS version 21800 / "ACIS 208.00 NT", asm header
//   "208.0.4.7009", end-marker "End-of-ASM-data".

export const ACIS_VERSION: Readonly<Record<number, string>> = {
  400: "ACIS 4.00 NT", // DXF R2000, no asm header - only R2000
  700: "ACIS 32.0 NT", // DXF R2000-R2010, no asm header
  20800: "ACIS 208.00 NT", // DXF R2013 with asm-header, asm-end-marker
  21800: "ACIS 218.00 NT", // DXF R2013 with asm-header, asm-end-marker
  22300: "ACIS 223.00 NT", // DXF R2018 with asm-header, asm-end-marker
};
export const ASM_VERSION: Readonly<Record<number, string>> = {
  20800: "208.0.4.7009", // DXF R2004, R2007, R2010
  21800: "208.0.4.7009", // DXF R2013, default version for R2013 and R2018
  22300: "222.0.0.1700", // DXF R2018
};
export const EZDXF_BUILDER_ID = `ezdxf v${__version__} ACIS Builder`;
export const MIN_EXPORT_VERSION = 700;

// ACIS version 700 is the default version for DXF R2000, R2004, R2007 and R2010 (SAT)
// ACIS version 21800 is the default version for DXF R2013 and R2018 (SAB)
export const DEFAULT_SAT_VERSION = 700;
export const DEFAULT_SAB_VERSION = 21800;

export const DATE_FMT = "%a %b %d %H:%M:%S %Y";
export const END_OF_ACIS_DATA_SAT = "End-of-ACIS-data";
// SAB end markers as byte arrays (Python bytes literals)
export const END_OF_ACIS_DATA_SAB = Uint8Array.from([
  0x0e, 0x03, 0x45, 0x6e, 0x64, 0x0e, 0x02, 0x6f, 0x66, 0x0e, 0x04, 0x41, 0x43,
  0x49, 0x53, 0x0d, 0x04, 0x64, 0x61, 0x74, 0x61,
]); // b"\x0e\x03End\x0e\x02of\x0e\x04ACIS\x0d\x04data"
export const END_OF_ASM_DATA_SAT = "End-of-ASM-data";
export const END_OF_ASM_DATA_SAB = Uint8Array.from([
  0x0e, 0x03, 0x45, 0x6e, 0x64, 0x0e, 0x02, 0x6f, 0x66, 0x0e, 0x03, 0x41, 0x53,
  0x4d, 0x0d, 0x04, 0x64, 0x61, 0x74, 0x61,
]); // b"\x0e\x03End\x0e\x02of\x0e\x03ASM\x0d\x04data"
export const BEGIN_OF_ACIS_HISTORY_DATA = "Begin-of-ACIS-History-data";
export const END_OF_ACIS_HISTORY_DATA = "End-of-ACIS-History-data";
export const DATA_END_MARKERS: readonly string[] = [
  END_OF_ACIS_DATA_SAT,
  BEGIN_OF_ACIS_HISTORY_DATA,
  END_OF_ASM_DATA_SAT,
];
export const NULL_PTR_NAME = "null-ptr";
export const NONE_ENTITY_NAME = "none-entity";
export const NOR_TOL = 1e-10;
export const RES_TOL = 9.9999999999999995e-7;

export const BOOL_SPECIFIER: Readonly<Record<string, boolean>> = {
  forward: true,
  forward_v: true,
  reversed: false,
  reversed_v: false,
  single: true,
  double: false,
};

// ACIS_SIGNATURE = b"ACIS BinaryFile"  (DXF R2013/R2018)
export const ACIS_SIGNATURE = new TextEncoder().encode("ACIS BinaryFile");
// ASM_SIGNATURE = b"ASM BinaryFile4"  (DXF R2018)
export const ASM_SIGNATURE = new TextEncoder().encode("ASM BinaryFile4");
export const SIGNATURES: readonly Uint8Array[] = [ACIS_SIGNATURE, ASM_SIGNATURE];

export function isValidExportVersion(version: number): boolean {
  return version >= MIN_EXPORT_VERSION && version in ACIS_VERSION;
}

/** ACIS SAB value type tags. Reverse lookup (`Tags[value]`) matches Python's
 * `Tags(value).name` used by the debugger. */
export enum Tags {
  NO_TYPE = 0x00,
  BYTE = 0x01, // not used in files!
  CHAR = 0x02, // not used in files!
  SHORT = 0x03, // not used in files!
  INT = 0x04, // 32-bit signed integer
  FLOAT = 0x05, // not used in files!
  DOUBLE = 0x06, // 64-bit double precision floating point value
  STR = 0x07, // count is the following 8-bit uchar
  STR2 = 0x08, // not used in files!
  STR3 = 0x09, // not used in files!
  // bool value for reversed, double, I - depends on context
  BOOL_TRUE = 0x0a,
  // bool value forward, single, forward_v - depends on context
  BOOL_FALSE = 0x0b,
  POINTER = 0x0c,
  ENTITY_TYPE = 0x0d,
  ENTITY_TYPE_EX = 0x0e,
  SUBTYPE_START = 0x0f,
  SUBTYPE_END = 0x10,
  RECORD_END = 0x11,
  LITERAL_STR = 0x12, // count is a 32-bit uint, see transform entity
  LOCATION_VEC = 0x13, // vector (3 doubles)
  DIRECTION_VEC = 0x14, // vector (3 doubles)
  // Enumeration are stored as strings in SAT and ints in SAB.
  ENUM = 0x15,
  // 0x16: ???
  UNKNOWN_0x17 = 0x17, // double
}

export enum Flags {
  HAS_HISTORY = 1,
}

export class AcisException extends Error {
  constructor(message?: string) {
    super(message);
    this.name = "AcisException";
  }
}

export class InvalidLinkStructure extends AcisException {
  constructor(message?: string) {
    super(message);
    this.name = "InvalidLinkStructure";
  }
}

export class ParsingError extends AcisException {
  constructor(message?: string) {
    super(message);
    this.name = "ParsingError";
  }
}

export class ExportError extends AcisException {
  constructor(message?: string) {
    super(message);
    this.name = "ExportError";
  }
}

export class EndOfAcisData extends AcisException {
  constructor(message?: string) {
    super(message);
    this.name = "EndOfAcisData";
  }
}

/** ACIS feature availability by version number (see const.py Features). */
export const Features = {
  LAW_SPL: 400,
  CONE_SCALING: 400,
  LOFT_LAW: 400,
  REF_MIN_UV_GRID: 400,
  VBLEND_AUTO: 400,
  BL_ENV_SF: 400,
  ELLIPSE_OFFSET: 500,
  TOL_MODELING: 500,
  APPROX_SUMMARY: 500,
  TAPER_SCALING: 500,
  LAZY_B_SPLINE: 500,
  DM_MULTI_SURF: 500,
  GA_COPY_ACTION: 600,
  DM_MULTI_SURF_COLOR: 600,
  RECAL_SKIN_ERROR: 520,
  TAPER_U_RULED: 600,
  DM_60: 600,
  LOFT_PCURVE: 600,
  EELIST_OWNER: 600,
  ANNO_HOOKED: 700,
  PATTERN: 700,
  ENTITY_TAGS: 700,
  AT: 700,
  NET_LAW: 700,
  STRINGLESS_HISTORY: 700,
} as const;

/**
 * PORT: Python `f"{value:g}"` — general float format, 6 significant digits,
 * trailing zeros stripped. Used by the SAT text exporter for doubles.
 */
export function floatToStr(value: number, precision = 6): string {
  if (!Number.isFinite(value)) {
    // Python str(inf) -> "inf"; the SAT format never writes non-finite doubles
    // through this path (intervals use "I"/"F"), but keep it faithful.
    if (Number.isNaN(value)) return "nan";
    return value > 0 ? "inf" : "-inf";
  }
  if (value === 0) {
    // Python "%g" of -0.0 is "-0"; of 0.0 is "0".
    return Object.is(value, -0) ? "-0" : "0";
  }
  const exp = Math.floor(Math.log10(Math.abs(value)));
  let s: string;
  if (exp < -4 || exp >= precision) {
    s = value.toExponential(Math.max(0, precision - 1));
    s = s.replace(/\.?0+e/, "e");
    // Python uses at least two exponent digits: e+05, e-05
    s = s.replace(/e([+-])(\d)$/, "e$10$2");
  } else {
    s = value.toFixed(Math.max(0, precision - 1 - exp));
    if (s.includes(".")) {
      s = s.replace(/\.?0+$/, "");
    }
  }
  return s;
}
