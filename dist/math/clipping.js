// Copyright (c) 2021-2024, Manfred Moitzi
// License: MIT License
// Port of upstream/src/ezdxf/math/clipping.py
import { Vec2 } from "./vector.js";
import { intersectionLineLine2d, isPointInPolygon2d, hasClockwiseOrientation, TOLERANCE, } from "./construct.js";
import { pointToLineRelation } from "./construct2d.js";
import { BoundingBox2d } from "./bbox.js";
import { take2, pairwise } from "../tools/utils.js";
function clipPolylineImpl(polyline, lineClipper, absTol) {
    if (polyline.length < 2) {
        return [];
    }
    let result = [];
    const parts = [];
    let nextStart = polyline[0];
    for (const end of polyline.slice(1)) {
        const start = nextStart;
        nextStart = end;
        for (const clippedLine of lineClipper(start, end)) {
            if (clippedLine.length !== 2) {
                continue;
            }
            if (result.length) {
                const [clipStart, clipEnd] = clippedLine;
                if (result[result.length - 1].isclose(clipStart, 1e-9, absTol)) {
                    result.push(clipEnd);
                    continue;
                }
                parts.push(result);
            }
            result = [...clippedLine];
        }
    }
    if (result.length) {
        parts.push(result);
    }
    return parts;
}
/** The clipping path is an arbitrary convex 2D polygon. */
export class ConvexClippingPolygon2d {
    absTol;
    _clippingPolygon;
    constructor(vertices, ccwCheck = true, absTol = TOLERANCE) {
        this.absTol = absTol;
        const clip = [...vertices];
        if (clip.length > 1) {
            if (clip[0].isclose(clip[clip.length - 1], 1e-9, this.absTol)) {
                clip.pop();
            }
        }
        if (clip.length < 3) {
            throw new Error("more than 3 vertices as clipping polygon required");
        }
        if (ccwCheck && hasClockwiseOrientation(clip)) {
            clip.reverse();
        }
        this._clippingPolygon = clip;
    }
    clipPolyline(polyline) {
        return clipPolylineImpl(polyline, (s, e) => this.clipLine(s, e), this.absTol);
    }
    clipLine(start, end) {
        let clipStart = this._clippingPolygon[this._clippingPolygon.length - 1];
        let clipEnd = clipStart;
        let edgeStart = start;
        let edgeEnd = end;
        const isInside = (point) => 
        // is point left of line:
        (clipEnd.x - clipStart.x) * (point.y - clipStart.y) -
            (clipEnd.y - clipStart.y) * (point.x - clipStart.x) >=
            0.0;
        const edgeIntersection = (fallback) => {
            const ip = intersectionLineLine2d([edgeStart, edgeEnd], [clipStart, clipEnd], true, this.absTol);
            if (ip === null) {
                return fallback;
            }
            return ip;
        };
        // The clipping polygon is always treated as a closed polyline!
        for (clipEnd of this._clippingPolygon) {
            if (isInside(edgeStart)) {
                if (!isInside(edgeEnd)) {
                    edgeEnd = edgeIntersection(edgeEnd);
                }
            }
            else if (isInside(edgeEnd)) {
                if (!isInside(edgeStart)) {
                    edgeStart = edgeIntersection(edgeStart);
                }
            }
            else {
                return [];
            }
            clipStart = clipEnd;
        }
        return [[edgeStart, edgeEnd]];
    }
    clipPolygon(polygon) {
        let clipStart = this._clippingPolygon[this._clippingPolygon.length - 1];
        let clipEnd = clipStart;
        let edgeStart;
        let edgeEnd;
        const isInside = (point) => 
        // is point left of line:
        (clipEnd.x - clipStart.x) * (point.y - clipStart.y) -
            (clipEnd.y - clipStart.y) * (point.x - clipStart.x) >
            0.0;
        let clipped = [...polygon];
        const edgeIntersection = () => {
            const ip = intersectionLineLine2d([edgeStart, edgeEnd], [clipStart, clipEnd], true, this.absTol);
            if (ip !== null) {
                clipped.push(ip);
            }
        };
        // The clipping polygon is always treated as a closed polyline!
        for (clipEnd of this._clippingPolygon) {
            // next clipping edge to test: clipStart -> clipEnd
            if (!clipped.length) {
                // no subject vertices left to test
                break;
            }
            const vertices = clipped.slice();
            if (vertices.length > 1 &&
                vertices[0].isclose(vertices[vertices.length - 1], 1e-9, this.absTol)) {
                vertices.pop();
            }
            clipped = [];
            edgeStart = vertices[vertices.length - 1];
            for (edgeEnd of vertices) {
                // next polygon edge to test: edgeStart -> edgeEnd
                if (isInside(edgeEnd)) {
                    if (!isInside(edgeStart)) {
                        edgeIntersection();
                    }
                    clipped.push(edgeEnd);
                }
                else if (isInside(edgeStart)) {
                    edgeIntersection();
                }
                edgeStart = edgeEnd;
            }
            clipStart = clipEnd;
        }
        return [clipped];
    }
    isInside(point) {
        return isPointInPolygon2d(point, this._clippingPolygon) >= 0;
    }
}
/**
 * The clipping path is an axis-aligned rectangle, where all sides are parallel
 * to the x- and y-axis.
 */
