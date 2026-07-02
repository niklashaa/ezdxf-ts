// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/render/dim_curved.py — the angular (two-line,
// three-point) and arc-length dimension renderers (W-F2 slice 2).
//
// PORT: like the sibling `dimBase.ts`, this module keeps upstream's snake_case
// identifiers verbatim so the concrete renderers stay a 1:1 translation of the
// Python source and can call the (snake_case) `BaseDimensionRenderer` API.
//
// PORT: upstream sets the required definition points (`leg1_start`, …) as
// instance attributes BEFORE calling `super().__init__()`, so the base
// constructor chain (which calls the overridden `get_center_of_arc()` etc.) can
// read them. TypeScript forbids using `this` before `super()`, so those
// definition points are exposed as getters reading directly from
// `this.dimension` via `get_required_defpoint` — a deterministic, side-effect
// free read that reproduces the upstream values at every call site.
import { Vec2, Vec3, NULLVEC, type UVec } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { decdeg2dms } from "../math/construct2d.js";
import { arcAngleSpanRad, intersectionLineLine2d } from "../math/construct.js";
import { xround } from "../math/index.js";
import { pyRound } from "../python.js";
import {
  BaseDimensionRenderer,
  get_required_defpoint,
  format_text,
  apply_dimpost,
  Tolerance,
  Measurement,
  LengthMeasurement,
  compile_mtext,
  order_leader_points,
  get_center_leader_points,
  TextBox,
} from "./dimBase.js";
import { ARROWS, arrowLength } from "./arrows.js";
import { isUpsideDownTextAngle } from "../tools/text.js";
import type { Dimension } from "../entities/dimension.js";
import type { DXFEntity } from "../entities/dxfentity.js";
import type { DimStyleOverride } from "../entities/dimstyleoverride.js";
import type { CreatorInterface } from "../graphicsfactory.js";

type GenericLayoutType = CreatorInterface;

// PORT: `logging.getLogger("ezdxf")` — no-op, matching the other ported modules.
const logger = {
  warning(_msg: string): void {},
};

const ARC_PREFIX = "( ";

// PORT: unused upstream too (not in __all__, no call sites), ported verbatim
// for completeness.
export function has_required_attributes(
  entity: DXFEntity,
  attrib_names: string[],
): boolean {
  const has = (name: string): boolean => entity.dxf.hasattr(name);
  return attrib_names.every((attrib_name) => has(attrib_name));
}

const GRAD = 200.0 / Math.PI;
const DEG = 180.0 / Math.PI;

// PORT: Python `f"{value:.0f}"` — integer formatting. `toFixed(0)` rounds
// half-away-from-zero whereas CPython rounds half-to-even; the d/m components
// from `decdeg2dms` are already whole numbers so this is faithful in practice.
function fmt0(value: number): string {
  return value.toFixed(0);
}

export function format_angular_text(
  value: number,
  angle_units: number,
  dimrnd: number | null,
  dimdec: number,
  dimzin: number,
  dimdsep: string,
): string {
  const decimal_format = (_value: number): string => {
    return format_text(_value, dimrnd, dimdec, dimzin, dimdsep);
  };

  const dms_format = (_value: number): string => {
    if (dimrnd !== null) {
      _value = xround(_value, dimrnd);
    }
    const [d, m, s0] = decdeg2dms(_value);
    let s = s0;
    if (dimdec > 4) {
      const places = dimdec - 5;
      s = pyRound(s, places);
      return `${fmt0(d)}°${fmt0(m)}'${decimal_format(s)}"`;
    }
    if (dimdec > 2) {
      return `${fmt0(d)}°${fmt0(m)}'${fmt0(s)}"`;
    }
    if (dimdec > 0) {
      return `${fmt0(d)}°${fmt0(m)}'`;
    }
    return `${fmt0(d)}°`;
  };

  // angular_unit:
  // 0 = Decimal degrees
  // 1 = Degrees/minutes/seconds
  // 2 = Grad
  // 3 = Radians
  let text = "";
  if (angle_units === 0) {
    text = decimal_format(value * DEG) + "°";
  } else if (angle_units === 1) {
    text = dms_format(value * DEG);
  } else if (angle_units === 2) {
    text = decimal_format(value * GRAD) + "g";
  } else if (angle_units === 3) {
    text = decimal_format(value) + "r";
  }
  return text;
}

