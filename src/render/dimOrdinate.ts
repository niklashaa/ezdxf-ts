// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/render/dim_ordinate.py — the `OrdinateDimension`
// renderer (W-F2 slice 2).
//
// PORT: like `dimBase.ts`, snake_case identifiers are kept verbatim to stay
// mechanically 1:1 with `dim_ordinate.py`. Class name unchanged per
// CONVENTIONS.md.
//
// PORT: upstream computes the required defpoints and the local coordinate
// system BEFORE calling `super().__init__`. TypeScript forbids using `this`
// before `super()`, so these fields are assigned right AFTER `super()` instead.
// `BaseDimensionRenderer`'s constructor never reads any of them, so the only
// observable difference is the ordering of a `DXFMissingDefinitionPoint` throw
// versus base-class initialization — not exercised by any test.
import { Vec2, NULLVEC, type UVec } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { ZeroDivisionError } from "../math/vector.js";
import { DIM_ORDINATE_TYPE } from "../lldxf/const.js";
import { DimStyleOverride } from "../entities/dimstyleoverride.js";
import {
  BaseDimensionRenderer,
  get_required_defpoint,
  compile_mtext,
  TextBox,
} from "./dimBase.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { Dimension } from "../entities/dimension.js";

// PORT: `GenericLayoutType` — the graphics factory base shared by every layout.
type GenericLayoutType = CreatorInterface;

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

export class OrdinateDimension extends BaseDimensionRenderer {
  // Required defpoints:
  // defpoint = origin (group code 10)
  // defpoint2 = feature location (group code 13)
  // defpoint3 = end of leader (group code 14)
  // user text location is ignored (group code 11) and replaced by default
  // location calculated by the ezdxf renderer:
  origin_ocs!: Vec2;
  feature_location_ocs!: Vec2;
  end_of_leader_ocs!: Vec2;
  horizontal_dir!: number;
  rotation!: number;
  local_x_axis!: Vec2;
  local_y_axis!: Vec2;
  x_type!: boolean;
  leader_vec_ocs!: Vec2;
  measurement_direction!: Vec2;
  measurement_orthogonal!: Vec2;
  text_box!: TextBox;

  constructor(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ) {
    super(dimension, ucs, override);

    // The local coordinate system is defined by origin and the
    // horizontal_direction in OCS:
    this.origin_ocs = get_required_defpoint(dimension, "defpoint");
    this.feature_location_ocs = get_required_defpoint(dimension, "defpoint2");
    this.end_of_leader_ocs = get_required_defpoint(dimension, "defpoint3");
    // Horizontal direction in clockwise orientation, see DXF reference
    // for group code 51:
    this.horizontal_dir = -(dimension.dxf.get("horizontal_direction", 0.0) as number);
    this.rotation = radians(this.horizontal_dir);
    this.local_x_axis = Vec2.fromAngle(this.rotation);
    this.local_y_axis = this.local_x_axis.orthogonal();
    this.x_type = Boolean(
      // x-type is set!
      (dimension.dxf.get("dimtype", 0) as number) & DIM_ORDINATE_TYPE,
    );

    // Measurement directions can be opposite to local x- or y-axis
    this.leader_vec_ocs = this.end_of_leader_ocs.sub(this.feature_location_ocs);
    const leader_x_vec = this.local_x_axis.project(this.leader_vec_ocs);
    const leader_y_vec = this.local_y_axis.project(this.leader_vec_ocs);
    try {
      this.measurement_direction = leader_x_vec.normalize();
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        this.measurement_direction = new Vec2(1, 0);
      } else {
        throw e;
      }
    }
    try {
      this.measurement_orthogonal = leader_y_vec.normalize();
    } catch (e) {
      if (e instanceof ZeroDivisionError) {
        this.measurement_orthogonal = new Vec2(0, 1);
      } else {
        throw e;
      }
    }

    if (!this.x_type) {
      [this.measurement_direction, this.measurement_orthogonal] = [
        this.measurement_orthogonal,
        this.measurement_direction,
      ];
    }

    this.update_measurement();
    if (this.tol.has_limits) {
      this.tol.update_limits(this.measurement.value);
    }

    // Text width and -height is required first, text location and -rotation
    // are not valid yet:
    this.text_box = this.init_text_box();

