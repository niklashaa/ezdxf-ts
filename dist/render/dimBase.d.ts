import { Vec2, Vec3, type UVec } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { ConstructionBox } from "../math/box.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { Dimension } from "../entities/dimension.js";
import type { DimStyleOverride } from "../entities/dimstyleoverride.js";
type GenericLayoutType = CreatorInterface;
interface TextStyleLike {
    dxf: {
        get(key: string, def?: unknown): unknown;
    };
    getDxfAttrib(key: string, def?: unknown): unknown;
}
interface DimDoc {
    dxfversion: string;
    tables: {
        styles: {
            contains(name: string): boolean;
            get(name: string): TextStyleLike;
        };
    };
    blocks: {
        has(name: string): boolean;
    };
}
/** Text boundaries representation. */
export declare class TextBox extends ConstructionBox {
    constructor(center?: Vec2, width?: number, height?: number, angle?: number, hgap?: number, // horizontal gap - width
    vgap?: number);
}
export declare const PLUS_MINUS = "\u00B1";
export declare function OptionalVec2(v: UVec | null | undefined): Vec2 | null;
export declare function sign_char(value: number): string;
export declare function format_text(value: number, dimrnd?: number | null, dimdec?: number | null, dimzin?: number, dimdsep?: string): string;
export declare function apply_dimpost(text: string, dimpost: string): string;
export declare class Tolerance {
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
    constructor(dim_style: DimStyleOverride, cap_height?: number, width_factor?: number, dim_scale?: number);
    get enabled(): boolean;
    disable(): void;
    init_tolerance(): void;
    update_tolerance_text(tol_upper: number, tol_lower: number): void;
    init_limits(): void;
    format_text(value: number): string;
    get_text_width(upr: string, lwr: string): number;
    compile_mtext(text: string): string;
    update_limits(measurement: number): void;
}
export declare class ExtensionLines {
    static default_lineweight: number;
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
    constructor(dim_style: DimStyleOverride, default_color: number, scale: number);
    dxfattribs(num?: number): Record<string, unknown>;
}
export declare class DimensionLine {
    static default_lineweight: number;
    color: number;
    extension: number;
    linetype: string;
    lineweight: number;
    suppress1: boolean;
    suppress2: boolean;
    has_dim_line_if_text_outside: boolean;
    constructor(dim_style: DimStyleOverride, default_color: number, scale: number);
    dxfattribs(): Record<string, unknown>;
}
export declare class Arrows {
    color: number;
    tick_size: number;
    arrow1_name: string;
    arrow2_name: string;
    arrow_size: number;
    suppress1: boolean;
    suppress2: boolean;
    constructor(dim_style: DimStyleOverride, color: number, scale: number);
    get has_ticks(): boolean;
    dxfattribs(): Record<string, unknown>;
}
export declare abstract class Measurement {
    raw_value: number;
    value: number;
    text: string;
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
    constructor(dim_style: DimStyleOverride, color: number, scale: number);
    get text_is_inside(): boolean;
    get has_relative_text_movement(): boolean;
    apply_text_shift(location: Vec2, text_rotation: number): Vec2;
    get vertical_placement(): number;
    text_vertical_distance(): number;
    text_width(text: string): number;
    text_override(measurement: number): string;
    location_override(location: UVec, leader?: boolean, relative?: boolean): void;
    dxfattribs(): Record<string, unknown>;
    abstract update(raw_measurement_value: number): void;
    abstract format_text(value: number): string;
}
export declare class LengthMeasurement extends Measurement {
    update(raw_measurement_value: number): void;
    format_text(value: number): string;
}
/**
 * Geometry layout entities are located in the OCS defined by the extrusion
 * vector of the DIMENSION entity and the z-axis of the OCS point 'text_midpoint'
 * (group code 11).
 */
export declare class Geometry {
    dimension: Dimension;
    doc: DimDoc;
    dxfversion: string;
    supports_dxf_r2000: boolean;
    supports_dxf_r2007: boolean;
    ucs: UCS;
    extrusion: Vec3;
    requires_extrusion: boolean;
    layout: GenericLayoutType;
    private _text_box;
    constructor(dimension: Dimension, ucs: UCS, layout: GenericLayoutType);
    get has_text_box(): boolean;
    set_layout(layout: GenericLayoutType): void;
    set_text_box(text_box: TextBox): void;
    has_block(name: string): boolean;
    add_arrow_blockref(name: string, insert: Vec2, size: number, rotation: number, dxfattribs: Record<string, unknown>): void;
    add_blockref(name: string, insert: Vec2, rotation: number, dxfattribs: Record<string, unknown>): void;
    add_text(text: string, pos: Vec2, rotation: number, dxfattribs: Record<string, unknown>): void;
    add_mtext(text: string, pos: Vec2, rotation: number, dxfattribs: Record<string, unknown>): void;
    add_defpoints(points: Iterable<Vec2>): void;
    add_line(start: Vec2, end: Vec2, dxfattribs: Record<string, unknown>, remove_hidden_lines?: boolean): void;
    add_arc(center: Vec2, radius: number, start_angle: number, end_angle: number, dxfattribs?: Record<string, unknown> | null, remove_hidden_lines?: boolean): void;
}
declare function degToRad(a: number): number;
/** Base rendering class for DIMENSION entities. */
export declare class BaseDimensionRenderer {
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
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    init_geometry(dimension: Dimension, ucs?: UCS | null): Geometry;
    init_tolerance(scale: number, measurement: Measurement): Tolerance;
    init_extension_lines(color: number, scale: number): ExtensionLines;
    init_dimension_line(color: number, scale: number): DimensionLine;
    init_arrows(color: number, scale: number): Arrows;
    init_measurement(color: number, scale: number): Measurement;
    init_text_box(): TextBox;
    get_required_defpoint(name: string): Vec2;
    render(block: GenericLayoutType): void;
    total_text_width(): number;
    default_attributes(): Record<string, unknown>;
    location_override(location: UVec, leader?: boolean, relative?: boolean): void;
    add_line(start: Vec2, end: Vec2, dxfattribs: Record<string, unknown> | null, remove_hidden_lines?: boolean): void;
    add_arc(center: Vec2, radius: number, start_angle: number, end_angle: number, dxfattribs?: Record<string, unknown> | null, remove_hidden_lines?: boolean): void;
    add_blockref(name: string, insert: Vec2, rotation: number, scale: number, dxfattribs: Record<string, unknown> | null): void;
    add_text(text: string, pos: Vec2, rotation: number, dxfattribs: Record<string, unknown> | null): void;
    add_leader(p1: Vec2, p2: Vec2, p3: Vec2): void;
    transform_ucs_to_wcs(): void;
    finalize(): void;
}
export declare function order_leader_points(p1: Vec2, p2: Vec2, p3: Vec2): [Vec2, Vec2];
export declare function get_center_leader_points(target_point: Vec2, text_box: TextBox, leg_length: number): [Vec2, Vec2];
export declare function get_required_defpoint(dim: Dimension, name: string): Vec2;
export declare function visible_arcs(center: Vec2, radius: number, start_angle: number, end_angle: number, box: ConstructionBox): Array<[number, number]>;
export declare function get_text_style(doc: DimDoc, name: string): TextStyleLike;
export declare function get_char_height(dim_style: DimStyleOverride, text_style: TextStyleLike): number;
export declare function compile_mtext(measurement: Measurement, tol: Tolerance): string;
export { degToRad };