const _ANGLE_UNITS = [DEG, DEG, GRAD, 1.0];

export function to_radians(value: number, dimaunit: number): number {
  const unit = _ANGLE_UNITS[dimaunit];
  if (unit === undefined) {
    return value / DEG;
  }
  return value / unit;
}

export class AngularTolerance extends Tolerance {
  angular_units: number;

  constructor(
    dim_style: DimStyleOverride,
    cap_height = 1.0,
    width_factor = 1.0,
    dim_scale = 1.0,
    angle_units = 0,
  ) {
    // PORT: upstream assigns `self.angular_units` BEFORE `super().__init__()`
    // because the base constructor calls `self.format_text()`. TS forbids
    // `this` before `super()`, so the value is threaded through a module-scoped
    // holder consumed by `format_text` during base construction.
    _pendingAngularUnits.value = angle_units;
    super(dim_style, cap_height, width_factor, dim_scale);
    this.angular_units = angle_units;
    // Tolerance values are interpreted in dimaunit:
    // dimtp 1 means 1 degree for dimaunit = 0 or 1, but 1 radians for
    // dimaunit = 3
    // format_text() requires radians as input:
    this.update_tolerance_text(
      to_radians(this.maximum, angle_units),
      to_radians(this.minimum, angle_units),
    );
  }

  override format_text(value: number): string {
    // Rounding and text formatting of tolerance `value`, removes leading and
    // trailing zeros if necessary.
    return format_angular_text(
      value,
      this.angular_units ?? _pendingAngularUnits.value,
      null,
      this.decimal_places,
      this.suppress_zeros,
      this.text_decimal_separator,
    );
  }

  override update_limits(measurement: number): void {
    // measurement is in radians, tolerance values are interpreted in dimaunit:
    // dimtp 1 means 1 degree for dimaunit = 0 or 1, but 1 radians for
    // dimaunit = 3; format_text() requires radians as input:
    const upper_limit = measurement + to_radians(this.maximum, this.angular_units);
    const lower_limit = measurement - to_radians(this.minimum, this.angular_units);
    this.text_upper = this.format_text(upper_limit);
    this.text_lower = this.format_text(lower_limit);
    this.text_width = this.get_text_width(this.text_upper, this.text_lower);
  }
}

// PORT: bridges `AngularTolerance.angular_units` into `format_text` calls that
// run during `Tolerance`'s base constructor (before the subclass field exists).
const _pendingAngularUnits = { value: 0 };

export class AngleMeasurement extends Measurement {
  update(raw_measurement_value: number): void {
    this.raw_value = raw_measurement_value;
    this.value = raw_measurement_value;
    this.text = this.text_override(raw_measurement_value);
  }

  format_text(value: number): string {
    let text = format_angular_text(
      value,
      this.angle_units,
      null,
      this.angular_decimal_places,
      this.angular_suppress_zeros << 2, // convert to dimzin value
      this.decimal_separator,
    );
    if (this.text_post_process_format) {
      text = apply_dimpost(text, this.text_post_process_format);
    }
    return text;
  }
}

export function fits_into_arc_span(
  length: number,
  radius: number,
  arc_span: number,
): boolean {
  const required_arc_span: number = length / radius;
  return arc_span > required_arc_span;
}

export abstract class _CurvedDimensionLine extends BaseDimensionRenderer {
  remove_hidden_lines_of_dimline!: boolean;
  center_of_arc!: Vec2;
  dim_line_radius!: number;
  ext1_dir!: Vec2;
  start_angle_rad!: number;
  ext2_dir!: Vec2;
  end_angle_rad!: number;
  arc_angle_span_rad!: number;
  center_angle_rad!: number;
  ext1_start!: Vec2;
  ext2_start!: Vec2;
  text_box!: TextBox;
  arrows_outside!: boolean;

