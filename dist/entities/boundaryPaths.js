//  Copyright (c) 2021-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/entities/boundary_paths.py — the HATCH/MPOLYGON boundary path
// container (`BoundaryPaths`) and the two path kinds: `PolylinePath` and
// `EdgePath` (with `LineEdge`, `ArcEdge`, `EllipseEdge`, `SplineEdge`). Includes
// the load/export tag machinery and the arc↔ellipse↔spline↔line edge
// conversions. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `EDGE_TYPE`/`type` — upstream keeps a deprecated `EDGE_TYPE` string plus the
//   `type` enum; only `type` is ported (the string alias is unused by tests).
// * `edge_to_polyline_paths` / `flatten_to_polyline_path` use the `path` module
//   (`fromHatchBoundaryPath` + `Path.flattening`).
// * `del tags[a:b]` → `Array.prototype.splice` on the Tags subclass.
// ============================================================================
import { Vec2, Vec3, bulgeToArc, ConstructionEllipse, ConstructionArc, BSpline, NonUniformScalingError, openUniformKnotVector, globalBsplineInterpolation, arcAngleSpanDeg, angleToParam, paramToAngle, Z_AXIS, OCS, } from "../math/index.js";
import { DXFValueError, DXFStructureError, BOUNDARY_PATH_EXTERNAL, BOUNDARY_PATH_OUTERMOST, BOUNDARY_PATH_DEFAULT, BOUNDARY_PATH_POLYLINE, HATCH_STYLE_NESTED, HATCH_STYLE_OUTERMOST, DXF2010, } from "../lldxf/const.js";
import { Tags, groupTags } from "../lldxf/tags.js";
function degrees(rad) {
    return (rad * 180) / Math.PI;
}
function radians(deg) {
    return (deg * Math.PI) / 180;
}
const TAU = Math.PI * 2;
let _fromHatchBoundaryPath;
export function _setBoundaryPathToPath(fn) {
    _fromHatchBoundaryPath = fn;
}
export var BoundaryPathType;
(function (BoundaryPathType) {
    BoundaryPathType[BoundaryPathType["POLYLINE"] = 1] = "POLYLINE";
    BoundaryPathType[BoundaryPathType["EDGE"] = 2] = "EDGE";
})(BoundaryPathType || (BoundaryPathType = {}));
export var EdgeType;
(function (EdgeType) {
    EdgeType[EdgeType["LINE"] = 1] = "LINE";
    EdgeType[EdgeType["ARC"] = 2] = "ARC";
    EdgeType[EdgeType["ELLIPSE"] = 3] = "ELLIPSE";
    EdgeType[EdgeType["SPLINE"] = 4] = "SPLINE";
})(EdgeType || (EdgeType = {}));
export class BoundaryPaths {
    paths;
    constructor(paths) {
        this.paths = paths ?? [];
    }
    /** PORT: `copy.deepcopy` — clones every boundary path. */
    clone() {
        return new BoundaryPaths(this.paths.map((p) => p.clone()));
    }
    get length() {
        return this.paths.length;
    }
    at(item) {
        // PORT: Python `self.paths[item]` — supports negative indices.
        const i = item < 0 ? this.paths.length + item : item;
        return this.paths[i];
    }
    [Symbol.iterator]() {
        return this.paths[Symbol.iterator]();
    }
    isValid() {
        return this.paths.every((p) => p.isValid());
    }
    static loadTags(tags) {
        const paths = [];
        // assert tags[0].code == 92
        const groupedPathTags = groupTags(tags, 92);
        for (const pathTags of groupedPathTags) {
            const pathTypeFlags = pathTags[0].value;
            const isPolylinePath = Boolean(pathTypeFlags & 2);
            const path = isPolylinePath
                ? PolylinePath.loadTags(pathTags)
                : EdgePath.loadTags(pathTags);
            path.path_type_flags = pathTypeFlags;
            paths.push(path);
        }
        return new BoundaryPaths(paths);
    }
    get hasEdgePaths() {
        return this.paths.some((p) => p.type === BoundaryPathType.EDGE);
    }
    /** Remove all boundary paths. */
    clear() {
        this.paths = [];
    }
    /** Iterable of external paths, could be empty. */
    *externalPaths() {
        for (const b of this.paths) {
            if (b.path_type_flags & BOUNDARY_PATH_EXTERNAL) {
                yield b;
            }
        }
    }
    /** Iterable of outermost paths, could be empty. */
    *outermostPaths() {
        for (const b of this.paths) {
            if (b.path_type_flags & BOUNDARY_PATH_OUTERMOST) {
                yield b;
            }
        }
    }
    /** Iterable of default paths, could be empty. */
    *defaultPaths() {
        const notDefault = BOUNDARY_PATH_OUTERMOST + BOUNDARY_PATH_EXTERNAL;
        for (const b of this.paths) {
            if (Boolean(b.path_type_flags & notDefault) === false) {
                yield b;
            }
        }
    }
    /**
     * Iterable of paths to process for rendering, filters unused boundary paths
     * according to the given hatch style. Yields paths in order of EXTERNAL,
     * OUTERMOST and DEFAULT.
     */
    rendering_paths(hatchStyle = HATCH_STYLE_NESTED) {
        const pathTypeEnum = (flags) => {
            if (flags & BOUNDARY_PATH_EXTERNAL)
                return 0;
            if (flags & BOUNDARY_PATH_OUTERMOST)
                return 1;
            return 2;
        };
        const indexed = this.paths.map((p, i) => [pathTypeEnum(p.path_type_flags), i, p]);
        // sorted() by tuple order: (path_type, index)
        indexed.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
        let ignore = 1; // EXTERNAL only
        if (hatchStyle === HATCH_STYLE_NESTED) {
            ignore = 3;
        }
        else if (hatchStyle === HATCH_STYLE_OUTERMOST) {
            ignore = 2;
        }
        return (function* () {
            for (const [pathType, , p] of indexed) {
                if (pathType < ignore)
                    yield p;
            }
        })();
    }
    /** Append a new boundary path. */
    append(path) {
        this.paths.push(path);
    }
    /**
     * Create and add a new {@link PolylinePath} object.
     *
     * @param pathVertices iterable of polyline vertices as (x, y) or
     *   (x, y, bulge)-tuples.
     * @param isClosed 1 for a closed polyline else 0
     * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
     */
    addPolylinePath(pathVertices, isClosed = true, flags = 1) {
        const newPath = PolylinePath.fromVertices(pathVertices, isClosed, flags);
        this.append(newPath);
        return newPath;
    }
    /**
     * Create and add a new {@link EdgePath} object.
     *
     * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
     */
    addEdgePath(flags = 1) {
        const newPath = new EdgePath();
        newPath.path_type_flags = flags;
        this.append(newPath);
        return newPath;
    }
    exportDxf(tagwriter, dxftype) {
        tagwriter.writeTag2(91, this.paths.length);
        for (const path of this.paths) {
            path.exportDxf(tagwriter, dxftype);
        }
    }
    /**
     * Transform HATCH boundary paths. These paths are 2d elements, placed in the
     * OCS of the HATCH.
     */
    transform(ocs, elevation = 0) {
        if (!ocs.scaleUniform) {
            this.polylineToEdgePaths(true);
            this.arcEdgesToEllipseEdges();
        }
        for (const path of this.paths) {
            path.transform(ocs, elevation);
        }
    }
    /**
     * Convert polyline paths including bulge values to line- and arc edges.
     *
     * @param justWithBulge convert only polyline paths including bulge values if
     *   `true`
     */
    polylineToEdgePaths(justWithBulge = true) {
        function* edges(points) {
            let prevPoint = null;
            let prevBulge = 0.0;
            for (const [x, y, bulge] of points) {
                const point = new Vec3(x, y);
                if (prevPoint === null) {
                    prevPoint = point;
                    prevBulge = bulge;
                    continue;
                }
                if (prevBulge !== 0.0) {
                    const arc = new ArcEdge();
                    // bulge_to_arc returns always counter-clockwise oriented start- and
                    // end angles:
                    const [center, startAngle, endAngle, radius] = bulgeToArc(prevPoint, point, prevBulge);
                    arc.center = center;
                    arc.radius = radius;
                    const chkPoint = arc.center.add(Vec2.fromAngle(startAngle, arc.radius));
                    arc.ccw = chkPoint.isclose(prevPoint, 1e-9, 1e-9);
                    arc.start_angle = ((degrees(startAngle) % 360.0) + 360.0) % 360.0;
                    arc.end_angle = ((degrees(endAngle) % 360.0) + 360.0) % 360.0;
                    if (isClose(arc.start_angle, arc.end_angle) &&
                        isClose(arc.start_angle, 0)) {
                        arc.end_angle = 360.0;
                    }
                    yield arc;
                }
                else {
                    const line = new LineEdge();
                    line.start = new Vec2(prevPoint.x, prevPoint.y);
                    line.end = new Vec2(point.x, point.y);
                    yield line;
                }
                prevPoint = point;
                prevBulge = bulge;
            }
        }
        const toEdgePath = (polylinePath) => {
            const edgePath = new EdgePath();
            const vertices = [...polylinePath.vertices];
            if (polylinePath.is_closed) {
                vertices.push(vertices[0]);
            }
            edgePath.edges = [...edges(vertices)];
            return edgePath;
        };
        for (let pathIndex = 0; pathIndex < this.paths.length; pathIndex++) {
            const path = this.paths[pathIndex];
            if (path instanceof PolylinePath) {
                if (justWithBulge && !path.hasBulge()) {
                    continue;
                }
                this.paths[pathIndex] = toEdgePath(path);
            }
        }
    }
    /**
     * Convert all edge paths to simple polyline paths without bulges.
     *
     * @param distance maximum distance from the center of the curve to the
     *   center of the line segment between two approximation points to determine
     *   if a segment should be subdivided.
     * @param segments minimum segment count per curve
     */
    edgeToPolylinePaths(distance, segments = 16) {
        const converted = [];
        for (let path of this.paths) {
            if (path.type === BoundaryPathType.EDGE) {
                path = flattenToPolylinePath(path, distance, segments);
            }
            converted.push(path);
        }
        this.paths = converted;
    }
    /** Convert all arc edges to ellipse edges. */
    arcEdgesToEllipseEdges() {
        const toEllipse = (arc) => {
            const ellipse = new EllipseEdge();
            ellipse.center = arc.center;
            ellipse.ratio = 1.0;
            ellipse.major_axis = new Vec2(arc.radius, 0.0);
            ellipse.start_angle = arc.start_angle;
            ellipse.end_angle = arc.end_angle;
            ellipse.ccw = arc.ccw;
            return ellipse;
        };
        for (const path of this.paths) {
            if (path instanceof EdgePath) {
                const edges = path.edges;
                for (let edgeIndex = 0; edgeIndex < edges.length; edgeIndex++) {
                    const edge = edges[edgeIndex];
                    if (edge instanceof ArcEdge) {
                        edges[edgeIndex] = toEllipse(edge);
                    }
                }
            }
        }
    }
    /**
     * Convert all ellipse edges to spline edges (approximation).
     *
     * @param num count of control points for a **full** ellipse, partial
     *   ellipses have proportional fewer control points but at least 3.
     */
    ellipseEdgesToSplineEdges(num = 32) {
        const toSplineEdge = (e) => {
            // No OCS transformation needed, source ellipse and target spline reside
            // in the same OCS.
            const ellipse = new ConstructionEllipse(e.center, e.major_axis, Z_AXIS, e.ratio, e.startParam, e.endParam);
            const count = Math.max(Math.trunc(num * (ellipse.paramSpan / TAU)), 3);
            let tool = BSpline.ellipseApproximation(ellipse, count);
            const spline = new SplineEdge();
            spline.degree = tool.degree;
            if (!e.ccw) {
                tool = tool.reverse();
            }
            spline.control_points = Vec2.list(tool.controlPoints);
            spline.knot_values = [...tool.knots()];
            spline.weights = [...tool.weights()];
            return spline;
        };
        for (let pathIndex = 0; pathIndex < this.paths.length; pathIndex++) {
            const path = this.paths[pathIndex];
            if (path instanceof EdgePath) {
                const edges = path.edges;
                for (let edgeIndex = 0; edgeIndex < edges.length; edgeIndex++) {
                    const edge = edges[edgeIndex];
                    if (edge instanceof EllipseEdge) {
                        edges[edgeIndex] = toSplineEdge(edge);
                    }
                }
            }
        }
    }
    /**
     * Convert all spline edges to line edges (approximation).
     *
     * @param factor count of approximation segments = count of control points x
     *   factor
     */
    splineEdgesToLineEdges(factor = 8) {
        function* toLineEdges(splineEdge) {
            const weights = splineEdge.weights;
            let bspline;
            if (splineEdge.control_points.length) {
                bspline = new BSpline(splineEdge.control_points, splineEdge.degree + 1, splineEdge.knot_values, weights.length ? weights : undefined);
            }
            else if (splineEdge.fit_points.length) {
                bspline = BSpline.fromFitPoints(splineEdge.fit_points, splineEdge.degree);
            }
            else {
                throw new DXFStructureError("SplineEdge() without control points or fit points.");
            }
            const segmentCount = (Math.max(bspline.controlPoints.length, 3) - 1) * factor;
            const vertices = [...bspline.approximate(segmentCount)];
            for (let i = 0; i < vertices.length - 1; i++) {
                const edge = new LineEdge();
                edge.start = vertices[i].vec2;
                edge.end = vertices[i + 1].vec2;
                yield edge;
            }
        }
        for (const path of this.paths) {
            if (path instanceof EdgePath) {
                const newEdges = [];
                for (const edge of path.edges) {
                    if (edge instanceof SplineEdge) {
                        newEdges.push(...toLineEdges(edge));
                    }
                    else {
                        newEdges.push(edge);
                    }
                }
                path.edges = newEdges;
            }
        }
    }
    /**
     * Convert all ellipse edges to line edges (approximation).
     *
     * @param num count of control points for a **full** ellipse, partial
     *   ellipses have proportional fewer control points but at least 3.
     */
    ellipseEdgesToLineEdges(num = 64) {
        function* toLineEdges(edge) {
            // Start- and end params are always stored in counter clockwise order!
            const ellipse = new ConstructionEllipse(edge.center, edge.major_axis, Z_AXIS, edge.ratio, edge.startParam, edge.endParam);
            const segmentCount = Math.max(Math.trunc(num * (ellipse.paramSpan / TAU)), 3);
            let params = [...ellipse.params(segmentCount + 1)];
            // Reverse path if necessary!
            if (!edge.ccw) {
                params = params.reverse();
            }
            const vertices = [...ellipse.vertices(params)];
            for (let i = 0; i < vertices.length - 1; i++) {
                const line = new LineEdge();
                line.start = vertices[i].vec2;
                line.end = vertices[i + 1].vec2;
                yield line;
            }
        }
        for (const path of this.paths) {
            if (path instanceof EdgePath) {
                const newEdges = [];
                for (const edge of path.edges) {
                    if (edge instanceof EllipseEdge) {
                        newEdges.push(...toLineEdges(edge));
                    }
                    else {
                        newEdges.push(edge);
                    }
                }
                path.edges = newEdges;
            }
        }
    }
    /**
     * Convert all bulge, arc and ellipse edges to spline edges (approximation).
     */
    allToSplineEdges(num = 64) {
        this.polylineToEdgePaths(true);
        this.arcEdgesToEllipseEdges();
        this.ellipseEdgesToSplineEdges(num);
    }
    /**
     * Convert all bulge, arc and ellipse edges to spline edges and approximate
     * these splines by line edges.
     */
    allToLineEdges(num = 64, splineFactor = 8) {
        this.polylineToEdgePaths(true);
        this.arcEdgesToEllipseEdges();
        this.ellipseEdgesToLineEdges(num);
        this.splineEdgesToLineEdges(splineFactor);
    }
    /**
     * Returns `true` if any boundary path has bulge values or arc edges or
     * ellipse edges.
     */
    hasCriticalElements() {
        for (const path of this.paths) {
            if (path instanceof PolylinePath) {
                return path.hasBulge();
            }
            else if (path instanceof EdgePath) {
                for (const edge of path.edges) {
                    if (edge.type === EdgeType.ARC || edge.type === EdgeType.ELLIPSE) {
                        return true;
                    }
                }
            }
            else {
                throw new TypeError(String(path));
            }
        }
        return false;
    }
}
// PORT: `math.isclose(a, b)` default rel_tol=1e-9, abs_tol=0.0.
function isClose(a, b, relTol = 1e-9, absTol = 0.0) {
    if (a === b)
        return true;
    const diff = Math.abs(b - a);
    return (diff <= Math.abs(relTol * b) ||
        diff <= Math.abs(relTol * a) ||
        diff <= absTol);
}
export function flattenToPolylinePath(path, distance, segments = 16) {
    if (_fromHatchBoundaryPath === undefined) {
        throw new Error("path module not initialized: import 'path/converter.js' before " +
            "flattenToPolylinePath (it registers fromHatchBoundaryPath).");
    }
    // keep path in original OCS!
    const ezPath = _fromHatchBoundaryPath(path, new OCS(), 0);
    const vertices = [];
    for (const v of ezPath.flattening(distance, segments)) {
        vertices.push([v.x, v.y]);
    }
    return PolylinePath.fromVertices(vertices, true, path.path_type_flags);
}
export function popSourceBoundaryObjectsTags(pathTags) {
    const sourceBoundaryObjectTags = [];
    while (pathTags.length) {
        const lastCode = pathTags[pathTags.length - 1].code;
        if (lastCode === 97 || lastCode === 330) {
            const lastTag = pathTags.pop();
            if (lastTag.code === 330) {
                sourceBoundaryObjectTags.push(lastTag.value);
            }
            else {
                // code == 97
                // result list does not contain the length tag!
                sourceBoundaryObjectTags.reverse();
                return sourceBoundaryObjectTags;
            }
        }
        else {
            break;
            // No source boundary objects found - entity is not valid for AutoCAD
        }
    }
    return [];
}
export function exportSourceBoundaryObjects(tagwriter, handles) {
    tagwriter.writeTag2(97, handles.length);
    for (const handle of handles) {
        tagwriter.writeTag2(330, handle);
    }
}
export class PolylinePath {
    type = BoundaryPathType.POLYLINE;
    path_type_flags = BOUNDARY_PATH_POLYLINE;
    is_closed = false;
    // list of 2D coordinates with bulge values (x, y, bulge); bulge default = 0.0
    vertices = [];
    // MPOLYGON does not support source boundary objects, the MPOLYGON is the
    // source object!
    source_boundary_objects = []; // (330, handle) tags
    /** PORT: `copy.deepcopy` — copies vertex and handle lists. */
    clone() {
        const p = new PolylinePath();
        p.path_type_flags = this.path_type_flags;
        p.is_closed = this.is_closed;
        p.vertices = this.vertices.map((v) => [...v]);
        p.source_boundary_objects = [...this.source_boundary_objects];
        return p;
    }
    isValid() {
        return true;
    }
    /**
     * Create a new {@link PolylinePath} object from vertices.
     *
     * @param pathVertices iterable of polyline vertices as (x, y) or
     *   (x, y, bulge)-tuples.
     * @param isClosed 1 for a closed polyline else 0
     * @param flags default(0), external(1), derived(4), textbox(8) or outermost(16)
     */
    static fromVertices(pathVertices, isClosed = true, flags = 1) {
        const newPath = new PolylinePath();
        newPath.setVertices(pathVertices, isClosed);
        newPath.path_type_flags = flags | BOUNDARY_PATH_POLYLINE;
        return newPath;
    }
    static loadTags(tags) {
        const path = new PolylinePath();
        path.source_boundary_objects = popSourceBoundaryObjectsTags(tags);
        for (const tag of tags) {
            const { code, value } = tag;
            if (code === 10) {
                // vertex coordinates (x, y, bulge); bulge default = 0.0
                const v = value;
                path.vertices.push([v[0], v[1], 0.0]);
            }
            else if (code === 42) {
                // bulge value: last coordinates with new bulge value
                const [x, y] = path.vertices.pop();
                path.vertices.push([x, y, value]);
            }
            else if (code === 72) {
                // ignore this value
            }
            else if (code === 73) {
                path.is_closed = value;
            }
            else if (code === 92) {
                path.path_type_flags = value;
            }
            else if (code === 93) {
                // number of polyline vertices - ignore this value
            }
        }
        return path;
    }
    /**
     * Set new `vertices` as new polyline path, a vertex has to be a (x, y) or a
     * (x, y, bulge)-tuple.
     */
    setVertices(vertices, isClosed = true) {
        const newVertices = [];
        for (const vertex of vertices) {
            let x, y, bulge;
            if (vertex.length === 2) {
                [x, y] = vertex;
                bulge = 0.0;
            }
            else if (vertex.length === 3) {
                [x, y, bulge] = vertex;
            }
            else {
                throw new DXFValueError("Invalid vertex format, expected (x, y) or (x, y, bulge)");
            }
            newVertices.push([x, y, bulge]);
        }
        this.vertices = newVertices;
        this.is_closed = isClosed;
    }
    /**
     * Removes all vertices and all handles to associated DXF objects
     * (`source_boundary_objects`).
     */
    clear() {
        this.vertices = [];
        this.is_closed = false;
        this.source_boundary_objects = [];
    }
    hasBulge() {
        return this.vertices.some(([, , bulge]) => bulge);
    }
    exportDxf(tagwriter, dxftype) {
        const hasBulge = this.hasBulge();
        const writeTag = tagwriter.writeTag2.bind(tagwriter);
        writeTag(92, Math.trunc(this.path_type_flags));
        if (dxftype === "HATCH") {
            // great design :<
            writeTag(72, Number(hasBulge));
            writeTag(73, Number(this.is_closed));
        }
        else if (dxftype === "MPOLYGON") {
            writeTag(73, Number(this.is_closed));
            writeTag(72, Number(hasBulge));
        }
        else {
            throw new Error(`unsupported DXF type ${dxftype}`); // ValueError
        }
        writeTag(93, this.vertices.length);
        for (const [x, y, bulge] of this.vertices) {
            tagwriter.writeVertex(10, [x, y]);
            if (hasBulge) {
                writeTag(42, bulge);
            }
        }
        if (dxftype === "HATCH") {
            exportSourceBoundaryObjects(tagwriter, this.source_boundary_objects);
        }
    }
    /** Transform polyline path. */
    transform(ocs, elevation) {
        const hasNonUniformScaling = !ocs.scaleUniform;
        if (this.vertices.length) {
            const result = [];
            for (const [x, y, bulge] of this.vertices) {
                // PolylinePaths() with arcs should be converted to EdgePath (in
                // BoundaryPath.transform()).
                if (bulge && hasNonUniformScaling) {
                    throw new NonUniformScalingError("Polyline path with arcs does not support non-uniform scaling");
                }
                const v = ocs.transformVertex(new Vec3(x, y, elevation));
                result.push([v.x, v.y, bulge]);
            }
            this.vertices = result;
        }
    }
}
export class EdgePath {
    type = BoundaryPathType.EDGE;
    path_type_flags = BOUNDARY_PATH_DEFAULT;
    edges = [];
    source_boundary_objects = [];
    [Symbol.iterator]() {
        return this.edges[Symbol.iterator]();
    }
    /** PORT: `copy.deepcopy` — clones every edge and copies handle list. */
    clone() {
        const p = new EdgePath();
        p.path_type_flags = this.path_type_flags;
        p.edges = this.edges.map((e) => e.clone());
        p.source_boundary_objects = [...this.source_boundary_objects];
        return p;
    }
    isValid() {
        return this.edges.every((e) => e.isValid());
    }
    static loadTags(tags) {
        const edgePath = new EdgePath();
        edgePath.source_boundary_objects = popSourceBoundaryObjectsTags(tags);
        for (const edgeTags of groupTags(tags, 72)) {
            if (edgeTags.length === 0) {
                continue;
            }
            const edgeType = edgeTags[0].value;
            if (edgeType > 0 && edgeType < 5) {
                const cls = EDGE_CLASSES[edgeType];
                edgePath.edges.push(cls.loadTags(new Tags(edgeTags.slice(1))));
            }
        }
        return edgePath;
    }
    /** Transform edge boundary paths. */
    transform(ocs, elevation) {
        for (const edge of this.edges) {
            edge.transform(ocs, elevation);
        }
    }
    /** Add a {@link LineEdge} from `start` to `end`. */
    addLine(start, end) {
        const line = new LineEdge();
        line.start = new Vec2(start);
        line.end = new Vec2(end);
        this.edges.push(line);
        return line;
    }
    /**
     * Add an {@link ArcEdge}. Clockwise oriented arcs are represented in
     * counter-clockwise orientation with swapped angles and the `ccw` flag set to
     * `false`.
     */
    addArc(center, radius = 1.0, startAngle = 0.0, endAngle = 360.0, ccw = true) {
        const arc = new ArcEdge();
        arc.center = new Vec2(center);
        arc.radius = radius;
        // Start- and end angles always for counter-clockwise oriented arcs!
        arc.start_angle = startAngle;
        arc.end_angle = endAngle;
        // Flag to export the counter-clockwise oriented arc in correct clockwise
        // orientation:
        arc.ccw = Boolean(ccw);
        this.edges.push(arc);
        return arc;
    }
    /**
     * Add an {@link EllipseEdge}. Clockwise oriented ellipses are represented in
     * counter-clockwise orientation with swapped angles and the `ccw` flag set to
     * `false`.
     */
    addEllipse(center, majorAxis = [1.0, 0.0], ratio = 1.0, startAngle = 0.0, endAngle = 360.0, ccw = true) {
        if (ratio > 1.0) {
            throw new DXFValueError("argument 'ratio' has to be <= 1.0");
        }
        const ellipse = new EllipseEdge();
        ellipse.center = new Vec2(center);
        ellipse.major_axis = new Vec2(majorAxis);
        ellipse.ratio = ratio;
        // Start- and end angles are always stored in counter-clockwise orientation!
        ellipse.start_angle = startAngle;
        ellipse.end_angle = endAngle;
        // Flag to export the counter-clockwise oriented ellipse in correct
        // clockwise orientation:
        ellipse.ccw = Boolean(ccw);
        this.edges.push(ellipse);
        return ellipse;
    }
    /** Add a {@link SplineEdge}. */
    addSpline(opts = {}) {
        const { fitPoints, controlPoints, knotValues, weights, degree = 3, periodic = 0, startTangent, endTangent, } = opts;
        const spline = new SplineEdge();
        if (fitPoints !== undefined) {
            spline.fit_points = Vec2.list(fitPoints);
        }
        if (controlPoints !== undefined) {
            spline.control_points = Vec2.list(controlPoints);
        }
        if (knotValues !== undefined) {
            spline.knot_values = [...knotValues];
        }
        else {
            spline.knot_values = [
                ...openUniformKnotVector(spline.control_points.length, degree + 1),
            ];
        }
        if (weights !== undefined) {
            spline.weights = [...weights];
        }
        spline.degree = degree;
        spline.rational = Number(Boolean(spline.weights.length));
        spline.periodic = Math.trunc(periodic);
        if (startTangent !== undefined) {
            spline.start_tangent = new Vec2(startTangent);
        }
        if (endTangent !== undefined) {
            spline.end_tangent = new Vec2(endTangent);
        }
        this.edges.push(spline);
        return spline;
    }
    addSplineControlFrame(fitPoints, degree = 3, method = "distance") {
        const fitPointList = [...fitPoints];
        const bspline = globalBsplineInterpolation(fitPointList, degree, undefined, method);
        return this.addSpline({
            fitPoints: fitPointList,
            controlPoints: bspline.controlPoints,
            knotValues: bspline.knots(),
        });
    }
    /** Delete all edges. */
    clear() {
        this.edges = [];
    }
    exportDxf(tagwriter, _dxftype) {
        tagwriter.writeTag2(92, Math.trunc(this.path_type_flags));
        tagwriter.writeTag2(93, this.edges.length);
        for (const edge of this.edges) {
            edge.exportDxf(tagwriter);
        }
        exportSourceBoundaryObjects(tagwriter, this.source_boundary_objects);
    }
    /**
     * Insert line-edges between the existing edges if the gap between these edges
     * is bigger than `lenTol`.
     */
    closeGaps(lenTol) {
        if (this.edges.length < 2) {
            return;
        }
        const currentEdges = [...this.edges];
        const firstEdge = currentEdges.shift();
        currentEdges.push(firstEdge);
        const newEdges = [firstEdge];
        let endPoint = firstEdge.realEndPoint;
        for (const edge of currentEdges) {
            const startPoint = edge.realStartPoint;
            if (endPoint.distance(startPoint) > lenTol) {
                const lineEdge = new LineEdge();
                lineEdge.start = endPoint;
                lineEdge.end = startPoint;
                newEdges.push(lineEdge);
            }
            if (edge !== firstEdge) {
                newEdges.push(edge);
            }
            endPoint = edge.realEndPoint;
        }
        this.edges = newEdges;
    }
}
export class LineEdge {
    type = EdgeType.LINE;
    start = new Vec2(0, 0); // OCS!
    end = new Vec2(0, 0); // OCS!
    /** PORT: `copy.deepcopy` — Vec2 is immutable. */
    clone() {
        const e = new LineEdge();
        e.start = this.start;
        e.end = this.end;
        return e;
    }
    isValid() {
        return true;
    }
    get startPoint() {
        return this.start;
    }
    get endPoint() {
        return this.end;
    }
    get realStartPoint() {
        return this.startPoint;
    }
    get realEndPoint() {
        return this.endPoint;
    }
    static loadTags(tags) {
        const edge = new LineEdge();
        for (const tag of tags) {
            const { code, value } = tag;
            if (code === 10) {
                edge.start = new Vec2(value);
            }
            else if (code === 11) {
                edge.end = new Vec2(value);
            }
        }
        return edge;
    }
    exportDxf(tagwriter) {
        tagwriter.writeTag2(72, 1); // edge type
        tagwriter.writeTag2(10, this.start.x);
        tagwriter.writeTag2(20, this.start.y);
        tagwriter.writeTag2(11, this.end.x);
        tagwriter.writeTag2(21, this.end.y);
    }
    transform(ocs, elevation) {
        this.start = ocs.transform2dVertex(this.start, elevation);
        this.end = ocs.transform2dVertex(this.end, elevation);
    }
}
export class ArcEdge {
    type = EdgeType.ARC;
    center = new Vec2(0.0, 0.0);
    radius = 1.0;
    // Start- and end angles are always stored in counter-clockwise order!
    start_angle = 0.0;
    end_angle = 360.0;
    // Flag to preserve the required orientation for DXF export:
    ccw = true;
    /** PORT: `copy.deepcopy` — Vec2 is immutable. */
    clone() {
        const e = new ArcEdge();
        e.center = this.center;
        e.radius = this.radius;
        e.start_angle = this.start_angle;
        e.end_angle = this.end_angle;
        e.ccw = this.ccw;
        return e;
    }
    isValid() {
        return true;
    }
    get startPoint() {
        return this.constructionTool().startPoint;
    }
    get realStartPoint() {
        if (this.ccw)
            return this.startPoint;
        return this.endPoint;
    }
    get endPoint() {
        return this.constructionTool().endPoint;
    }
    get realEndPoint() {
        if (this.ccw)
            return this.endPoint;
        return this.startPoint;
    }
    static loadTags(tags) {
        const edge = new ArcEdge();
        let start = 0.0;
        let end = 0.0;
        for (const tag of tags) {
            const { code, value } = tag;
            if (code === 10) {
                edge.center = new Vec2(value);
            }
            else if (code === 40) {
                edge.radius = value;
            }
            else if (code === 50) {
                start = value;
            }
            else if (code === 51) {
                end = value;
            }
            else if (code === 73) {
                edge.ccw = Boolean(value);
            }
        }
        // The DXF format stores the clockwise oriented start- and end angles for
        // HATCH arc- and ellipse edges as complementary angle (360-angle). This is
        // a problem in many ways for processing clockwise oriented angles correct,
        // especially rotation transformation won't work. Solution: convert
        // clockwise angles into counter-clockwise angles and swap start- and end
        // angle at loading and exporting, the ccw flag preserves the required
        // orientation of the arc:
        if (edge.ccw) {
            edge.start_angle = start;
            edge.end_angle = end;
        }
        else {
            edge.start_angle = 360.0 - end;
            edge.end_angle = 360.0 - start;
        }
        return edge;
    }
    exportDxf(tagwriter) {
        tagwriter.writeTag2(72, 2); // edge type
        let start, end;
        if (this.ccw) {
            start = this.start_angle;
            end = this.end_angle;
        }
        else {
            // swap and convert to complementary angles: see ArcEdge.loadTags() for
            // explanation
            start = 360.0 - this.end_angle;
            end = 360.0 - this.start_angle;
        }
        tagwriter.writeTag2(10, this.center.x);
        tagwriter.writeTag2(20, this.center.y);
        tagwriter.writeTag2(40, this.radius);
        tagwriter.writeTag2(50, start);
        tagwriter.writeTag2(51, end);
        tagwriter.writeTag2(73, Number(this.ccw));
    }
    transform(ocs, elevation) {
        this.center = ocs.transform2dVertex(this.center, elevation);
        this.radius = ocs.transformLength(new Vec3(this.radius, 0, 0));
        if (!isClose(arcAngleSpanDeg(this.start_angle, this.end_angle), 360.0)) {
            // open arc
            // The transformation of the ccw flag is not necessary for the current
            // implementation of OCS transformations. The arc angles have always a
            // counter clockwise orientation around the extrusion vector and this
            // orientation is preserved even for mirroring, which flips the extrusion
            // vector to (0, 0, -1) for entities in the xy-plane.
            this.start_angle = ocs.transformDegAngle(this.start_angle);
            this.end_angle = ocs.transformDegAngle(this.end_angle);
        }
        else {
            // full circle
            // Transform only start point to preserve the connection point to
            // adjacent edges:
            this.start_angle = ocs.transformDegAngle(this.start_angle);
            // ArcEdge is represented in counter-clockwise orientation:
            this.end_angle = this.start_angle + 360.0;
        }
    }
    /** Returns ConstructionArc() for the OCS representation. */
    constructionTool() {
        return new ConstructionArc(this.center, this.radius, this.start_angle, this.end_angle);
    }
}
export class EllipseEdge {
    type = EdgeType.ELLIPSE;
    center = new Vec2(0.0, 0.0);
    // Endpoint of major axis relative to center point (in OCS)
    major_axis = new Vec2(1.0, 0.0);
    ratio = 1.0;
    // Start- and end angles are always stored in counter-clockwise order!
    start_angle = 0.0; // start param, not a real angle
    end_angle = 360.0; // end param, not a real angle
    // Flag to preserve the required orientation for DXF export:
    ccw = true;
    /** PORT: `copy.deepcopy` — Vec2 is immutable. */
    clone() {
        const e = new EllipseEdge();
        e.center = this.center;
        e.major_axis = this.major_axis;
        e.ratio = this.ratio;
        e.start_angle = this.start_angle;
        e.end_angle = this.end_angle;
        e.ccw = this.ccw;
        return e;
    }
    isValid() {
        return true;
    }
    get startPoint() {
        return this.constructionTool().startPoint.vec2;
    }
    get endPoint() {
        return this.constructionTool().endPoint.vec2;
    }
    get realStartPoint() {
        if (this.ccw)
            return this.startPoint;
        return this.endPoint;
    }
    get realEndPoint() {
        if (this.ccw)
            return this.endPoint;
        return this.startPoint;
    }
    get startParam() {
        return angleToParam(this.ratio, radians(this.start_angle));
    }
    set startParam(param) {
        this.start_angle = degrees(paramToAngle(this.ratio, param));
    }
    get endParam() {
        return angleToParam(this.ratio, radians(this.end_angle));
    }
    set endParam(param) {
        this.end_angle = degrees(paramToAngle(this.ratio, param));
    }
    static loadTags(tags) {
        const edge = new EllipseEdge();
        let start = 0.0;
        let end = 0.0;
        for (const tag of tags) {
            const { code, value } = tag;
            if (code === 10) {
                edge.center = new Vec2(value);
            }
            else if (code === 11) {
                edge.major_axis = new Vec2(value);
            }
            else if (code === 40) {
                edge.ratio = value;
            }
            else if (code === 50) {
                start = value;
            }
            else if (code === 51) {
                end = value;
            }
            else if (code === 73) {
                edge.ccw = Boolean(value);
            }
        }
        if (edge.ccw) {
            edge.start_angle = start;
            edge.end_angle = end;
        }
        else {
            // The DXF format stores the clockwise oriented start- and end angles for
            // HATCH arc- and ellipse edges as complementary angle (360-angle); see
            // ArcEdge.loadTags() for the explanation. Convert to counter-clockwise
            // and swap; the ccw flag preserves the required orientation.
            edge.start_angle = 360.0 - end;
            edge.end_angle = 360.0 - start;
        }
        return edge;
    }
    exportDxf(tagwriter) {
        tagwriter.writeTag2(72, 3); // edge type
        tagwriter.writeTag2(10, this.center.x);
        tagwriter.writeTag2(20, this.center.y);
        tagwriter.writeTag2(11, this.major_axis.x);
        tagwriter.writeTag2(21, this.major_axis.y);
        tagwriter.writeTag2(40, this.ratio);
        let start, end;
        if (this.ccw) {
            start = this.start_angle;
            end = this.end_angle;
        }
        else {
            // swap and convert to complementary angles: see EllipseEdge.loadTags()
            start = 360.0 - this.end_angle;
            end = 360.0 - this.start_angle;
        }
        tagwriter.writeTag2(50, start);
        tagwriter.writeTag2(51, end);
        tagwriter.writeTag2(73, Number(this.ccw));
    }
    /** Returns ConstructionEllipse() for the OCS representation. */
    constructionTool() {
        return new ConstructionEllipse(new Vec3(this.center), new Vec3(this.major_axis), new Vec3(0, 0, 1), this.ratio, 
        // 1. ConstructionEllipse() is always in ccw orientation
        // 2. Start- and end params are always stored in ccw orientation
        this.startParam, this.endParam);
    }
    transform(ocs, elevation) {
        const e = this.constructionTool();
        // Transform old OCS representation to WCS
        const ocsToWcs = (v) => ocs.oldOcs.toWcs(v);
        e.center = ocsToWcs(e.center.replace(undefined, undefined, elevation));
        e.majorAxis = ocsToWcs(e.majorAxis);
        e.extrusion = ocs.oldExtrusion;
        // Apply matrix transformation
        e.transform(ocs.m);
        // Transform WCS representation to new OCS
        const wcsToOcs = (v) => ocs.newOcs.fromWcs(v);
        this.center = wcsToOcs(e.center).vec2;
        this.major_axis = wcsToOcs(e.majorAxis).vec2;
        this.ratio = e.ratio;
        // ConstructionEllipse() is always in ccw orientation; start- and end params
        // are always stored in ccw orientation.
        this.startParam = e.startParam;
        this.endParam = e.endParam;
        // The transformation of the ccw flag is not necessary for the current
        // implementation of OCS transformations. An ellipse as boundary edge is an
        // OCS entity! The ellipse angles have always a counter clockwise
        // orientation around the extrusion vector and this orientation is preserved
        // even for mirroring, which flips the extrusion vector to (0, 0, -1) for
        // entities in the xy-plane.
        // normalize angles in range 0 to 360 degrees
        this.start_angle = ((this.start_angle % 360.0) + 360.0) % 360.0;
        this.end_angle = ((this.end_angle % 360.0) + 360.0) % 360.0;
        if (isClose(this.end_angle, 0)) {
            this.end_angle = 360.0;
        }
    }
}
export class SplineEdge {
    type = EdgeType.SPLINE;
    degree = 3; // code = 94
    rational = 0; // code = 73
    periodic = 0; // code = 74
    knot_values = [];
    control_points = [];
    fit_points = [];
    weights = [];
    // do not set tangents by default to (0, 0)
    start_tangent = undefined;
    end_tangent = undefined;
    /** PORT: `copy.deepcopy` — copies the numeric/point lists; Vec2 is immutable. */
    clone() {
        const e = new SplineEdge();
        e.degree = this.degree;
        e.rational = this.rational;
        e.periodic = this.periodic;
        e.knot_values = [...this.knot_values];
        e.control_points = [...this.control_points];
        e.fit_points = [...this.fit_points];
        e.weights = [...this.weights];
        e.start_tangent = this.start_tangent;
        e.end_tangent = this.end_tangent;
        return e;
    }
    isValid() {
        if (this.control_points.length) {
            const order = this.degree + 1;
            const count = this.control_points.length;
            if (order > count) {
                return false;
            }
            const requiredKnotCount = count + order;
            if (this.knot_values.length !== requiredKnotCount) {
                return false;
            }
        }
        else if (this.fit_points.length < 2) {
            return false;
        }
        return true;
    }
    get startPoint() {
        return this.control_points[0];
    }
    get endPoint() {
        return this.control_points[this.control_points.length - 1];
    }
    // PORT: SplineEdge has no meaningful realStart/realEndPoint override; upstream
    // inherits AbstractEdge's default (== start/end). closeGaps never runs on a
    // spline-only edge path in the ported tests, but keep the surface complete.
    get realStartPoint() {
        return this.startPoint;
    }
    get realEndPoint() {
        return this.endPoint;
    }
    static loadTags(tags) {
        const edge = new SplineEdge();
        for (const tag of tags) {
            const { code, value } = tag;
            if (code === 94) {
                edge.degree = value;
            }
            else if (code === 73) {
                edge.rational = value;
            }
            else if (code === 74) {
                edge.periodic = value;
            }
            else if (code === 40) {
                edge.knot_values.push(value);
            }
            else if (code === 42) {
                edge.weights.push(value);
            }
            else if (code === 10) {
                edge.control_points.push(new Vec2(value));
            }
            else if (code === 11) {
                edge.fit_points.push(new Vec2(value));
            }
            else if (code === 12) {
                edge.start_tangent = new Vec2(value);
            }
            else if (code === 13) {
                edge.end_tangent = new Vec2(value);
            }
        }
        return edge;
    }
    exportDxf(tagwriter) {
        const setRequiredTangents = (points) => {
            if (points.length > 1) {
                if (this.start_tangent === undefined) {
                    this.start_tangent = points[1].sub(points[0]);
                }
                if (this.end_tangent === undefined) {
                    this.end_tangent = points[points.length - 1].sub(points[points.length - 2]);
                }
            }
        };
        if (this.weights.length) {
            if (this.weights.length === this.control_points.length) {
                this.rational = 1;
            }
            else {
                throw new DXFValueError("SplineEdge: count of control points and count of weights mismatch");
            }
        }
        else {
            this.rational = 0;
        }
        const writeTag = tagwriter.writeTag2.bind(tagwriter);
        writeTag(72, 4); // edge type
        writeTag(94, Math.trunc(this.degree));
        writeTag(73, Math.trunc(this.rational));
        writeTag(74, Math.trunc(this.periodic));
        writeTag(95, this.knot_values.length); // number of knots
        writeTag(96, this.control_points.length); // number of control points
        // build knot values list; knot values have to be present and valid,
        // otherwise AutoCAD crashes
        if (this.knot_values.length) {
            for (const value of this.knot_values) {
                writeTag(40, value);
            }
        }
        else {
            throw new DXFValueError("SplineEdge: missing required knot values");
        }
        // build control points; control points have to be present and valid,
        // otherwise AutoCAD crashes
        const cp = Vec2.list(this.control_points);
        if (this.rational) {
            for (let i = 0; i < cp.length; i++) {
                writeTag(10, cp[i].x);
                writeTag(20, cp[i].y);
                writeTag(42, this.weights[i]);
            }
        }
        else {
            for (const point of cp) {
                writeTag(10, point.x);
                writeTag(20, point.y);
            }
        }
        // build optional fit points
        if (this.fit_points.length > 0) {
            setRequiredTangents(cp);
            writeTag(97, this.fit_points.length);
            for (const point of this.fit_points) {
                writeTag(11, point.x);
                writeTag(21, point.y);
            }
        }
        else if (tagwriter.dxfversion >= DXF2010) {
            // (97, 0) len tag required by AutoCAD 2010+
            writeTag(97, 0);
        }
        if (this.start_tangent !== undefined) {
            writeTag(12, this.start_tangent.x);
            writeTag(22, this.start_tangent.y);
        }
        if (this.end_tangent !== undefined) {
            writeTag(13, this.end_tangent.x);
            writeTag(23, this.end_tangent.y);
        }
    }
    transform(ocs, elevation) {
        this.control_points = this.control_points.map((v) => ocs.transform2dVertex(v, elevation));
        this.fit_points = this.fit_points.map((v) => ocs.transform2dVertex(v, elevation));
        if (this.start_tangent !== undefined) {
            const t = new Vec3(this.start_tangent).replace(undefined, undefined, elevation);
            this.start_tangent = ocs.transformDirection(t).vec2;
        }
        if (this.end_tangent !== undefined) {
            const t = new Vec3(this.end_tangent).replace(undefined, undefined, elevation);
            this.end_tangent = ocs.transformDirection(t).vec2;
        }
    }
    /** Returns BSpline() for the OCS representation. */
    constructionTool() {
        return new BSpline(this.control_points, this.degree + 1, this.knot_values, this.weights);
    }
}
const EDGE_CLASSES = [null, LineEdge, ArcEdge, EllipseEdge, SplineEdge];
