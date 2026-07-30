import { Vec2, ConstructionEllipse, ConstructionArc, BSpline, OCS } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { OCSTransform } from "../math/index.js";
import type { Path } from "../path/path.js";
import { Tags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
type FromHatchBoundaryPathFn = (boundary: AbstractBoundaryPath, ocs?: OCS | null, elevation?: number) => Path;
export declare function _setBoundaryPathToPath(fn: FromHatchBoundaryPathFn): void;
export declare enum BoundaryPathType {
    POLYLINE = 1,
    EDGE = 2
}
export declare enum EdgeType {
    LINE = 1,
    ARC = 2,
    ELLIPSE = 3,
    SPLINE = 4
}
/** Common interface of {@link PolylinePath} and {@link EdgePath}. */
export interface AbstractBoundaryPath {
    readonly type: BoundaryPathType;
    path_type_flags: number;
    source_boundary_objects: string[];
    clear(): void;
    exportDxf(tagwriter: AbstractTagWriter, dxftype: string): void;
    transform(ocs: OCSTransform, elevation: number): void;
    isValid(): boolean;
    clone(): AbstractBoundaryPath;
}
/** Common interface of the four edge kinds. */
export interface AbstractEdge {
    readonly type: EdgeType;
    readonly startPoint: Vec2;
    readonly endPoint: Vec2;
    readonly realStartPoint: Vec2;
    readonly realEndPoint: Vec2;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(ocs: OCSTransform, elevation: number): void;
    isValid(): boolean;
    clone(): AbstractEdge;
}
export declare class BoundaryPaths {
    paths: AbstractBoundaryPath[];
    constructor(paths?: AbstractBoundaryPath[]);
    /** PORT: `copy.deepcopy` — clones every boundary path. */
    clone(): BoundaryPaths;
    get length(): number;
    at(item: number): AbstractBoundaryPath;
    [Symbol.iterator](): Iterator<AbstractBoundaryPath>;
    isValid(): boolean;
    static loadTags(tags: Tags): BoundaryPaths;
    get hasEdgePaths(): boolean;
    /** Remove all boundary paths. */
    clear(): void;
    /** Iterable of external paths, could be empty. */
    externalPaths(): IterableIterator<AbstractBoundaryPath>;
    /** Iterable of outermost paths, could be empty. */
    outermostPaths(): IterableIterator<AbstractBoundaryPath>;
    /** Iterable of default paths, could be empty. */
    defaultPaths(): IterableIterator<AbstractBoundaryPath>;
    /**
     * Iterable of paths to process for rendering, filters unused boundary paths
     * according to the given hatch style. Yields paths in order of EXTERNAL,
     * OUTERMOST and DEFAULT.
     */
    rendering_paths(hatchStyle?: number): IterableIterator<AbstractBoundaryPath>;
    /** Append a new boundary path. */
    append(path: AbstractBoundaryPath): void;
    /**
     * Create and add a new {@link PolylinePath} object.
     *
     * @param pathVertices iterable of polyline vertices as (x, y) or
     *   (x, y, bulge)-tuples.
     * @param isClosed 1 for a closed polyline else 0
     * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
     */
    addPolylinePath(pathVertices: Iterable<readonly number[]>, isClosed?: boolean, flags?: number): PolylinePath;
    /**
     * Create and add a new {@link EdgePath} object.
     *
     * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
     */
    addEdgePath(flags?: number): EdgePath;
    exportDxf(tagwriter: AbstractTagWriter, dxftype: string): void;
    /**
     * Transform HATCH boundary paths. These paths are 2d elements, placed in the
     * OCS of the HATCH.
     */
    transform(ocs: OCSTransform, elevation?: number): void;
    /**
     * Convert polyline paths including bulge values to line- and arc edges.
     *
     * @param justWithBulge convert only polyline paths including bulge values if
     *   `true`
     */
    polylineToEdgePaths(justWithBulge?: boolean): void;
    /**
     * Convert all edge paths to simple polyline paths without bulges.
     *
     * @param distance maximum distance from the center of the curve to the
     *   center of the line segment between two approximation points to determine
     *   if a segment should be subdivided.
     * @param segments minimum segment count per curve
     */
    edgeToPolylinePaths(distance: number, segments?: number): void;
    /** Convert all arc edges to ellipse edges. */
    arcEdgesToEllipseEdges(): void;
    /**
     * Convert all ellipse edges to spline edges (approximation).
     *
     * @param num count of control points for a **full** ellipse, partial
     *   ellipses have proportional fewer control points but at least 3.
     */
    ellipseEdgesToSplineEdges(num?: number): void;
    /**
     * Convert all spline edges to line edges (approximation).
     *
     * @param factor count of approximation segments = count of control points x
     *   factor
     */
    splineEdgesToLineEdges(factor?: number): void;
    /**
     * Convert all ellipse edges to line edges (approximation).
     *
     * @param num count of control points for a **full** ellipse, partial
     *   ellipses have proportional fewer control points but at least 3.
     */
    ellipseEdgesToLineEdges(num?: number): void;
    /**
     * Convert all bulge, arc and ellipse edges to spline edges (approximation).
     */
    allToSplineEdges(num?: number): void;
    /**
     * Convert all bulge, arc and ellipse edges to spline edges and approximate
     * these splines by line edges.
     */
    allToLineEdges(num?: number, splineFactor?: number): void;
    /**
     * Returns `true` if any boundary path has bulge values or arc edges or
     * ellipse edges.
     */
    hasCriticalElements(): boolean;
}
export declare function flattenToPolylinePath(path: AbstractBoundaryPath, distance: number, segments?: number): PolylinePath;
export declare function popSourceBoundaryObjectsTags(pathTags: Tags): string[];
export declare function exportSourceBoundaryObjects(tagwriter: AbstractTagWriter, handles: readonly string[]): void;
export declare class PolylinePath implements AbstractBoundaryPath {
    readonly type = BoundaryPathType.POLYLINE;
    path_type_flags: number;
    is_closed: boolean;
    vertices: Array<[number, number, number]>;
    source_boundary_objects: string[];
    /** PORT: `copy.deepcopy` — copies vertex and handle lists. */
    clone(): PolylinePath;
    isValid(): boolean;
    /**
     * Create a new {@link PolylinePath} object from vertices.
     *
     * @param pathVertices iterable of polyline vertices as (x, y) or
     *   (x, y, bulge)-tuples.
     * @param isClosed 1 for a closed polyline else 0
     * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
     */
    static fromVertices(pathVertices: Iterable<readonly number[]>, isClosed?: boolean, flags?: number): PolylinePath;
    static loadTags(tags: Tags): PolylinePath;
    /**
     * Set new `vertices` as new polyline path, a vertex has to be a (x, y) or a
     * (x, y, bulge)-tuple.
     */
    setVertices(vertices: Iterable<readonly number[]>, isClosed?: boolean): void;
    /**
     * Removes all vertices and all handles to associated DXF objects
     * (`source_boundary_objects`).
     */
    clear(): void;
    hasBulge(): boolean;
    exportDxf(tagwriter: AbstractTagWriter, dxftype: string): void;
    /** Transform polyline path. */
    transform(ocs: OCSTransform, elevation: number): void;
}
export declare class EdgePath implements AbstractBoundaryPath {
    readonly type = BoundaryPathType.EDGE;
    path_type_flags: number;
    edges: AbstractEdge[];
    source_boundary_objects: string[];
    [Symbol.iterator](): Iterator<AbstractEdge>;
    /** PORT: `copy.deepcopy` — clones every edge and copies handle list. */
    clone(): EdgePath;
    isValid(): boolean;
    static loadTags(tags: Tags): EdgePath;
    /** Transform edge boundary paths. */
    transform(ocs: OCSTransform, elevation: number): void;
    /** Add a {@link LineEdge} from `start` to `end`. */
    addLine(start: UVec, end: UVec): LineEdge;
    /**
     * Add an {@link ArcEdge}. Clockwise oriented arcs are represented in
     * counter-clockwise orientation with swapped angles and the `ccw` flag set to
     * `false`.
     */
    addArc(center: UVec, radius?: number, startAngle?: number, endAngle?: number, ccw?: boolean): ArcEdge;
    /**
     * Add an {@link EllipseEdge}. Clockwise oriented ellipses are represented in
     * counter-clockwise orientation with swapped angles and the `ccw` flag set to
     * `false`.
     */
    addEllipse(center: UVec, majorAxis?: UVec, ratio?: number, startAngle?: number, endAngle?: number, ccw?: boolean): EllipseEdge;
    /** Add a {@link SplineEdge}. */
    addSpline(opts?: {
        fitPoints?: Iterable<UVec>;
        controlPoints?: Iterable<UVec>;
        knotValues?: Iterable<number>;
        weights?: Iterable<number>;
        degree?: number;
        periodic?: number;
        startTangent?: UVec;
        endTangent?: UVec;
    }): SplineEdge;
    addSplineControlFrame(fitPoints: Iterable<readonly [number, number]>, degree?: number, method?: string): SplineEdge;
    /** Delete all edges. */
    clear(): void;
    exportDxf(tagwriter: AbstractTagWriter, _dxftype: string): void;
    /**
     * Insert line-edges between the existing edges if the gap between these edges
     * is bigger than `lenTol`.
     */
    closeGaps(lenTol: number): void;
}
export declare class LineEdge implements AbstractEdge {
    readonly type = EdgeType.LINE;
    start: Vec2;
    end: Vec2;
    /** PORT: `copy.deepcopy` — Vec2 is immutable. */
    clone(): LineEdge;
    isValid(): boolean;
    get startPoint(): Vec2;
    get endPoint(): Vec2;
    get realStartPoint(): Vec2;
    get realEndPoint(): Vec2;
    static loadTags(tags: Tags): LineEdge;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(ocs: OCSTransform, elevation: number): void;
}
export declare class ArcEdge implements AbstractEdge {
    readonly type = EdgeType.ARC;
    center: Vec2;
    radius: number;
    start_angle: number;
    end_angle: number;
    ccw: boolean;
    /** PORT: `copy.deepcopy` — Vec2 is immutable. */
    clone(): ArcEdge;
    isValid(): boolean;
    get startPoint(): Vec2;
    get realStartPoint(): Vec2;
    get endPoint(): Vec2;
    get realEndPoint(): Vec2;
    static loadTags(tags: Tags): ArcEdge;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(ocs: OCSTransform, elevation: number): void;
    /** Returns ConstructionArc() for the OCS representation. */
    constructionTool(): ConstructionArc;
}
export declare class EllipseEdge implements AbstractEdge {
    readonly type = EdgeType.ELLIPSE;
    center: Vec2;
    major_axis: Vec2;
    ratio: number;
    start_angle: number;
    end_angle: number;
    ccw: boolean;
    /** PORT: `copy.deepcopy` — Vec2 is immutable. */
    clone(): EllipseEdge;
    isValid(): boolean;
    get startPoint(): Vec2;
    get endPoint(): Vec2;
    get realStartPoint(): Vec2;
    get realEndPoint(): Vec2;
    get startParam(): number;
    set startParam(param: number);
    get endParam(): number;
    set endParam(param: number);
    static loadTags(tags: Tags): EllipseEdge;
    exportDxf(tagwriter: AbstractTagWriter): void;
    /** Returns ConstructionEllipse() for the OCS representation. */
    constructionTool(): ConstructionEllipse;
    transform(ocs: OCSTransform, elevation: number): void;
}
export declare class SplineEdge implements AbstractEdge {
    readonly type = EdgeType.SPLINE;
    degree: number;
    rational: number;
    periodic: number;
    knot_values: number[];
    control_points: Vec2[];
    fit_points: Vec2[];
    weights: number[];
    start_tangent: Vec2 | undefined;
    end_tangent: Vec2 | undefined;
    /** PORT: `copy.deepcopy` — copies the numeric/point lists; Vec2 is immutable. */
    clone(): SplineEdge;
    isValid(): boolean;
    get startPoint(): Vec2;
    get endPoint(): Vec2;
    get realStartPoint(): Vec2;
    get realEndPoint(): Vec2;
    static loadTags(tags: Tags): SplineEdge;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(ocs: OCSTransform, elevation: number): void;
    /** Returns BSpline() for the OCS representation. */
    constructionTool(): BSpline;
}
export {};