  constructor(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ) {
    super(dimension, ucs, override);
    // Common parameters for all sub-classes:
    // Use hidden line detection for dimension line:
    // Disable expensive hidden line calculation if possible!
    this.remove_hidden_lines_of_dimline = true;
    this.center_of_arc = this.get_center_of_arc();
    this.dim_line_radius = this.get_dim_line_radius();
    this.ext1_dir = this.get_ext1_dir();
    this.start_angle_rad = this.ext1_dir.angle;
    this.ext2_dir = this.get_ext2_dir();
    this.end_angle_rad = this.ext2_dir.angle;

    // Angle between extension lines for all curved dimensions:
    // equal to the angle measurement of angular dimensions
    this.arc_angle_span_rad = arcAngleSpanRad(
      this.start_angle_rad,
      this.end_angle_rad,
    );
    this.center_angle_rad = this.start_angle_rad + this.arc_angle_span_rad / 2.0;

    // Additional required parameters but calculated later by sub-classes:
    this.ext1_start = new Vec2(0, 0); // start of 1st extension line
    this.ext2_start = new Vec2(0, 0); // start of 2nd extension line

    // Class specific setup:
    this.update_measurement();
    if (this.tol.has_limits) {
      this.tol.update_limits(this.measurement.value);
    }

    // Text width and -height is required first, text location and -rotation
    // are not valid yet:
    this.text_box = this.init_text_box();

    // Place arrows outside?
    this.arrows_outside = false;

    this.setup_text_and_arrow_fitting();
    this.setup_text_location();

    // update text box location and -rotation:
    this.text_box.center = this.measurement.text_location;
    this.text_box.angle = this.measurement.text_rotation;
    this.geometry.set_text_box(this.text_box);

    // Update final text location in the DIMENSION entity:
    this.dimension.dxf.text_midpoint = this.measurement.text_location;
  }

  get ocs_center_of_arc(): Vec3 {
    return this.geometry.ucs.toOcs(new Vec3(this.center_of_arc));
  }

  /** Return the midpoint of the dimension line. */
  get dim_midpoint(): Vec2 {
    return this.center_of_arc.add(
      Vec2.fromAngle(this.center_angle_rad, this.dim_line_radius),
    );
  }

  /** Setup measurement text. */
  abstract update_measurement(): void;

  /** Return the direction of the 1st extension line == start angle. */
  abstract get_ext1_dir(): Vec2;

  /** Return the direction of the 2nd extension line == end angle. */
  abstract get_ext2_dir(): Vec2;

  /** Return the center of the arc. */
  abstract get_center_of_arc(): Vec2;

  /**
   * Return the distance from the center of the arc to the dimension line
   * location.
   */
  abstract get_dim_line_radius(): number;

  abstract get_defpoints(): Vec2[];

  override transform_ucs_to_wcs(): void {
    // Transforms dimension definition points into WCS or if required into OCS.
    const dxf = this.dimension.dxf;
    const ucs = this.geometry.ucs;
    const from_ucs = (attr: string, func: (p: Vec3) => Vec3): void => {
      if (dxf.isSupported(attr)) {
        const point = dxf.get(attr, NULLVEC) as UVec;
        dxf.set(attr, func(new Vec3(point)));
      }
    };
    from_ucs("defpoint", (p) => ucs.toWcs(p));
    from_ucs("defpoint2", (p) => ucs.toWcs(p));
    from_ucs("defpoint3", (p) => ucs.toWcs(p));
    from_ucs("defpoint4", (p) => ucs.toWcs(p));
    from_ucs("defpoint5", (p) => ucs.toWcs(p));
    from_ucs("text_midpoint", (p) => ucs.toOcs(p));
  }

  default_location(shift = 0.0): Vec2 {
    const radius =
      this.dim_line_radius + this.measurement.text_vertical_distance() + shift;
    const text_radial_dir = Vec2.fromAngle(this.center_angle_rad);
    return this.center_of_arc.add(text_radial_dir.mul(radius));
  }

