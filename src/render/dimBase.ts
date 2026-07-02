// Copyright (c) 2018-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/render/dim_base.py — the dimension-rendering
// foundation shared by every concrete dimension renderer (dim_linear,
// dim_curved, dim_radius, dim_diameter, dim_ordinate — W-F2 slice 2).
//
// PORT: following the sibling render file `mleaderRenderer.ts` and because the
// already-ported `DimStyleOverride` exposes snake_case methods that this module
// must call (`get_decimal_separator`, `get_arrow_names`, `pop`, `set_location`),
// the classes, methods and module functions here keep upstream's snake_case
// identifiers verbatim. This makes the port 1:1 with `dim_base.py` and lets the
// slice-2 concrete renderers translate mechanically. Class names are unchanged
// per CONVENTIONS.md.
//
// PORT: text width is measured exactly like upstream — `len(text) * char_width`
// (`Measurement.text_width`) and `count * ...` (`Tolerance.get_text_width`).
// Upstream has a `# todo: use matplotlib support` here and does NOT use the
// fonts shim / MonospaceFont for dimension text width, so neither do we.
import {
  Vec2,
  Vec3,
  Z_AXIS,
  type UVec,
} from "../math/vector.js";
import { UCS, PassTroughUCS } from "../math/ucs.js";
import { xround } from "../math/index.js";
import { ConstructionLine } from "../math/line.js";
import { ConstructionArc } from "../math/arc.js";
import { ConstructionBox } from "../math/box.js";
import * as constMod from "../lldxf/const.js";
import { DXFValueError, DXFUndefinedBlockError } from "../lldxf/const.js";
import { TextEntityAlignment } from "../enums.js";
import { suppressZeros } from "../tools/utils.js";
import { ARROWS } from "./arrows.js";
import { VirtualLayout } from "../layouts/base.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { Dimension } from "../entities/dimension.js";
import type { DimStyleOverride } from "../entities/dimstyleoverride.js";

// PORT: upstream reads this from `ezdxf._options.default_dimension_text_style`.
// The minimal `options.ts` port omits that INI-backed field, so the default is
// pinned here to upstream's value (const.py DEFAULT_DIMENSION_TEXT_STYLE).
const DEFAULT_DIMENSION_TEXT_STYLE = "OpenSansCondensed-Light";

const TAU = Math.PI * 2;

// PORT: the layout the geometry writes into. Upstream types this as
// `GenericLayoutType`; here it is the graphics factory base shared by every
// layout / block layout.
type GenericLayoutType = CreatorInterface;

// PORT: structural view of the DXF document needed by this module.
interface TextStyleLike {
  dxf: { get(key: string, def?: unknown): unknown };
  getDxfAttrib(key: string, def?: unknown): unknown;
}
interface DimDoc {
  dxfversion: string;
  tables: {
    styles: { contains(name: string): boolean; get(name: string): TextStyleLike };
  };
  blocks: { has(name: string): boolean };
}

// ---------------------------------------------------------------------------
// Python float formatting helpers
// ---------------------------------------------------------------------------

// PORT: Python `"{:.Nf}".format(value)` (N = ndigits) and `"{:f}".format(value)`
// for ndigits === null (6 decimal places). `toFixed` rounds half-up on exact
// ties whereas CPython rounds half-to-even; float inputs make exact ties
// vanishingly rare and none occur in the test suite, so this is faithful in
// practice.
function py_format_f(value: number, ndigits: number | null): string {
  if (ndigits === null) {
    return value.toFixed(6);
  }
  return value.toFixed(ndigits);
}

function replace_first(s: string, search: string, repl: string): string {
  const idx = s.indexOf(search);
  if (idx < 0) {
    return s;
  }
  return s.slice(0, idx) + repl + s.slice(idx + search.length);
}

// ---------------------------------------------------------------------------

/** Text boundaries representation. */
export class TextBox extends ConstructionBox {
  constructor(
    center: Vec2 = new Vec2(0, 0),
    width = 0.0,
    height = 0.0,
    angle = 0.0,
    hgap = 0.0, // horizontal gap - width
    vgap = 0.0, // vertical gap - height
  ) {
    super(center, width + 2.0 * hgap, height + 2.0 * vgap, angle);
  }
}

export const PLUS_MINUS = "±";
const _TOLERANCE_COMMON = (align: number, txt: string, fac: number): string =>
  `\\A${align};${txt}{\\H${fac.toFixed(2)}x;`;
function TOLERANCE_TEMPLATE1(
  align: number,
  txt: string,
  fac: number,
  tol: string,
): string {
  return _TOLERANCE_COMMON(align, txt, fac) + `${tol}}`;
}
function TOLERANCE_TEMPLATE2(
  align: number,
  txt: string,
  fac: number,
  upr: string,
  lwr: string,
): string {
  return _TOLERANCE_COMMON(align, txt, fac) + `\\S${upr}^ ${lwr};}`;
}
function LIMITS_TEMPLATE(upr: string, lwr: string, fac: number): string {
  return `{\\H${fac.toFixed(2)}x;\\S${upr}^ ${lwr};}`;
}

export function OptionalVec2(v: UVec | null | undefined): Vec2 | null {
  if (v !== null && v !== undefined) {
    return new Vec2(v);
  } else {
    return null;
  }
}

export function sign_char(value: number): string {
  if (value < 0.0) {
    return "-";
  } else if (value > 0) {
    return "+";
  } else {
    return " ";
  }
}

export function format_text(
  value: number,
  dimrnd: number | null = null,
  dimdec: number | null = 2,
  dimzin = 0,
  dimdsep = ".",
): string {
  if (dimrnd !== null) {
    value = xround(value, dimrnd);
  }

  let ndigits: number | null;
  if (dimdec === null) {
    ndigits = null;
    // Remove pending zeros for undefined decimal places:
    // '{:f}'.format(0) -> '0.000000'
    dimzin = dimzin | 8;
  } else {
    ndigits = dimdec;
  }
  let text = py_format_f(value, ndigits);

  const leading = Boolean(dimzin & 4);
  const pending = Boolean(dimzin & 8);
  text = suppressZeros(text, leading, pending);
  if (dimdsep !== ".") {
    text = text.replace(/\./g, dimdsep);
  }
  return text;
}

