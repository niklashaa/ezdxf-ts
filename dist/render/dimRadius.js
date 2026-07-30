// Copyright (c) 2018-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/render/dim_radius.py — the radial dimension renderer
// and shared center-mark helper (W-F2 slice 2). Keeps upstream's snake_case
// identifiers verbatim like the sibling `dimBase.ts`, so the concrete renderer
// stays a 1:1 translation and can call the (snake_case) base API.
import { Vec2 } from "../math/vector.js";
import { normalizeTextAngle } from "../tools/utils.js";
import { ARROWS, connectionPoint } from "./arrows.js";
import { DXFInternalEzdxfError } from "../lldxf/const.js";
import { BaseDimensionRenderer, Measurement, LengthMeasurement, compile_mtext, } from "./dimBase.js";
export class RadiusMeasurement extends LengthMeasurement {
    text_prefix;
    constructor(dim_style, color, scale, prefix) {
        super(dim_style, color, scale);
        this.text_prefix = prefix;
    }
    format_text(value) {
        let text = super.format_text(value);
        if (text && text[0] !== this.text_prefix) {
            text = this.text_prefix + text;
        }
        return text;
    }
}
/**
 * Radial dimension line renderer.
 *
 * Super class of DiameterDimension.
 */
export class RadiusDimension extends BaseDimensionRenderer {
    is_diameter_dim = false;
    is_radius_dim = false;
    center;
    point_on_circle;
    dim_line_vec;
    dim_line_angle;
    radius;
    outside_default_distance;
    outside_default_defpoint;
    outside_text_force_dimline;
    _total_text_width = 0.0;
    _center() {
        return new Vec2(this.dimension.dxf.defpoint);
    }
    constructor(dimension, ucs = null, override = null) {
        super(dimension, ucs, override);
        const dimtype = this.dimension.dimtype;
        const measurement = this.measurement;
        if (dimtype === 3) {
            this.is_diameter_dim = true;
        }
        else if (dimtype === 4) {
            this.is_radius_dim = true;
        }
        else {
            throw new DXFInternalEzdxfError(`Invalid dimension type ${dimtype}`);
        }
        this.center = this._center(); // override in diameter dimension
        this.point_on_circle = new Vec2(this.dimension.dxf.defpoint4);
        // modify parameters for special scenarios
        if (measurement.user_location === null) {
            if (measurement.text_is_inside &&
                measurement.text_inside_horizontal &&
                measurement.text_movement_rule === 1) {
                // move text, add leader
                // use algorithm for user define dimension line location
                measurement.user_location = this.center.lerp(this.point_on_circle);
                measurement.text_valign = 0; // text vertical centered
            }
        }
        const direction = this.point_on_circle.sub(this.center);
        this.dim_line_vec = direction.normalize();
        this.dim_line_angle = this.dim_line_vec.angleDeg;
        this.radius = direction.magnitude;
        // get_measurement() works for radius and diameter dimension
        measurement.update(this.dimension.get_measurement());
        this.outside_default_distance = this.radius + 2 * this.arrows.arrow_size;
        this.outside_default_defpoint = this.center.add(this.dim_line_vec.mul(this.outside_default_distance));
        this.outside_text_force_dimline = Boolean(this.dim_style.get("dimtofl", 1));
        // final dimension text (without limits or tolerance)
        // default location is outside, if not forced to be inside
        measurement.text_is_outside = !measurement.force_text_inside;
        // text_outside: user defined location, overrides default location
        if (measurement.user_location !== null) {
            measurement.text_is_outside = this.is_location_outside(measurement.user_location);
        }
        this._total_text_width = 0.0;
        if (measurement.text) {
            // text width and required space
            this._total_text_width = this.total_text_width();
            if (this.tol.has_limits) {
                // limits show the upper and lower limit of the measurement as
                // stacked values and with the size of tolerances
                this.tol.update_limits(measurement.value);
            }
        }
        // default rotation is angle of dimension line, from center to point on circle.
        let rotation = this.dim_line_angle;
        if (measurement.text_is_outside && measurement.text_outside_horizontal) {
            rotation = 0.0;
        }
        else if (measurement.text_is_inside &&
            measurement.text_inside_horizontal) {
            rotation = 0.0;
        }
        // final absolute text rotation (x-axis=0)
        measurement.text_rotation = normalizeTextAngle(rotation, true);
        // final text location
        measurement.text_location = this.get_text_location();
        this.geometry.set_text_box(this.init_text_box());
        // write final text location into DIMENSION entity
        if (measurement.user_location) {
            this.dimension.dxf.text_midpoint = measurement.user_location;
        }
        else if (
        // default locations
        measurement.text_is_outside &&
            measurement.text_outside_horizontal) {
            this.dimension.dxf.text_midpoint = this.outside_default_defpoint;
        }
        else {
            this.dimension.dxf.text_midpoint = measurement.text_location;
        }
    }
    init_measurement(color, scale) {
        return new RadiusMeasurement(this.dim_style, color, scale, "R");
    }
    get_text_location() {
        // Returns text midpoint from user defined location or default text
        // location.
        if (this.measurement.user_location !== null) {
            return this.get_user_defined_text_location();
        }
        else {
            return this.get_default_text_location();
        }
    }
    get_default_text_location() {
        // Returns default text midpoint based on `text_valign` and `text_outside`.
        const measurement = this.measurement;
        if (measurement.text_is_outside && measurement.text_outside_horizontal) {
            let hdist = this._total_text_width / 2.0;
            if (measurement.vertical_placement === 0) {
                // shift text horizontal if vertical centered
                hdist += this.arrows.arrow_size;
            }
            const angle = pyMod360(this.dim_line_angle); // normalize 0 .. 360
            if (90.0 < angle && angle <= 270.0) {
                hdist = -hdist;
            }
            return this.outside_default_defpoint.add(new Vec2(hdist, measurement.text_vertical_distance()));
        }
        const text_direction = Vec2.fromDegAngle(measurement.text_rotation);
        const vertical_direction = text_direction.orthogonal(true);
        const vertical_distance = measurement.text_vertical_distance();
        let text_midpoint;
        if (measurement.text_is_inside) {
            const hdist = (this.radius - this.arrows.arrow_size) / 2.0;
            text_midpoint = this.center.add(this.dim_line_vec.mul(hdist));
        }
        else {
            const hdist = this._total_text_width / 2.0 +
                this.arrows.arrow_size +
                measurement.text_gap;
            text_midpoint = this.point_on_circle.add(this.dim_line_vec.mul(hdist));
        }
        return text_midpoint.add(vertical_direction.mul(vertical_distance));
    }
    get_user_defined_text_location() {
        // Returns text midpoint for user defined dimension location.
        const measurement = this.measurement;
        const user_location = measurement.user_location;
        const text_outside_horiz = measurement.text_is_outside && measurement.text_outside_horizontal;
        const text_inside_horiz = measurement.text_is_inside && measurement.text_inside_horizontal;
        if (text_outside_horiz || text_inside_horiz) {
            let hdist = this._total_text_width / 2.0;
            if (measurement.vertical_placement === 0) {
                // shift text horizontal if vertical centered
                hdist += this.arrows.arrow_size;
            }
            if (user_location.x <= this.point_on_circle.x) {
                hdist = -hdist;
            }
            const vdist = measurement.text_vertical_distance();
            return user_location.add(new Vec2(hdist, vdist));
        }
        else {
            const text_normal_vec = Vec2.fromDegAngle(measurement.text_rotation).orthogonal();
            return user_location.add(text_normal_vec.mul(measurement.text_vertical_distance()));
        }
    }
    is_location_outside(location) {
        const radius = location.sub(this.center).magnitude;
        return radius > this.radius;
    }
    render(block) {
        // Create dimension geometry of basic DXF entities in the associated
        // BLOCK layout.
        // call required to setup some requirements
        super.render(block);
        const measurement = this.measurement;
        if (!this.dimension_line.suppress1) {
            if (measurement.user_location !== null) {
                this.render_user_location();
            }
            else {
                this.render_default_location();
            }
        }
        // add measurement text as last entity to see text fill properly
        if (measurement.text) {
            let text;
            if (this.geometry.supports_dxf_r2000) {
                text = compile_mtext(this.measurement, this.tol);
            }
            else {
                text = measurement.text;
            }
            this.add_measurement_text(text, measurement.text_location, measurement.text_rotation);
        }
        // add POINT entities at definition points
        this.geometry.add_defpoints([this.center, this.point_on_circle]);
    }
    render_default_location() {
        // Create dimension geometry at the default dimension line locations.
        const measurement = this.measurement;
        let arrow_connection_point;
        if (!this.arrows.suppress1) {
            arrow_connection_point = this.add_arrow(this.point_on_circle, measurement.text_is_outside);
        }
        else {
            arrow_connection_point = this.point_on_circle;
        }
        if (measurement.text_is_outside) {
            if (this.outside_text_force_dimline) {
                this.add_radial_dim_line(this.point_on_circle);
            }
            else {
                add_center_mark(this);
            }
            if (measurement.text_outside_horizontal) {
                this.add_horiz_ext_line_default(arrow_connection_point);
            }
            else {
                this.add_radial_ext_line_default(arrow_connection_point);
            }
        }
        else {
            if (measurement.text_movement_rule === 1) {
                // move text, add leader -> dimline from text to point on circle
                this.add_radial_dim_line_from_text(this.center.lerp(this.point_on_circle), arrow_connection_point);
                add_center_mark(this);
            }
            else {
                // dimline from center to point on circle
                this.add_radial_dim_line(arrow_connection_point);
            }
        }
    }
    render_user_location() {
        // Create dimension geometry at user defined dimension locations.
        const measurement = this.measurement;
        const preserve_outside = measurement.text_is_outside;
        const leader = measurement.text_movement_rule !== 2;
        if (!leader) {
            measurement.text_is_outside = false; // render dimension line like text inside
        }
        // add arrow symbol (block references)
        let arrow_connection_point;
        if (!this.arrows.suppress1) {
            arrow_connection_point = this.add_arrow(this.point_on_circle, measurement.text_is_outside);
        }
        else {
            arrow_connection_point = this.point_on_circle;
        }
        if (measurement.text_is_outside) {
            if (this.outside_text_force_dimline) {
                this.add_radial_dim_line(this.point_on_circle);
            }
            else {
                add_center_mark(this);
            }
            if (measurement.text_outside_horizontal) {
                this.add_horiz_ext_line_user(arrow_connection_point);
            }
            else {
                this.add_radial_ext_line_user(arrow_connection_point);
            }
        }
        else {
            if (measurement.text_inside_horizontal) {
                this.add_horiz_ext_line_user(arrow_connection_point);
            }
            else {
                if (measurement.text_movement_rule === 2) {
                    // move text, no leader!
                    // dimline from center to point on circle
                    this.add_radial_dim_line(arrow_connection_point);
                }
                else {
                    // move text, add leader -> dimline from text to point on circle
                    this.add_radial_dim_line_from_text(measurement.user_location, arrow_connection_point);
                    add_center_mark(this);
                }
            }
        }
        measurement.text_is_outside = preserve_outside;
    }
    add_arrow(location, rotate) {
        // Add arrow or tick to dimension line, returns dimension line connection
        // point.
        const arrows = this.arrows;
        const attribs = arrows.dxfattribs();
        const arrow_name = arrows.arrow1_name;
        if (arrows.tick_size > 0.0) {
            // oblique stroke, but double the size
            this.add_blockref(ARROWS.oblique, location, this.dim_line_angle, arrows.tick_size * 2.0, attribs);
        }
        else {
            const scale = arrows.arrow_size;
            let angle = this.dim_line_angle;
            if (rotate) {
                angle += 180.0;
            }
            this.add_blockref(arrow_name, location, angle, scale, attribs);
            location = connectionPoint(arrow_name, location, scale, angle);
        }
        return location;
    }
    add_radial_dim_line(end) {
        // Add radial dimension line.
        const attribs = this.dimension_line.dxfattribs();
        this.add_line(this.center, new Vec2(end), attribs, true);
    }
    add_radial_dim_line_from_text(start, end) {
        // Add radial dimension line, starting point at the measurement text.
        const attribs = this.dimension_line.dxfattribs();
        let hshift = this._total_text_width / 2;
        if (this.measurement.vertical_placement !== 0) {
            // not center
            hshift = -hshift;
        }
        this.add_line(start.add(this.dim_line_vec.mul(hshift)), new Vec2(end), attribs, false);
    }
    add_horiz_ext_line_default(start) {
        // Add horizontal outside extension line from start for default locations.
        const attribs = this.dimension_line.dxfattribs();
        this.add_line(new Vec2(start), this.outside_default_defpoint, attribs);
        let hdist;
        if (this.measurement.vertical_placement === 0) {
            hdist = this.arrows.arrow_size;
        }
        else {
            hdist = this._total_text_width;
        }
        const angle = pyMod360(this.dim_line_angle); // normalize 0 .. 360
        if (90 < angle && angle <= 270) {
            hdist = -hdist;
        }
        const end = this.outside_default_defpoint.add(new Vec2(hdist, 0));
        this.add_line(this.outside_default_defpoint, end, attribs);
    }
    add_horiz_ext_line_user(start) {
        // Add horizontal extension line from start for user defined locations.
        const measurement = this.measurement;
        const user_location = measurement.user_location;
        const attribs = this.dimension_line.dxfattribs();
        this.add_line(new Vec2(start), user_location, attribs);
        let hdist;
        if (measurement.vertical_placement === 0) {
            hdist = this.arrows.arrow_size;
        }
        else {
            hdist = this._total_text_width;
        }
        if (user_location.x <= this.point_on_circle.x) {
            hdist = -hdist;
        }
        const end = user_location.add(new Vec2(hdist, 0));
        this.add_line(user_location, end, attribs);
    }
    add_radial_ext_line_default(start) {
        // Add radial outside extension line from start for default locations.
        const attribs = this.dimension_line.dxfattribs();
        const length = this.measurement.text_gap + this._total_text_width;
        const end = new Vec2(start).add(this.dim_line_vec.mul(length));
        this.add_line(new Vec2(start), end, attribs, true);
    }
    add_radial_ext_line_user(start) {
        // Add radial outside extension line from start for user defined location.
        const attribs = this.dimension_line.dxfattribs();
        let length = this._total_text_width / 2.0;
        if (this.measurement.vertical_placement === 0) {
            length = -length;
        }
        const end = this.measurement.user_location.add(this.dim_line_vec.mul(length));
        this.add_line(new Vec2(start), end, attribs);
    }
    add_measurement_text(dim_text, pos, rotation) {
        // Add measurement text to dimension BLOCK.
        const attribs = this.measurement.dxfattribs();
        this.add_text(dim_text, pos, rotation, attribs);
    }
    transform_ucs_to_wcs() {
        // Transforms dimension definition points into WCS or if required into OCS.
        const ucs = this.geometry.ucs;
        const from_ucs = (attr, func) => {
            const point = this.dimension.getDxfAttrib(attr);
            this.dimension.setDxfAttrib(attr, func(new Vec2(point)));
        };
        from_ucs("defpoint", (p) => ucs.toWcs(p));
        from_ucs("defpoint4", (p) => ucs.toWcs(p));
        from_ucs("text_midpoint", (p) => ucs.toOcs(p));
    }
}
// PORT: Python `value % 360.0` — Python's `%` on floats always returns a
// non-negative result for a positive modulus.
function pyMod360(value) {
    const r = value % 360.0;
    return r < 0 ? r + 360.0 : r;
}
/**
 * Add center mark/lines to radius and diameter dimensions.
 */
