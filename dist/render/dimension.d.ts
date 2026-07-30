import { UCS } from "../math/ucs.js";
import { DimStyleOverride } from "../entities/dimstyleoverride.js";
import { BaseDimensionRenderer } from "./dimBase.js";
import type { Dimension } from "../entities/dimension.js";
export declare class DimensionRenderer {
    dispatch(override: DimStyleOverride, ucs?: UCS | null): BaseDimensionRenderer;
    /** Call renderer for linear dimension lines: horizontal, vertical and rotated */
    linear(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null): BaseDimensionRenderer;
    /** Call renderer for angular dimension defined by two lines. */
    angular(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null): BaseDimensionRenderer;
    /** Call renderer for diameter dimension */
    diameter(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null): BaseDimensionRenderer;
    /** Call renderer for radius dimension */
    radius(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null): BaseDimensionRenderer;
    /** Call renderer for large radial dimension */
    large_radial(_dimension: Dimension, _ucs?: UCS | null, _override?: DimStyleOverride | null): BaseDimensionRenderer;
    /** Call renderer for angular dimension defined by three points. */
    angular3p(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null): BaseDimensionRenderer;
    /** Call renderer for ordinate dimension. */
    ordinate(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null): BaseDimensionRenderer;
    /** Call renderer for arc length dimension. */
    arc_length(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null): BaseDimensionRenderer;
}
