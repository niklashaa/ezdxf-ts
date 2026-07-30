// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
// Port of ezdxf/path/converter.py
import { ABS_TOL, Vec2, Vec3, NULLVEC, Z_AXIS, OCS, Bezier3P, Bezier4P, ConstructionEllipse, BSpline, haveBezierCurvesG1Continuity, fitPointsToCadCv, bezierToBspline, Matrix44, } from "../math/index.js";
import { DXFStructureError, BoundaryPathState, BYLAYER, POLYLINE_3D_POLYLINE, } from "../lldxf/const.js";
import { LWPolyline } from "../entities/lwpolyline.js";
import { Polyline } from "../entities/polyline.js";
import { Spline } from "../entities/spline.js";
import { Line } from "../entities/line.js";
import { Hatch } from "../entities/hatch.js";
import { MPolygon } from "../entities/mpolygon.js";
import { EdgePath, PolylinePath, LineEdge, ArcEdge, EllipseEdge, SplineEdge, _setBoundaryPathToPath, } from "../entities/boundaryPaths.js";
import { Path } from "./path.js";
import { Command } from "./commands.js";
import * as tools from "./tools.js";
import { groupPaths } from "./nesting.js";
// PORT: same constants as path.ts; kept module-private here so the path/index
// barrel does not see duplicate exports.
const MAX_DISTANCE = 0.01;
const MIN_SEGMENTS = 4;
const G1_TOL = 1e-4;
const DISPATCH = {
    LWPOLYLINE: (e, o) => fromLwpolyline(e, o),
    POLYLINE: (e, o) => fromPolyline(e, o),
    SPLINE: (e, o) => fromSpline(e, o),
    HELIX: (e, o) => fromSpline(e, o),
    ELLIPSE: (e, o) => fromEllipse(e, o),
    LINE: (e) => fromLine(e),
    ARC: (e, o) => fromArc(e, o),
    CIRCLE: (e, o) => fromCircle(e, o),
    SOLID: (e) => fromQuadrilateral(e),
    TRACE: (e) => fromQuadrilateral(e),
    "3DFACE": (e) => fromQuadrilateral(e),
    IMAGE: (e) => fromImage(e),
    WIPEOUT: (e) => fromImage(e),
    HATCH: (e, o) => fromHatchEntity(e, o),
    MPOLYGON: (e, o) => fromHatchEntity(e, o),
    VIEWPORT: (e, o) => fromViewport(e, o),
};
/**
 * Factory function to create a single Path object from a DXF entity.
 *
 * @throws Error (TypeError) for unsupported DXF types
 */