    // Set text location and rotation:
    this.measurement.text_location = this.get_default_text_location();
    this.measurement.text_rotation = this.get_default_text_rotation();

    // Update text box location and -rotation:
    this.text_box.center = this.measurement.text_location;
    this.text_box.angle = this.measurement.text_rotation;
    this.geometry.set_text_box(this.text_box);

    // Update final text location in the DIMENSION entity:
    this.dimension.dxf.text_midpoint = this.measurement.text_location;
  }

  get_default_text_location(): Vec2 {
    let text_vertical_shifting_dir: Vec2;
    if (this.x_type) {
      text_vertical_shifting_dir = this.local_x_axis.negate();
    } else {
      text_vertical_shifting_dir = this.local_y_axis;
    }

    // user text location is not supported and ignored:
    return this.end_of_leader_ocs
      .add(this.measurement_orthogonal.mul(this.text_box.width * 0.5))
      .add(
        text_vertical_shifting_dir.mul(
          this.measurement.text_vertical_distance(),
        ),
      );
  }

  get_default_text_rotation(): number {
    // user text rotation is not supported and ignored:
    return (this.x_type ? 90.0 : 0.0) + this.horizontal_dir;
  }

  update_measurement(): void {
    const feature_location_vec: Vec2 = this.feature_location_ocs.sub(
      this.origin_ocs,
    );
    // ordinate measurement is always absolute:
    this.measurement.update(
      this.x_type
        ? this.local_x_axis.project(feature_location_vec).magnitude
        : this.local_y_axis.project(feature_location_vec).magnitude,
    );
  }

  get_defpoints(): Vec2[] {
    return [this.origin_ocs, this.feature_location_ocs, this.end_of_leader_ocs];
  }

  /**
   * Transforms dimension definition points into WCS or if required into OCS.
   */
  override transform_ucs_to_wcs(): void {
    const dxf = this.dimension.dxf;
    const ucs = this.geometry.ucs;

    const from_ucs = (attr: string, func: (p: UVec) => UVec): void => {
      const point = dxf.get(attr, NULLVEC) as UVec;
      dxf.set(attr, func(point));
    };

    from_ucs("defpoint", (p) => ucs.toWcs(p));
    from_ucs("defpoint2", (p) => ucs.toWcs(p));
    from_ucs("defpoint3", (p) => ucs.toWcs(p));
    from_ucs("text_midpoint", (p) => ucs.toOcs(p));

    // Horizontal direction in clockwise orientation, see DXF reference
    // for group code 51:
    dxf.set("horizontal_direction", -ucs.toOcsAngleDeg(this.horizontal_dir));
  }

  /**
   * Main method to create dimension geometry of basic DXF entities in the
   * associated BLOCK layout.
   */
  override render(block: GenericLayoutType): void {
    super.render(block);
    this.add_ordinate_leader();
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
    }
    this.geometry.add_defpoints(this.get_defpoints());
  }

  add_ordinate_leader(): void {
    // DXF attributes from first extension line not from dimension line!
    const attribs = this.extension_lines.dxfattribs(1);
    // The ordinate leader is normal to the measurement direction.
    // leader direction and text direction:
    const direction = this.measurement_orthogonal;
    const leg_size = this.arrows.arrow_size * 2.0;
    //            /---1---TEXT
    // x----0----/
    // d0 = distance from feature location (x) to 1st upward junction
    const d0 =
      direction.project(this.leader_vec_ocs).magnitude - 2.0 * leg_size;

    const start0 = this.feature_location_ocs.add(
      direction.mul(this.extension_lines.offset),
    );
    const end0 = this.feature_location_ocs.add(
      direction.mul(Math.max(leg_size, d0)),
    );
    const start1 = this.end_of_leader_ocs.sub(direction.mul(leg_size));
    let end1 = this.end_of_leader_ocs;
    if (this.measurement.vertical_placement !== 0) {
      end1 = end1.add(direction.mul(this.text_box.width));
    }

    this.add_line(start0, end0, attribs);
    this.add_line(end0, start1, attribs);
    this.add_line(start1, end1, attribs);
  }

  /** Add measurement text to dimension BLOCK. */
  add_measurement_text(dim_text: string, pos: Vec2, rotation: number): void {
    const attribs = this.measurement.dxfattribs();
    this.add_text(dim_text, pos, rotation, attribs);
  }
}
