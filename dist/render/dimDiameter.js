// Copyright (c) 2018-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/render/dim_diameter.py — the diameter dimension
// renderer (W-F2 slice 2), a subclass of `RadiusDimension`. Keeps upstream's
// snake_case identifiers verbatim like the sibling render modules.
import { Vec2 } from "../math/vector.js";
import { RadiusDimension, add_center_mark, RadiusMeasurement, } from "./dimRadius.js";
const PREFIX = "Ø";
/**
 * Diameter dimension line renderer.
 */
export class DiameterDimension extends RadiusDimension {
    point_on_circle2;
    init_measurement(color, scale) {
        return new RadiusMeasurement(this.dim_style, color, scale, PREFIX);
    }
    _center() {
        return new Vec2(this.dimension.dxf.defpoint).lerp(new Vec2(this.dimension.dxf.defpoint4));
    }
    constructor(dimension, ucs = null, override = null) {
        // Diameter dimension has the same styles for inside text as radius
        // dimension, except for the measurement text
        super(dimension, ucs, override);
        this.point_on_circle2 = new Vec2(this.dimension.dxf.defpoint);
    }
    add_text(text, pos, rotation, dxfattribs) {
        // escape diameter sign
        super.add_text(text.replaceAll(PREFIX, "%%c"), pos, rotation, dxfattribs);
    }
    get_default_text_location() {
        // Returns default text midpoint based on `text_valign` and `text_outside`.
        const measurement = this.measurement;
        if (measurement.text_is_outside && measurement.text_outside_horizontal) {
            return super.get_default_text_location();
        }
        const text_direction = Vec2.fromDegAngle(measurement.text_rotation);
        const vertical_direction = text_direction.orthogonal(true);
        const vertical_distance = measurement.text_vertical_distance();
        let text_midpoint;
        if (measurement.text_is_inside) {
            text_midpoint = this.center;
        }
        else {
            const hdist = this._total_text_width / 2.0 +
                this.arrows.arrow_size +
                measurement.text_gap;
            text_midpoint = this.point_on_circle.add(this.dim_line_vec.mul(hdist));
        }
        return text_midpoint.add(vertical_direction.mul(vertical_distance));
    }
    _add_arrow_1(rotate = false) {
        if (!this.arrows.suppress1) {
            return this.add_arrow(this.point_on_circle, rotate);
        }
        else {
            return this.point_on_circle;
        }
    }
    _add_arrow_2(rotate = true) {
        if (!this.arrows.suppress2) {
            return this.add_arrow(this.point_on_circle2, rotate);
        }
        else {
            return this.point_on_circle2;
        }
    }
    render_default_location() {
        // Create dimension geometry at the default dimension line locations.
        const measurement = this.measurement;
        if (measurement.text_is_outside) {
            const connection_point1 = this._add_arrow_1(true);
            if (this.outside_text_force_dimline) {
                this.add_diameter_dim_line(connection_point1, this._add_arrow_2());
            }
            else {
                add_center_mark(this);
            }
            if (measurement.text_outside_horizontal) {
                this.add_horiz_ext_line_default(connection_point1);
            }
            else {
                this.add_radial_ext_line_default(connection_point1);
            }
        }
        else {
            const connection_point1 = this._add_arrow_1(false);
            if (measurement.text_movement_rule === 1) {
                // move text, add leader -> dimline from text to point on circle
                this.add_radial_dim_line_from_text(this.center, connection_point1);
                add_center_mark(this);
            }
            else {
                // dimline from center to point on circle
                this.add_diameter_dim_line(connection_point1, this._add_arrow_2());
            }
        }
    }
    render_user_location() {
        // Create dimension geometry at user defined dimension locations.
        const measurement = this.measurement;
        const preserve_outside = measurement.text_is_outside;
        const leader = measurement.text_movement_rule !== 2;
        if (!leader) {
            // render dimension line like text inside
            measurement.text_is_outside = false;
        }
        // add arrow symbol (block references)
        const connection_point1 = this._add_arrow_1(measurement.text_is_outside);
        if (measurement.text_is_outside) {
            if (this.outside_text_force_dimline) {
                this.add_radial_dim_line(this.point_on_circle);
            }
            else {
                add_center_mark(this);
            }
            if (measurement.text_outside_horizontal) {
                this.add_horiz_ext_line_user(connection_point1);
            }
            else {
                this.add_radial_ext_line_user(connection_point1);
            }
        }
        else {
            if (measurement.text_inside_horizontal) {
                this.add_horiz_ext_line_user(connection_point1);
            }
            else {
                if (measurement.text_movement_rule === 2) {
                    // move text, no leader!
                    // dimline across the circle
                    const connection_point2 = this._add_arrow_2(true);
                    this.add_line(connection_point1, connection_point2, this.dimension_line.dxfattribs(), true);
                }
                else {
                    // move text, add leader -> dimline from text to point on circle
                    this.add_radial_dim_line_from_text(measurement.user_location, connection_point1);
                    add_center_mark(this);
                }
            }
        }
        measurement.text_is_outside = preserve_outside;
    }
    add_diameter_dim_line(start, end) {
        // Add diameter dimension line.
        const attribs = this.dimension_line.dxfattribs();
        this.add_line(start, end, attribs, true);
    }
}