export function makePath(entity, opts = {}) {
    const handler = DISPATCH[entity.dxftype()];
    if (handler === undefined) {
        throw new TypeError(`unsupported DXF type: ${entity.dxftype()}`);
    }
    return handler(entity, opts);
}
function fromLwpolyline(lwpolyline, opts) {
    const path = new Path();
    tools.add2dPolyline(path, lwpolyline.getPoints("xyb"), lwpolyline.closed, lwpolyline.ocs(), lwpolyline.dxf.elevation, opts.segments ?? 1);
    return path;
}
function fromPolyline(polyline, opts) {
    if (polyline.isPolygonMesh || polyline.isPolyFaceMesh) {
        throw new TypeError("Unsupported DXF type PolyMesh or PolyFaceMesh");
    }
    const path = new Path();
    if (polyline.vertices.length === 0) {
        return path;
    }
    if (polyline.is3dPolyline) {
        return fromVertices(polyline.points(), polyline.isClosed);
    }
    const points = polyline.vertices.map((vertex) => vertex.format("xyb"));
    const ocs = polyline.ocs();
    let elevation;
    if (polyline.dxf.hasattr("elevation")) {
        elevation = new Vec3(polyline.dxf.elevation).z;
    }
    else {
        // the elevation attribute is mandatory, but if it's missing take the
        // elevation value of the first vertex.
        elevation = new Vec3(polyline.vertices[0].dxf.location).z;
    }
    tools.add2dPolyline(path, points, polyline.isClosed, ocs, elevation, opts.segments ?? 1);
    return path;
}
function fromSpline(spline, opts) {
    const level = opts.level ?? 4;
    const path = new Path();
    tools.addSpline(path, spline.constructionTool(), level, true);
    return path;
}
function fromEllipse(ellipse, opts) {
    const segments = opts.segments ?? 1;
    const path = new Path();
    tools.addEllipse(path, ellipse.constructionTool(), segments, true);
    return path;
}
function fromLine(line) {
    const path = new Path(line.dxf.start);
    path.lineTo(line.dxf.end);
    return path;
}
function fromArc(arc, opts) {
    const segments = opts.segments ?? 1;
    const path = new Path();
    const radius = Math.abs(arc.dxf.radius);
    if (radius > 1e-12) {
        const ellipse = ConstructionEllipse.fromArc(arc.dxf.center, radius, arc.dxf.extrusion, arc.dxf.start_angle, arc.dxf.end_angle);
        tools.addEllipse(path, ellipse, segments, true);
    }
    return path;
}
function fromCircle(circle, opts) {
    const segments = opts.segments ?? 1;
    const path = new Path();
    const radius = Math.abs(circle.dxf.radius);
    if (radius > 1e-12) {
        const ellipse = ConstructionEllipse.fromArc(circle.dxf.center, radius, circle.dxf.extrusion);
        tools.addEllipse(path, ellipse, segments, true);
    }
    return path;
}
function fromQuadrilateral(solid) {
    const vertices = solid.wcsVertices();
    return fromVertices(vertices, true);
}
function fromImage(image) {
    return fromVertices(image.boundaryPathWcs(), true);
}
function fromViewport(vp, opts) {
    if (vp.hasExtendedClippingPath) {
        const handle = vp.dxf.clipping_boundary_handle;
        if (handle !== "0" && vp.doc) {
            // exist
            const db = vp.doc.entitydb;
            if (db) {
                // exist
                // Many DXF entities can define a clipping path:
                const clippingEntity = db.get(handle);
                if (clippingEntity) {
                    // exist
                    return makePath(clippingEntity, opts);
                }
            }
        }
    }
    // Return bounding box:
    return fromVertices(vp.clippingRectCorners(), true);
}
function fromHatchEntity(hatch, _opts) {
    const ocs = hatch.ocs();
    const elevation = hatch.dxf.elevation.z;
    let offset = NULLVEC;
    if (hatch instanceof MPolygon) {
        offset = new Vec3(hatch.dxf.get("offset_vector", NULLVEC));
    }
    let paths;
    try {
        paths = [...hatch.paths].map((boundary) => fromHatchBoundaryPath(boundary, ocs, elevation, offset));
    }
    catch (err) {
        if (err instanceof DXFStructureError) {
            // TODO: fix problems beforehand in audit process? see issue #1081
            return new Path();
        }
        throw err;
    }
    // looses the boundary path state:
    return tools.toMultiPath(paths);
}
/**
 * Yield all HATCH/MPOLYGON boundary paths as separated Path objects in WCS
 * coordinates.
 */
export function* fromHatch(hatch, offset = NULLVEC) {
    const ocs = hatch.ocs();
    const elevation = hatch.dxf.elevation.z;
    for (const boundary of hatch.paths) {
        const p = fromHatchBoundaryPath(boundary, ocs, elevation, offset);
        if (p.hasSubPaths) {
            yield* p.subPaths();
        }
        else {
            yield p;
        }
    }
}
/**
 * Yield all HATCH/MPOLYGON boundary paths as separated Path objects in OCS
 * coordinates. Elevation and offset is applied to all vertices.
 */
