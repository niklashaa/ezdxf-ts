// Port of upstream/src/ezdxf/upright.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
//
// Purpose:
// Flips an inverted OCS defined by extrusion vector (0, 0, -1) into a WCS
// aligned OCS defined by extrusion vector (0, 0, 1).
//
// This simplifies 2D entity processing for ezdxf users and creates DXF output
// for 3rd party DXF libraries which ignore the existence of the OCS.
//
// Warning:
// The WCS representation of OCS entities with flipped extrusion vector is not
// 100% identical to the source entity, curve orientation and vertex order may
// change. A mirrored text represented by an extrusion vector (0, 0, -1) cannot
// be represented by an extrusion vector (0, 0, 1), therefore this CANNOT work
// for text entities or entities including text: TEXT, ATTRIB, ATTDEF, MTEXT,
// DIMENSION, LEADER, MLEADER.
//
// PORT: Python uses `functools.singledispatch` on the entity/edge/path types;
// here the dispatch is an explicit dxftype (top level) / `instanceof`
// (boundary paths and edges) switch.
import { Z_AXIS, Vec3, Vec2 } from "./math/index.js";
import { DXFGraphic, DXFPolygon, } from "./entities/index.js";
import { PolylinePath, EdgePath, LineEdge, ArcEdge, EllipseEdge, SplineEdge, } from "./entities/boundaryPaths.js";
import * as const_ from "./lldxf/const.js";
/**
 * Flips an inverted OCS defined by extrusion vector (0, 0, -1) into a WCS
 * aligned OCS defined by extrusion vector (0, 0, 1). DXF entities with other
 * extrusion vectors and unsupported DXF entities will be silently ignored.
 */
