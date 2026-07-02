// Copyright (c) 2018-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/render/dim_linear.py — the concrete
// `LinearDimension` renderer (horizontal, vertical, rotated and aligned
// DIMENSION entities) plus the module-level `multi_point_linear_dimension`
// helper (W-F2 slice 2).
//
// PORT: like `dimBase.ts`, this module keeps upstream's snake_case identifiers
// verbatim so the port stays mechanically 1:1 with `dim_linear.py`. Class names
// are unchanged per CONVENTIONS.md. `ARROWS` methods use the camelCase names of
// the already-ported `arrows.ts` (`hasExtensionLine`, `contains`, `arrowName`).
import { Vec2, Vec3, type UVec } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { ConstructionRay } from "../math/line.js";
import { ARROWS, connectionPoint } from "./arrows.js";
import { DimStyleOverride } from "../entities/dimstyleoverride.js";
import {
  BaseDimensionRenderer,
  LengthMeasurement,
  Measurement,
  compile_mtext,
  order_leader_points,
  TextBox,
} from "./dimBase.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { Dimension } from "../entities/dimension.js";

// PORT: `GenericLayoutType` — the graphics factory base shared by every layout.
type GenericLayoutType = CreatorInterface;

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Linear dimension line renderer, used for horizontal, vertical, rotated and
 * aligned DIMENSION entities.
 */
export class LinearDimension extends BaseDimensionRenderer {
  oblique_angle!: number;
  dim_line_angle!: number;
  dim_line_angle_rad!: number;
  ext_line_angle!: number;
  ext_line_angle_rad!: number;
  ext1_line_start!: Vec2;
  ext2_line_start!: Vec2;
  dim_line_start!: Vec2;
  dim_line_end!: Vec2;
  dim_line_center!: Vec2;
  dim_line_vec!: Vec2;
  multi_point_mode!: boolean;
  move_wide_text!: boolean | number | null;
  private _total_text_width!: number;
  required_arrows_space!: number;
  arrows_outside!: boolean;
  leader1!: Vec2;
  leader2!: Vec2;