export class ClippingRect2d {
    absTol;
    _bbox;
    _clippingPolygon;
    _lineClipper;
    constructor(bottomLeft, topRight, absTol = TOLERANCE) {
        this.absTol = absTol;
        this._bbox = new BoundingBox2d([bottomLeft, topRight]);
        const bl = this._bbox.extmin;
        const tr = this._bbox.extmax;
        this._clippingPolygon = new ConvexClippingPolygon2d([bl, new Vec2(tr.x, bl.y), tr, new Vec2(bl.x, tr.y)], false, this.absTol);
        this._lineClipper = new CohenSutherlandLineClipping2d(this._bbox.extmin, this._bbox.extmax);
    }
    clipPolygon(polygon) {
        return this._clippingPolygon.clipPolygon(polygon);
    }
    clipPolyline(polyline) {
        return clipPolylineImpl(polyline, (s, e) => this.clipLine(s, e), this.absTol);
    }
    clipLine(start, end) {
        const result = this._lineClipper.clipLine(start, end);
        if (result.length === 2) {
            return [[result[0], result[1]]];
        }
        return [];
    }
    isInside(point) {
        return this._bbox.inside(point);
    }
    /** Returns `true` if `other` bounding box intersects the clipping rectangle. */
    hasIntersection(other) {
        return this._bbox.hasIntersection(other);
    }
}
/** The clipping path is an arbitrary concave 2D polygon. */
export class ConcaveClippingPolygon2d {
    absTol;
    _clippingPolygon;
    _bbox;
    constructor(vertices, absTol = TOLERANCE) {
        this.absTol = absTol;
        const clip = [...vertices];
        if (clip.length > 1) {
            if (clip[0].isclose(clip[clip.length - 1], 1e-9, this.absTol)) {
                clip.pop();
            }
        }
        if (clip.length < 3) {
            throw new Error("more than 3 vertices as clipping polygon required");
        }
        // open polygon; clockwise or counter-clockwise oriented vertices
        this._clippingPolygon = clip;
        this._bbox = new BoundingBox2d(clip);
    }
    isInside(point) {
        if (!this._bbox.inside(point)) {
            return false;
        }
        return (isPointInPolygon2d(point, this._clippingPolygon, this.absTol) >= 0);
    }
    clipLine(start, end) {
        const absTol = this.absTol;
        const line = [start, end];
        if (!this._bbox.hasOverlap(new BoundingBox2d(line))) {
            return [];
        }
        const intersections = polygonLineIntersections2d(this._clippingPolygon, line);
        const startIsInside = isPointInPolygon2d(start, this._clippingPolygon) >= 0;
        if (intersections.length === 0) {
            if (startIsInside) {
                return [line];
            }
            return [];
        }
        const endIsInside = isPointInPolygon2d(end, this._clippingPolygon, absTol) >= 0;
        if (endIsInside &&
            !intersections[intersections.length - 1].isclose(end, 1e-9, absTol)) {
            // last inside-segment ends at end
            intersections.push(end);
        }
        if (startIsInside && !intersections[0].isclose(start, 1e-9, absTol)) {
            // first inside-segment begins at start
            intersections.unshift(start);
        }
        // REMOVE duplicate intersection points at the beginning and the end -
        // these are caused by clipping at the connection point of two edges.
        // KEEP duplicate intersection points in between - these are caused by the
        // coincident edges of inverted clipping polygons.  These intersections
        // points are required for the inside/outside rule to work properly!
        if (intersections.length > 1 &&
            intersections[0].isclose(intersections[1], 1e-9, absTol)) {
            intersections.shift();
        }
        if (intersections.length > 1 &&
            intersections[intersections.length - 1].isclose(intersections[intersections.length - 2], 1e-9, absTol)) {
            intersections.pop();
        }
        if (hasCollinearEdge(this._clippingPolygon, start, end)) {
            // slow detection: doesn't work with inside/outside rule!
            // test if mid-point of intersection-segment is inside the polygon.
            // intersection-segment collinear with a polygon edge is inside!
            const segments = [];
            for (const [a, b] of pairwise(intersections)) {
                if (a.isclose(b, 1e-9, absTol)) {
                    // ignore zero-length segments
                    continue;
                }
                if (isPointInPolygon2d(a.lerp(b), this._clippingPolygon, absTol) >= 0) {
                    segments.push([a, b]);
                }
            }
            return segments;
        }
        // inside/outside rule
        // intersection segments:
        // (0, 1) outside (2, 3) outside (4, 5) ...
        return [...take2(intersections)];
    }
    clipPolyline(polyline) {
        const absTol = this.absTol;
        const segments = [];
        for (const [start, end] of pairwise(polyline)) {
            for (const [a, b] of this.clipLine(start, end)) {
                if (segments.length) {
                    const lastSeg = segments[segments.length - 1];
                    if (lastSeg[lastSeg.length - 1].isclose(a, 1e-9, absTol)) {
                        lastSeg.push(b);
                        continue;
                    }
                }
                segments.push([a, b]);
            }
        }
        return segments;
    }
    clipPolygon(polygon) {
        const vertices = [...polygon];
        const absTol = this.absTol;
        if (vertices.length > 1) {
            if (vertices[0].isclose(vertices[vertices.length - 1], 1e-9, absTol)) {
                vertices.pop();
            }
        }
        if (vertices.length < 3) {
            return [];
        }
        const polygonBox = new BoundingBox2d(vertices);
        if (!this._bbox.hasIntersection(polygonBox)) {
            return []; // polygons do not overlap
        }
        const result = clipArbitraryPolygons(this._clippingPolygon, vertices);
        if (result.length === 0) {
            const isOutside = vertices.some((v) => isPointInPolygon2d(v, this._clippingPolygon, absTol) < 0);
            if (isOutside) {
                return [];
            }
            return [vertices];
        }
        return result;
    }
}
/**
 * Returns the parts of the clipped subject. Both polygons can be concave.
 *
 * @param clipper clipping window closed polygon
 * @param subject closed polygon to clip
 */
