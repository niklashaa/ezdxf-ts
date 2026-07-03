//  Copyright (c) 2021-2023, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/gfxattribs.py — GfxAttribs, a helper for the often used DXF
// attributes of graphical entities. See CONVENTIONS.md.

import * as colors from "./colors.js";
import { RGB } from "./colors.js";
import {
  isValidLayerName,
  isValidAciColor,
  isValidRgb,
  isValidTableName,
  isValidLineweight,
} from "./lldxf/validator.js";
import { LINEWEIGHT_BYLAYER, DXFValueError } from "./lldxf/const.js";
import { pyRound } from "./python.js";
import type { Drawing } from "./document.js";
import type { DXFEntity } from "./entities/dxfentity.js";

export const DEFAULT_LAYER = "0";
export const DEFAULT_ACI_COLOR = colors.BYLAYER;
export const DEFAULT_LINETYPE = "ByLayer";
export const DEFAULT_LINEWEIGHT = LINEWEIGHT_BYLAYER;
export const DEFAULT_LTSCALE = 1.0;
export const TRANSPARENCY_BYBLOCK = -1.0; // special value

/** PORT: `str(float)` — an integral float renders with a trailing ".0". */
function pyFloatStr(x: number): string {
  if (Number.isFinite(x) && Number.isInteger(x) && Math.abs(x) < 1e16) {
    return `${x}.0`;
  }
  return String(x);
}

/** A stored true-color value: the raw value assigned (tuple or RGB). */
type RgbValue = RGB | readonly number[];

type GfxAttribsOptions = {
  layer?: string;
  color?: number;
  rgb?: RgbValue | null;
  linetype?: string;
  lineweight?: number;
  transparency?: number | null;
  ltscale?: number;
};

/**
 * Represents often used DXF attributes of graphical entities.
 *
 * Ports upstream `GfxAttribs`. Constructor arguments are keyword-only in Python
 * and are passed here as a single options object.
 */
export class GfxAttribs {
  private _layer: string = DEFAULT_LAYER;
  private _aciColor: number = DEFAULT_ACI_COLOR;
  private _trueColor: RgbValue | null = null;
  private _linetype: string = DEFAULT_LINETYPE;
  private _lineweight: number = DEFAULT_LINEWEIGHT;
  private _transparency: number | null = null;
  private _ltscale: number = DEFAULT_LTSCALE;

  constructor({
    layer = DEFAULT_LAYER,
    color = DEFAULT_ACI_COLOR,
    rgb = null,
    linetype = DEFAULT_LINETYPE,
    lineweight = DEFAULT_LINEWEIGHT,
    transparency = null,
    ltscale = DEFAULT_LTSCALE,
  }: GfxAttribsOptions = {}) {
    this.layer = layer;
    this.color = color;
    this.rgb = rgb;
    this.linetype = linetype;
    this.lineweight = lineweight;
    this.transparency = transparency;
    this.ltscale = ltscale;
  }

  toString(): string {
    const s: string[] = [];
    if (this._layer !== DEFAULT_LAYER) {
      s.push(`layer='${this._layer}'`);
    }
    if (this._aciColor !== DEFAULT_ACI_COLOR) {
      s.push(`color=${this._aciColor}`);
    }
    if (this._trueColor !== null) {
      s.push(`rgb=(${[...this._trueColor].join(", ")})`);
    }
    if (this._linetype !== DEFAULT_LINETYPE) {
      s.push(`linetype='${this._linetype}'`);
    }
    if (this._lineweight !== DEFAULT_LINEWEIGHT) {
      s.push(`lineweight=${this._lineweight}`);
    }
    if (this._transparency !== null) {
      s.push(`transparency=${pyFloatStr(pyRound(this._transparency, 3))}`);
    }
    if (this._ltscale !== DEFAULT_LTSCALE) {
      s.push(`ltscale=${pyFloatStr(pyRound(this._ltscale, 3))}`);
    }
    return s.join(", ");
  }

  /** PORT: `__repr__`. */
  repr(): string {
    return `GfxAttribs(${this.toString()})`;
  }

  /** PORT: `__iter__` — yields the (name, value) pairs of {@link items}. */
  *[Symbol.iterator](): IterableIterator<[string, unknown]> {
    yield* this.items();
  }

  /**
   * Returns the DXF attributes as a list of name/value pairs, including the
   * default values if `defaultValues` is ``true``. The true_color and
   * transparency attributes do not have default values, the absence of these
   * attributes is the default value.
   */
  items(defaultValues = false): [string, unknown][] {
    const data: [string, unknown][] = [];
    if (defaultValues || this._layer !== DEFAULT_LAYER) {
      data.push(["layer", this._layer]);
    }
    if (defaultValues || this._aciColor !== DEFAULT_ACI_COLOR) {
      data.push(["color", this._aciColor]);
    }
    if (this._trueColor !== null) {
      // absence is the default value
      data.push(["true_color", colors.rgb2int(this._trueColor)]);
    }
    if (defaultValues || this._linetype !== DEFAULT_LINETYPE) {
      data.push(["linetype", this._linetype]);
    }
    if (defaultValues || this._lineweight !== DEFAULT_LINEWEIGHT) {
      data.push(["lineweight", this.lineweight]);
    }
    if (this._transparency !== null) {
      // absence is the default value
      if (this._transparency === TRANSPARENCY_BYBLOCK) {
        data.push(["transparency", colors.TRANSPARENCY_BYBLOCK]);
      } else {
        data.push(["transparency", colors.float2transparency(this._transparency)]);
      }
    }
    if (defaultValues || this._ltscale !== DEFAULT_LTSCALE) {
      data.push(["ltscale", this._ltscale]);
    }
    return data;
  }