  constructor(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ) {
    super(dimension, ucs, override);
    const measurement = this.measurement;
    if (measurement.text_movement_rule === 0) {
      // moves the dimension line with dimension text, this makes no sense
      // for ezdxf (just set `base` argument)
      measurement.text_movement_rule = 2;
    }

    this.oblique_angle = this.dimension.getDxfAttrib("oblique_angle", 90) as number;
    this.dim_line_angle = this.dimension.getDxfAttrib("angle", 0) as number;
    this.dim_line_angle_rad = radians(this.dim_line_angle);
    this.ext_line_angle = this.dim_line_angle + this.oblique_angle;
    this.ext_line_angle_rad = radians(this.ext_line_angle);

    // text is aligned to dimension line
    measurement.text_rotation = this.dim_line_angle;
    // text above extension line, is always aligned with extension lines
    if ([3, 4].includes(measurement.text_halign)) {
      measurement.text_rotation = this.ext_line_angle;
    }

    this.ext1_line_start = new Vec2(this.dimension.dxf.defpoint2 as UVec);
    this.ext2_line_start = new Vec2(this.dimension.dxf.defpoint3 as UVec);

    const ext1_ray = new ConstructionRay(
      this.ext1_line_start,
      null,
      this.ext_line_angle_rad,
    );
    const ext2_ray = new ConstructionRay(
      this.ext2_line_start,
      null,
      this.ext_line_angle_rad,
    );
    const dim_line_ray = new ConstructionRay(
      new Vec2(this.dimension.dxf.defpoint as UVec),
      null,
      this.dim_line_angle_rad,
    );

    this.dim_line_start = dim_line_ray.intersect(ext1_ray);
    this.dim_line_end = dim_line_ray.intersect(ext2_ray);
    this.dim_line_center = this.dim_line_start.lerp(this.dim_line_end);

    if (this.dim_line_start.isEqual(this.dim_line_end)) {
      this.dim_line_vec = Vec2.fromAngle(this.dim_line_angle_rad);
    } else {
      this.dim_line_vec = this.dim_line_end.sub(this.dim_line_start).normalize();
    }

    // set dimension defpoint to expected location - 3D vertex required!
    this.dimension.dxf.defpoint = new Vec3(this.dim_line_start);

    const raw_measurement = this.dim_line_end.sub(this.dim_line_start).magnitude;
    measurement.update(raw_measurement);

    // only for linear dimension in multi point mode
    this.multi_point_mode = this.dim_style.pop("multi_point_mode", false) as boolean;

    // 1 .. move wide text up
    // 2 .. move wide text down
    // None .. ignore
    this.move_wide_text = this.dim_style.pop("move_wide_text", null) as
      | boolean
      | number
      | null;

    // actual text width in drawing units
    this._total_text_width = 0;

    // arrows
    this.required_arrows_space =
      2 * this.arrows.arrow_size + measurement.text_gap;
    this.arrows_outside = this.required_arrows_space > raw_measurement;

    // text location and rotation
    if (measurement.text) {
      // text width and required space
      this._total_text_width = this.total_text_width();
      if (this.tol.has_limits) {
        // limits show the upper and lower limit of the measurement as
        // stacked values and with the size of tolerances
        this.tol.update_limits(this.measurement.value);
      }

      if (this.multi_point_mode) {
        // ezdxf has total control about vertical text position in multi
        // point mode
        measurement.text_vertical_position = 0.0;
      }

      let required_space: number;
      if (
        measurement.text_valign === 0 &&
        Math.abs(measurement.text_vertical_position) < 0.7
      ) {
        // vertical centered text needs also space for arrows
        required_space = this._total_text_width + 2 * this.arrows.arrow_size;
      } else {
        required_space = this._total_text_width;
      }
      measurement.is_wide_text = required_space > raw_measurement;

      if (!measurement.force_text_inside) {
        // place text outside if wide text and not forced inside
        measurement.text_is_outside = measurement.is_wide_text;
      } else if (measurement.is_wide_text && measurement.text_halign < 3) {
        // center wide text horizontal
        measurement.text_halign = 0;
      }

      // use relative text shift to move wide text up or down in multi
      // point mode
      if (
        this.multi_point_mode &&
        measurement.is_wide_text &&
        this.move_wide_text
      ) {
        const shift_value = measurement.text_height + measurement.text_gap;
        if (this.move_wide_text === 1) {
          // move text up
          measurement.text_shift_v = shift_value;
          if (measurement.vertical_placement === -1) {
            // text below dimension line, shift again
            measurement.text_shift_v += shift_value;
          }
        } else if (this.move_wide_text === 2) {
          // move text down
          measurement.text_shift_v = -shift_value;
          if (measurement.vertical_placement === 1) {
            // text above dimension line, shift again
            measurement.text_shift_v -= shift_value;
          }
        }
      }

      // get final text location - no altering after this line
      measurement.text_location = this.get_text_location();

      // text rotation override
      let rotation: number = measurement.text_rotation;
      if (measurement.user_text_rotation !== null) {
        rotation = measurement.user_text_rotation;
      } else if (
        measurement.text_is_outside &&
        measurement.text_outside_horizontal
      ) {
        rotation = 0.0;
      } else if (
        measurement.text_is_inside &&
        measurement.text_inside_horizontal
      ) {
        rotation = 0.0;
      }
      measurement.text_rotation = rotation;

      const text_box = this.init_text_box();
      this.geometry.set_text_box(text_box);
      if (measurement.has_leader) {
        const [p1, p2] = text_box.corners as readonly Vec2[];
        [this.leader1, this.leader2] = order_leader_points(
          this.dim_line_center,
          p1!,
          p2!,
        );
        // not exact what BricsCAD (AutoCAD) expect, but close enough
        this.dimension.dxf.text_midpoint = this.leader1;
      } else {
        // write final text location into DIMENSION entity
        this.dimension.dxf.text_midpoint = measurement.text_location;
      }
    }
  }