export function clipArbitraryPolygons(clipper, subject) {
    // Caching of ghClipper is not possible, because both GHPolygons get modified!
    const ghClipper = GHPolygon.fromVec2(clipper);
    const ghSubject = GHPolygon.fromVec2(subject);
    return ghClipper.intersection(ghSubject);
}
/** Returns `true` if `polygon` has any collinear edge to line `start->end`. */
export function hasCollinearEdge(polygon, start, end) {
    let a = polygon[polygon.length - 1];
    let relA = pointToLineRelation(a, start, end);
    for (const b of polygon) {
        const relB = pointToLineRelation(b, start, end);
        if (relA === 0 && relB === 0) {
            return true;
        }
        a = b;
        relA = relB;
    }
    return false;
}
/**
 * Returns all intersections of polygon with line. All intersection points are
 * ordered from start to end of line. Start and end points are not included if
 * not explicit intersection points.
 *
 * Note: Returns duplicate intersection points when the line intersects at the
 * connection point of two polygon edges!
 */
export function polygonLineIntersections2d(polygon, line, absTol = TOLERANCE) {
    const intersectionPoints = [];
    const [start, end] = line;
    const size = polygon.length;
    for (let index = 0; index < size; index++) {
        const a = polygon[pyIndex(index - 1, size)];
        const b = polygon[index];
        const ip = intersectionLineLine2d([a, b], line, false, absTol);
        if (ip === null) {
            continue;
        }
        // Note: do not remove duplicate vertices, because inverted clipping
        // polygons have coincident clipping edges inside the clipping polygon! #1101
        if (ip.isclose(a, 1e-9, absTol)) {
            const aPrev = polygon[pyIndex(index - 2, size)];
            const relPrev = pointToLineRelation(aPrev, start, end, absTol);
            const relNext = pointToLineRelation(b, start, end, absTol);
            if (relPrev === relNext) {
                continue;
            }
        }
        else if (ip.isclose(b, 1e-9, absTol)) {
            // edge case: line intersects "exact" in point b
            const bNext = polygon[(index + 1) % size];
            const relPrev = pointToLineRelation(a, start, end, absTol);
            const relNext = pointToLineRelation(bNext, start, end, absTol);
            if (relPrev === relNext) {
                continue;
            }
        }
        intersectionPoints.push(ip);
    }
    intersectionPoints.sort((p, q) => p.distance(start) - q.distance(start));
    return intersectionPoints;
}
/** Python-style negative modulo index into an array of the given size. */
function pyIndex(index, size) {
    return ((index % size) + size) % size;
}
/**
 * This class represents an inverted clipping path. Everything between the inner
 * polygon and the outer extents is considered as inside. The inner clipping
 * path is an arbitrary 2D polygon.
 *
 * Important: The `outerBounds` must be larger than the content to clip to work
 * correctly.
 */
