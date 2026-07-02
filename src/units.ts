// Copyright (c) 2019-2023 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/units.py — INSUNITS enum tables and unit conversion helpers.
// See CONVENTIONS.md.
//
// Documentation: https://ezdxf.mozman.at/docs/concepts/units.html#insunits
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * Python dict `MSP_METRIC_UNITS_FACTORS` / `ANGLE_UNITS` → `Record`; missing
//   keys raise Python `KeyError`, mirrored here with a native `Error`.
// * `METER_FACTOR` / `_unit_spec` keep `null` for unsupported enums (Python
//   `None`); out-of-range indexing returns `undefined` (Python `IndexError`).
// * `unit_name` uses `InsertUnits[enum]` reverse lookup (Python
//   `InsertUnits(enum).name`); an unknown enum → "unitless".

import { InsertUnits } from "./enums.js";

export const MSP_METRIC_UNITS_FACTORS: Record<string, number> = {
  // length in units / factor = length in meters
  // length in meters * factor = length in units
  km: 0.001,
  m: 1.0,
  dm: 10.0,
  cm: 100.0,
  mm: 1000.0,
  "µm": 1000000.0,
  yd: 1.093613298,
  ft: 3.280839895,
  in: 39.37007874,
  mi: 0.00062137119,
};

export const IN = 1;
export const FT = 2;
export const MI = 3;
export const MM = 4;
export const CM = 5;
export const M = 6;
export const KM = 7;
export const YD = 10;
export const DM = 14;

export const IMPERIAL_UNITS: Set<InsertUnits> = new Set([
  InsertUnits.Inches,
  InsertUnits.Feet,
  InsertUnits.Miles,
  InsertUnits.Microinches,
  InsertUnits.Mils,
  InsertUnits.Yards,
  InsertUnits.USSurveyFeet,
  InsertUnits.USSurveyInch,
  InsertUnits.USSurveyYard,
  InsertUnits.USSurveyMile,
]);

// Conversion factor from meters to unit: 1 meter is ... [unit]
export const METER_FACTOR: (number | null)[] = [
  null, // 0 = Unitless - not supported
  39.37007874, // 1 = Inches
  3.280839895, // 2 = Feet
  0.00062137119, // 3 = Miles
  1000.0, // 4 = Millimeters
  100.0, // 5 = Centimeters
  1.0, // 6 = Meters
  0.001, // 7 = Kilometers
  null, // 8 = Microinches = 1e-6 in
  null, // 9 = Mils = 0.001 in
  1.093613298, // 10 = Yards
  10000000000.0, // 11 = Angstroms = 1e-10m
  1000000000.0, // 12 = Nanometers = 1e-9m
  1000000.0, // 13 = Microns = 1e-6m
  10.0, // 14 = Decimeters = 0.1m
  0.1, // 15 = Decameters = 10m
  0.01, // 16 = Hectometers = 100m
  0.000000001, // 17 = Gigameters = 1e+9 m
  1.0 / 149597870700, // 18 = Astronomical units = 149597870700m
  1.0 / 9.46e15, // 19 = Light years = 9.46e15 m
  1.0 / 3.09e16, // 20 = Parsecs =  3.09e16 m
  null, // 21 = US Survey Feet
  null, // 22 = US Survey Inch
  null, // 23 = US Survey Yard
  null, // 24 = US Survey Mile
];

export class DrawingUnits {
  base: number;
  unit: string;
  private _units: Record<string, number>;
  private _mspFactor: number;

  constructor(base = 1.0, unit = "m") {
    this.base = Number(base);
    this.unit = unit.toLowerCase();
    this._units = MSP_METRIC_UNITS_FACTORS;
    this._mspFactor = base * this._getUnit(this.unit);
  }

  private _getUnit(unit: string): number {
    const factor = this._units[unit];
    if (factor === undefined) {
      // PORT: Python dict lookup raises KeyError.
      throw new Error(`KeyError: ${unit}`);
    }
    return factor;
  }

  factor(unit = "m"): number {
    return this._mspFactor / this._getUnit(unit.toLowerCase());
  }

  /** PORT: Python `__call__`. */
  call(unit: string): number {
    return this.factor(unit);
  }
}

export class PaperSpaceUnits {
  unit: string;
  scale: number;
  private _msp: DrawingUnits;
  private _psp: DrawingUnits;

  constructor(msp: DrawingUnits = new DrawingUnits(), unit = "mm", scale = 1) {
    this.unit = unit.toLowerCase();
    this.scale = scale;
    this._msp = msp;
    this._psp = new DrawingUnits(1, this.unit);
  }

  fromMsp(value: number, unit: string): number {
    const drawingUnits = value * this._msp.call(unit.toLowerCase());
    return drawingUnits / (this._msp.call(this.unit) * this.scale);
  }

  toMsp(value: number, unit: string): number {
    const paperSpaceUnits = value * this.scale * this._psp.factor(unit);
    const modelSpaceUnits = paperSpaceUnits * this._msp.factor(this.unit);
    return modelSpaceUnits;
  }
}

const _unit_spec: (string | null)[] = [
  null,
  "in",
  "ft",
  "mi",
  "mm",
  "cm",
  "m",
  "km",
  "µin",
  "mil",
  "yd",
  "Å",
  "nm",
  "µm",
  "dm",
  "dam",
  "hm",
  "gm",
  "au",
  "ly",
  "pc",
  null,
  null,
  null,
  null,
];

export function decode(enumValue: number): string | null {
  return _unit_spec[Math.trunc(enumValue)] ?? null;
}

/**
 * Returns the conversion factor to represent `sourceUnits` in `targetUnits`.
 *
 * E.g. millimeter in centimeter `conversionFactor(MM, CM)` returns 0.1, because
 * 1 mm = 0.1 cm
 */
export function conversionFactor(sourceUnits: number, targetUnits: number): number {
  if (
    sourceUnits < 0 ||
    sourceUnits >= METER_FACTOR.length ||
    targetUnits < 0 ||
    targetUnits >= METER_FACTOR.length
  ) {
    // PORT: Python `IndexError` → `ValueError`.
    throw new Error("Invalid unit enum.");
  }
  const sourceFactor = METER_FACTOR[sourceUnits];
  const targetFactor = METER_FACTOR[targetUnits];
  // PORT: Python `TypeError` for None factors; the range check above makes
  // `undefined` unreachable, but noUncheckedIndexedAccess can't see that.
  if (sourceFactor == null || targetFactor == null) {
    throw new TypeError("Unsupported conversion.");
  }
  return targetFactor / sourceFactor;
}

/** Returns the name of the unit enum. */
export function unitName(enumValue: number): string {
  const name = InsertUnits[enumValue] as string | undefined;
  if (name === undefined) {
    return "unitless";
  }
  return name;
}

export const ANGLE_UNITS: Record<number, string> = {
  0: "Decimal Degrees",
  1: "Degrees/Minutes/Seconds",
  2: "Grad",
  3: "Radians",
};

/** Returns the name of the angle unit enum. */
export function angleUnitName(enumValue: number): string {
  return ANGLE_UNITS[enumValue] ?? `unknown unit <${enumValue}>`;
}
