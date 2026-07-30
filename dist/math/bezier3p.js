// Copyright (c) 2021-2024 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/_bezier3p.py (quadratic Bézier curve Bezier3P).
// Behavior matched exactly per CONVENTIONS.md.
import { Vec3 } from "./vector.js";
import { isClose } from "../python.js";
function checkIfInValidRange(t) {
    if (!(0.0 <= t && t <= 1.0)) {
        throw new Error("t not in range [0 to 1]");
    }
}
/**
 * Implements an optimized quadratic Bézier curve for exact 3 control points.
 *
 * The class supports points of type `Vec2` and `Vec3` as input, the class
 * instances are immutable.
 *
 * @typeParam T control point type (`Vec2` or `Vec3`).
 */
export class Bezier3P {
    _controlPoints;
    _offset;
    /**
     * @param defpoints sequence of definition points as `Vec2` or `Vec3`
     *   compatible objects.
     */
    constructor(defpoints) {
        if (defpoints.length !== 3) {
            throw new Error("Three control points required.");
        }
        const first = defpoints[0];
        const typeName = first.constructor.name;
        if (typeName !== "Vec2" && typeName !== "Vec3") {
            throw new TypeError(`invalid point type: ${typeName}`);
        }
        // The start point is the curve offset
        const offset = first;
        this._offset = offset;
        // moving the curve to the origin reduces floating point errors:
        this._controlPoints = defpoints.map((p) => p.sub(offset));
    }
    /** Control points as tuple of `Vec3` or `Vec2` objects. */
    get controlPoints() {
        // ezdxf optimization: p0 is always (0, 0, 0)
        const [, p1, p2] = this._controlPoints;
        const offset = this._offset;
        return [
            offset,
            p1.add(offset),
            p2.add(offset),
        ];
    }
    /**
     * Returns direction vector of tangent for location `t` at the Bézier-curve.
     *
     * @param t curve position in the range `[0, 1]`.
     */
    tangent(t) {
        checkIfInValidRange(t);
        return this._getCurveTangent(t);
    }
    /**
     * Returns point for location `t` at the Bézier-curve.
     *
     * @param t curve position in the range `[0, 1]`.
     */
    point(t) {
        checkIfInValidRange(t);
        return this._getCurvePoint(t);
    }
    /**
     * Approximate the Bézier curve by vertices, yields `segments` + 1 vertices.
     *
     * @param segments count of segments for approximation.
     */
    *approximate(segments) {
        if (segments < 1) {
            throw new Error(String(segments));
        }
        const deltaT = 1.0 / segments;
        const cp = this.controlPoints;
        yield cp[0];
        for (let segment = 1; segment < segments; segment++) {
            yield this._getCurvePoint(deltaT * segment);
        }
        yield cp[2];
    }
    /**
     * Returns estimated length of Bézier-curve as approximation by line
     * `segments`.
     */
    approximatedLength(segments = 128) {
        let length = 0.0;
        let prevPoint = null;
        for (const point of this.approximate(segments)) {
            if (prevPoint !== null) {
                length += prevPoint.distance(point);
            }
            prevPoint = point;
        }
        return length;
    }
    /**
     * Adaptive recursive flattening. The argument `segments` is the minimum count
     * of approximation segments, if the distance from the center of the
     * approximation segment to the curve is bigger than `distance` the segment
     * will be subdivided.
     *
     * @param distance maximum distance from the center of the quadratic (C2)
     *   curve to the center of the linear (C1) curve between two approximation
     *   points to determine if a segment should be subdivided.
     * @param segments minimum segment count.
     */
    *flattening(distance, segments = 4) {
        const stack = [];
        const dt = 1.0 / segments;
        let t0 = 0.0;
        let t1;
        const cp = this.controlPoints;
        let startPoint = cp[0];
        let endPoint;
        yield startPoint;
        while (t0 < 1.0) {
            t1 = t0 + dt;
            if (isClose(t1, 1.0)) {
                endPoint = cp[2];
                t1 = 1.0;
            }
            else {
                endPoint = this._getCurvePoint(t1);
            }
            for (;;) {
                const midT = (t0 + t1) * 0.5;
                const midPoint = this._getCurvePoint(midT);
                const chkPoint = startPoint.lerp(endPoint);
                const d = chkPoint.distance(midPoint);
                if (d < distance) {
                    yield endPoint;
                    t0 = t1;
                    startPoint = endPoint;
                    const popped = stack.pop();
                    if (popped !== undefined) {
                        [t1, endPoint] = popped;
                    }
                    else {
                        break;
                    }
                }
                else {
                    stack.push([t1, endPoint]);
                    t1 = midT;
                    endPoint = midPoint;
                }
            }
        }
    }
    _getCurvePoint(t) {
        // 1st control point (p0) is always (0, 0, 0)
        // => p0 * a is always (0, 0, 0)
        const [, p1, p2] = this._controlPoints;
        const oneMinusT = 1.0 - t;
        // a = (1 - t) ** 2
        const b = 2.0 * t * oneMinusT;
        const c = t * t;
        // add offset at last - it is maybe very large
        return p1.mul(b).add(p2.mul(c)).add(this._offset);
    }
    _getCurveTangent(t) {
        // tangent vector is independent from offset location!
        // 1st control point (p0) is always (0, 0, 0)
        // => p0 * a is always (0, 0, 0)
        const [, p1, p2] = this._controlPoints;
        // a = -2 * (1 - t)
        const b = 2.0 - 4.0 * t;
        const c = 2.0 * t;
        return p1.mul(b).add(p2.mul(c));
    }
    /** Returns a new Bézier-curve with reversed control point order. */
    reverse() {
        return new Bezier3P([...this.controlPoints].reverse());
    }
    /**
     * General transformation interface, returns a new `Bezier3P` curve and it is
     * always a 3D curve.
     *
     * @param m 4x4 transformation `Matrix44`.
     */
    transform(m) {
        const defpoints = Vec3.generate(this.controlPoints);
        return new Bezier3P([...m.transformVertices(defpoints)]);
    }
}