export function apply_dimpost(text: string, dimpost: string): string {
  if (dimpost.includes("<>")) {
    return replace_first(dimpost, "<>", text);
  } else {
    throw new DXFValueError(`Invalid dimpost string: "${dimpost}"`);
  }
}

export class Tolerance {
  // and Limits
  text_width_factor: number;
  dim_scale: number;
  has_tolerance: boolean;
  has_limits: boolean;
  text_scale_factor: number;
  text_decimal_separator: string;
  line_spacing: number;
  minimum: number;
  maximum: number;
  decimal_places: number;
  valign: number;
  suppress_zeros: number;
  text: string;
  text_height: number;
  text_width: number;
  text_upper: string;
  text_lower: string;
  char_height: number;

  constructor(
    dim_style: DimStyleOverride,
    cap_height = 1.0,
    width_factor = 1.0,
    dim_scale = 1.0,
  ) {
    this.text_width_factor = width_factor;
    this.dim_scale = dim_scale;
    const get = (attr: string, def?: unknown): unknown => dim_style.get(attr, def);
    // Appends tolerances to dimension text.
    // enabling DIMTOL disables DIMLIM.
    this.has_tolerance = Boolean(get("dimtol", 0));
    this.has_limits = false;
    if (!this.has_tolerance) {
      // Limits generates dimension limits as the default text.
      this.has_limits = Boolean(get("dimlim", 0));
    }

    // Scale factor for the text height of fractions and tolerance values
    // relative to the dimension text height
    this.text_scale_factor = get("dimtfac", 0.5) as number;

    this.text_decimal_separator = dim_style.get_decimal_separator();

    // Default MTEXT line spacing for tolerances (BricsCAD)
    this.line_spacing = 1.35;

    // Sets the minimum (or lower) tolerance limit for dimension text when
    // DIMTOL or DIMLIM is on. DIMTM accepts signed values.
    this.minimum = get("dimtm", 0.0) as number;

    // Sets the maximum (or upper) tolerance limit for dimension text when
    // DIMTOL or DIMLIM is on. DIMTP accepts signed values.
    this.maximum = get("dimtp", 0.0) as number;

    // Number of decimal places to display in tolerance values
    // Same value for linear and angular measurements!
    this.decimal_places = get("dimtdec", 2) as number;

    // Vertical justification for tolerance values relative to the nominal
    // dimension text: 0 = Bottom, 1 = Middle, 2 = Top
    this.valign = get("dimtolj", 0) as number;

    // Same as DIMZIN for tolerances (self.text_suppress_zeros)
    // Same value for linear and angular measurements!
    this.suppress_zeros = get("dimtzin", 0) as number;
    this.text = "";
    this.text_height = 0.0;
    this.text_width = 0.0;
    this.text_upper = "";
    this.text_lower = "";
    this.char_height = cap_height * this.text_scale_factor * this.dim_scale;
    if (this.has_tolerance) {
      this.init_tolerance();
    } else if (this.has_limits) {
      this.init_limits();
    }
  }

  get enabled(): boolean {
    return this.has_tolerance || this.has_limits;
  }

  disable(): void {
    this.has_tolerance = false;
    this.has_limits = false;
  }

  init_tolerance(): void {
    // The tolerance values are stored in the dimension style, they are
    // independent from the actual measurement:
    // Single tolerance value +/- value
    if (this.minimum === this.maximum) {
      this.text_height = this.char_height;
      this.text_width = this.get_text_width(this.text, this.text);
    } else {
      // 2 stacked values: +upper tolerance <above> -lower tolerance
      // requires 2 text lines
      this.text_height = this.char_height + this.text_height * this.line_spacing;
      this.text_width = this.get_text_width(this.text_upper, this.text_lower);
    }
    this.update_tolerance_text(this.maximum, this.minimum);
  }

  update_tolerance_text(tol_upper: number, tol_lower: number): void {
    if (tol_upper === tol_lower) {
      this.text = PLUS_MINUS + this.format_text(Math.abs(tol_upper));
    } else {
      this.text_upper = sign_char(tol_upper) + this.format_text(Math.abs(tol_upper));
      this.text_lower =
        sign_char(tol_lower * -1) + this.format_text(Math.abs(tol_lower));
    }
  }

  init_limits(): void {
    // self.text is always an empty string (default value)
    // Limit text are always 2 stacked numbers and requires the actual
    // measurement!
    this.text_height = this.char_height + this.text_height * this.line_spacing;
  }

  format_text(value: number): string {
    // dimpost is not applied to limits or tolerances!
    return format_text(
      value,
      null,
      this.decimal_places,
      this.suppress_zeros,
      this.text_decimal_separator,
    );
  }

  get_text_width(upr: string, lwr: string): number {
    // Returns the text width of the tolerance (upr/lwr) in drawing units.
    // todo: use matplotlib support
    const count = Math.max(upr.length, lwr.length);
    return this.text_height * this.text_width_factor * count;
  }

  compile_mtext(text: string): string {
    if (this.has_tolerance) {
      let align = Math.max(Math.trunc(this.valign), 0);
      align = Math.min(align, 2);
      if (!this.text) {
        text = TOLERANCE_TEMPLATE2(
          align,
          text,
          this.text_scale_factor,
          this.text_upper,
          this.text_lower,
        );
      } else {
        text = TOLERANCE_TEMPLATE1(align, text, this.text_scale_factor, this.text);
      }
    } else if (this.has_limits) {
      text = LIMITS_TEMPLATE(this.text_upper, this.text_lower, this.text_scale_factor);
    }
    return text;
  }

  update_limits(measurement: number): void {
    const upper_limit = measurement + this.maximum;
    const lower_limit = measurement - this.minimum;
    this.text_upper = this.format_text(upper_limit);
    this.text_lower = this.format_text(lower_limit);
    this.text_width = this.get_text_width(this.text_upper, this.text_lower);
  }
}

