// Copyright (c) 2010-2024, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/line.py — ConstructionRay, ConstructionLine,
// ParallelRaysError. Behavior matched exactly per CONVENTIONS.md.
import { Vec2 } from "./vector.js";
import { intersectionLineLine2d } from "./construct.js";
import { isPointLeftOfLine, TOLERANCE } from "./construct2d.js";
import { BoundingBox2d } from "./bbox.js";
import { isClose } from "../python.js";
/** Raised when an intersection of parallel rays is requested. */
export class ParallelRaysError extends Error {
    constructor(message) {
        super(message);
        this.name = "ParallelRaysError";
    }
}
const HALF_PI = Math.PI / 2.0;
const ABS_TOL = 1e-12;
/**
 * Construction tool for infinite 2D rays.
 */
export class ConstructionRay {
    _location;
    _angle;
    _slope;
    _yof0;
    _direction;
    _isVertical;
    _isHorizontal;
    /**
     * @param p1 definition point 1
     * @param p2 ray direction as 2nd point or `null`
     * @param angle ray direction as angle in radians or `null`
     */
    constructor(p1, p2, angle) {
        this._location = new Vec2(p1);
        if (p2 !== undefined && p2 !== null) {
            const p2_ = new Vec2(p2);
            if (this._location.x < p2_.x) {
                this._direction = p2_.sub(this._location).normalize();
            }
            else {
                this._direction = this._location.sub(p2_).normalize();
            }
            this._angle = this._direction.angle;
        }
        else if (angle !== undefined && angle !== null) {
            this._angle = angle;
            this._direction = Vec2.fromAngle(angle);
        }
        else {
            throw new Error("p2 or angle required.");
        }
        if (Math.abs(this._direction.x) <= ABS_TOL) {
            this._slope = null;
            this._yof0 = null;
        }
        else {
            this._slope = this._direction.y / this._direction.x;
            this._yof0 = this._location.y - this._slope * this._location.x;
        }
        this._isVertical = this._slope === null;
        this._isHorizontal = Math.abs(this._direction.y) <= ABS_TOL;
    }
    /** Location vector as `Vec2`. */
    get location() {
        return this._location;
    }
    /** Direction vector as `Vec2`. */
    get direction() {
        return this._direction;
    }
    /** Slope of ray or `null` if vertical. */
    get slope() {
        return this._slope;
    }
    /** Angle between x-axis and ray in radians. */
    get angle() {
        if (this._angle === null) {
            return this._direction.angle;
        }
        return this._angle;
    }
    /** Angle between x-axis and ray in degrees. */
    get angleDeg() {
        return (this.angle * 180) / Math.PI;
    }
    /** `true` if ray is vertical (parallel to y-axis). */
    get isVertical() {
        return this._isVertical;
    }
    /** `true` if ray is horizontal (parallel to x-axis). */
    get isHorizontal() {
        return this._isHorizontal;
    }
    toString() {
        return `ConstructionRay(p1=(${this._location.x.toFixed(3)}, ${this._location.y.toFixed(3)}), angle=${this.angle.toFixed(5)})`;
    }
    /** Returns `true` if rays are parallel. */
    isParallel(other) {
        if (this._isVertical) {
            return other._isVertical;
        }
        if (other._isVertical) {
            return false;
        }
        if (this._isHorizontal) {
            return other._isHorizontal;
        }
        // guards above guarantee that no slope is null
        return isClose(this._slope, other._slope, 1e-9, ABS_TOL);
    }
    /**
     * Returns the intersection point of `self` and `other`.
     *
     * @throws ParallelRaysError if rays are parallel
     */
    intersect(other) {
        const ray1 = this;
        const ray2 = other;
        if (ray1.isParallel(ray2)) {
            throw new ParallelRaysError("Rays are parallel");
        }
        let x;
        let y;
        if (ray1._isVertical) {
            x = ray1._location.x;
            if (ray2.isHorizontal) {
                y = ray2._location.y;
            }
            else {
                y = ray2.yof(x);
            }
        }
        else if (ray2._isVertical) {
            x = ray2._location.x;
            if (ray1.isHorizontal) {
                y = ray1._location.y;
            }
            else {
                y = ray1.yof(x);
            }
        }
        else if (ray1._isHorizontal) {
            y = ray1._location.y;
            x = ray2.xof(y);
        }
        else if (ray2._isHorizontal) {
            y = ray2._location.y;
            x = ray1.xof(y);
        }
        else {
            // calc intersection with the 'straight-line-equation'
            // based on y(x) = y0 + x*slope
            x = (ray1._yof0 - ray2._yof0) / (ray2._slope - ray1._slope);
            y = ray1.yof(x);
        }
        return new Vec2(x, y);
    }
    /** Returns orthogonal ray at `location`. */
    orthogonal(location) {
        return new ConstructionRay(location, null, this.angle + HALF_PI);
    }
    /**
     * Returns y-value of ray for `x` location.
     *
     * @throws Error for vertical rays
     */
    yof(x) {
        if (this._isVertical) {
            throw new Error("ArithmeticError");
        }
        return this._yof0 + Number(x) * this._slope;
    }
    /**
     * Returns x-value of ray for `y` location.
     *
     * @throws Error for horizontal rays
     */
    xof(y) {
        if (this._isVertical) {
            // slope == null
            return this._location.x;
        }
        else if (!this._isHorizontal) {
            // slope != null & slope != 0
            return (Number(y) - this._yof0) / this._slope;
        }
        else {
            throw new Error("ArithmeticError");
        }
    }
    /** Bisectrix between `self` and `other`. */
    bisectrix(other) {
        const intersection = this.intersect(other);
        const alpha = (this.angle + other.angle) / 2.0;
        return new ConstructionRay(intersection, null, alpha);
    }
}
/**
 * Construction tool for 2D lines.
 *
 * Similar to `ConstructionRay`, but has a start- and endpoint. The direction of
 * the line goes from start- to endpoint, "left of line" is always in relation
 * to this line direction.
 */