  setup_text_and_arrow_fitting(): void {
    // self.text_box.width includes the gaps between text and dimension line
    // Is the measurement text without the arrows too wide to fit between the
    // extension lines?
    this.measurement.is_wide_text = !fits_into_arc_span(
      this.text_box.width,
      this.dim_line_radius,
      this.arc_angle_span_rad,
    );

    const required_text_and_arrows_space: number =
      // The suppression of the arrows is not taken into account:
      this.text_box.width + 2.0 * this.arrows.arrow_size;

    // dimatfit: measurement text fitting rule is ignored!
    // Place arrows outside?
    this.arrows_outside = !fits_into_arc_span(
      required_text_and_arrows_space,
      this.dim_line_radius,
      this.arc_angle_span_rad,
    );
    // Place measurement text outside?
    this.measurement.text_is_outside = !fits_into_arc_span(
      required_text_and_arrows_space * 1.1, // add some extra space
      this.dim_line_radius,
      this.arc_angle_span_rad,
    );

    if (
      this.measurement.text_is_outside &&
      this.measurement.user_text_rotation === null
    ) {
      // Intersection of the measurement text with the dimension line is
      // not possible:
      this.remove_hidden_lines_of_dimline = false;
    }
  }

  setup_text_location(): void {
    // Setup geometric text properties (location, rotation) and the TextBox
    // object.
    // dimtix: measurement.force_text_inside is ignored
    // dimtih: measurement.text_inside_horizontal is ignored
    // dimtoh: measurement.text_outside_horizontal is ignored

    // text radial direction = center -> text
    let text_radial_dir: Vec2; // text "vertical" direction
    const measurement = this.measurement;

    // determine text location:
    const at_default_location: boolean = measurement.user_location === null;
    const has_text_shifting: boolean = Boolean(
      measurement.text_shift_h || measurement.text_shift_v,
    );
    if (at_default_location) {
      // place text in the "horizontal" center of the dimension line at the
      // default location defined by measurement.text_valign (dimtad):
      text_radial_dir = Vec2.fromAngle(this.center_angle_rad);
      let shift_text_upwards = 0.0;
      if (measurement.text_is_outside) {
        // reset vertical alignment to "above"
        measurement.text_valign = 1;
        if (measurement.is_wide_text) {
          // move measurement text "above" the extension line endings:
          shift_text_upwards = this.extension_lines.extension_above;
        }
      }
      measurement.text_location = this.default_location(shift_text_upwards);
      if (measurement.text_valign > 0 && !has_text_shifting) {
        // not in the center and no text shifting is applied
        // disable expensive hidden line calculation
        this.remove_hidden_lines_of_dimline = false;
      }
    } else {
      // apply dimtmove: measurement.text_movement_rule
      let user_location = measurement.user_location as Vec2;
      if (measurement.relative_user_location) {
        user_location = user_location.add(this.dim_midpoint);
      }
      measurement.text_location = user_location;
      if (measurement.text_movement_rule === 0) {
        // Moves the dimension line with dimension text and aligns the text
        // direction perpendicular to the connection line from the arc
        // center to the text center:
        this.dim_line_radius = this.center_of_arc.sub(user_location).magnitude;
        // Attributes about the text and arrow fitting have to be updated now:
        this.setup_text_and_arrow_fitting();
      } else if (measurement.text_movement_rule === 1) {
        // Adds a leader when dimension text, text direction is "horizontal"
        // or user text rotation if given.
        // Leader location is defined by dimtad (text_valign):
        // "center" - connects to the left or right center of the text
        // "below" - add a line below the text
        if (measurement.user_text_rotation === null) {
          // override text rotation
          measurement.user_text_rotation = 0.0;
        }
        measurement.text_is_outside = true; // by definition
      } else if (measurement.text_movement_rule === 2) {
        // Allows text to be moved freely without a leader and aligns the
        // text direction perpendicular to the connection line from the arc
        // center to the text center:
        measurement.text_is_outside = true; // by definition
      }
      text_radial_dir = measurement.text_location
        .sub(this.center_of_arc)
        .normalize();
    }

    // set text "horizontal":
    const text_tangential_dir = text_radial_dir.orthogonal(false);

    if (at_default_location && has_text_shifting) {
      // Apply text relative shift (ezdxf only feature)
      if (measurement.text_shift_h) {
        measurement.text_location = measurement.text_location.add(
          text_tangential_dir.mul(measurement.text_shift_h),
        );
      }
      if (measurement.text_shift_v) {
        measurement.text_location = measurement.text_location.add(
          text_radial_dir.mul(measurement.text_shift_v),
        );
      }
    }

    // apply user text rotation; rotation in degrees:
    let rotation: number;
    if (measurement.user_text_rotation === null) {
      rotation = text_tangential_dir.angleDeg;
    } else {
      rotation = measurement.user_text_rotation;
    }

    if (!this.geometry.requires_extrusion) {
      // todo: extrusion vector (0, 0, -1)?
      // Practically all DIMENSION entities are 2D entities, where OCS == WCS,
      // check WCS text orientation:
      const wcs_angle = this.geometry.ucs.toOcsAngleDeg(rotation);
      if (isUpsideDownTextAngle(wcs_angle)) {
        measurement.has_upside_down_correction = true;
        rotation += 180.0; // apply to UCS rotation!
      }
    }
    measurement.text_rotation = rotation;
  }

