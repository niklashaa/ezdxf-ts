import { Vec3, Matrix44, OCS, BSpline } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { DXFTag } from "../lldxf/types.js";
import { VertexArray } from "../lldxf/packedtags.js";
import { type Auditor } from "../audit.js";
import type { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import { type CopyStrategy } from "./copy.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_spline: DefSubclass;
export declare const acdb_spline_group_codes: Map<number, string | string[]>;
/** DXF SPLINE entity */
export declare class Spline extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    static CLOSED: number;
    static PERIODIC: number;
    static RATIONAL: number;
    static PLANAR: number;
    static LINEAR: number;
    private _controlPoints;
    private _fitPoints;
    private _knots;
    private _weights;
    constructor();
    /** Copy data: control_points, fit_points, weights, knot_values. */
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /**
     * Load and set spline data (fit points, control points, weights, knots) and
     * remove invalid start- and end tangents. Returns the remaining unprocessed
     * tags.
     */
    loadSplineData(tags: Iterable<DXFTag>): DXFTag[];
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportSplineData(tagwriter: AbstractTagWriter): void;
    /**
     * `true` if spline is closed. A closed spline has a connection from the last
     * control point to the first control point. (read/write)
     */
    get closed(): boolean;
    set closed(status: boolean);
    /** Knot values as float array. */
    get knots(): number[];
    set knots(values: Iterable<number>);
    /** Count of knot values. */
    knotCount(): number;
    /** Control point weights as float array. */
    get weights(): number[];
    set weights(values: Iterable<number>);
    /** {@link VertexArray} of control points in WCS. */
    get controlPoints(): VertexArray;
    set controlPoints(points: Iterable<UVec>);
    /** Count of control points. */
    controlPointCount(): number;
    /** {@link VertexArray} of fit points in WCS. */
    get fitPoints(): VertexArray;
    set fitPoints(points: Iterable<UVec>);
    /** Count of fit points. */
    fitPointCount(): number;
    /** Returns the construction tool {@link BSpline}. */
    constructionTool(): BSpline;
    /**
     * Apply SPLINE data from a {@link BSpline} construction tool or from a
     * NURBS-Python `Curve` object.
     */
    applyConstructionTool(s: BSpline | unknown): this;
    /**
     * Adaptive recursive flattening. The argument `segments` is the minimum
     * count of approximation segments between two knots, if the distance from the
     * center of the approximation segment to the curve is bigger than `distance`
     * the segment will be subdivided.
     */
    flattening(distance: number, segments?: number): IterableIterator<Vec3>;
    /** Create a new SPLINE entity from a CIRCLE, ARC or ELLIPSE entity. */
    static fromArc(entity: DXFGraphic): Spline;
    /**
     * Open B-spline with a uniform knot vector, start and end at your first and
     * last control points.
     */
    setOpenUniform(controlPoints: readonly UVec[], degree?: number): void;
    /**
     * B-spline with a uniform knot vector, does NOT start and end at your first
     * and last control points.
     */
    setUniform(controlPoints: readonly UVec[], degree?: number): void;
    /**
     * Closed B-spline with a uniform knot vector, start and end at your first
     * control point.
     */
    setClosed(controlPoints: readonly UVec[], degree?: number): void;
    /**
     * Open rational B-spline with a uniform knot vector, start and end at your
     * first and last control points, and has additional control possibilities by
     * weighting each control point.
     */
    setOpenRational(controlPoints: readonly UVec[], weights: readonly number[], degree?: number): void;
    /**
     * Rational B-spline with a uniform knot vector, does NOT start and end at your
     * first and last control points, and has additional control possibilities by
     * weighting each control point.
     */
    setUniformRational(controlPoints: readonly UVec[], weights: readonly number[], degree?: number): void;
    /**
     * Closed rational B-spline with a uniform knot vector, start and end at your
     * first control point, and has additional control possibilities by weighting
     * each control point.
     */
    setClosedRational(controlPoints: readonly UVec[], weights: readonly number[], degree?: number): void;
    /** Transform the SPLINE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /** Audit the SPLINE entity. */
    audit(auditor: Auditor): void;
    _auditControlPoints(auditor: Auditor): void;
    _auditFitPoints(auditor: Auditor): void;
    ocs(): OCS;
}
