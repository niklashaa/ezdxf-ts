import { Vec2, type UVec } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { BaseDimensionRenderer, Measurement, LengthMeasurement } from "./dimBase.js";
import type { Dimension } from "../entities/dimension.js";
import type { DimStyleOverride } from "../entities/dimstyleoverride.js";
import type { CreatorInterface } from "../graphicsfactory.js";
type GenericLayoutType = CreatorInterface;
export declare class RadiusMeasurement extends LengthMeasurement {
    text_prefix: string;
    constructor(dim_style: DimStyleOverride, color: number, scale: number, prefix: string);
    format_text(value: number): string;
}
/**
 * Radial dimension line renderer.
 *
 * Super class of DiameterDimension.
 */
export declare class RadiusDimension extends BaseDimensionRenderer {
    is_diameter_dim: boolean;
    is_radius_dim: boolean;
    center: Vec2;
    point_on_circle: Vec2;
    dim_line_vec: Vec2;
    dim_line_angle: number;
    radius: number;
    outside_default_distance: number;
    outside_default_defpoint: Vec2;
    outside_text_force_dimline: boolean;
    _total_text_width: number;
    _center(): Vec2;
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    init_measurement(color: number, scale: number): Measurement;
    get_text_location(): Vec2;
    get_default_text_location(): Vec2;
    get_user_defined_text_location(): Vec2;
    is_location_outside(location: Vec2): boolean;
    render(block: GenericLayoutType): void;
    render_default_location(): void;
    render_user_location(): void;
    add_arrow(location: Vec2, rotate: boolean): Vec2;
    add_radial_dim_line(end: UVec): void;
    add_radial_dim_line_from_text(start: Vec2, end: UVec): void;
    add_horiz_ext_line_default(start: UVec): void;
    add_horiz_ext_line_user(start: UVec): void;
    add_radial_ext_line_default(start: UVec): void;
    add_radial_ext_line_user(start: UVec): void;
    add_measurement_text(dim_text: string, pos: Vec2, rotation: number): void;
    transform_ucs_to_wcs(): void;
}
/**
 * Add center mark/lines to radius and diameter dimensions.
 */
export declare function add_center_mark(dim: RadiusDimension): void;
export { Measurement };
