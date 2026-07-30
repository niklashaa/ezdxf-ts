import { Vec3, Matrix44, ConstructionEllipse, OCS } from "../math/index.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { type Auditor } from "../audit.js";
import type { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { Spline } from "./spline.js";
export declare const MIN_RATIO = 1e-10;
export declare const MAX_RATIO = 1;
/**
 * Check if axis-ratio is in valid range, takes an upper bound tolerance into
 * account for floating point imprecision.
 */
export declare function isValidRatio(ratio: number): boolean;
/**
 * Clamp axis-ratio into valid range and remove possible floating point
 * imprecision.
 */
export declare function clampAxisRatio(ratio: number): number;
export declare const acdb_ellipse: DefSubclass;
export declare const acdb_ellipse_group_code: Map<number, string | string[]>;
export declare const merged_ellipse_group_codes: Map<number, string>;
/** DXF ELLIPSE entity */
export declare class Ellipse extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    get minorAxis(): Vec3;
    get startPoint(): Vec3;
    get endPoint(): Vec3;
    /** Returns construction tool {@link ConstructionEllipse}. */
    constructionTool(): ConstructionEllipse;
    /** Set ELLIPSE data from construction tool {@link ConstructionEllipse}. */
    applyConstructionTool(e: ConstructionEllipse): this;
    /**
     * Returns `num` params from start- to end param in counter-clockwise order.
     * All params are normalized in the range [0, 2π).
     */
    params(num: number): IterableIterator<number>;
    /**
     * Yields vertices on ellipse for iterable `params` in WCS.
     *
     * @param params param values in the range from 0 to 2π in radians, param
     *   goes counter-clockwise around the extrusion vector, major_axis =
     *   local x-axis = 0 rad.
     */
    vertices(params: Iterable<number>): IterableIterator<Vec3>;
    /**
     * Adaptive recursive flattening. The argument `segments` is the minimum
     * count of approximation segments, if the distance from the center of the
     * approximation segment to the curve is bigger than `distance` the segment
     * will be subdivided. Returns a closed polygon for a full ellipse where the
     * start vertex has the same value as the end vertex.
     */
    flattening(distance: number, segments?: number): IterableIterator<Vec3>;
    /** Swap axis and adjust start- and end parameter. */
    swapAxis(): void;
    /** Create a new virtual ELLIPSE entity from an ARC or a CIRCLE entity. */
    static fromArc(entity: DXFGraphic): Ellipse;
    /** Transform the ELLIPSE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Optimized ELLIPSE translation about `dx` in x-axis, `dy` in y-axis and
     * `dz` in z-axis, returns `self` (floating interface).
     */
    translate(dx: number, dy: number, dz: number): this;
    /**
     * Convert ELLIPSE to a {@link Spline} entity. Adds the new SPLINE entity to
     * the entity database and to the same layout as the source entity.
     *
     * @param replace replace (delete) source entity by SPLINE entity if `true`
     */
    toSpline(replace?: boolean): Spline;
    ocs(): OCS;
    audit(auditor: Auditor): void;
}
