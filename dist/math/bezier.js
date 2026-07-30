// Copyright (c) 2010-2024 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/bezier.py — generic n-degree Bézier curve
// (De Casteljau / Bernstein basis). Behavior matched exactly per CONVENTIONS.md.
import { Vec3, NULLVEC } from "./vector.js";
import { isClose } from "../python.js";
/**
 * Yields `num` evenly spaced samples over the closed interval [start, stop].
 * Replicates `numpy.linspace(start, stop, num)` (endpoint included).
 */
function* linspace(start, stop, num) {
    if (num <= 0)
        return;
    if (num === 1) {
        yield start;
        return;
    }
    const step = (stop - start) / (num - 1);
    for (let i = 0; i < num - 1; i++) {
        yield start + step * i;
    }
    // last value is exactly `stop` (numpy guarantees the endpoint)
    yield stop;
}
/**
 * Generic Bézier curve of any degree.
 *
 * This is a generic implementation which works with any count of definition
 * points greater than 2, but it is a simple and slow implementation. For more
 * performance look at the specialized `Bezier4P` and `Bezier3P` classes.
 *
 * Objects are immutable.
 */
export class Bezier {
    _defpoints;
    /**
     * @param defpoints iterable of definition points as `Vec3` compatible objects.
     */
    constructor(defpoints) {
        this._defpoints = Vec3.tuple(defpoints);
    }
    /** Control points as tuple of `Vec3` objects. */
    get controlPoints() {
        return this._defpoints;
    }
    /**
     * Approximates curve by vertices as `Vec3` objects, vertices
     * count = segments + 1.
     */
    approximate(segments = 20) {
        return this.points(this.params(segments));
    }
    /**
     * Adaptive recursive flattening. The argument `segments` is the minimum
     * count of approximation segments, if the distance from the center of the
     * approximation segment to the curve is bigger than `distance` the segment
     * will be subdivided.
     *
     * @param distance maximum distance from the center of the curve (Cn) to the
     *   center of the linear (C1) curve between two approximation points to
     *   determine if a segment should be subdivided.
     * @param segments minimum segment count
     */
    *flattening(distance, segments = 4) {
        const self = this;
        function* subdiv(startPoint, endPoint, startT, endT) {
            const midT = (startT + endT) * 0.5;
            const midPoint = self.point(midT);
            const chkPoint = startPoint.lerp(endPoint);
            // center point is faster than projecting mid point onto vector
            // start -> end:
            if (chkPoint.distance(midPoint) < distance) {
                yield endPoint;
            }
            else {
                yield* subdiv(startPoint, midPoint, startT, midT);
                yield* subdiv(midPoint, endPoint, midT, endT);
            }
        }
        const dt = 1.0 / segments;
        let t0 = 0.0;
        let startPoint = this._defpoints[0];
        yield startPoint;
        while (t0 < 1.0) {
            let t1 = t0 + dt;
            let endPoint;
            if (isClose(t1, 1.0)) {
                endPoint = this._defpoints[this._defpoints.length - 1];
                t1 = 1.0;
            }
            else {
                endPoint = this.point(t1);
            }
            yield* subdiv(startPoint, endPoint, t0, t1);
            t0 = t1;
            startPoint = endPoint;
        }
    }
    /** Yield evenly spaced parameters from 0 to 1 for given segment count. */
    *params(segments) {
        yield* linspace(0.0, 1.0, segments + 1);
    }
    /**
     * Returns a point for parameter `t` in range [0, 1] as `Vec3` object.
     */
    point(t) {
        if (t < 0.0 || t > 1.0) {
            throw new Error("Parameter t not in range [0, 1]");
        }
        if (1.0 - t < 5e-6) {
            t = 1.0;
        }
        let point = NULLVEC;
        const pts = this._defpoints;
        const n = pts.length;
        for (let i = 0; i < n; i++) {
            point = point.add(pts[i].mul(bernsteinBasis(n - 1, i, t)));
        }
        return point;
    }
    /**
     * Yields multiple points for parameters in vector `t` as `Vec3` objects.
     * Parameters have to be in range [0, 1].
     */
    *points(t) {
        for (const u of t) {
            yield this.point(u);
        }
    }
    /**
     * Returns (point, 1st derivative, 2nd derivative) tuple for parameter `t`
     * in range [0, 1] as `Vec3` objects.
     */
    derivative(t) {
        if (t < 0.0 || t > 1.0) {
            throw new Error("Parameter t not in range [0, 1]");
        }
        if (1.0 - t < 5e-6) {
            t = 1.0;
        }
        const pts = this._defpoints;
        const n = pts.length;
        const n0 = n - 1;
        let point = NULLVEC;
        let d1 = NULLVEC;
        let d2 = NULLVEC;
        const t2 = t * t;
        const n0_1 = n0 - 1;
        if (t === 0.0) {
            d1 = pts[1].sub(pts[0]).mul(n0);
            d2 = pts[0].sub(pts[1].mul(2.0)).add(pts[2]).mul(n0 * n0_1);
        }
        for (let i = 0; i < n; i++) {
            const tmpBas = bernsteinBasis(n0, i, t);
            point = point.add(pts[i].mul(tmpBas));
            if (0.0 < t && t < 1.0) {
                const _1_t = 1.0 - t;
                const iN0T = i - n0 * t;
                d1 = d1.add(pts[i].mul((iN0T / (t * _1_t)) * tmpBas));
                d2 = d2.add(pts[i].mul(((iN0T * iN0T - n0 * t2 - i * (1.0 - 2.0 * t)) /
                    (t2 * _1_t * _1_t)) *
                    tmpBas));
            }
            if (t === 1.0) {
                d1 = pts[n0].sub(pts[n0_1]).mul(n0);
                d2 = pts[n0]
                    .sub(pts[n0_1].mul(2))
                    .add(pts[n0 - 2])
                    .mul(n0 * n0_1);
            }
        }
        return [point, d1, d2];
    }
    /**
     * Returns multiple (point, 1st derivative, 2nd derivative) tuples for
     * parameter vector `t` as `Vec3` objects. Parameters in range [0, 1].
     */
    *derivatives(t) {
        for (const u of t) {
            yield this.derivative(u);
        }
    }
    /** Returns a new Bézier curve with reversed control point order. */
    reverse() {
        return new Bezier([...this.controlPoints].reverse());
    }
    /**
     * General transformation interface, returns a new `Bezier` curve.
     *
     * @param m 4x4 transformation matrix (`Matrix44`)
     */
    transform(m) {
        const defpoints = [...m.transformVertices(this.controlPoints)];
        return new Bezier(defpoints);
    }
}
export function bernsteinBasis(n, i, t) {
    // handle the special cases to avoid domain problem with pow
    let ti;
    if (t === 0.0 && i === 0) {
        ti = 1.0;
    }
    else {
        ti = Math.pow(t, i);
    }
    let tni;
    if (n === i && t === 1.0) {
        tni = 1.0;
    }
    else {
        tni = Math.pow(1.0 - t, n - i);
    }
    const Ni = factorial(n) / (factorial(i) * factorial(n - i));
    return Ni * ti * tni;
}
const _factorialCache = new Map();
export function factorial(n) {
    const cached = _factorialCache.get(n);
    if (cached !== undefined)
        return cached;
    let result = 1;
    for (let k = 2; k <= n; k++) {
        result *= k;
    }
    _factorialCache.set(n, result);
    return result;
}
