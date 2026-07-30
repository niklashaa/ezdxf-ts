import { Vec2, Vec3 } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { BaseDimensionRenderer, Tolerance, Measurement, LengthMeasurement, TextBox } from "./dimBase.js";
import type { Dimension } from "../entities/dimension.js";
import type { DXFEntity } from "../entities/dxfentity.js";
import type { DimStyleOverride } from "../entities/dimstyleoverride.js";
import type { CreatorInterface } from "../graphicsfactory.js";
type GenericLayoutType = CreatorInterface;
export declare function has_required_attributes(entity: DXFEntity, attrib_names: string[]): boolean;
export declare function format_angular_text(value: number, angle_units: number, dimrnd: number | null, dimdec: number, dimzin: number, dimdsep: string): string;
export declare function to_radians(value: number, dimaunit: number): number;
export declare class AngularTolerance extends Tolerance {
    angular_units: number;
    constructor(dim_style: DimStyleOverride, cap_height?: number, width_factor?: number, dim_scale?: number, angle_units?: number);
    format_text(value: number): string;
    update_limits(measurement: number): void;
}
export declare class AngleMeasurement extends Measurement {
    update(raw_measurement_value: number): void;
    format_text(value: number): string;
}
export declare function fits_into_arc_span(length: number, radius: number, arc_span: number): boolean;
export declare abstract class _CurvedDimensionLine extends BaseDimensionRenderer {
    remove_hidden_lines_of_dimline: boolean;
    center_of_arc: Vec2;
    dim_line_radius: number;
    ext1_dir: Vec2;
    start_angle_rad: number;
    ext2_dir: Vec2;
    end_angle_rad: number;
    arc_angle_span_rad: number;
    center_angle_rad: number;
    ext1_start: Vec2;
    ext2_start: Vec2;
    text_box: TextBox;
    arrows_outside: boolean;
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    get ocs_center_of_arc(): Vec3;
    /** Return the midpoint of the dimension line. */
    get dim_midpoint(): Vec2;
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
    transform_ucs_to_wcs(): void;
    default_location(shift?: number): Vec2;
    setup_text_and_arrow_fitting(): void;
    setup_text_location(): void;
    get_leader_points(): [Vec2, Vec2];
    render(block: GenericLayoutType): void;
    add_extension_lines(): void;
    _add_ext_line(start: Vec2, direction: Vec2, dxfattribs: Record<string, unknown>): void;
    add_arrows(): [number, number];
    add_dimension_line(start_offset: number, end_offset: number): void;
    add_arrow_extension_line(start_angle: number, end_angle: number): void;
    add_measurement_text(dim_text: string, pos: Vec2, rotation: number): void;
}
export declare abstract class _AngularCommonBase extends _CurvedDimensionLine {
    init_tolerance(scale: number, measurement: Measurement): Tolerance;
    init_measurement(_color: number, _scale: number): Measurement;
    update_measurement(): void;
}
/**
 * Angular dimension line renderer. The dimension line is defined by two lines.
 */
export declare class AngularDimension extends _AngularCommonBase {
    get leg1_start(): Vec2;
    get leg1_end(): Vec2;
    get leg2_start(): Vec2;
    get leg2_end(): Vec2;
    get dim_line_location(): Vec2;
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    get_defpoints(): Vec2[];
    get_center_of_arc(): Vec2;
    get_dim_line_radius(): number;
    get_ext1_dir(): Vec2;
    get_ext2_dir(): Vec2;
}
/**
 * Angular dimension line renderer. The dimension line is defined by three
 * points.
 */
export declare class Angular3PDimension extends _AngularCommonBase {
    get dim_line_location(): Vec2;
    get leg1_start(): Vec2;
    get leg2_start(): Vec2;
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    get_defpoints(): Vec2[];
    get_center_of_arc(): Vec2;
    get_dim_line_radius(): number;
    get_ext1_dir(): Vec2;
    get_ext2_dir(): Vec2;
}
export declare class ArcLengthMeasurement extends LengthMeasurement {
    format_text(value: number): string;
}
/**
 * Arc length dimension line renderer. Requires DXF R2004.
 */
export declare class ArcLengthDimension extends _CurvedDimensionLine {
    get dim_line_location(): Vec2;
    get leg1_start(): Vec2;
    get leg2_start(): Vec2;
    get arc_radius(): number;
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    get_defpoints(): Vec2[];
    init_measurement(_color: number, _scale: number): Measurement;
    get_center_of_arc(): Vec2;
    get_dim_line_radius(): number;
    get_ext1_dir(): Vec2;
    get_ext2_dir(): Vec2;
    update_measurement(): void;
}
export declare function detect_closer_defpoint(direction: Vec2, base: Vec2, p1: Vec2, p2: Vec2): Vec2;
export declare function arrow_offset_angles(arrow_name: string, size: number, radius: number): [number, number];
export {};