export class ConstructionLine {
    start;
    end;
    constructor(start, end) {
        this.start = new Vec2(start);
        this.end = new Vec2(end);
    }
    toString() {
        return `ConstructionLine(${this.start.toString()}, ${this.end.toString()})`;
    }
    /** Bounding box of line as `BoundingBox2d` object. */
    get boundingBox() {
        return new BoundingBox2d([this.start, this.end]);
    }
    /** Move line about `dx` in x-axis and about `dy` in y-axis. */
    translate(dx, dy) {
        const v = new Vec2(dx, dy);
        this.start = this.start.add(v);
        this.end = this.end.add(v);
    }
    get sortedPoints() {
        // upstream: `self.start > self.end` — Vec2 only defines __lt__, so the
        // reflected comparison end < start is used.
        return this.end.lt(this.start)
            ? [this.end, this.start]
            : [this.start, this.end];
    }
    /** Collinear `ConstructionRay`. */
    get ray() {
        return new ConstructionRay(this.start, this.end);
    }
    isEqual(other) {
        const [a1, a2] = this.sortedPoints;
        const [b1, b2] = other.sortedPoints;
        return a1.isEqual(b1) && a2.isEqual(b2);
    }
    lt(other) {
        const [a1, a2] = this.sortedPoints;
        const [b1, b2] = other.sortedPoints;
        if (a1.isEqual(b1)) {
            return a2.lt(b2);
        }
        return a1.lt(b1);
    }
    /** Returns length of line. */
    length() {
        return this.end.sub(this.start).magnitude;
    }
    /** Returns mid point of line. */
    midpoint() {
        return this.start.lerp(this.end);
    }
    /** `true` if line is vertical. */
    get isVertical() {
        return isClose(this.start.x, this.end.x);
    }
    /** `true` if line is horizontal. */
    get isHorizontal() {
        return isClose(this.start.y, this.end.y);
    }
    /** Returns `true` if `point` is inside of line bounding box. */
    insideBoundingBox(point) {
        return this.boundingBox.inside(point);
    }
    /**
     * Returns the intersection point of two lines or `null` if they have no
     * intersection point.
     */
    intersect(other, absTol = TOLERANCE) {
        return intersectionLineLine2d([this.start, this.end], [other.start, other.end], false, absTol);
    }
    /** Returns `true` if has intersection with `other` line. */
    hasIntersection(other, absTol = TOLERANCE) {
        return this.intersect(other, absTol) !== null;
    }
    /**
     * Returns `true` if `point` is left of construction line in relation to the
     * line direction from start to end. If `colinear` is `true`, a colinear point
     * is also left of the line.
     */
    isPointLeftOfLine(point, colinear = false) {
        return isPointLeftOfLine(new Vec2(point), this.start, this.end, colinear);
    }
}