  override init_measurement(_color: number, _scale: number): Measurement {
    return new LengthMeasurement(
      this.dim_style,
      this.default_color,
      this.dim_scale,
    );
  }

  /**
   * Main method to create dimension geometry of basic DXF entities in the
   * associated BLOCK layout.
   */
  override render(block: GenericLayoutType): void {
    // call required to setup some requirements
    super.render(block);

    // add extension line 1
    const ext_lines = this.extension_lines;
    const measurement = this.measurement;
    if (!ext_lines.suppress1) {
      const above_ext_line1 = measurement.text_halign === 3;
      const [start, end] = this.extension_line_points(
        this.ext1_line_start,
        this.dim_line_start,
        above_ext_line1,
      );
      this.add_line(start, end, ext_lines.dxfattribs(1));
    }

    // add extension line 2
    if (!ext_lines.suppress2) {
      const above_ext_line2 = measurement.text_halign === 4;
      const [start, end] = this.extension_line_points(
        this.ext2_line_start,
        this.dim_line_end,
        above_ext_line2,
      );
      this.add_line(start, end, ext_lines.dxfattribs(2));
    }

    // add arrow symbols (block references), also adjust dimension line start
    // and end point
    const [dim_line_start, dim_line_end] = this.add_arrows();

    // add dimension line
    this.add_dimension_line(dim_line_start, dim_line_end);

    // add measurement text as last entity to see text fill properly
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
        this.add_leader(this.dim_line_center, this.leader1, this.leader2);
      }
    }

    // add POINT entities at definition points
    this.geometry.add_defpoints([
      this.dim_line_start,
      this.ext1_line_start,
      this.ext2_line_start,
    ]);
  }

  /**
   * Get text midpoint in UCS from user defined location or default text
   * location.
   */
  get_text_location(): Vec2 {
    // apply relative text shift as user location override without leader
    const measurement = this.measurement;
    if (measurement.has_relative_text_movement) {
      let location = this.default_text_location();
      location = measurement.apply_text_shift(location, measurement.text_rotation);
      this.location_override(location);
    }

    let location: Vec2;
    if (measurement.user_location !== null) {
      location = measurement.user_location;
      if (measurement.relative_user_location) {
        location = this.dim_line_center.add(location);
      }
      // define overridden text location as outside
      measurement.text_is_outside = true;
    } else {
      location = this.default_text_location();
    }

    return location;
  }

  /**
   * Calculate default text location in UCS based on `text_halign`,
   * `text_valign` and `text_outside`.
   */
  default_text_location(): Vec2 {
    const start = this.dim_line_start;
    const end = this.dim_line_end;
    const measurement = this.measurement;
    let halign = measurement.text_halign;
    // positions the text above and aligned with the first/second extension line
    const ext_lines = this.extension_lines;
    let location: Vec2;
    if ([3, 4].includes(halign)) {
      // horizontal location
      const hdist = measurement.text_gap + measurement.text_height / 2.0;
      const hvec = this.dim_line_vec.mul(hdist);
      location = (halign === 3 ? start : end).sub(hvec);
      // vertical location
      const vdist = ext_lines.extension_above + this._total_text_width / 2.0;
      location = location.add(
        Vec2.fromDegAngle(this.ext_line_angle).normalize(vdist),
      );
    } else {
      // relocate outside text to center location
      if (measurement.text_is_outside) {
        halign = 0;
      }

      if (halign === 0) {
        location = this.dim_line_center; // center of dimension line
      } else {
        const hdist =
          this._total_text_width / 2.0 +
          this.arrows.arrow_size +
          measurement.text_gap;
        if (halign === 1) {
          // positions the text next to the first extension line
          location = start.add(this.dim_line_vec.mul(hdist));
        } else {
          // positions the text next to the second extension line
          location = end.sub(this.dim_line_vec.mul(hdist));
        }
      }

      let vdist: number;
      if (measurement.text_is_outside) {
        // move text up
        vdist =
          ext_lines.extension_above +
          measurement.text_gap +
          measurement.text_height / 2.0;
      } else {
        // distance from extension line to text midpoint
        vdist = measurement.text_vertical_distance();
      }
      location = location.add(this.dim_line_vec.orthogonal().normalize(vdist));
    }

    return location;
  }

  /**
   * Add arrows or ticks to dimension.
   *
   * Returns: dimension line connection points
   */
  add_arrows(): [Vec2, Vec2] {
    const arrows = this.arrows;
    const attribs = arrows.dxfattribs();
    let start = this.dim_line_start;
    let end = this.dim_line_end;
    const outside = this.arrows_outside;
    const arrow1 = !arrows.suppress1;
    const arrow2 = !arrows.suppress2;

    if (arrows.tick_size > 0.0) {
      // oblique stroke, but double the size
      if (arrow1) {
        this.add_blockref(
          ARROWS.oblique,
          start,
          this.dim_line_angle,
          arrows.tick_size * 2.0,
          attribs,
        );
      }
      if (arrow2) {
        this.add_blockref(
          ARROWS.oblique,
          end,
          this.dim_line_angle,
          arrows.tick_size * 2.0,
          attribs,
        );
      }
    } else {
      const scale = arrows.arrow_size;
      let start_angle = this.dim_line_angle + 180.0;
      let end_angle = this.dim_line_angle;
      if (outside) {
        [start_angle, end_angle] = [end_angle, start_angle];
      }

      if (arrow1) {
        this.add_blockref(
          arrows.arrow1_name,
          start,
          start_angle,
          scale,
          attribs,
        ); // reverse
      }
      if (arrow2) {
        this.add_blockref(arrows.arrow2_name, end, end_angle, scale, attribs);
      }

      if (!outside) {
        // arrows inside extension lines: adjust connection points for
        // the remaining dimension line
        if (arrow1) {
          start = connectionPoint(arrows.arrow1_name, start, scale, start_angle);
        }
        if (arrow2) {
          end = connectionPoint(arrows.arrow2_name, end, scale, end_angle);
        }
      } else {
        // add additional extension lines to arrows placed outside of
        // dimension extension lines
        this.add_arrow_extension_lines();
      }
    }
    return [start, end];
  }

  /**
   * Add extension lines to arrows placed outside of dimension extension lines.
   * Called by `add_arrows()`.
   */
  add_arrow_extension_lines(): void {
    const has_arrow_extension = (name: string): boolean => {
      return (
        name !== null &&
        name !== undefined &&
        ARROWS.contains(name) &&
        !ARROWS.ORIGIN_ZERO.has(name)
      );
    };

    const attribs = this.dimension_line.dxfattribs();
    const arrows = this.arrows;
    const start = this.dim_line_start;
    const end = this.dim_line_end;
    const arrow_size = arrows.arrow_size;

    if (!arrows.suppress1 && has_arrow_extension(arrows.arrow1_name)) {
      this.add_line(
        start.sub(this.dim_line_vec.mul(arrow_size)),
        start.sub(this.dim_line_vec.mul(2 * arrow_size)),
        attribs,
      );
    }

    if (!arrows.suppress2 && has_arrow_extension(arrows.arrow2_name)) {
      this.add_line(
        end.add(this.dim_line_vec.mul(arrow_size)),
        end.add(this.dim_line_vec.mul(2 * arrow_size)),
        attribs,
      );
    }
  }

  /** Add measurement text to dimension BLOCK. */
  add_measurement_text(dim_text: string, pos: Vec2, rotation: number): void {
    this.add_text(dim_text, pos, rotation, {});
  }

  /**
   * Add dimension line to dimension BLOCK, adds extension DIMDLE if required,
   * and uses DIMSD1 or DIMSD2 to suppress first or second part of dimension
   * line. Removes line parts hidden by dimension text.
   */
  add_dimension_line(start: Vec2, end: Vec2): void {
    const dim_line = this.dimension_line;
    const arrows = this.arrows;
    const extension = this.dim_line_vec.mul(dim_line.extension);
    const ticks = arrows.has_ticks;
    if (ticks || ARROWS.hasExtensionLine(arrows.arrow1_name)) {
      start = start.sub(extension);
    }
    if (ticks || ARROWS.hasExtensionLine(arrows.arrow2_name)) {
      end = end.add(extension);
    }

    const attribs = dim_line.dxfattribs();

    if (dim_line.suppress1 || dim_line.suppress2) {
      // TODO: results not as expected, but good enough
      // center should take into account text location
      const center = start.lerp(end);
      if (!dim_line.suppress1) {
        this.add_line(start, center, attribs, true);
      }
      if (!dim_line.suppress2) {
        this.add_line(center, end, attribs, true);
      }
    } else {
      this.add_line(start, end, attribs, true);
    }
  }

  /**
   * Adjust start and end point of extension line by dimension variables DIMEXE,
   * DIMEXO, DIMEXFIX, DIMEXLEN.
   *
   * Returns: adjusted start and end point
   */
  extension_line_points(
    start: Vec2,
    end: Vec2,
    text_above_extline = false,
  ): [Vec2, Vec2] {
    let direction: Vec2;
    if (start.isEqual(end)) {
      direction = Vec2.fromDegAngle(this.ext_line_angle);
    } else {
      direction = end.sub(start).normalize();
    }
    if (this.extension_lines.has_fixed_length) {
      start = end.sub(direction.mul(this.extension_lines.length_below));
    } else {
      start = start.add(direction.mul(this.extension_lines.offset));
    }
    let extension = this.extension_lines.extension_above;
    if (text_above_extline) {
      extension += this._total_text_width;
    }
    end = end.add(direction.mul(extension));
    return [start, end];
  }

  /**
   * Transforms dimension definition points into WCS or if required into OCS.
   *
   * Can not be called in the constructor, because inherited classes may need
   * unmodified values.
   */
  override transform_ucs_to_wcs(): void {
    const from_ucs = (attr: string, func: (p: UVec) => Vec3): void => {
      const point = this.dimension.getDxfAttrib(attr) as UVec;
      this.dimension.setDxfAttrib(attr, func(point));
    };

    const ucs = this.geometry.ucs;
    from_ucs("defpoint", (p) => ucs.toWcs(p));
    from_ucs("defpoint2", (p) => ucs.toWcs(p));
    from_ucs("defpoint3", (p) => ucs.toWcs(p));
    from_ucs("text_midpoint", (p) => ucs.toOcs(p));
    this.dimension.dxf.angle = ucs.toOcsAngleDeg(
      this.dimension.dxf.angle as number,
    );
  }
}