export class InvertedClippingPolygon2d extends ConcaveClippingPolygon2d {
    constructor(innerPolygon, outerBounds, absTol = TOLERANCE) {
        // A minimal parent init so `super()` is called; overwritten below.
        super([new Vec2(0, 0), new Vec2(1, 0), new Vec2(0, 1)], absTol);
        const clip = [...innerPolygon];
        if (clip.length > 1) {
            if (!clip[0].isclose(clip[clip.length - 1], 1e-9, absTol)) {
                // close inner_polygon
                clip.push(clip[0]);
            }
        }
        if (clip.length < 4) {
            throw new Error("more than 3 vertices as clipping polygon required");
        }
        // requirements for inner_polygon:
        // arbitrary polygon (convex or concave)
        // closed polygon (first vertex == last vertex)
        // clockwise or counter-clockwise oriented vertices
        this._clippingPolygon = makeInvertedClippingPolygon(clip, outerBounds, absTol);
        this._bbox = outerBounds;
    }
}
/**
 * Creates a closed inverted clipping polygon by connecting the inner polygon
 * with the surrounding rectangle at their closest vertices.
 */
export function makeInvertedClippingPolygon(innerPolygon, outerBounds, absTol = TOLERANCE) {
    if (outerBounds.hasData !== true) {
        throw new Error("outer_bounds must have data");
    }
    innerPolygon = innerPolygon.slice();
    if (innerPolygon[0].isclose(innerPolygon[innerPolygon.length - 1], 1e-9, absTol)) {
        innerPolygon.pop();
    }
    if (innerPolygon.length <= 2) {
        throw new Error("inner polygon requires more than 2 vertices");
    }
    const outerRect = [...outerBounds.rectVertices()]; // counter-clockwise
    outerRect.reverse(); // clockwise
    const [ci, co] = findClosestVertices(innerPolygon, outerRect);
    const result = innerPolygon.slice(ci);
    result.push(...innerPolygon.slice(0, ci + 1));
    result.push(...outerRect.slice(co));
    result.push(...outerRect.slice(0, co + 1));
    result.push(result[0]);
    return result;
}
/** Returns the indices of the closest vertices of both lists. */
export function findClosestVertices(vertices0, vertices1) {
    let minDist = Infinity;
    let result = [0, 0];
    for (let i0 = 0; i0 < vertices0.length; i0++) {
        const v0 = vertices0[i0];
        for (let i1 = 0; i1 < vertices1.length; i1++) {
            const distance = v0.distance(vertices1[i1]);
            if (distance < minDist) {
                minDist = distance;
                result = [i0, i1];
            }
        }
    }
    return result;
}
// Based on the paper "Efficient Clipping of Arbitrary Polygons" by
// Günther Greiner and Kai Hormann,
// ACM Transactions on Graphics 1998;17(2):71-83
// Available at: http://www.inf.usi.ch/hormann/papers/Greiner.1998.ECO.pdf
class _Node {
    vtx;
    next;
    prev;
    neighbor;
    entry;
    alpha;
    intersect;
    checked;
    constructor(vtx, alpha = 0.0, intersect = false, entry = true, checked = false) {
        this.vtx = vtx;
        // Reference to the next vertex of the polygon
        this.next = null;
        // Reference to the previous vertex of the polygon
        this.prev = null;
        // Reference to the corresponding intersection vertex in the other polygon
        this.neighbor = null;
        // True if intersection is an entry point, False if exit
        this.entry = entry;
        // Intersection point's relative distance from previous vertex
        this.alpha = alpha;
        // True if vertex is an intersection
        this.intersect = intersect;
        // True if the vertex has been checked (last phase)
        this.checked = checked;
    }
    setChecked() {
        this.checked = true;
        if (this.neighbor && !this.neighbor.checked) {
            this.neighbor.setChecked();
        }
    }
}
export class IntersectionError extends Error {
}
class GHPolygon {
    first = null;
    maxX = 1e6;
    /** Add a polygon vertex node. */
    add(node) {
        this.maxX = Math.max(this.maxX, node.vtx.x);
        if (this.first === null) {
            this.first = node;
            this.first.next = node;
            this.first.prev = node;
        }
        else {
            // insert as last node
            const first = this.first;
            const last = first.prev;
            first.prev = node;
            node.next = first;
            node.prev = last;
            last.next = node;
        }
    }
    /** Build a new GHPolygon from an iterable of vertices. */
    static build(vertices) {
        return GHPolygon.fromVec2(Vec2.list(vertices));
    }
    /** Build a new GHPolygon from an iterable of vertices. */
    static fromVec2(vertices) {
        const polygon = new GHPolygon();
        for (const v of vertices) {
            polygon.add(new _Node(v));
        }
        return polygon;
    }
    /**
     * Insert and sort an intersection node.
     *
     * This function inserts an intersection node between two other start- and end
     * node of an edge. The start and end node cannot be an intersection node
     * (that is, they must be actual vertex nodes of the original polygon). If
     * there are multiple intersection nodes between the start- and end node, then
     * the new node is inserted based on its alpha value.
     */
    static insert(vertex, start, end) {
        let curr = start;
        while (curr !== end && curr.alpha < vertex.alpha) {
            curr = curr.next;
        }
        vertex.next = curr;
        const prev = curr.prev;
        vertex.prev = prev;
        prev.next = vertex;
        curr.prev = vertex;
    }
    *[Symbol.iterator]() {
        if (this.first === null) {
            throw new Error("assertion failed: first is null");
        }
        let s = this.first;
        for (;;) {
            yield s;
            s = s.next;
            if (s === this.first) {
                return;
            }
        }
    }
    get firstIntersect() {
        for (const v of this) {
            if (v.intersect && !v.checked) {
                return v;
            }
        }
        return null;
    }
    get points() {
        const points = [];
        for (const v of this) {
            points.push(v.vtx);
        }
        if (!points[0].isclose(points[points.length - 1])) {
            points.push(points[0]);
        }
        return points;
    }
    unprocessed() {
        for (const v of this) {
            if (v.intersect && !v.checked) {
                return true;
            }
        }
        return false;
    }
    union(clip) {
        return this.clip(clip, false, false);
    }
    intersection(clip) {
        return this.clip(clip, true, true);
    }
    difference(clip) {
        return this.clip(clip, false, true);
    }
    /**
     * Clip this polygon using another one as a clipper.
     *
     * This is where the algorithm is executed. It allows you to make a UNION,
     * INTERSECT or DIFFERENCE operation between two polygons.
     *
     * The entry records store the direction the algorithm should take when it
     * arrives at that entry point in an intersection. Depending on the operation
     * requested, the direction is set as follows for entry points (f=forward,
     * b=backward; exit points are always set to the opposite):
     *
     *       Entry
     *       A   B
     *       -----
     * A|B   b   b
     * A&B   f   f
     * A\B   b   f
     * B\A   f   b
     *
     * f = true, b = false when stored in the entry record
     */
    clip(clip, sEntry, cEntry) {
        // Phase 1: Find intersections
        for (const subjectVertex of this) {
            if (!subjectVertex.intersect) {
                for (const clipperVertex of clip) {
                    if (!clipperVertex.intersect) {
                        const [ip, us, uc] = lineIntersection(subjectVertex.vtx, nextVertexNode(subjectVertex.next).vtx, clipperVertex.vtx, nextVertexNode(clipperVertex.next).vtx);
                        if (ip === null) {
                            continue;
                        }
                        const subjectNode = new _Node(ip, us, true, false);
                        const clipperNode = new _Node(ip, uc, true, false);
                        subjectNode.neighbor = clipperNode;
                        clipperNode.neighbor = subjectNode;
                        GHPolygon.insert(subjectNode, subjectVertex, nextVertexNode(subjectVertex.next));
                        GHPolygon.insert(clipperNode, clipperVertex, nextVertexNode(clipperVertex.next));
                    }
                }
            }
        }
        // Phase 2: Identify entry/exit points
        sEntry = sEntry !== isInsidePolygon(this.first.vtx, clip);
        for (const subjectVertex of this) {
            if (subjectVertex.intersect) {
                subjectVertex.entry = sEntry;
                sEntry = !sEntry;
            }
        }
        cEntry = cEntry !== isInsidePolygon(clip.first.vtx, this);
        for (const clipperVertex of clip) {
            if (clipperVertex.intersect) {
                clipperVertex.entry = cEntry;
                cEntry = !cEntry;
            }
        }
        // Phase 3: Construct clipped polygons
        const clippedPolygons = [];
        while (this.unprocessed()) {
            let current = this.firstIntersect;
            const clipped = [current.vtx];
            for (;;) {
                current.setChecked();
                if (current.entry) {
                    for (;;) {
                        current = current.next;
                        clipped.push(current.vtx);
                        if (current.intersect) {
                            break;
                        }
                    }
                }
                else {
                    for (;;) {
                        current = current.prev;
                        clipped.push(current.vtx);
                        if (current.intersect) {
                            break;
                        }
                    }
                }
                current = current.neighbor;
                if (current.checked) {
                    break;
                }
            }
            clippedPolygons.push(clipped);
        }
        return clippedPolygons;
    }
}
/** Return the next non-intersecting vertex after the one specified. */
function nextVertexNode(v) {
    let c = v;
    while (c.intersect) {
        c = c.next;
    }
    return c;
}
/** Returns `true` if `vertex` is inside `polygon`. */
function isInsidePolygon(vertex, polygon) {
    // Possible issue: are points on the boundary inside or outside the polygon?
    //  this version: inside
    return isPointInPolygon2d(vertex, polygon.points, TOLERANCE) >= 0;
}
const _ERROR = [null, 0, 0];
/**
 * Returns the intersection point between two lines.
 *
 * This special implementation excludes the line end points as intersection
 * points!
 *
 * Algorithm based on: http://paulbourke.net/geometry/lineline2d/
 */
