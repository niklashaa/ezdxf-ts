import { Vec3, Matrix44, OCSTransform } from "../math/index.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { Ellipse } from "./ellipse.js";
import type { Spline } from "./spline.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_circle: DefSubclass;
export declare const acdb_circle_group_codes: Map<number, string | string[]>;
export declare const merged_circle_group_codes: Map<number, string>;
/** DXF CIRCLE entity */
export declare class Circle extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MERGED_GROUP_CODES: ReadonlyMap<number, string>;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /**
     * Yields the vertices of the circle of all given `angles` as {@link Vec3}
     * instances in WCS.
     *
     * @param angles iterable of angles in OCS as degrees, angle goes
     *   counter-clockwise around the extrusion vector, and the OCS x-axis defines
     *   0-degree.
     */
    vertices(angles: Iterable<number>): IterableIterator<Vec3>;
    /**
     * Approximate the circle by vertices in WCS as {@link Vec3} instances. The
     * argument `sagitta` is the maximum distance from the center of an arc segment
     * to the center of its chord. Yields a closed polygon where the start vertex
     * is equal to the end vertex!
     */
    flattening(sagitta: number): IterableIterator<Vec3>;
    /**
     * Transform the CIRCLE entity by transformation matrix `m` inplace. Raises
     * `NonUniformScalingError()` for non-uniform scaling.
     */
    transform(m: Matrix44): this;
    _transform(ocs: OCSTransform): this;
    /**
     * Optimized CIRCLE/ARC translation about `dx` in x-axis, `dy` in y-axis and
     * `dz` in z-axis, returns `self` (floating interface).
     */
    translate(dx: number, dy: number, dz: number): this;
    /**
     * Convert the CIRCLE/ARC entity to an Ellipse entity.
     *
     * Adds the new ELLIPSE entity to the entity database and to the same layout as
     * the source entity.
     *
     * @param replace replace (delete) source entity by ELLIPSE entity if `true`
     */
    toEllipse(replace?: boolean): Ellipse;
    /**
     * Convert the CIRCLE/ARC entity to a Spline entity.
     *
     * Adds the new SPLINE entity to the entity database and to the same layout as
     * the source entity.
     *
     * @param replace replace (delete) source entity by SPLINE entity if `true`
     */
    toSpline(replace?: boolean): Spline;
}