export class ExtensionLines {
  static default_lineweight: number = constMod.LINEWEIGHT_BYBLOCK;
  color: number;
  linetype1: string;
  linetype2: string;
  lineweight: number;
  suppress1: boolean;
  suppress2: boolean;
  extension_above: number;
  offset: number;
  has_fixed_length: boolean;
  length_below: number;

  constructor(dim_style: DimStyleOverride, default_color: number, scale: number) {
    const get = (attr: string, def?: unknown): unknown => dim_style.get(attr, def);
    this.color = get("dimclre", default_color) as number; // ACI
    this.linetype1 = get("dimltex1", "") as string;
    this.linetype2 = get("dimltex2", "") as string;
    this.lineweight = get("dimlwe", ExtensionLines.default_lineweight) as number;
    this.suppress1 = Boolean(get("dimse1", 0));
    this.suppress2 = Boolean(get("dimse2", 0));

    // Extension of extension line above the dimension line, in extension
    // line direction in most cases perpendicular to dimension line (oblique!)
    this.extension_above = (get("dimexe", 0.0) as number) * scale;

    // Distance of extension line from the measurement point in extension
    // line direction
    this.offset = (get("dimexo", 0.0) as number) * scale;

    // Fixed length extension line, length above dimension line is still
    // self.ext_line_extension
    this.has_fixed_length = Boolean(get("dimfxlon", 0));

    // Length below the dimension line:
    this.length_below = (get("dimfxl", this.extension_above) as number) * scale;
  }

  dxfattribs(num = 1): Record<string, unknown> {
    // Returns default dimension line DXF attributes as dict.
    const attribs: Record<string, unknown> = { color: this.color };
    let linetype: string;
    if (num === 1) {
      linetype = this.linetype1;
    } else if (num === 2) {
      linetype = this.linetype2;
    } else {
      throw new RangeError(`invalid argument num:${num}`);
    }

    if (linetype) {
      attribs["linetype"] = linetype;
    }
    if (this.lineweight !== ExtensionLines.default_lineweight) {
      attribs["lineweight"] = this.lineweight;
    }
    return attribs;
  }
}

export class DimensionLine {
  static default_lineweight: number = constMod.LINEWEIGHT_BYBLOCK;
  color: number;
  extension: number;
  linetype: string;
  lineweight: number;
  suppress1: boolean;
  suppress2: boolean;
  has_dim_line_if_text_outside: boolean;

  constructor(dim_style: DimStyleOverride, default_color: number, scale: number) {
    const get = (attr: string, def?: unknown): unknown => dim_style.get(attr, def);
    this.color = get("dimclrd", default_color) as number; // ACI

    // Dimension line extension, along the dimension line direction ('left'
    // and 'right')
    this.extension = (get("dimdle", 0.0) as number) * scale;
    this.linetype = get("dimltype", "") as string;
    this.lineweight = get("dimlwd", DimensionLine.default_lineweight) as number;

    // Suppress first part of the dimension line
    this.suppress1 = Boolean(get("dimsd1", 0));

    // Suppress second part of the dimension line
    this.suppress2 = Boolean(get("dimsd2", 0));

    // Controls whether a dimension line is drawn between the extension lines
    // even when the text is placed outside.
    // not supported yet - ezdxf behaves like option 1
    this.has_dim_line_if_text_outside = Boolean(get("dimtofl", 1));
  }

  dxfattribs(): Record<string, unknown> {
    // Returns default dimension line DXF attributes as dict.
    const attribs: Record<string, unknown> = { color: this.color };
    if (this.linetype) {
      attribs["linetype"] = this.linetype;
    }
    if (this.lineweight !== DimensionLine.default_lineweight) {
      attribs["lineweight"] = this.lineweight;
    }
    return attribs;
  }
}

export class Arrows {
  color: number;
  tick_size: number;
  arrow1_name: string;
  arrow2_name: string;
  arrow_size: number;
  suppress1: boolean;
  suppress2: boolean;

  constructor(dim_style: DimStyleOverride, color: number, scale: number) {
    const get = (attr: string, def?: unknown): unknown => dim_style.get(attr, def);
    this.color = get("dimclrd", color) as number;
    this.tick_size = (get("dimtsz", 0.0) as number) * scale;
    this.arrow1_name = ""; // empty string is a closed filled arrow
    this.arrow2_name = ""; // empty string is a closed filled arrow
    this.arrow_size = (get("dimasz", 0.25) as number) * scale;
    this.suppress1 = false; // ezdxf only
    this.suppress2 = false; // ezdxf only

    if (this.tick_size > 0.0) {
      // Use oblique strokes as 'arrows', disables usual 'arrows' and user
      // defined blocks tick size is per definition double the size of
      // arrow size adjust arrow size to reuse the 'oblique' arrow block
      this.arrow_size = this.tick_size * 2.0;
    } else {
      // Arrow name or block name if user defined arrow
      [this.arrow1_name, this.arrow2_name] = dim_style.get_arrow_names();
    }
  }

  get has_ticks(): boolean {
    return this.tick_size > 0.0;
  }

  dxfattribs(): Record<string, unknown> {
    return { color: this.color };
  }
}

export abstract class Measurement {
  // update this values in method Measurement.update()
  raw_value = 0.0; // raw measured value
  value = 0.0; // scaled measured value
  text = ""; // Final formatted dimension text

  user_location: Vec2 | null;
  relative_user_location: boolean;
  text_shift_h: number;
  text_shift_v: number;
  text_attachment_point: number;
  horizontal_direction: number | null;
  measurement_factor: number;
  text_style_name: string;
  text_height: number;
  text_width_factor: number;
  stored_dim_text: string;
  text_gap: number;
  user_text_rotation: number;
  text_rotation: number;
  text_color: number;
  text_round: number | null;
  decimal_places: number;
  angular_decimal_places: number;
  suppress_zeros: number;
  angular_suppress_zeros: number;
  decimal_separator: string;
  text_post_process_format: string;
  text_fill: number;
  text_fill_color: number;
  text_box_fill_scale: number;
  text_halign: number;
  text_valign: number;
  text_vertical_position: number;
  text_movement_rule: number;
  has_leader: boolean;
  text_inside_horizontal: boolean;
  text_outside_horizontal: boolean;
  force_text_inside: boolean;
  text_fitting_rule: number;
  length_unit: number;
  fraction_format: number;
  angle_units: number;
  has_arc_length_prefix: boolean;
  text_is_outside: boolean;
  text_location: Vec2;
  is_wide_text: boolean;
  has_upside_down_correction: boolean;