export function* fromHatchOcs(hatch, offset = NULLVEC) {
    const elevation = hatch.dxf.elevation.z;
    for (const boundary of hatch.paths) {
        const p = fromHatchBoundaryPath(boundary, null, elevation, offset);
        if (p.hasSubPaths) {
            yield* p.subPaths();
        }
        else {
            yield p;
        }
    }
}
/** Returns a Path object from a Hatch polyline- or edge path. */
export function fromHatchBoundaryPath(boundary, ocs = null, elevation = 0, offset = NULLVEC) {
    let p;
    if (boundary instanceof EdgePath) {
        p = fromHatchEdgePath(boundary, ocs, elevation);
    }
    else if (boundary instanceof PolylinePath) {
        p = fromHatchPolylinePath(boundary, ocs, elevation);
    }
    else {
        throw new TypeError(String(boundary));
    }
    if (offset.toBool() && ocs !== null) {
        // only for MPOLYGON; assume offset is in OCS
        const wcsOffset = ocs.toWcs(offset.replace(undefined, undefined, elevation));
        p = p.transform(Matrix44.translate(wcsOffset.x, wcsOffset.y, wcsOffset.z));
    }
    // attach path type information
    p.userData = BoundaryPathState.fromFlags(boundary.path_type_flags);
    return p;
}
// PORT: inject the path converter into `boundaryPaths.ts` so its
// `flattenToPolylinePath` can use it without a static (cyclic) import. See the
// note in boundaryPaths.ts.
_setBoundaryPathToPath(fromHatchBoundaryPath);
/** Returns a Path object from a Hatch polyline path. */
export function fromHatchPolylinePath(polyline, ocs = null, elevation = 0) {
    const path = new Path();
    tools.add2dPolyline(path, polyline.vertices, // list[(x, y, bulge)]
    polyline.is_closed, ocs ?? new OCS(), elevation);
    return path;
}
/** Returns a Path object from a Hatch edge path. */
export function fromHatchEdgePath(edges, ocs = null, elevation = 0) {
    const extrusion = ocs ? ocs.uz : Z_AXIS;
    const wcsInner = (vec3) => {
        if (ocs && ocs.transform) {
            return ocs.toWcs(vec3);
        }
        return vec3;
    };
    const wcs = (vertex) => {
        const v = new Vec3(vertex);
        return wcsInner(new Vec3(v.x, v.y, elevation));
    };
    const wcsTangent = (vertex) => {
        const v = new Vec3(vertex);
        return wcsInner(new Vec3(v.x, v.y, 0));
    };
    const lineSegment = (edge) => {
        const start = wcs(edge.start);
        const end = wcs(edge.end);
        const segment = new Path(start);
        segment.lineTo(end);
        return segment;
    };
    const arcSegment = (edge) => {
        const { x, y } = edge.center;
        // from_arc() requires OCS data; clockwise arcs are converted to ccw at the
        // loading stage (see ArcEdge.load_tags()).
        const ellipse = ConstructionEllipse.fromArc(new Vec3(x, y, elevation), edge.radius, extrusion, edge.start_angle, edge.end_angle);
        const segment = new Path();
        tools.addEllipse(segment, ellipse, 1, true);
        return segment;
    };
    const ellipseSegment = (edge) => {
        const ocsEllipse = edge.constructionTool();
        // ConstructionEllipse has WCS representation; clockwise ellipses are
        // converted to ccw at the loading stage (see EllipseEdge.load_tags()).
        const ellipse = new ConstructionEllipse(wcs(ocsEllipse.center.replace(undefined, undefined, elevation)), wcsTangent(ocsEllipse.majorAxis), extrusion, ocsEllipse.ratio, ocsEllipse.startParam, ocsEllipse.endParam);
        const segment = new Path();
        tools.addEllipse(segment, ellipse, 1, true);
        return segment;
    };
    const fromFitPoints = (edge, fitPoints) => {
        let tangents;
        if (edge.start_tangent && edge.end_tangent) {
            tangents = [wcsTangent(edge.start_tangent), wcsTangent(edge.end_tangent)];
        }
        // only a degree of 3 is supported
        return fitPointsToCadCv(fitPoints, tangents);
    };
    const fromControlPoints = (edge, controlPoints) => {
        return new BSpline(controlPoints, edge.degree + 1, edge.knot_values, edge.weights.length ? edge.weights : undefined);
    };
    const splineSegment = (edge) => {
        const controlPoints = edge.control_points.map((p) => wcs(p));
        let bspline;
        if (controlPoints.length === 0) {
            const fitPoints = edge.fit_points.map((p) => wcs(p));
            if (fitPoints.length) {
                bspline = fromFitPoints(edge, fitPoints);
            }
            else {
                // No control points and no fit points: DXF structure error
                return undefined;
            }
        }
        else {
            bspline = fromControlPoints(edge, controlPoints);
        }
        const segment = new Path();
        tools.addSpline(segment, bspline, 4, true);
        return segment;
    };
    const path = new Path();
    let loop = null;
    for (const edge of edges) {
        let nextSegment;
        if (edge instanceof LineEdge) {
            nextSegment = lineSegment(edge);
        }
        else if (edge instanceof ArcEdge) {
            if (Math.abs(edge.radius) > ABS_TOL) {
                nextSegment = arcSegment(edge);
            }
        }
        else if (edge instanceof EllipseEdge) {
            if (!new Vec2(edge.major_axis).isNull) {
                nextSegment = ellipseSegment(edge);
            }
        }
        else if (edge instanceof SplineEdge) {
            nextSegment = splineSegment(edge);
        }
        else {
            throw new TypeError(String(edge));
        }
        if (nextSegment === undefined) {
            continue;
        }
        if (loop === null) {
            loop = nextSegment;
            continue;
        }
        if (loop.end.isclose(nextSegment.start)) {
            // end of current loop connects to the start of the next segment
            loop.appendPath(nextSegment);
        }
        else if (loop.end.isclose(nextSegment.end)) {
            // end of current loop connects to the end of the next segment
            loop.appendPath(nextSegment.reversed());
        }
        else if (loop.start.isclose(nextSegment.end)) {
            // start of the current loop connects to the end of the next segment
            nextSegment.appendPath(loop);
            loop = nextSegment;
        }
        else if (loop.start.isclose(nextSegment.start)) {
            // start of the current loop connects to the start of the next segment
            loop = loop.reversed();
            loop.appendPath(nextSegment);
        }
        else {
            // gap between current loop and next segment
            if (loop.isClosed) {
                // start a new loop
                path.extendMultiPath(loop);
                loop = nextSegment; // start a new loop
            }
            else {
                // behavior changed in version v0.18 based on issue #706:
                // close the gap by a straight line and append the segment
                loop.appendPath(nextSegment);
            }
        }
    }
    if (loop !== null) {
        loop.close();
        path.extendMultiPath(loop);
    }
    return path; // multi path
}
/** Returns a Path object from the given `vertices`. */
export function fromVertices(vertices, close = false) {
    const verts = Vec3.list(vertices);
    if (verts.length < 2) {
        return new Path();
    }
    const path = new Path(verts[0]);
    for (const vertex of verts.slice(1)) {
        if (!path.end.isclose(vertex)) {
            path.lineTo(vertex);
        }
    }
    if (close) {
        path.close();
    }
    return path;
}
function getOcs(extrusion, referencePoint) {
    const ocs = new OCS(extrusion);
    const elevation = ocs.fromWcs(referencePoint).z;
    return [ocs, elevation];
}
/** Convert the given `paths` into LWPolyline entities. */
export function* toLwpolylines(paths, opts = {}) {
    const distance = opts.distance ?? MAX_DISTANCE;
    const segments = opts.segments ?? MIN_SEGMENTS;
    let pathList = paths instanceof Path ? [paths] : [...paths];
    if (pathList.length === 0) {
        return;
    }
    const extrusion = new Vec3(opts.extrusion ?? Z_AXIS);
    const referencePoint = new Vec3(pathList[0].start);
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    if (!Z_AXIS.isclose(extrusion)) {
        const [ocs, elevation] = getOcs(extrusion, referencePoint);
        pathList = tools.transformPathsToOcs(pathList, ocs);
        dxfattribs["elevation"] = elevation;
        dxfattribs["extrusion"] = extrusion;
    }
    else if (referencePoint.z !== 0) {
        dxfattribs["elevation"] = referencePoint.z;
    }
    for (const path of tools.singlePaths(pathList)) {
        if (path.length > 0) {
            const p = LWPolyline.new({ dxfattribs });
            p.appendPoints([...path.flattening(distance, segments)].map((v) => [v.x, v.y]), "xy");
            yield p;
        }
    }
}
/** Convert the given `paths` into 2D Polyline entities. */
export function* toPolylines2d(paths, opts = {}) {
    const distance = opts.distance ?? MAX_DISTANCE;
    const segments = opts.segments ?? MIN_SEGMENTS;
    let pathList = paths instanceof Path ? [paths] : [...paths];
    if (pathList.length === 0) {
        return;
    }
    const extrusion = new Vec3(opts.extrusion ?? Z_AXIS);
    const referencePoint = new Vec3(pathList[0].start);
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    if (!Z_AXIS.isclose(extrusion)) {
        const [ocs, elevation] = getOcs(extrusion, referencePoint);
        pathList = tools.transformPathsToOcs(pathList, ocs);
        dxfattribs["elevation"] = new Vec3(0, 0, elevation);
        dxfattribs["extrusion"] = extrusion;
    }
    else if (referencePoint.z !== 0) {
        dxfattribs["elevation"] = new Vec3(0, 0, referencePoint.z);
    }
    for (const path of tools.singlePaths(pathList)) {
        if (path.length > 0) {
            const p = Polyline.new({ dxfattribs });
            p.appendVertices(path.flattening(distance, segments));
            p.newSeqend();
            yield p;
        }
    }
}
/** Convert the given `paths` into Hatch entities. */
export function* toHatches(paths, opts = {}) {
    const edgePath = opts.edgePath ?? true;
    const distance = opts.distance ?? MAX_DISTANCE;
    const segments = opts.segments ?? MIN_SEGMENTS;
    const g1Tol = opts.g1Tol ?? G1_TOL;
    const boundaryFactory = edgePath
        ? (boundaries, path, flags) => buildEdgePath(boundaries, path, flags, distance, segments, g1Tol)
        : (boundaries, path, flags) => buildPolyPath(boundaries, path, flags, distance, segments);
    yield* polygonConverter((dxfattribs) => Hatch.new({ dxfattribs }), paths, boundaryFactory, opts.extrusion ?? Z_AXIS, opts.dxfattribs);
}
/** Convert the given `paths` into MPolygon entities. */
export function* toMpolygons(paths, opts = {}) {
    const distance = opts.distance ?? MAX_DISTANCE;
    const segments = opts.segments ?? MIN_SEGMENTS;
    const boundaryFactory = (boundaries, path, flags) => buildPolyPath(boundaries, path, flags, distance, segments);
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    if (!("fill_color" in dxfattribs)) {
        dxfattribs["fill_color"] = BYLAYER;
    }
    yield* polygonConverter((attribs) => MPolygon.new({ dxfattribs: attribs }), paths, boundaryFactory, opts.extrusion ?? Z_AXIS, dxfattribs);
}
function buildEdgePath(boundaries, path, flags, distance, segments, g1Tol) {
    if (path.hasCurves) {
        // Edge path with LINE and SPLINE edges
        const edgePath = boundaries.addEdgePath(flags);
        for (const edge of toBsplinesAndVertices(path, g1Tol)) {
            if (edge instanceof BSpline) {
                edgePath.addSpline({
                    controlPoints: edge.controlPoints,
                    degree: edge.degree,
                    knotValues: edge.knots(),
                });
            }
            else {
                // add LINE edges
                let prev = edge[0];
                for (const p of edge.slice(1)) {
                    edgePath.addLine(prev, p);
                    prev = p;
                }
            }
        }
    }
    else {
        // Polyline boundary path
        boundaries.addPolylinePath([...path.flattening(distance, segments)].map((v) => [v.x, v.y]), true, flags);
    }
}
function buildPolyPath(boundaries, path, flags, distance, segments) {
    boundaries.addPolylinePath(
    // [x, y] removes the z-axis, which would be interpreted as a bulge value!
    [...path.flattening(distance, segments)].map((v) => [v.x, v.y]), true, flags);
}
function polygonConverter(newPolygon, paths, addBoundary, extrusionInput = Z_AXIS, dxfattribsInput) {
    let pathList = paths instanceof Path ? [paths] : [...paths];
    return (function* () {
        if (pathList.length === 0) {
            return;
        }
        const extrusion = new Vec3(extrusionInput);
        const referencePoint = pathList[0].start;
        const dxfattribs = { ...(dxfattribsInput ?? {}) };
        if (!Z_AXIS.isclose(extrusion)) {
            const [ocs, elevation] = getOcs(extrusion, referencePoint);
            pathList = tools.transformPathsToOcs(pathList, ocs);
            dxfattribs["elevation"] = new Vec3(0, 0, elevation);
            dxfattribs["extrusion"] = extrusion;
        }
        else if (referencePoint.z !== 0) {
            dxfattribs["elevation"] = new Vec3(0, 0, referencePoint.z);
        }
        if (!("solid_fill" in dxfattribs))
            dxfattribs["solid_fill"] = 1;
        if (!("pattern_name" in dxfattribs))
            dxfattribs["pattern_name"] = "SOLID";
        if (!("color" in dxfattribs))
            dxfattribs["color"] = BYLAYER;
        for (const group of groupPaths(tools.singlePaths(pathList))) {
            if (group.length === 0) {
                continue;
            }
            const polygon = newPolygon(dxfattribs);
            const boundaries = polygon.paths;
            const external = group[0];
            external.close();
            addBoundary(boundaries, external, 1);
            for (const hole of group.slice(1)) {
                hole.close();
                addBoundary(boundaries, hole, 0);
            }
            yield polygon;
        }
    })();
}
/** Convert the given `paths` into 3D Polyline entities. */
export function* toPolylines3d(paths, opts = {}) {
    const distance = opts.distance ?? MAX_DISTANCE;
    const segments = opts.segments ?? MIN_SEGMENTS;
    const pathList = paths instanceof Path ? [paths] : paths;
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    dxfattribs["flags"] = POLYLINE_3D_POLYLINE;
    for (const path of tools.singlePaths(pathList)) {
        if (path.length > 0) {
            const p = Polyline.new({ dxfattribs });
            p.appendVertices(path.flattening(distance, segments));
            p.newSeqend();
            yield p;
        }
    }
}
/** Convert the given `paths` into Line entities. */
export function* toLines(paths, opts = {}) {
    const distance = opts.distance ?? MAX_DISTANCE;
    const segments = opts.segments ?? MIN_SEGMENTS;
    const pathList = paths instanceof Path ? [paths] : paths;
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    let prevVertex = null;
    for (const path of tools.singlePaths(pathList)) {
        if (path.length === 0) {
            continue;
        }
        for (const vertex of path.flattening(distance, segments)) {
            if (prevVertex === null) {
                prevVertex = vertex;
                continue;
            }
            dxfattribs["start"] = prevVertex;
            dxfattribs["end"] = vertex;
            yield Line.new({ dxfattribs });
            prevVertex = vertex;
        }
        prevVertex = null;
    }
}
/**
 * Convert a Path object into multiple cubic B-splines and polylines as lists of
 * vertices. Breaks adjacent Béziers without G1 continuity into separated
 * B-splines.
 */