export const CAN_SUPPRESS_ARROW1: ReadonlySet<string> = new Set([
  ARROWS.dot,
  ARROWS.dot_small,
  ARROWS.dot_blank,
  ARROWS.origin_indicator,
  ARROWS.origin_indicator_2,
  ARROWS.dot_smallblank,
  ARROWS.none,
  ARROWS.oblique,
  ARROWS.box_filled,
  ARROWS.box,
  ARROWS.integral,
  ARROWS.architectural_tick,
]);

export function sort_projected_points(
  points: Iterable<UVec>,
  angle = 0,
): Vec2[] {
  const direction = Vec2.fromDegAngle(angle);
  const projected_vectors: Array<[Vec2, Vec2]> = [];
  for (const p of points) {
    const pv = new Vec2(p);
    projected_vectors.push([direction.project(pv), pv]);
  }
  // PORT: Python `sorted(list_of_tuples)` orders by the projection Vec2 first
  // (lexicographic x, then y), mirrored here to keep the measurement point
  // ordering identical.
  projected_vectors.sort((a, b) => {
    const pa = a[0];
    const pb = b[0];
    if (pa.x !== pb.x) {
      return pa.x - pb.x;
    }
    return pa.y - pb.y;
  });
  return projected_vectors.map(([, p]) => p);
}