  get_leader_points(): [Vec2, Vec2] {
    // Leader location is defined by dimtad (text_valign):
    // "center":
    // - connects to the left or right vertical center of the text
    // - distance between text and leader line is measurement.text_gap (dimgap)
    //   and is already included in the text_box corner points
    // - length of "leg": arrows.arrow_size
    // "below" - add a line below the text
    if (this.measurement.text_valign === 0) {
      // "center"
      return get_center_leader_points(
        this.dim_midpoint,
        this.text_box,
        this.arrows.arrow_size,
      );
    } else {
      // "below"
      const [c0, c1, c2, c3] = this.text_box.corners as readonly [
        Vec2,
        Vec2,
        Vec2,
        Vec2,
      ];
      let p1: Vec2;
      let p2: Vec2;
      if (this.measurement.has_upside_down_correction) {
        [p1, p2] = [c2, c3];
      } else {
        [p1, p2] = [c0, c1];
      }
      return order_leader_points(this.dim_midpoint, p1, p2);
    }
  }

  override render(block: GenericLayoutType): void {
    // Main method to create dimension geometry of basic DXF entities in the
    // associated BLOCK layout.
    super.render(block);
    this.add_extension_lines();
    const [adjust_start_angle, adjust_end_angle] = this.add_arrows();

    const measurement = this.measurement;
    if (measurement.text) {
      let text: string;
      if (this.geometry.supports_dxf_r2000) {
        text = compile_mtext(measurement, this.tol);
      } else {
        text = measurement.text;
      }
      this.add_measurement_text(
        text,
        measurement.text_location,
        measurement.text_rotation,
      );
      if (measurement.has_leader) {
        const [p1, p2] = this.get_leader_points();
        this.add_leader(this.dim_midpoint, p1, p2);
      }
    }
    this.add_dimension_line(adjust_start_angle, adjust_end_angle);
    this.geometry.add_defpoints(this.get_defpoints());
  }

  add_extension_lines(): void {
    const ext_lines = this.extension_lines;
    if (!ext_lines.suppress1) {
      this._add_ext_line(this.ext1_start, this.ext1_dir, ext_lines.dxfattribs(1));
    }
    if (!ext_lines.suppress2) {
      this._add_ext_line(this.ext2_start, this.ext2_dir, ext_lines.dxfattribs(2));
    }
  }

  _add_ext_line(
    start: Vec2,
    direction: Vec2,
    dxfattribs: Record<string, unknown>,
  ): void {
    const ext_lines = this.extension_lines;
    const center = this.center_of_arc;
    const radius = this.dim_line_radius;
    let ext_above = ext_lines.extension_above;
    const is_inside = start.sub(center).magnitude > radius;

    if (ext_lines.has_fixed_length) {
      let ext_below = ext_lines.length_below;
      if (is_inside) {
        [ext_below, ext_above] = [ext_above, ext_below];
      }
      start = center.add(direction.mul(radius - ext_below));
    } else {
      let offset = ext_lines.offset;
      if (is_inside) {
        ext_above = -ext_above;
        offset = -offset;
      }
      start = start.add(direction.mul(offset));
    }
    const end = center.add(direction.mul(radius + ext_above));
    this.add_line(start, end, dxfattribs);
  }

