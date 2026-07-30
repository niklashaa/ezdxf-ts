// Copyright (c) 2010-2024 Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/circle.py — ConstructionCircle.
// Behavior matched exactly per CONVENTIONS.md.
import { Vec2 } from "./vector.js";
import { ConstructionRay } from "./line.js";
import { BoundingBox2d } from "./bbox.js";
import { isClose } from "../python.js";
const HALF_PI = Math.PI / 2.0;
const TAU = 2.0 * Math.PI; // math.tau
/**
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
    yield stop;
}
// PORT: upstream `flattening()` lazily imports `arc_segment_count` from
// ezdxf.math.arc (not ported yet — arc.py is a later wave). The two small pure
// helpers it needs are inlined here; when arc.ts lands, replace these with an
// import from "./arc.js".
function arcChordLength(radius, sagitta) {
    const inner = 2.0 * radius * sagitta - sagitta * sagitta;
    if (inner < 0.0) {
        // math.sqrt raises ValueError for negative arguments -> upstream returns 0.0
        return 0.0;
    }
    return 2.0 * Math.sqrt(inner);
}
function arcSegmentCount(radius, angle, sagitta) {
    const chordLength = arcChordLength(radius, sagitta);
    const arg = chordLength / 2.0 / radius;
    // math.asin raises ValueError for |arg| > 1; a zero chord makes alpha == 0
    // which then triggers a ZeroDivisionError in Python -> both -> return 1.
    if (arg < -1.0 || arg > 1.0 || arg === 0.0) {
        return 1;
    }
    const alpha = Math.asin(arg) * 2.0;
    return Math.ceil(angle / alpha);
}
/**
 * Construction tool for 2D circles.
 */
