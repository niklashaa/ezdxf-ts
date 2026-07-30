// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/offset2d.py — offset_vertices_2d.
// Behavior matched exactly per CONVENTIONS.md.
import { Vec2 } from "./vector.js";
import { ConstructionRay, ParallelRaysError } from "./line.js";
/**
 * Yields vertices of the offset line to the shape defined by `vertices`.
 *
 * The source shape consists of straight segments and is located in the
 * xy-plane, the z-axis of input vertices is ignored. Takes closed shapes into
 * account if argument `closed` is `true`, which yields the intersection of the
 * first and last offset segment as first vertex for a closed shape. For closed
 * shapes the first and last vertex can be equal, else an implicit closing
 * segment from last to first vertex is added. A shape with equal first and last
 * vertex is not handled automatically as closed shape.
 *
 * Warning: Adjacent collinear segments in opposite directions, same as a turn
 * by 180 degree (U-turn), leads to unexpected results.
 *
 * @param vertices source shape defined by vertices
 * @param offset line offset perpendicular to direction of shape segments
 *   defined by vertices order, offset > 0 is 'left' of line segment, offset < 0
 *   is 'right' of line segment
 * @param closed `true` to handle as closed shape
 */
export function* offsetVertices2d(vertices, offset, closed = false) {
    const _vertices = Vec2.list(vertices);
    if (_vertices.length < 2) {
        throw new Error("2 or more vertices required.");
    }
    if (closed && !_vertices[0].isclose(_vertices[_vertices.length - 1])) {
        // append first vertex as last vertex to close shape
        _vertices.push(_vertices[0]);
    }
    // create offset segments
    const offsetSegments = [];
    for (let i = 0; i < _vertices.length - 1; i++) {
        const start = _vertices[i];
        const end = _vertices[i + 1];
        const offsetVec = end.sub(start).orthogonal().normalize(offset);
        offsetSegments.push([start.add(offsetVec), end.add(offsetVec)]);
    }
    if (closed) {
        // insert last segment also as first segment
        offsetSegments.unshift(offsetSegments[offsetSegments.length - 1]);
    }
    // first offset vertex = start point of first segment for open shapes
    if (!closed) {
        yield offsetSegments[0][0];
    }
    // yield intersection points of offset_segments
    if (offsetSegments.length > 1) {
        for (let i = 0; i < offsetSegments.length - 1; i++) {
            const [start1, end1] = offsetSegments[i];
            const [start2, end2] = offsetSegments[i + 1];
            try {
                // the usual case
                yield new ConstructionRay(start1, end1).intersect(new ConstructionRay(start2, end2));
            }
            catch (e) {
                if (!(e instanceof ParallelRaysError)) {
                    throw e;
                }
                // collinear segments
                yield end1;
                if (!end1.isclose(start2)) {
                    // it's an U-turn (180 deg) — creates an additional vertex!
                    yield start2;
                }
            }
        }
    }
    // last offset vertex = end point of last segment for open shapes
    if (!closed) {
        yield offsetSegments[offsetSegments.length - 1][1];
    }
}