  add_arrows(): [number, number] {
    // Add arrows or ticks to dimension.
    // Returns: dimension start- and end angle offsets to adjust the
    // dimension line.
    const arrows = this.arrows;
    const attribs = arrows.dxfattribs();
    const radius = this.dim_line_radius;
    if (Math.abs(radius) < 1e-12) {
      return [0.0, 0.0];
    }

    const start = this.center_of_arc.add(this.ext1_dir.mul(radius));
    const end = this.center_of_arc.add(this.ext2_dir.mul(radius));
    const angle1 = this.ext1_dir.orthogonal().angleDeg;
    const angle2 = this.ext2_dir.orthogonal().angleDeg;
    const outside = this.arrows_outside;
    const arrow1 = !arrows.suppress1;
    const arrow2 = !arrows.suppress2;
    let start_angle_offset = 0.0;
    let end_angle_offset = 0.0;
    if (arrows.tick_size > 0.0) {
      // oblique stroke, but double the size
      if (arrow1) {
        this.add_blockref(
          ARROWS.oblique,
          start,
          angle1,
          arrows.tick_size * 2.0,
          attribs,
        );
      }
      if (arrow2) {
        this.add_blockref(
          ARROWS.oblique,
          end,
          angle2,
          arrows.tick_size * 2.0,
          attribs,
        );
      }
    } else {
      const arrow_size = arrows.arrow_size;
      // Note: The arrow blocks are correct as they are!
      // The arrow head is tilted to match the connection point of the
      // dimension line (even for datum arrows).
      // tilting angle = 1/2 of the arc angle defined by the arrow length
      let arrow_tilt: number = ((arrow_size / radius) * 0.5) * DEG;
      let start_angle = angle1 + 180.0;
      let end_angle = angle2;
      if (outside) {
        start_angle += 180.0;
        end_angle += 180.0;
        arrow_tilt = -arrow_tilt;
      }
      const scale = arrow_size;
      if (arrow1) {
        this.add_blockref(
          arrows.arrow1_name,
          start,
          start_angle + arrow_tilt,
          scale,
          attribs,
        ); // reverse
      }
      if (arrow2) {
        this.add_blockref(
          arrows.arrow2_name,
          end,
          end_angle - arrow_tilt,
          scale,
          attribs,
        );
      }
      if (!outside) {
        // arrows inside extension lines:
        // adjust angles for the remaining dimension line
        if (arrow1) {
          start_angle_offset =
            arrowLength(arrows.arrow1_name, arrow_size) / radius;
        }
        if (arrow2) {
          end_angle_offset = arrowLength(arrows.arrow2_name, arrow_size) / radius;
        }
      }
    }
    return [start_angle_offset, end_angle_offset];
  }

  add_dimension_line(start_offset: number, end_offset: number): void {
    // Start- and end angle adjustments have to be limited between the
    // extension lines.
    // Negative offset extends the dimension line outside!
    const start_angle: number = this.start_angle_rad;
    const end_angle: number = this.end_angle_rad;
    const arrows = this.arrows;
    const size = arrows.arrow_size;
    const radius = this.dim_line_radius;
    const max_adjustment: number = Math.abs(this.arc_angle_span_rad) / 2.0;

    if (start_offset > max_adjustment) {
      start_offset = 0.0;
    }
    if (end_offset > max_adjustment) {
      end_offset = 0.0;
    }

    this.add_arc(
      this.center_of_arc,
      radius,
      start_angle + start_offset,
      end_angle - end_offset,
      this.dimension_line.dxfattribs(),
      // hidden line detection if text is not placed outside:
      this.remove_hidden_lines_of_dimline,
    );
    if (this.arrows_outside && !arrows.has_ticks) {
      // add arrow extension lines
      let [so, eo] = arrow_offset_angles(arrows.arrow1_name, size, radius);
      this.add_arrow_extension_line(start_angle - eo, start_angle - so);
      [so, eo] = arrow_offset_angles(arrows.arrow1_name, size, radius);
      this.add_arrow_extension_line(end_angle + so, end_angle + eo);
    }
  }