export function upright(entity) {
    if (!(entity instanceof DXFGraphic &&
        entity.isAlive &&
        entity.dxf.hasattr("extrusion"))) {
        return;
    }
    const extrusion = new Vec3(entity.dxf.get("extrusion")).normalize();
    if (extrusion.isclose(FLIPPED_Z_AXIS)) {
        flipDxfGraphic(entity);
    }
}
/** Call function `upright` for all DXF entities in iterable `entities`. */
export function uprightAll(entities) {
    for (const e of entities) {
        upright(e);
    }
}
const FLIPPED_Z_AXIS = Z_AXIS.negate();
// exported for tests (test_251 imports `_flip_deg_angle`)
export function _flipDegAngle(angle) {
    return (angle >= 0.0 ? 180.0 : -180.0) - angle;
}
export function _flipRadAngle(angle) {
    return (angle >= 0.0 ? Math.PI : -Math.PI) - angle;
}
function flipVertex(vertex) {
    return new Vec3(-vertex.x, vertex.y, -vertex.z);
}
function flip2dVertex(vertex) {
    return new Vec2(-vertex.x, vertex.y);
}
function flipExistingVertex(dxf, name) {
    if (dxf.hasattr(name)) {
        const vertex = flipVertex(new Vec3(dxf.get(name)));
        dxf.set(name, vertex);
    }
}
function flipThickness(dxf) {
    if (dxf.hasattr("thickness")) {
        dxf.set("thickness", -dxf.get("thickness"));
    }
}
function flipElevation(dxf) {
    if (dxf.hasattr("elevation")) {
        // works with float (LWPOLYLINE) and Vec3 (POLYLINE)
        const el = dxf.get("elevation");
        dxf.set("elevation", typeof el === "number" ? -el : el.mul(-1));
    }
}
function flipDxfGraphic(entity) {
    const dxftype = entity.dxftype();
    switch (dxftype) {
        case "CIRCLE":
            flipCircle(entity);
            break;
        case "ARC":
            flipArc(entity);
            break;
        case "SOLID":
        case "TRACE":
            // SOLID and TRACE - but not 3DFACE!
            flipSolid(entity);
            break;
        case "INSERT":
            flipInsert(entity);
            break;
        case "ELLIPSE":
            flipEllipse(entity);
            break;
        case "LWPOLYLINE":
            flipLwpolyline(entity);
            break;
        case "POLYLINE":
            flipPolyline2d(entity);
            break;
        default:
            if (entity instanceof DXFPolygon) {
                // HATCH and MPOLYGON
                flipPolygon(entity);
            }
        // ignore unsupported types on purpose
    }
}
function flipCircle(circle) {
    const dxf = circle.dxf;
    flipExistingVertex(dxf, "center");
    flipThickness(dxf);
    dxf.discard("extrusion");
}
function flipArc(arc) {
    flipCircle(arc);
    const dxf = arc.dxf;
    const endAngle = dxf.getDefault("end_angle");
    dxf.set("end_angle", _flipDegAngle(dxf.getDefault("start_angle")));
    dxf.set("start_angle", _flipDegAngle(endAngle));
}
function flipSolid(solid) {
    const dxf = solid.dxf;
    for (const name of const_.VERTEXNAMES) {
        flipExistingVertex(dxf, name);
    }
    flipThickness(dxf);
    dxf.discard("extrusion");
}
function flipInsert(insert) {
    // see exploration/upright_insert.py
    const dxf = insert.dxf;
    flipExistingVertex(dxf, "insert");
    dxf.set("rotation", -dxf.getDefault("rotation"));
    dxf.set("xscale", -dxf.getDefault("xscale"));
    dxf.set("zscale", -dxf.getDefault("zscale"));
    // Attached attributes cannot be flipped!
    dxf.discard("extrusion");
}
function flipEllipse(ellipse) {
    // ELLIPSE is a WCS entity!
    // just process start- and end params
    const dxf = ellipse.dxf;
    const endParam = -dxf.getDefault("end_param");
    dxf.set("end_param", -dxf.getDefault("start_param"));
    dxf.set("start_param", endParam);
    dxf.discard("extrusion");
}
function flipLwpolyline(polyline) {
    const lwp = polyline;
    const flippedPoints = [];
    for (const [x, y, startWidth, endWidth, bulgeIn] of lwp.lwpoints) {
        const bulge = -bulgeIn;
        const v = flip2dVertex(new Vec2(x, y));
        flippedPoints.push([v.x, v.y, startWidth, endWidth, bulge]);
    }
    lwp.setPoints(flippedPoints, "xyseb");
    finalizePolyline(polyline.dxf);
}
function finalizePolyline(dxf) {
    flipThickness(dxf);
    flipElevation(dxf);
    dxf.discard("extrusion");
}
function flipPolyline2d(polyline) {
    if (!polyline.is2dPolyline) {
        return; // ignore silently
    }
    for (const vertex of polyline
        .vertices) {
        const dxf = vertex.dxf;
        flipExistingVertex(dxf, "location");
        if (dxf.hasattr("bulge")) {
            dxf.set("bulge", -dxf.get("bulge"));
        }
    }
    finalizePolyline(polyline.dxf);
}
function flipPolygon(polygon) {
    for (const p of polygon.paths) {
        flipBoundaryPath(p);
    }
    flipElevation(polygon.dxf);
    polygon.dxf.discard("extrusion");
}
function flipBoundaryPath(path) {
    if (path instanceof PolylinePath) {
        flipPolylinePath(path);
    }
    else if (path instanceof EdgePath) {
        flipEdgePath(path);
    }
    else {
        throw new TypeError(`unsupported path type: ${String(path)}`);
    }
}
function flipPolylinePath(polyline) {
    const flippedVertices = [];
    for (const [x, y, bulgeIn] of polyline.vertices) {
        const bulge = -bulgeIn;
        const v = flip2dVertex(new Vec2(x, y));
        flippedVertices.push([v.x, v.y, bulge]);
    }
    polyline.vertices = flippedVertices;
}
function flipEdgePath(edges) {
    // see exploration/upright_hatch.py
    for (const edge of edges) {
        flipEdge(edge);
    }
}
function flipEdge(edge) {
    if (edge instanceof LineEdge) {
        flipLineEdge(edge);
    }
    else if (edge instanceof ArcEdge) {
        flipArcEdge(edge);
    }
    else if (edge instanceof EllipseEdge) {
        flipEllipseEdge(edge);
    }
    else if (edge instanceof SplineEdge) {
        flipSplineEdge(edge);
    }
    else {
        throw new TypeError(`unsupported edge type: ${String(edge)}`);
    }
}
function flipLineEdge(edge) {
    edge.start = flip2dVertex(edge.start);
    edge.end = flip2dVertex(edge.end);
}
function flipArcEdge(edge) {
    edge.center = flip2dVertex(edge.center);
    // Start- and end angles are always stored in counter-clockwise orientation!
    const endAngle = edge.end_angle;
    edge.end_angle = _flipDegAngle(edge.start_angle);
    edge.start_angle = _flipDegAngle(endAngle);
    edge.ccw = !edge.ccw;
}
function flipEllipseEdge(edge) {
    edge.center = flip2dVertex(edge.center);
    edge.major_axis = flip2dVertex(edge.major_axis);
    // Ellipse params as angles in degrees - not radians!
    // Do not exchange start- and end angles!
    // see exploration/upright_hatch.py
    edge.start_angle = _flipDegAngle(edge.start_angle);
    edge.end_angle = _flipDegAngle(edge.end_angle);
    edge.ccw = !edge.ccw;
}
function flipSplineEdge(edge) {
    if (edge.start_tangent !== undefined) {
        edge.start_tangent = flip2dVertex(edge.start_tangent);
    }
    if (edge.end_tangent !== undefined) {
        edge.end_tangent = flip2dVertex(edge.end_tangent);
    }
    edge.control_points = edge.control_points.map((v) => flip2dVertex(v));
    edge.fit_points = edge.fit_points.map((v) => flip2dVertex(v));
}