  constructor(dim_style: DimStyleOverride, color: number, scale: number) {
    const dimension = dim_style.dimension;
    const doc = dimension.doc as unknown as DimDoc;
    if (doc === null || doc === undefined) {
      throw new Error("valid DXF document required");
    }

    // ezdxf specific attributes beyond DXF reference, therefore not stored
    // in the DXF file (DSTYLE).

    // User location override as UCS coordinates, stored as text_midpoint in
    // the DIMENSION entity
    this.user_location = OptionalVec2(
      dim_style.pop("user_location", null) as UVec | null,
    );

    // User location override relative to dimline center if True
    this.relative_user_location = dim_style.pop(
      "relative_user_location",
      false,
    ) as boolean;

    // Shift text away from default text location - implemented as user
    // location override without leader
    // Shift text along in text direction:
    this.text_shift_h = dim_style.pop("text_shift_h", 0.0) as number;
    // Shift text perpendicular to text direction:
    this.text_shift_v = dim_style.pop("text_shift_v", 0.0) as number;
    // End of ezdxf specific attributes

    const get = (attr: string, def?: unknown): unknown => dim_style.get(attr, def);
    // ezdxf locates attachment points always in the text center.
    // Fixed predefined value for ezdxf rendering:
    this.text_attachment_point = 5;

    // Ignored by ezdxf:
    this.horizontal_direction = dimension.getDxfAttrib(
      "horizontal_direction",
      null,
    ) as number | null;

    // Dimension measurement factor:
    this.measurement_factor = get("dimlfac", 1.0) as number;

    // Text style
    let style_name = get("dimtxsty", DEFAULT_DIMENSION_TEXT_STYLE) as string;
    if (!doc.tables.styles.contains(style_name)) {
      style_name = "Standard";
    }
    this.text_style_name = style_name;
    const text_style = get_text_style(doc, style_name);
    this.text_height = get_char_height(dim_style, text_style) * scale;
    this.text_width_factor = text_style.getDxfAttrib("width", 1.0) as number;
    this.stored_dim_text = dimension.dxf.text as string;

    // text_gap: gap between dimension line an dimension text
    this.text_gap = (get("dimgap", 0.625) as number) * scale;

    // User defined text rotation - overrides everything:
    this.user_text_rotation = dimension.getDxfAttrib(
      "text_rotation",
      null,
    ) as number;
    // calculated text rotation
    this.text_rotation = this.user_text_rotation;
    this.text_color = get("dimclrt", color) as number; // ACI
    this.text_round = get("dimrnd", null) as number | null;
    this.decimal_places = get("dimdec", 2) as number;
    this.angular_decimal_places = get("dimadec", 2) as number;

    // Controls the suppression of zeros in the primary unit value.
    this.suppress_zeros = get("dimzin", 8) as number;

    // special setting for angular dimensions  (dimzin << 2) & 3
    this.angular_suppress_zeros = get("dimazin", 2) as number;

    // decimal separator char, default is ",":
    this.decimal_separator = dim_style.get_decimal_separator();

    this.text_post_process_format = get("dimpost", "") as string;
    // text_fill: 0 = None, 1 = Background, 2 = DIMTFILLCLR
    this.text_fill = get("dimtfill", 0) as number;
    this.text_fill_color = get("dimtfillclr", 1) as number; // ACI
    this.text_box_fill_scale = 1.1;

    // text_halign: 0 = center, 1 = left, 2 = right, 3 = above ext1, 4 = above ext2
    this.text_halign = get("dimjust", 0) as number;

    // text_valign: 0 = center, 1 = above, 2 = farthest away?, 3 = JIS, 4 = below
    // Options 2, 3 are ignored by ezdxf
    this.text_valign = get("dimtad", 0) as number;

    // Controls the vertical position of dimension text above or below the
    // dimension line, when DIMTAD = 0.
    this.text_vertical_position = get("dimtvp", 0.0) as number;

    // Move text freely:
    // 0 = Moves the dimension line with dimension text
    // 1 = Adds a leader when dimension text is moved
    // 2 = Allows text to be moved freely without a leader
    this.text_movement_rule = get("dimtmove", 2) as number;

    this.has_leader =
      this.user_location !== null && this.text_movement_rule === 1;

    // text_rotation is 0 if dimension text is 'inside', ezdxf defines
    // 'inside' as at the default text location:
    this.text_inside_horizontal = get("dimtih", 0) as boolean;

    // text_rotation is 0 if dimension text is 'outside', ezdxf defines
    // 'outside' as NOT at the default text location:
    this.text_outside_horizontal = get("dimtoh", 0) as boolean;

    // Force text location 'inside', even if the text should be moved 'outside':
    this.force_text_inside = Boolean(get("dimtix", 0));

    // How dimension text and arrows are arranged when space is not sufficient
    // not supported - ezdxf behaves like 2
    this.text_fitting_rule = get("dimatfit", 2) as number;

    // Units for all dimension types except Angular.
    // not supported - ezdxf behaves like 2
    this.length_unit = get("dimlunit", 2) as number;

    // Fraction format when DIMLUNIT is set to 4 (Architectural) or 5 (Fractional).
    this.fraction_format = get("dimfrac", 0) as number; // not supported

    // Units format for angular dimensions
    this.angle_units = get("dimaunit", 0) as number;

    this.has_arc_length_prefix = false;
    if (get("dimarcsym", 2) === 0) {
      this.has_arc_length_prefix = true;
    }

    // Text_outside is only True if really placed outside of default text location
    this.text_is_outside = false;

    // Final calculated or overridden dimension text location
    this.text_location = new Vec2(0, 0);

    // True if dimension text doesn't fit between extension lines
    this.is_wide_text = false;

    // Text rotation was corrected to make upside down text better readable
    this.has_upside_down_correction = false;
  }

  get text_is_inside(): boolean {
    return !this.text_is_outside;
  }