  add_arrow_extension_line(start_angle: number, end_angle: number): void {
    this.add_arc(
      this.center_of_arc,
      this.dim_line_radius,
      start_angle,
      end_angle,
      this.dimension_line.dxfattribs(),
    );
  }

  add_measurement_text(dim_text: string, pos: Vec2, rotation: number): void {
    // Add measurement text to dimension BLOCK.
    const attribs = this.measurement.dxfattribs();
    this.add_text(dim_text, pos, rotation, attribs);
  }
}

export abstract class _AngularCommonBase extends _CurvedDimensionLine {
  override init_tolerance(scale: number, measurement: Measurement): Tolerance {
    return new AngularTolerance(
      this.dim_style,
      measurement.text_height,
      measurement.text_width_factor,
      scale,
      measurement.angle_units,
    );
  }

  override init_measurement(_color: number, _scale: number): Measurement {
    return new AngleMeasurement(
      this.dim_style,
      this.default_color,
      this.dim_scale,
    );
  }

  update_measurement(): void {
    this.measurement.update(this.arc_angle_span_rad);
  }
}

/**
 * Angular dimension line renderer. The dimension line is defined by two lines.
 */
export class AngularDimension extends _AngularCommonBase {
  // Required defpoints:
  // defpoint = start point of 1st leg (group code 10)
  // defpoint4 = end point of 1st leg (group code 15)
  // defpoint3 = start point of 2nd leg (group code 14)
  // defpoint2 = end point of 2nd leg (group code 13)
  // defpoint5 = location of dimension line (group code 16)

  get leg1_start(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint");
  }
  get leg1_end(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint4");
  }
  get leg2_start(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint3");
  }
  get leg2_end(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint2");
  }
  get dim_line_location(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint5");
  }

  constructor(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ) {
    super(dimension, ucs, override);
    // The extension line parameters depending on the location of the
    // dimension line related to the definition point.
    // Detect the extension start point.
    // Which definition point is closer to the dimension line:
    this.ext1_start = detect_closer_defpoint(
      this.ext1_dir,
      this.dim_line_location,
      this.leg1_start,
      this.leg1_end,
    );
    this.ext2_start = detect_closer_defpoint(
      this.ext2_dir,
      this.dim_line_location,
      this.leg2_start,
      this.leg2_end,
    );
  }

  get_defpoints(): Vec2[] {
    return [
      this.leg1_start,
      this.leg1_end,
      this.leg2_start,
      this.leg2_end,
      this.dim_line_location,
    ];
  }

  get_center_of_arc(): Vec2 {
    let center = intersectionLineLine2d(
      [this.leg1_start, this.leg1_end],
      [this.leg2_start, this.leg2_end],
    );
    if (center === null) {
      logger.warning(
        `Invalid colinear or parallel angle legs found in ${this.dimension})`,
      );
      // This case can not be created by the GUI in BricsCAD, but DXF files
      // can contain any shit!
      // The interpolation of the end-points is an arbitrary choice and maybe
      // not the best choice!
      center = this.leg1_end.lerp(this.leg2_end);
    }
    return center;
  }

  get_dim_line_radius(): number {
    return this.dim_line_location.sub(this.center_of_arc).magnitude;
  }

  get_ext1_dir(): Vec2 {
    const center = this.center_of_arc;
    const start = this.leg1_start.isclose(center) ? this.leg1_end : this.leg1_start;
    return start.sub(center).normalize();
  }

  get_ext2_dir(): Vec2 {
    const center = this.center_of_arc;
    const start = this.leg2_start.isclose(center) ? this.leg2_end : this.leg2_start;
    return start.sub(center).normalize();
  }
}

/**
 * Angular dimension line renderer. The dimension line is defined by three
 * points.
 */
export class Angular3PDimension extends _AngularCommonBase {
  // Required defpoints:
  // defpoint = location of dimension line (group code 10)
  // defpoint2 = 1st leg (group code 13)
  // defpoint3 = 2nd leg (group code 14)
  // defpoint4 = center of angle (group code 15)

