import { Vec2 } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { DimStyleOverride } from "../entities/dimstyleoverride.js";
import { BaseDimensionRenderer, TextBox } from "./dimBase.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { Dimension } from "../entities/dimension.js";
type GenericLayoutType = CreatorInterface;
export declare class OrdinateDimension extends BaseDimensionRenderer {
    origin_ocs: Vec2;
    feature_location_ocs: Vec2;
    end_of_leader_ocs: Vec2;
    horizontal_dir: number;
    rotation: number;
    local_x_axis: Vec2;
    local_y_axis: Vec2;
    x_type: boolean;
    leader_vec_ocs: Vec2;
    measurement_direction: Vec2;
    measurement_orthogonal: Vec2;
    text_box: TextBox;
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    get_default_text_location(): Vec2;
    get_default_text_rotation(): number;
    update_measurement(): void;
    get_defpoints(): Vec2[];
    /**
     * Transforms dimension definition points into WCS or if required into OCS.
     */
    transform_ucs_to_wcs(): void;
    /**
     * Main method to create dimension geometry of basic DXF entities in the
     * associated BLOCK layout.
     */
    render(block: GenericLayoutType): void;
    add_ordinate_leader(): void;
    /** Add measurement text to dimension BLOCK. */
    add_measurement_text(dim_text: string, pos: Vec2, rotation: number): void;
}
export {};
