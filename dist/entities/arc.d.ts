import { Vec3, Matrix44, ConstructionArc } from "../math/index.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Circle } from "./circle.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_arc: DefSubclass;
export declare const acdb_arc_group_codes: Map<number, string | string[]>;
export declare const merged_arc_group_codes: Map<number, string>;
/** DXF ARC entity */
export declare class Arc extends Circle {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MERGED_GROUP_CODES: ReadonlyMap<number, string>;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Returns the start point of the arc in WCS, takes the OCS into account. */
    get startPoint(): Vec3;
    /** Returns the end point of the arc in WCS, takes the OCS into account. */
    get endPoint(): Vec3;
    /**
     * Yields `num` angles from start- to end angle in degrees in counter-clockwise
     * orientation. All angles are normalized in the range from [0, 360).
     */
    angles(num: number): IterableIterator<number>;
    /**
     * Approximate the arc by vertices in WCS, the argument `sagitta` defines the
     * maximum distance from the center of an arc segment to the center of its
     * chord.
     */
    flattening(sagitta: number): IterableIterator<Vec3>;
    /**
     * Transform ARC entity by transformation matrix `m` inplace. Raises
     * `NonUniformScalingError()` for non-uniform scaling.
     */
    transform(m: Matrix44): this;
    /**
     * Returns the 2D construction tool {@link ConstructionArc} but the extrusion
     * vector is ignored.
     */
    constructionTool(): ConstructionArc;
    /**
     * Set ARC data from the construction tool {@link ConstructionArc} but the
     * extrusion vector is ignored.
     */
    applyConstructionTool(arc: ConstructionArc): this;
}