  get dim_line_location(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint");
  }
  get leg1_start(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint2");
  }
  get leg2_start(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint3");
  }

  constructor(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ) {
    super(dimension, ucs, override);
    this.ext1_start = this.leg1_start;
    this.ext2_start = this.leg2_start;
  }

  get_defpoints(): Vec2[] {
    return [
      this.dim_line_location,
      this.leg1_start,
      this.leg2_start,
      this.center_of_arc,
    ];
  }

  get_center_of_arc(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint4");
  }

  get_dim_line_radius(): number {
    return this.dim_line_location.sub(this.center_of_arc).magnitude;
  }

  get_ext1_dir(): Vec2 {
    return this.leg1_start.sub(this.center_of_arc).normalize();
  }

  get_ext2_dir(): Vec2 {
    return this.leg2_start.sub(this.center_of_arc).normalize();
  }
}

export class ArcLengthMeasurement extends LengthMeasurement {
  override format_text(value: number): string {
    let text = format_text(
      value,
      this.text_round,
      this.decimal_places,
      this.suppress_zeros,
      this.decimal_separator,
    );
    if (this.has_arc_length_prefix) {
      text = ARC_PREFIX + text;
    }
    if (this.text_post_process_format) {
      text = apply_dimpost(text, this.text_post_process_format);
    }
    return text;
  }
}

/**
 * Arc length dimension line renderer. Requires DXF R2004.
 */
export class ArcLengthDimension extends _CurvedDimensionLine {
  // Required defpoints:
  // defpoint = location of dimension line (group code 10)
  // defpoint2 = 1st arc point (group code 13)
  // defpoint3 = 2nd arc point (group code 14)
  // defpoint4 = center of arc (group code 15)

  get dim_line_location(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint");
  }
  get leg1_start(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint2");
  }
  get leg2_start(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint3");
  }
  get arc_radius(): number {
    return this.leg1_start.sub(this.get_center_of_arc()).magnitude;
  }

  constructor(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ) {
    super(dimension, ucs, override);
    this.ext1_start = this.leg1_start;
    this.ext2_start = this.leg2_start;
  }

  get_defpoints(): Vec2[] {
    return [
      this.dim_line_location,
      this.leg1_start,
      this.leg2_start,
      this.center_of_arc,
    ];
  }

  override init_measurement(_color: number, _scale: number): Measurement {
    return new ArcLengthMeasurement(
      this.dim_style,
      this.default_color,
      this.dim_scale,
    );
  }

  get_center_of_arc(): Vec2 {
    return get_required_defpoint(this.dimension, "defpoint4");
  }

  get_dim_line_radius(): number {
    return this.dim_line_location.sub(this.center_of_arc).magnitude;
  }

  get_ext1_dir(): Vec2 {
    return this.leg1_start.sub(this.center_of_arc).normalize();
  }

  get_ext2_dir(): Vec2 {
    return this.leg2_start.sub(this.center_of_arc).normalize();
  }

  update_measurement(): void {
    const angle = arcAngleSpanRad(this.start_angle_rad, this.end_angle_rad);
    const arc_length = angle * this.arc_radius;
    this.measurement.update(arc_length);
  }
}

export function detect_closer_defpoint(
  direction: Vec2,
  base: Vec2,
  p1: Vec2,
  p2: Vec2,
): Vec2 {
  // Calculate the projected distance onto the (normalized) direction vector:
  const d0 = direction.dot(base);
  const d1 = direction.dot(p1);
  const d2 = direction.dot(p2);
  // Which defpoint is closer to the base point (d0)?
  if (Math.abs(d1 - d0) <= Math.abs(d2 - d0)) {
    return p1;
  }
  return p2;
}

export function arrow_offset_angles(
  arrow_name: string,
  size: number,
  radius: number,
): [number, number] {
  let start_offset = 0.0;
  let end_offset: number = size / radius;
  const length = arrowLength(arrow_name, size);
  if (length > 0.0) {
    start_offset = length / radius;
    end_offset *= 2.0;
  }
  return [start_offset, end_offset];
}