  get has_relative_text_movement(): boolean {
    return Boolean(this.text_shift_h || this.text_shift_v);
  }

  apply_text_shift(location: Vec2, text_rotation: number): Vec2 {
    // Add text_shift_h and text_shift_v to point `location`, shifting along
    // and perpendicular to text orientation defined by `text_rotation`.
    const shift_vec = new Vec2(this.text_shift_h, this.text_shift_v);
    location = location.add(shift_vec.rotateDeg(text_rotation));
    return location;
  }

  get vertical_placement(): number {
    // Returns vertical placement of dimension text as 1 for above, 0 for
    // center and -1 for below dimension line.
    if (this.text_valign === 0) {
      return 0;
    } else if (this.text_valign === 4) {
      return -1;
    } else {
      return 1;
    }
  }

  text_vertical_distance(): number {
    // Returns the vertical distance for dimension line to text midpoint.
    // Positive values are above the line, negative values are below the line.
    if (this.text_valign === 0) {
      return this.text_height * this.text_vertical_position;
    } else {
      return (this.text_height / 2.0 + this.text_gap) * this.vertical_placement;
    }
  }

  text_width(text: string): number {
    // Return width of `text` in drawing units.
    // todo: use matplotlib support
    const char_width = this.text_height * this.text_width_factor;
    return text.length * char_width;
  }

  text_override(measurement: number): string {
    // Create dimension text for `measurement` in drawing units and applies
    // text overriding properties.
    const text = this.stored_dim_text;
    if (text === " ") {
      // suppresses text
      return "";
    }
    const formatted_measurement = this.format_text(measurement);
    if (text) {
      // only replace the first "<>", like BricsCAD
      return replace_first(text, "<>", formatted_measurement);
    }
    return formatted_measurement;
  }

  location_override(location: UVec, leader = false, relative = false): void {
    // Set user defined dimension text location. ezdxf defines a user
    // defined location per definition as 'outside'.
    this.user_location = new Vec2(location);
    this.text_movement_rule = leader ? 1 : 2;
    this.relative_user_location = relative;
    this.text_is_outside = true;
  }

  dxfattribs(): Record<string, unknown> {
    return { color: this.text_color };
  }

  // Update raw measurement value, scaled measurement value and dimension text.
  abstract update(raw_measurement_value: number): void;

  // Rounding and text formatting of `value`, removes leading and trailing
  // zeros if necessary.
  abstract format_text(value: number): string;
}

export class LengthMeasurement extends Measurement {
  update(raw_measurement_value: number): void {
    // Update raw measurement value, scaled measurement value and dimension text.
    this.raw_value = raw_measurement_value;
    this.value = raw_measurement_value * this.measurement_factor;
    this.text = this.text_override(this.value);
  }

  format_text(value: number): string {
    // Rounding and text formatting of `value`, removes leading and trailing
    // zeros if necessary.
    let text = format_text(
      value,
      this.text_round,
      this.decimal_places,
      this.suppress_zeros,
      this.decimal_separator,
    );
    if (this.text_post_process_format) {
      text = apply_dimpost(text, this.text_post_process_format);
    }
    return text;
  }
}

/**
 * Geometry layout entities are located in the OCS defined by the extrusion
 * vector of the DIMENSION entity and the z-axis of the OCS point 'text_midpoint'
 * (group code 11).
 */
export class Geometry {
  dimension: Dimension;
  doc: DimDoc;
  dxfversion: string;
  supports_dxf_r2000: boolean;
  supports_dxf_r2007: boolean;
  ucs: UCS;
  extrusion: Vec3;
  requires_extrusion: boolean;
  layout: GenericLayoutType;
  private _text_box: TextBox;

  constructor(dimension: Dimension, ucs: UCS, layout: GenericLayoutType) {
    const doc = dimension.doc as unknown as DimDoc;
    if (doc === null || doc === undefined) {
      throw new Error("valid DXF document required");
    }
    this.dimension = dimension;
    this.doc = doc;
    this.dxfversion = this.doc.dxfversion;
    this.supports_dxf_r2000 = this.dxfversion >= "AC1015";
    this.supports_dxf_r2007 = this.dxfversion >= "AC1021";
    this.ucs = ucs;
    this.extrusion = ucs.uz;
    this.requires_extrusion = !this.extrusion.isclose(Z_AXIS);
    this.layout = layout;
    this._text_box = new TextBox();
  }

  get has_text_box(): boolean {
    return this._text_box.width > 0.0 && this._text_box.height > 0.0;
  }

  set_layout(layout: GenericLayoutType): void {
    this.layout = layout;
  }

  set_text_box(text_box: TextBox): void {
    this._text_box = text_box;
  }

  has_block(name: string): boolean {
    return this.doc.blocks.has(name);
  }

  add_arrow_blockref(
    name: string,
    insert: Vec2,
    size: number,
    rotation: number,
    dxfattribs: Record<string, unknown>,
  ): void {
    // OCS of the arrow blocks is defined by the DIMENSION entity!
    const insertOcs = this.ucs.toOcs(new Vec3(insert)).vec2;
    rotation = this.ucs.toOcsAngleDeg(rotation);
    this.layout.addArrowBlockref(name, insertOcs, size, rotation, dxfattribs);
  }

  add_blockref(
    name: string,
    insert: Vec2,
    rotation: number,
    dxfattribs: Record<string, unknown>,
  ): void {
    // OCS of the arrow blocks is defined by the DIMENSION entity!
    const insertOcs = this.ucs.toOcs(new Vec3(insert)).vec2;
    dxfattribs["rotation"] = this.ucs.toOcsAngleDeg(rotation);
    this.layout.addBlockref(name, insertOcs, dxfattribs);
  }

  add_text(
    text: string,
    pos: Vec2,
    rotation: number,
    dxfattribs: Record<string, unknown>,
  ): void {
    dxfattribs["rotation"] = this.ucs.toOcsAngleDeg(rotation);
    const entity = this.layout.addText(text, { dxfattribs });
    // OCS of the measurement text is defined by the DIMENSION entity!
    entity.setPlacement(
      this.ucs.toOcs(new Vec3(pos)).vec2,
      null,
      TextEntityAlignment.MIDDLE_CENTER,
    );
  }