export function lineIntersection(s1, s2, c1, c2, tol = TOLERANCE) {
    const den = (c2.y - c1.y) * (s2.x - s1.x) - (c2.x - c1.x) * (s2.y - s1.y);
    if (Math.abs(den) < tol) {
        return _ERROR;
    }
    const us = ((c2.x - c1.x) * (s1.y - c1.y) - (c2.y - c1.y) * (s1.x - c1.x)) / den;
    const lwr = 0.0 + tol;
    const upr = 1.0 - tol;
    // Line end points are excluded as intersection points:
    // us =~ 0.0; us =~ 1.0
    if (!(lwr < us && us < upr)) {
        return _ERROR;
    }
    // uc =~ 0.0; uc =~ 1.0
    const uc = ((s2.x - s1.x) * (s1.y - c1.y) - (s2.y - s1.y) * (s1.x - c1.x)) / den;
    if (lwr < uc && uc < upr) {
        return [
            new Vec2(s1.x + us * (s2.x - s1.x), s1.y + us * (s2.y - s1.y)),
            us,
            uc,
        ];
    }
    return _ERROR;
}
export var BooleanOperation;
(function (BooleanOperation) {
    BooleanOperation["UNION"] = "union";
    BooleanOperation["DIFFERENCE"] = "difference";
    BooleanOperation["INTERSECTION"] = "intersection";
})(BooleanOperation || (BooleanOperation = {}));
/**
 * Returns the INTERSECTION of polygon `p1` & polygon `p2`. This algorithm works
 * only for polygons with real intersection points and line end points on face
 * edges are not considered as such intersection points!
 */
