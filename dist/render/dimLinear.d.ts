import { Vec2, type UVec } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { DimStyleOverride } from "../entities/dimstyleoverride.js";
import { BaseDimensionRenderer, Measurement } from "./dimBase.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { Dimension } from "../entities/dimension.js";
type GenericLayoutType = CreatorInterface;
/**
 * Linear dimension line renderer, used for horizontal, vertical, rotated and
 * aligned DIMENSION entities.
 */
export declare class LinearDimension extends BaseDimensionRenderer {
    oblique_angle: number;
    dim_line_angle: number;
    dim_line_angle_rad: number;
    ext_line_angle: number;
    ext_line_angle_rad: number;
    ext1_line_start: Vec2;
    ext2_line_start: Vec2;
    dim_line_start: Vec2;
    dim_line_end: Vec2;
    dim_line_center: Vec2;
    dim_line_vec: Vec2;
    multi_point_mode: boolean;
    move_wide_text: boolean | number | null;
    private _total_text_width;
    required_arrows_space: number;
    arrows_outside: boolean;
    leader1: Vec2;
    leader2: Vec2;
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    init_measurement(_color: number, _scale: number): Measurement;
    /**
     * Main method to create dimension geometry of basic DXF entities in the
     * associated BLOCK layout.
     */
    render(block: GenericLayoutType): void;
    /**
     * Get text midpoint in UCS from user defined location or default text
     * location.
     */
    get_text_location(): Vec2;
    /**
     * Calculate default text location in UCS based on `text_halign`,
     * `text_valign` and `text_outside`.
     */
    default_text_location(): Vec2;
    /**
     * Add arrows or ticks to dimension.
     *
     * Returns: dimension line connection points
     */
    add_arrows(): [Vec2, Vec2];
    /**
     * Add extension lines to arrows placed outside of dimension extension lines.
     * Called by `add_arrows()`.
     */
    add_arrow_extension_lines(): void;
    /** Add measurement text to dimension BLOCK. */
    add_measurement_text(dim_text: string, pos: Vec2, rotation: number): void;
    /**
     * Add dimension line to dimension BLOCK, adds extension DIMDLE if required,
     * and uses DIMSD1 or DIMSD2 to suppress first or second part of dimension
     * line. Removes line parts hidden by dimension text.
     */
    add_dimension_line(start: Vec2, end: Vec2): void;
    /**
     * Adjust start and end point of extension line by dimension variables DIMEXE,
     * DIMEXO, DIMEXFIX, DIMEXLEN.
     *
     * Returns: adjusted start and end point
     */
    extension_line_points(start: Vec2, end: Vec2, text_above_extline?: boolean): [Vec2, Vec2];
    /**
     * Transforms dimension definition points into WCS or if required into OCS.
     *
     * Can not be called in the constructor, because inherited classes may need
     * unmodified values.
     */
    transform_ucs_to_wcs(): void;
}
export declare const CAN_SUPPRESS_ARROW1: ReadonlySet<string>;
export declare function sort_projected_points(points: Iterable<UVec>, angle?: number): Vec2[];
/**
 * Creates multiple DIMENSION entities for each point pair in `points`.
 * Measurement points will be sorted by appearance on the dimension line vector.
 */
export declare function multi_point_linear_dimension(layout: GenericLayoutType, base: UVec, points: Iterable<UVec>, angle?: number, ucs?: UCS | null, avoid_double_rendering?: boolean, dimstyle?: string, override?: Record<string, unknown> | null, dxfattribs?: unknown, discard?: boolean): void;
export {};