export class ConstructionCircle {
    center;
    radius;
    /**
     * @param center center point as `Vec2` compatible object
     * @param radius circle radius > 0
     */
    constructor(center, radius = 1.0) {
        this.center = new Vec2(center);
        this.radius = Number(radius);
        if (this.radius <= 0.0) {
            throw new Error("Radius has to be > 0.");
        }
    }
    toString() {
        return `ConstructionCircle(${this.center.toString()}, ${this.radius})`;
    }
    /**
     * Creates a circle from three points, all points have to be compatible to
     * `Vec2`.
     */
    static from3p(p1, p2, p3) {
        const _p1 = new Vec2(p1);
        const _p2 = new Vec2(p2);
        const _p3 = new Vec2(p3);
        const ray1 = new ConstructionRay(_p1, _p2);
        const ray2 = new ConstructionRay(_p1, _p3);
        const centerRay1 = ray1.orthogonal(_p1.lerp(_p2));
        const centerRay2 = ray2.orthogonal(_p1.lerp(_p3));
        const center = centerRay1.intersect(centerRay2);
        return new ConstructionCircle(center, center.distance(_p1));
    }
    /** 2D bounding box of circle as `BoundingBox2d` object. */
    get boundingBox() {
        const rvec = new Vec2(this.radius, this.radius);
        return new BoundingBox2d([this.center.sub(rvec), this.center.add(rvec)]);
    }
    /** Move circle about `dx` in x-axis and about `dy` in y-axis. */
    translate(dx, dy) {
        this.center = this.center.add(new Vec2(dx, dy));
    }
    /**
     * Returns point on circle at `angle` as `Vec2` object.
     *
     * @param angle angle in radians, counter-clockwise around the z-axis,
     *   x-axis = 0 deg.
     */
    pointAt(angle) {
        return this.center.add(Vec2.fromAngle(angle, this.radius));
    }
    /**
     * Yields vertices of the circle for iterable `angles`.
     *
     * @param angles iterable of angles as radians, counter-clockwise around the
     *   z-axis, x-axis = 0 deg.
     */
    *vertices(angles) {
        const center = this.center;
        const radius = this.radius;
        for (const angle of angles) {
            yield center.add(Vec2.fromAngle(angle, radius));
        }
    }
    /**
     * Approximate the circle by vertices, argument `sagitta` is the max. distance
     * from the center of an arc segment to the center of its chord. Returns a
     * closed polygon where the start vertex is coincident with the end vertex.
     */
    *flattening(sagitta) {
        const count = arcSegmentCount(this.radius, TAU, sagitta);
        yield* this.vertices(linspace(0.0, TAU, count + 1));
    }
    /** Returns `true` if `point` is inside circle. */
    inside(point) {
        return this.radius >= this.center.distance(new Vec2(point));
    }
    /**
     * Returns tangent to circle at `angle` as `ConstructionRay` object.
     *
     * @param angle angle in radians
     */
    tangent(angle) {
        const pointOnCircle = this.pointAt(angle);
        const ray = new ConstructionRay(this.center, pointOnCircle);
        return ray.orthogonal(pointOnCircle);
    }
    /**
     * Returns intersection points of circle and `ray` as a sequence of `Vec2`
     * objects (0, 1 or 2 points).
     *
     * @param abs_tol absolute tolerance for tests (e.g. test for tangents)
     */
    intersectRay(ray, absTol = 1e-10) {
        const orthoRay = ray.orthogonal(this.center);
        const intersectionPoint = ray.intersect(orthoRay);
        const dist = this.center.distance(intersectionPoint);
        const result = [];
        // Intersect in two points:
        if (dist < this.radius) {
            let angle;
            let alpha;
            // Ray goes through center point:
            if (isClose(dist, 0.0, 1e-9, absTol)) {
                angle = orthoRay.angle;
                alpha = HALF_PI;
            }
            else {
                // The exact direction of angle (all 4 quadrants Q1-Q4) is important:
                // ortho_ray.angle is only correct at the center point
                angle = intersectionPoint.sub(this.center).angle;
                alpha = Math.acos(intersectionPoint.distance(this.center) / this.radius);
            }
            result.push(this.pointAt(angle + alpha));
            result.push(this.pointAt(angle - alpha));
        }
        else if (isClose(dist, this.radius, 1e-9, absTol)) {
            // Ray is a tangent of the circle:
            result.push(intersectionPoint);
        }
        // else: No intersection
        return result;
    }
    /**
     * Returns intersection points of circle and `line` as a sequence of `Vec2`
     * objects (0, 1 or 2 points).
     *
     * @param abs_tol absolute tolerance for tests (e.g. test for tangents)
     */
    intersectLine(line, absTol = 1e-10) {
        return this.intersectRay(line.ray, absTol).filter((point) => isPointInLineRange(line.start, line.end, point));
    }
    /**
     * Returns intersection points of two circles as a sequence of `Vec2` objects
     * (0, 1 or 2 points).
     *
     * @param abs_tol absolute tolerance for tests
     */
    intersectCircle(other, absTol = 1e-10) {
        const r1 = this.radius;
        const r2 = other.radius;
        const d = this.center.distance(other.center);
        if (d < absTol) {
            // concentric circles do not intersect by definition
            return [];
        }
        const dMax = r1 + r2;
        const dMin = Math.abs(r1 - r2);
        if (dMin <= d && d <= dMax) {
            const angle = other.center.sub(this.center).angle;
            // Circles touch at one point:
            if (isClose(d, dMax, 1e-9, absTol)) {
                return [this.pointAt(angle)];
            }
            if (isClose(d, dMin, 1e-9, absTol)) {
                if (r1 >= r2) {
                    return [this.pointAt(angle)];
                }
                return [this.pointAt(angle + Math.PI)];
            }
            // Circles intersect in two points:
            // Law of Cosines:
            const alpha = Math.acos((r2 * r2 - r1 * r1 - d * d) / (-2.0 * r1 * d));
            return [...this.vertices([angle + alpha, angle - alpha])];
        }
        return [];
    }
}
function isPointInLineRange(start, end, point) {
    const length = end.sub(start).magnitude;
    if (point.sub(start).magnitude > length) {
        return false;
    }
    return point.sub(end).magnitude <= length;
}
