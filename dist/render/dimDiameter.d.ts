import { Vec2 } from "../math/vector.js";
import { UCS } from "../math/ucs.js";
import { RadiusDimension, Measurement } from "./dimRadius.js";
import type { Dimension } from "../entities/dimension.js";
import type { DimStyleOverride } from "../entities/dimstyleoverride.js";
/**
 * Diameter dimension line renderer.
 */
export declare class DiameterDimension extends RadiusDimension {
    point_on_circle2: Vec2;
    init_measurement(color: number, scale: number): Measurement;
    _center(): Vec2;
    constructor(dimension: Dimension, ucs?: UCS | null, override?: DimStyleOverride | null);
    add_text(text: string, pos: Vec2, rotation: number, dxfattribs: Record<string, unknown> | null): void;
    get_default_text_location(): Vec2;
    _add_arrow_1(rotate?: boolean): Vec2;
    _add_arrow_2(rotate?: boolean): Vec2;
    render_default_location(): void;
    render_user_location(): void;
    add_diameter_dim_line(start: Vec2, end: Vec2): void;
}