  add_mtext(
    text: string,
    pos: Vec2,
    rotation: number,
    dxfattribs: Record<string, unknown>,
  ): void {
    // OCS of the measurement text is defined by the DIMENSION entity!
    dxfattribs["rotation"] = this.ucs.toOcsAngleDeg(rotation);
    dxfattribs["insert"] = this.ucs.toOcs(new Vec3(pos)).vec2;
    this.layout.addMtext(text, dxfattribs);
  }

  add_defpoints(points: Iterable<Vec2>): void {
    const attribs = {
      layer: "Defpoints",
    };
    for (const point of points) {
      // Despite the fact that the POINT entity has WCS coordinates,
      // the coordinates of defpoints in DIMENSION entities have OCS coordinates.
      const location = this.ucs.toOcs(new Vec3(point)).replace(undefined, undefined, 0.0);
      this.layout.addPoint(location, attribs);
    }
  }

  add_line(
    start: Vec2,
    end: Vec2,
    dxfattribs: Record<string, unknown>,
    remove_hidden_lines = false,
  ): void {
    // Add a LINE entity to the geometry layout. Removes parts of the line
    // hidden by dimension text if `remove_hidden_lines` is True.
    const to_ocs = (v: UVec): Vec3 => this.ucs.toOcs(v);
    const add_line_to_block = (s: Vec2, e: Vec2): void => {
      // LINE is handled like an OCS entity !?
      this.layout.addLine(to_ocs(new Vec3(s)).vec2, to_ocs(new Vec3(e)).vec2, dxfattribs);
    };

    const order = (a: Vec2, b: Vec2): [Vec2, Vec2] => {
      if (start.sub(a).magnitude < start.sub(b).magnitude) {
        return [a, b];
      } else {
        return [b, a];
      }
    };

    if (remove_hidden_lines && this.has_text_box) {
      const text_box = this._text_box;
      const start_inside = Number(text_box.isInside(start));
      const end_inside = Number(text_box.isInside(end));
      const inside = start_inside + end_inside;
      if (inside === 2) {
        // start and end inside text_box
        return; // do not draw line
      } else if (inside === 1) {
        // one point inside text_box or on a border line
        const intersection_points = text_box.intersect(new ConstructionLine(start, end));
        let p1: Vec2;
        if (intersection_points.length === 1) {
          // one point inside one point outside -> one intersection point
          p1 = intersection_points[0]!;
        } else {
          // second point on a text box border line
          [p1] = order(intersection_points[0]!, intersection_points[1]!);
        }
        const p2 = end_inside ? start : end;
        add_line_to_block(p1, p2);
        return;
      } else {
        const intersection_points = text_box.intersect(new ConstructionLine(start, end));
        if (intersection_points.length === 2) {
          // sort intersection points by distance to start point
          const [p1, p2] = order(intersection_points[0]!, intersection_points[1]!);
          // line[start-p1] - gap - line[p2-end]
          add_line_to_block(start, p1);
          add_line_to_block(p2, end);
          return;
        }
        // else: fall through
      }
    }
    add_line_to_block(start, end);
  }

  add_arc(
    center: Vec2,
    radius: number,
    start_angle: number,
    end_angle: number,
    dxfattribs: Record<string, unknown> | null = null,
    remove_hidden_lines = false,
  ): void {
    // Add a ARC entity to the geometry layout. Removes parts of the arc
    // hidden by dimension text if `remove_hidden_lines` is True.
    // angles are in radians.

    // OCS of the ARC is defined by the DIMENSION entity!
    const ocs_center = this.ucs.toOcs(new Vec3(center)).vec2;
    const ocs_angle = (a: number): number => this.ucs.toOcsAngleRad(a);
    const attribs = dxfattribs ?? {};
    const add_arc = (s: number, e: number): void => {
      // Add ARC entity to geometry block.
      this.layout.addArc(
        ocs_center,
        radius,
        radToDeg(ocs_angle(s)),
        radToDeg(ocs_angle(e)),
        true,
        attribs,
      );
    };

    if (remove_hidden_lines && this.has_text_box) {
      for (const [start, end] of visible_arcs(
        center,
        radius,
        start_angle,
        end_angle,
        this._text_box,
      )) {
        add_arc(start, end);
      }
    } else {
      add_arc(start_angle, end_angle);
    }
  }
}

function radToDeg(a: number): number {
  return (a * 180) / Math.PI;
}

function degToRad(a: number): number {
  return (a * Math.PI) / 180;
}

/** Base rendering class for DIMENSION entities. */
export class BaseDimensionRenderer {
  dimension: Dimension;
  geometry: Geometry;
  dim_style: DimStyleOverride;
  default_color: number;
  default_layer: string;
  dim_scale: number;
  dim_center_marks: number;
  measurement: Measurement;
  dimension_line: DimensionLine;
  arrows: Arrows;
  extension_lines: ExtensionLines;
  tol: Tolerance;

  constructor(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ) {
    this.dimension = dimension;
    this.geometry = this.init_geometry(dimension, ucs);

    // DimStyleOverride object, manages dimension style overriding
    if (override) {
      this.dim_style = override;
    } else {
      this.dim_style = new DimStyleOverrideCtor(dimension);
    }

    // ---------------------------------------------
    // GENERAL PROPERTIES
    // ---------------------------------------------
    this.default_color = this.dimension.dxf.color as number; // ACI
    this.default_layer = this.dimension.dxf.layer as string;

    const get = (attr: string, def?: unknown): unknown => this.dim_style.get(attr, def);
    // Overall scaling of DIMENSION entity:
    this.dim_scale = get("dimscale", 1.0) as number;
    if (Math.abs(this.dim_scale) < 1e-9) {
      this.dim_scale = 1.0;
    }

    // Controls drawing of circle or arc center marks and center lines.
    this.dim_center_marks = get("dimcen", 0) as number;

    this.measurement = this.init_measurement(this.default_color, this.dim_scale);
    this.dimension_line = this.init_dimension_line(this.default_color, this.dim_scale);
    this.arrows = this.init_arrows(this.default_color, this.dim_scale);
    // Suppress arrow rendering - ezdxf specific attributes!
    this.arrows.suppress1 = this.dim_style.pop("suppress_arrow1", false) as boolean;
    this.arrows.suppress2 = this.dim_style.pop("suppress_arrow2", false) as boolean;

    this.extension_lines = this.init_extension_lines(this.default_color, this.dim_scale);
    // tolerances have to be initialized after measurement:
    this.tol = this.init_tolerance(this.dim_scale, this.measurement);

    // Update text height
    this.measurement.text_height = Math.max(
      this.measurement.text_height,
      this.tol.text_height,
    );
  }