export function greinerHormannIntersection(p1, p2) {
    return greinerHormann(p1, p2, BooleanOperation.INTERSECTION);
}
/**
 * Returns the DIFFERENCE of polygon `p1` - polygon `p2`. This algorithm works
 * only for polygons with real intersection points and line end points on face
 * edges are not considered as such intersection points!
 */
export function greinerHormannDifference(p1, p2) {
    return greinerHormann(p1, p2, BooleanOperation.DIFFERENCE);
}
/**
 * Returns the UNION of polygon `p1` | polygon `p2`. This algorithm works only
 * for polygons with real intersection points and line end points on face edges
 * are not considered as such intersection points!
 */
export function greinerHormannUnion(p1, p2) {
    return greinerHormann(p1, p2, BooleanOperation.UNION);
}
/**
 * Implements a 2d clipping function to perform 3 boolean operations:
 *
 * - UNION: p1 | p2 ... p1 OR p2
 * - INTERSECTION: p1 & p2 ... p1 AND p2
 * - DIFFERENCE: p1 \ p2 ... p1 - p2
 *
 * Based on the paper "Efficient Clipping of Arbitrary Polygons" by Günther
 * Greiner and Kai Hormann. This algorithm works only for polygons with real
 * intersection points and line end points on face edges are not considered as
 * such intersection points!
 */
