import { DXFValueError } from "../lldxf/const.js";
import { LinearDimension } from "./dimLinear.js";
import { OrdinateDimension } from "./dimOrdinate.js";
import { AngularDimension, Angular3PDimension, ArcLengthDimension, } from "./dimCurved.js";
import { DiameterDimension } from "./dimDiameter.js";
import { RadiusDimension } from "./dimRadius.js";
export class DimensionRenderer {
    dispatch(override, ucs = null) {
        const dimension = override.dimension;
        const dim_type = dimension.dimtype;
        const dxf_type = dimension.dxftype();
        if (dxf_type === "ARC_DIMENSION") {
            return this.arc_length(dimension, ucs, override);
        }
        else if (dxf_type === "LARGE_RADIAL_DIMENSION") {
            return this.large_radial(dimension, ucs, override);
        }
        else if (dim_type === 0 || dim_type === 1) {
            return this.linear(dimension, ucs, override);
        }
        else if (dim_type === 2) {
            return this.angular(dimension, ucs, override);
        }
        else if (dim_type === 3) {
            return this.diameter(dimension, ucs, override);
        }
        else if (dim_type === 4) {
            return this.radius(dimension, ucs, override);
        }
        else if (dim_type === 5) {
            return this.angular3p(dimension, ucs, override);
        }
        else if (dim_type === 6) {
            return this.ordinate(dimension, ucs, override);
        }
        else {
            throw new DXFValueError(`Unknown DIMENSION type: ${dim_type}`);
        }
    }
    /** Call renderer for linear dimension lines: horizontal, vertical and rotated */
    linear(dimension, ucs = null, override = null) {
        return new LinearDimension(dimension, ucs, override);
    }
    /** Call renderer for angular dimension defined by two lines. */
    angular(dimension, ucs = null, override = null) {
        return new AngularDimension(dimension, ucs, override);
    }
    /** Call renderer for diameter dimension */
    diameter(dimension, ucs = null, override = null) {
        return new DiameterDimension(dimension, ucs, override);
    }
    /** Call renderer for radius dimension */
    radius(dimension, ucs = null, override = null) {
        return new RadiusDimension(dimension, ucs, override);
    }
    /** Call renderer for large radial dimension */
    large_radial(_dimension, _ucs = null, _override = null) {
        // PORT: upstream raises NotImplementedError() here regardless of slice.
        throw new Error("PORT: needs dim_radius (large_radial), W-F2 slice 2");
    }
    /** Call renderer for angular dimension defined by three points. */
    angular3p(dimension, ucs = null, override = null) {
        return new Angular3PDimension(dimension, ucs, override);
    }
    /** Call renderer for ordinate dimension. */
    ordinate(dimension, ucs = null, override = null) {
        return new OrdinateDimension(dimension, ucs, override);
    }
    /** Call renderer for arc length dimension. */
    arc_length(dimension, ucs = null, override = null) {
        return new ArcLengthDimension(dimension, ucs, override);
    }
}