  init_geometry(dimension: Dimension, ucs: UCS | null = null): Geometry {
    return new Geometry(dimension, ucs ?? new PassTroughUCS(), new VirtualLayout());
  }

  init_tolerance(scale: number, measurement: Measurement): Tolerance {
    return new Tolerance(this.dim_style, measurement.text_height, measurement.text_width_factor, scale);
  }

  init_extension_lines(color: number, scale: number): ExtensionLines {
    return new ExtensionLines(this.dim_style, color, scale);
  }

  init_dimension_line(color: number, scale: number): DimensionLine {
    return new DimensionLine(this.dim_style, color, scale);
  }

  init_arrows(color: number, scale: number): Arrows {
    return new Arrows(this.dim_style, color, scale);
  }

  init_measurement(color: number, scale: number): Measurement {
    return new LengthMeasurement(this.dim_style, color, scale);
  }

  init_text_box(): TextBox {
    const measurement = this.measurement;
    return new TextBox(
      measurement.text_location,
      this.total_text_width(),
      measurement.text_height,
      measurement.text_rotation || 0.0,
      // The currently used monospaced abstract font, returns a too large
      // text width. Therefore, the horizontal text gap is ignored at all - yet!
      0.0,
      // Arbitrary choice to reduce the too large vertical gap!
      measurement.text_gap * 0.75,
    );
  }

  get_required_defpoint(name: string): Vec2 {
    return get_required_defpoint(this.dimension, name);
  }

  render(block: GenericLayoutType): void {
    // Block entities are located in the OCS defined by the extrusion vector
    // of the DIMENSION entity and the z-axis of the OCS point 'text_midpoint'.
    this.geometry.set_layout(block);
    // Tolerance requires MTEXT support, switch off rendering of tolerances
    // and limits
    if (!this.geometry.supports_dxf_r2000) {
      this.tol.disable();
    }
  }

  total_text_width(): number {
    let width = 0.0;
    const text = this.measurement.text;
    if (text) {
      if (this.tol.has_limits) {
        // only limits are displayed
        width = this.tol.text_width;
      } else {
        width = this.measurement.text_width(text);
        if (this.tol.has_tolerance) {
          width += this.tol.text_width;
        }
      }
    }
    return width;
  }

  default_attributes(): Record<string, unknown> {
    // Returns default DXF attributes as dict.
    return {
      layer: this.default_layer,
      color: this.default_color,
    };
  }

  location_override(location: UVec, leader = false, relative = false): void {
    // Set user defined dimension text location. ezdxf defines a user
    // defined location per definition as 'outside'.
    this.dim_style.set_location(location, leader, relative);
    this.measurement.location_override(location, leader, relative);
  }

  add_line(
    start: Vec2,
    end: Vec2,
    dxfattribs: Record<string, unknown> | null,
    remove_hidden_lines = false,
  ): void {
    // Add a LINE entity to the dimension BLOCK.
    const attribs = this.default_attributes();
    if (dxfattribs) {
      Object.assign(attribs, dxfattribs);
    }
    // PORT: upstream passes the ORIGINAL `dxfattribs` (not the merged
    // `attribs`) to `geometry.add_line` — replicated verbatim, incl. the quirk.
    this.geometry.add_line(start, end, (dxfattribs ?? {}) as Record<string, unknown>, remove_hidden_lines);
  }

  add_arc(
    center: Vec2,
    radius: number,
    start_angle: number,
    end_angle: number,
    dxfattribs: Record<string, unknown> | null = null,
    remove_hidden_lines = false,
  ): void {
    // Add a ARC entity to the geometry layout. angles are in radians.
    const attribs = this.default_attributes();
    if (dxfattribs) {
      Object.assign(attribs, dxfattribs);
    }
    this.geometry.add_arc(center, radius, start_angle, end_angle, attribs, remove_hidden_lines);
  }

  add_blockref(
    name: string,
    insert: Vec2,
    rotation: number,
    scale: number,
    dxfattribs: Record<string, unknown> | null,
  ): void {
    // Add block references and standard arrows to the dimension BLOCK.
    const attribs = this.default_attributes();
    if (dxfattribs) {
      Object.assign(attribs, dxfattribs);
    }

    if (ARROWS.contains(name)) {
      // generates automatically BLOCK definitions for arrows if needed
      this.geometry.add_arrow_blockref(name, insert, scale, rotation, attribs);
    } else {
      if (name === null || name === undefined || !this.geometry.has_block(name)) {
        throw new DXFUndefinedBlockError(`Undefined block: "${name}"`);
      }
      if (scale !== 1.0) {
        attribs["xscale"] = scale;
        attribs["yscale"] = scale;
      }
      this.geometry.add_blockref(name, insert, rotation, attribs);
    }
  }

  add_text(
    text: string,
    pos: Vec2,
    rotation: number,
    dxfattribs: Record<string, unknown> | null,
  ): void {
    // Add TEXT (DXF R12) or MTEXT (DXF R2000+) entity to the dimension BLOCK.
    const geometry = this.geometry;
    const measurement = this.measurement;
    const attribs = this.default_attributes();
    attribs["style"] = measurement.text_style_name;
    attribs["color"] = measurement.text_color;

    if (geometry.supports_dxf_r2000) {
      // use MTEXT entity
      attribs["char_height"] = measurement.text_height;
      attribs["attachment_point"] = measurement.text_attachment_point;
      if (measurement.text_fill) {
        attribs["box_fill_scale"] = measurement.text_box_fill_scale;
        attribs["bg_fill_color"] = measurement.text_fill_color;
        attribs["bg_fill"] = measurement.text_fill === 1 ? 3 : 1;
      }

      if (dxfattribs) {
        Object.assign(attribs, dxfattribs);
      }
      geometry.add_mtext(text, pos, rotation, attribs);
    } else {
      // use TEXT entity
      attribs["height"] = measurement.text_height;
      if (dxfattribs) {
        Object.assign(attribs, dxfattribs);
      }
      geometry.add_text(text, pos, rotation, attribs);
    }
  }