  /**
   * Returns the DXF attributes as a plain object, including the default values
   * if `defaultValues` is ``true``.
   */
  asdict(defaultValues = false): Record<string, unknown> {
    return Object.fromEntries(this.items(defaultValues));
  }

  get layer(): string {
    return this._layer;
  }
  set layer(name: string) {
    if (isValidLayerName(name)) {
      this._layer = name;
    } else {
      throw new DXFValueError(`invalid layer name '${name}'`);
    }
  }

  get color(): number {
    return this._aciColor;
  }
  set color(value: number) {
    if (isValidAciColor(value)) {
      this._aciColor = value;
    } else {
      throw new DXFValueError(`invalid ACI color value '${value}'`);
    }
  }

  get rgb(): RgbValue | null {
    return this._trueColor;
  }
  set rgb(value: RgbValue | null) {
    if (value === null || value === undefined) {
      this._trueColor = null;
    } else if (isValidRgb(Array.isArray(value) ? value : [...value])) {
      this._trueColor = value;
    } else {
      throw new DXFValueError(`invalid true color value '${value}'`);
    }
  }

  get linetype(): string {
    return this._linetype;
  }
  set linetype(name: string) {
    if (isValidTableName(name)) {
      this._linetype = name;
    } else {
      throw new DXFValueError(`invalid linetype name '${name}'`);
    }
  }

  get lineweight(): number {
    return this._lineweight;
  }
  set lineweight(value: number) {
    if (isValidLineweight(value)) {
      this._lineweight = value;
    } else {
      throw new DXFValueError(`invalid lineweight value '${value}'`);
    }
  }

  get transparency(): number | null {
    return this._transparency;
  }
  set transparency(value: number | null) {
    if (value === null || value === undefined) {
      this._transparency = null;
    } else if (value === TRANSPARENCY_BYBLOCK) {
      this._transparency = TRANSPARENCY_BYBLOCK;
    } else if (typeof value === "number" && value >= 0.0 && value <= 1.0) {
      this._transparency = value;
    } else {
      throw new DXFValueError(`invalid transparency value '${value}'`);
    }
  }

  get ltscale(): number {
    return this._ltscale;
  }
  set ltscale(value: number) {
    if (typeof value === "number" && value > 1e-6) {
      this._ltscale = value;
    } else {
      throw new DXFValueError(`invalid linetype scale value '${value}'`);
    }
  }

  /**
   * Load default DXF attributes from the HEADER section: `$CLAYER`, `$CECOLOR`,
   * `$CELTYPE`, `$CELWEIGHT`, `$CELTSCALE`.
   */
  static loadFromHeader(doc: Drawing): GfxAttribs {
    const header = doc.header;
    return new GfxAttribs({
      layer: header.get("$CLAYER", DEFAULT_LAYER) as string,
      color: header.get("$CECOLOR", DEFAULT_ACI_COLOR) as number,
      linetype: header.get("$CELTYPE", DEFAULT_LINETYPE) as string,
      lineweight: header.get("$CELWEIGHT", DEFAULT_LINEWEIGHT) as number,
      ltscale: header.get("$CELTSCALE", DEFAULT_LTSCALE) as number,
    });
  }

  /**
   * Write DXF attributes as default values to the HEADER section: `$CLAYER`
   * (if a layer table entry exists), `$CECOLOR`, `$CELTYPE` (if a linetype table
   * entry exists), `$CELWEIGHT`, `$CELTSCALE`.
   */
  writeToHeader(doc: Drawing): void {
    const header = doc.header;
    if (doc.layers.hasEntry(this.layer)) {
      header.set("$CLAYER", this.layer);
    }
    header.set("$CECOLOR", this.color);
    if (doc.linetypes.hasEntry(this.linetype)) {
      header.set("$CELTYPE", this.linetype);
    }
    header.set("$CELWEIGHT", this.lineweight);
    header.set("$CELTSCALE", this.ltscale);
  }

  /** Get the graphical attributes of an `entity` as a {@link GfxAttribs}. */
  static fromEntity(entity: DXFEntity): GfxAttribs {
    const fn = (entity as { graphicProperties?: () => Record<string, unknown> })
      .graphicProperties;
    if (typeof fn !== "function") {
      return new GfxAttribs();
    }
    return GfxAttribs.fromDict(fn.call(entity));
  }

  /**
   * Construct a {@link GfxAttribs} from a record of raw DXF values. Supported
   * keys: layer, color, true_color, rgb, linetype, lineweight, transparency,
   * ltscale.
   */
  static fromDict(d: Record<string, unknown>): GfxAttribs {
    const attribs = new GfxAttribs();
    if ("layer" in d) attribs.layer = d["layer"] as string;
    if ("color" in d) attribs.color = d["color"] as number;
    if ("linetype" in d) attribs.linetype = d["linetype"] as string;
    if ("lineweight" in d) attribs.lineweight = d["lineweight"] as number;
    if ("ltscale" in d) attribs.ltscale = d["ltscale"] as number;
    if ("rgb" in d) attribs.rgb = d["rgb"] as RgbValue | null;
    if ("true_color" in d) {
      attribs.rgb = colors.int2rgb(d["true_color"] as number);
    }
    if ("transparency" in d) {
      const transparency = d["transparency"] as number;
      // PORT: upstream distinguishes a `float` (0.0-1.0 transparency) from an
      // `int` (raw DXF value) by type; JS has only `number`, so a non-integer
      // value is treated as a float and an integer as a raw DXF value.
      if (!Number.isInteger(transparency)) {
        attribs.transparency = transparency;
      } else if (transparency === colors.TRANSPARENCY_BYBLOCK) {
        attribs.transparency = TRANSPARENCY_BYBLOCK;
      } else {
        attribs.transparency = colors.transparency2float(transparency);
      }
    }
    return attribs;
  }
}