// PORT: `multi_point_linear_dimension` drives `layout.add_linear_dim`, a
// graphics-factory method not ported yet (W-F3). It is kept faithful for API
// completeness; the `layout`/`style` shapes are described by the structural
// interfaces below so this compiles without the GF method existing.
interface MultiPointLayout {
  add_linear_dim(
    base: Vec3,
    p1: Vec3,
    p2: Vec3,
    opts: {
      angle: number;
      dimstyle: string;
      override: Record<string, unknown>;
      dxfattribs: unknown;
    },
  ): MultiPointStyle;
}
interface MultiPointStyle {
  get_arrow_names(): [string, string];
  render(ucs: UCS | null | undefined, opts: { discard: boolean }): LinearDimension;
}

/**
 * Creates multiple DIMENSION entities for each point pair in `points`.
 * Measurement points will be sorted by appearance on the dimension line vector.
 */
export function multi_point_linear_dimension(
  layout: GenericLayoutType,
  base: UVec,
  points: Iterable<UVec>,
  angle = 0,
  ucs: UCS | null = null,
  avoid_double_rendering = true,
  dimstyle = "EZDXF",
  override: Record<string, unknown> | null = null,
  dxfattribs: unknown = null,
  discard = false,
): void {
  const layout_ = layout as unknown as MultiPointLayout;

  const suppress_arrow1 = (dimstyle_override: MultiPointStyle): boolean => {
    const [arrow_name1] = dimstyle_override.get_arrow_names();
    if (arrow_name1 === null || CAN_SUPPRESS_ARROW1.has(arrow_name1)) {
      return true;
    } else {
      return false;
    }
  };

  const sorted_points = sort_projected_points(points, angle);
  const base_ = new Vec2(base);
  const override_: Record<string, unknown> = override ?? {};
  override_["dimtix"] = 1; // do not place measurement text outside
  override_["dimtvp"] = 0; // do not place measurement text outside
  override_["multi_point_mode"] = true;
  // 1 .. move wide text up; 2 .. move wide text down; None .. ignore
  // moving text down, looks best combined with text fill bg: DIMTFILL = 1
  let move_wide_text: number = 1;
  let _suppress_arrow1 = false;
  let first_run = true;

  for (let i = 0; i < sorted_points.length - 1; i++) {
    const p1 = sorted_points[i]!;
    const p2 = sorted_points[i + 1]!;
    const _override: Record<string, unknown> = { ...override_ };
    _override["move_wide_text"] = move_wide_text;
    if (avoid_double_rendering && !first_run) {
      _override["dimse1"] = 1;
      _override["suppress_arrow1"] = _suppress_arrow1;
    }

    const style = layout_.add_linear_dim(new Vec3(base_), new Vec3(p1), new Vec3(p2), {
      angle,
      dimstyle,
      override: _override,
      dxfattribs,
    });
    if (first_run) {
      _suppress_arrow1 = suppress_arrow1(style);
    }

    const renderer = style.render(ucs, { discard });
    if (renderer.measurement.is_wide_text) {
      // after wide text switch moving direction
      if (move_wide_text === 1) {
        move_wide_text = 2;
      } else {
        move_wide_text = 1;
      }
    } else {
      // reset to move text up
      move_wide_text = 1;
    }
    first_run = false;
  }
}