export function greinerHormann(p1, p2, op) {
    const polygon1 = GHPolygon.build(p1);
    const polygon2 = GHPolygon.build(p2);
    if (op === BooleanOperation.UNION) {
        return polygon1.union(polygon2);
    }
    else if (op === BooleanOperation.DIFFERENCE) {
        return polygon1.difference(polygon2);
    }
    else if (op === BooleanOperation.INTERSECTION) {
        return polygon1.intersection(polygon2);
    }
    throw new Error(`unknown or unsupported boolean operation: ${op}`);
}
const LEFT = 0x1;
const RIGHT = 0x2;
const BOTTOM = 0x4;
const TOP = 0x8;
/**
 * Cohen-Sutherland 2D line clipping algorithm, source:
 * https://en.wikipedia.org/wiki/Cohen%E2%80%93Sutherland_algorithm
 */
export class CohenSutherlandLineClipping2d {
    x_min;
    x_max;
    y_min;
    y_max;
    /**
     * @param wMin bottom-left corner of the clipping rectangle
     * @param wMax top-right corner of the clipping rectangle
     */
    constructor(wMin, wMax) {
        this.x_min = wMin.x;
        this.y_min = wMin.y;
        this.x_max = wMax.x;
        this.y_max = wMax.y;
    }
    encode(x, y) {
        let code = 0;
        if (x < this.x_min) {
            code |= LEFT;
        }
        else if (x > this.x_max) {
            code |= RIGHT;
        }
        if (y < this.y_min) {
            code |= BOTTOM;
        }
        else if (y > this.y_max) {
            code |= TOP;
        }
        return code;
    }
    /**
     * Returns the clipped line part as `[Vec2, Vec2]` or an empty array.
     *
     * @param p0 start-point of the line to clip
     * @param p1 end-point of the line to clip
     */
    clipLine(p0, p1) {
        let x0 = p0.x;
        let y0 = p0.y;
        let x1 = p1.x;
        let y1 = p1.y;
        let code0 = this.encode(x0, y0);
        let code1 = this.encode(x1, y1);
        let x = x0;
        let y = y0;
        for (;;) {
            if (!(code0 | code1)) {
                // ACCEPT: bitwise OR is 0: both points inside window; trivially accept
                return [new Vec2(x0, y0), new Vec2(x1, y1)];
            }
            if (code0 & code1) {
                // REJECT: bitwise AND is not 0: both points share an outside zone, so
                // both must be outside window; exit loop
                return [];
            }
            // failed both tests, so calculate the line segment to clip from an
            // outside point to an intersection with clip edge. At least one endpoint
            // is outside the clip rectangle; pick it
            const code = code1 > code0 ? code1 : code0;
            // Now find the intersection point;
            // No need to worry about divide-by-zero because, in each case, the code
            // bit being tested guarantees the denominator is non-zero
            if (code & TOP) {
                // point is above the clip window
                x = x0 + ((x1 - x0) * (this.y_max - y0)) / (y1 - y0);
                y = this.y_max;
            }
            else if (code & BOTTOM) {
                // point is below the clip window
                x = x0 + ((x1 - x0) * (this.y_min - y0)) / (y1 - y0);
                y = this.y_min;
            }
            else if (code & RIGHT) {
                // point is to the right of clip window
                y = y0 + ((y1 - y0) * (this.x_max - x0)) / (x1 - x0);
                x = this.x_max;
            }
            else if (code & LEFT) {
                // point is to the left of clip window
                y = y0 + ((y1 - y0) * (this.x_min - x0)) / (x1 - x0);
                x = this.x_min;
            }
            if (code === code0) {
                x0 = x;
                y0 = y;
                code0 = this.encode(x0, y0);
            }
            else {
                x1 = x;
                y1 = y;
                code1 = this.encode(x1, y1);
            }
        }
    }
}
