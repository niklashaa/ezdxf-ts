import { Vec2 } from "./vector.js";
import type { UVec } from "./vector.js";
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
export declare function offsetVertices2d(vertices: Iterable<UVec>, offset: number, closed?: boolean): IterableIterator<Vec2>;