  add_leader(p1: Vec2, p2: Vec2, p3: Vec2): void {
    // Add simple leader line from p1 to p2 to p3.
    // use only  color and ignore linetype!
    const dxfattribs = { color: this.dimension_line.color };
    this.add_line(p1, p2, dxfattribs);
    this.add_line(p2, p3, dxfattribs);
  }

  transform_ucs_to_wcs(): void {
    // Transforms dimension definition points into WCS or if required into OCS.
    // Can not be called in constructor, because inherited classes may need
    // unmodified values.
  }

  finalize(): void {
    this.transform_ucs_to_wcs();
    if (this.geometry.requires_extrusion) {
      this.dimension.dxf.extrusion = this.geometry.extrusion;
    }
  }
}

// PORT: `DimStyleOverride` is imported as a type above (for signatures) and as a
// value here (needed by `BaseDimensionRenderer.__init__` when no override is
// passed). Imported lazily-bound to avoid a value/type import clash.
import { DimStyleOverride as DimStyleOverrideCtor } from "../entities/dimstyleoverride.js";

export function order_leader_points(p1: Vec2, p2: Vec2, p3: Vec2): [Vec2, Vec2] {
  if (p1.sub(p2).magnitude > p1.sub(p3).magnitude) {
    return [p3, p2];
  } else {
    return [p2, p3];
  }
}

export function get_center_leader_points(
  target_point: Vec2,
  text_box: TextBox,
  leg_length: number,
): [Vec2, Vec2] {
  // Returns the leader points of the "leg" for a vertical centered leader.
  const [c0, c1, c2, c3] = text_box.corners as readonly [Vec2, Vec2, Vec2, Vec2];
  //              c3-------c2
  // left leg /---x  text  x---\ right leg
  //         /    c0-------c1   \
  const left_center = c0.lerp(c3);
  const right_center = c1.lerp(c2);
  let connection_point = left_center;
  let leg_vector = c0.sub(c1).normalize(leg_length);
  if (target_point.distance(left_center) > target_point.distance(right_center)) {
    connection_point = right_center;
    leg_vector = leg_vector.negate();
  }
  // leader line: target_point -> leg_point -> connection_point
  // The text gap between the text and the connection point is already included
  // in the text_box corners! Do not order leader points!
  return [connection_point.add(leg_vector), connection_point];
}

export function get_required_defpoint(dim: Dimension, name: string): Vec2 {
  const dxf = dim.dxf;
  if (dxf.hasattr(name)) {
    // has to exist, ignore default value!
    return new Vec2(dxf.get(name) as UVec);
  }
  throw new constMod.DXFMissingDefinitionPoint(name);
}

export function visible_arcs(
  center: Vec2,
  radius: number,
  start_angle: number,
  end_angle: number,
  box: ConstructionBox,
): Array<[number, number]> {
  // Returns the visible parts of an arc intersecting with a construction box
  // as (start angle, end angle) tuples. Angles are in radians.
  const intersection_angles: number[] = []; // angles are in the range 0 to 2pi
  start_angle = pyModTau(start_angle);
  end_angle = pyModTau(end_angle);
  const arc = new ConstructionArc(
    center,
    radius,
    radToDeg(start_angle),
    radToDeg(end_angle),
  );
  for (const line of box.borderLines()) {
    for (const intersection_point of arc.intersectLine(line)) {
      const angle = pyModTau(intersection_point.sub(center).angle);
      if (intersection_angles.length === 0) {
        intersection_angles.push(angle);
      } else if (!isCloseDefault(intersection_angles[intersection_angles.length - 1]!, angle)) {
        // new angle should be different than the last added angle:
        intersection_angles.push(angle);
      }
    }
  }
  // Arc has to intersect the box in exact two locations!
  if (intersection_angles.length === 2) {
    let angles = intersection_angles;
    if (start_angle > end_angle) {
      // arc passes 0 degrees
      angles = angles.map((a) => (a >= start_angle ? a : a + TAU));
    }
    angles.sort((a, b) => a - b);
    return [
      [start_angle, angles[0]!],
      [angles[1]!, end_angle],
    ];
  } else {
    // Ignore cases where the start- or the end point is inside the box.
    // Ignore cases where the box touches the arc in one point.
    return [[start_angle, end_angle]];
  }
}

function pyModTau(a: number): number {
  // Python `a % math.tau` — always in [0, tau) for finite a.
  const r = a % TAU;
  return r < 0 ? r + TAU : r;
}

function isCloseDefault(a: number, b: number): boolean {
  // math.isclose default: rel_tol=1e-9, abs_tol=0.0
  return Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
}

export function get_text_style(doc: DimDoc, name: string): TextStyleLike {
  if (doc === null || doc === undefined) {
    throw new Error("valid DXF document required");
  }
  const get_style = (n: string): TextStyleLike => doc.tables.styles.get(n);
  try {
    return get_style(name);
  } catch (e) {
    if (e instanceof constMod.DXFTableEntryError) {
      return get_style("Standard");
    }
    throw e;
  }
}

export function get_char_height(
  dim_style: DimStyleOverride,
  text_style: TextStyleLike,
): number {
  // Unscaled character height defined by text style or DIMTXT.
  let height = text_style.dxf.get("height", 0.0) as number;
  if (height === 0.0) {
    // variable text height (not fixed)
    height = dim_style.get("dimtxt", 1.0) as number;
  }
  return height;
}

export function compile_mtext(measurement: Measurement, tol: Tolerance): string {
  let text = measurement.text;
  if (tol.enabled) {
    text = tol.compile_mtext(text);
  }
  return text;
}

// PORT: `degToRad` kept for slice-2 renderers that convert degrees to radians.
export { degToRad };