export function add_center_mark(dim) {
    const dim_type = dim.dimension.dimtype;
    let radius;
    if (dim_type === 4) {
        // Radius Dimension
        radius = dim.measurement.raw_value;
    }
    else if (dim_type === 3) {
        // Diameter Dimension
        radius = dim.measurement.raw_value / 2.0;
    }
    else {
        throw new TypeError(`Invalid dimension type: ${dim_type}`);
    }
    let mark_size = dim.dim_style.get("dimcen", 0);
    if (mark_size === 0) {
        return;
    }
    let center_lines = false;
    if (mark_size < 0) {
        mark_size = Math.abs(mark_size);
        center_lines = true;
    }
    const center = new Vec2(dim.center);
    // draw center mark
    const mark_x_vec = new Vec2(mark_size, 0);
    const mark_y_vec = new Vec2(0, mark_size);
    // use only  color and ignore linetype!
    const dxfattribs = { color: dim.dimension_line.color };
    dim.add_line(center.sub(mark_x_vec), center.add(mark_x_vec), dxfattribs);
    dim.add_line(center.sub(mark_y_vec), center.add(mark_y_vec), dxfattribs);
    if (center_lines) {
        const size = mark_size + radius;
        if (size < 2 * mark_size) {
            return; // not enough space for center lines
        }
        const start_x_vec = mark_x_vec.mul(2);
        const start_y_vec = mark_y_vec.mul(2);
        const end_x_vec = new Vec2(size, 0);
        const end_y_vec = new Vec2(0, size);
        dim.add_line(center.add(start_x_vec), center.add(end_x_vec), dxfattribs);
        dim.add_line(center.sub(start_x_vec), center.sub(end_x_vec), dxfattribs);
        dim.add_line(center.add(start_y_vec), center.add(end_y_vec), dxfattribs);
        dim.add_line(center.sub(start_y_vec), center.sub(end_y_vec), dxfattribs);
    }
}
// PORT: re-exported so `dimDiameter.ts` mirrors the upstream
// `from .dim_radius import (RadiusDimension, add_center_mark, Measurement,
// RadiusMeasurement)` import list.
export { Measurement };