export function* toBsplinesAndVertices(path, g1Tol = G1_TOL) {
    const curves = [];
    for (const p of tools.singlePaths([path])) {
        let prev = p.start;
        for (const cmd of p) {
            let curve;
            if (cmd.type === Command.CURVE3_TO) {
                curve = new Bezier3P([prev, cmd.ctrl, cmd.end]);
            }
            else if (cmd.type === Command.CURVE4_TO) {
                const c = cmd;
                curve = new Bezier4P([prev, c.ctrl1, c.ctrl2, cmd.end]);
            }
            else if (cmd.type === Command.LINE_TO) {
                curve = [prev, cmd.end];
            }
            else {
                throw new Error("invalid command");
            }
            curves.push(curve);
            prev = cmd.end;
        }
    }
    function* toBspline(bezier) {
        let b1 = bezier[0];
        let g1ContinuityCurves = [b1];
        for (const b2 of bezier.slice(1)) {
            if (haveBezierCurvesG1Continuity(b1, b2, g1Tol)) {
                g1ContinuityCurves.push(b2);
            }
            else {
                yield bezierToBspline(g1ContinuityCurves);
                g1ContinuityCurves = [b2];
            }
            b1 = b2;
        }
        if (g1ContinuityCurves.length) {
            yield bezierToBspline(g1ContinuityCurves);
        }
    }
    function toVertices(polyline) {
        const points = [polyline[0][0]];
        for (const line of polyline) {
            points.push(line[1]);
        }
        return points;
    }
    let bezier = [];
    let polyline = [];
    for (const curve of curves) {
        if (Array.isArray(curve)) {
            if (bezier.length) {
                yield* toBspline(bezier);
                bezier = [];
            }
            polyline.push(curve);
        }
        else {
            if (polyline.length) {
                yield toVertices(polyline);
                polyline = [];
            }
            bezier.push(curve);
        }
    }
    if (bezier.length) {
        yield* toBspline(bezier);
    }
    if (polyline.length) {
        yield toVertices(polyline);
    }
}
/** Convert the given `paths` into Spline and 3D Polyline entities. */
export function* toSplinesAndPolylines(paths, opts = {}) {
    const g1Tol = opts.g1Tol ?? G1_TOL;
    const pathList = paths instanceof Path ? [paths] : paths;
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    for (const path of tools.singlePaths(pathList)) {
        for (const data of toBsplinesAndVertices(path, g1Tol)) {
            if (data instanceof BSpline) {
                const spline = Spline.new({ dxfattribs });
                spline.applyConstructionTool(data);
                yield spline;
            }
            else {
                const polyline = Polyline.new({ dxfattribs });
                polyline.appendVertices(data);
                polyline.newSeqend();
                yield polyline;
            }
        }
    }
}
