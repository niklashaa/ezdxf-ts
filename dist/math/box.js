// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/box.py — ConstructionBox.
// Behavior matched exactly per CONVENTIONS.md.
import { Vec2 } from "./vector.js";
import { BoundingBox2d } from "./bbox.js";
import { ConstructionLine } from "./line.js";
import { pointToLineRelation } from "./construct2d.js";
const ABS_TOL = 1e-12;
/**
 * Construction tool for 2D rectangles.
 */
export class ConstructionBox {
    _center;
    _width;
    _height;
    _angle; // in degrees
    // corners: lower left, lower right, upper right, upper left:
    _corners = [];
    _tainted = true;
    /**
     * @param center center of rectangle
     * @param width width of rectangle
     * @param height height of rectangle
     * @param angle angle of rectangle in degrees
     */
    constructor(center = [0, 0], width = 1, height = 1, angle = 0) {
        this._center = new Vec2(center);
        this._width = Math.abs(width);
        this._height = Math.abs(height);
        this._angle = angle;
    }
    /**
     * Creates a box from two opposite corners, box sides are parallel to x- and
     * y-axis.
     */
    static fromPoints(p1, p2) {
        const _p1 = new Vec2(p1);
        const _p2 = new Vec2(p2);
        const width = Math.abs(_p2.x - _p1.x);
        const height = Math.abs(_p2.y - _p1.y);
        const center = _p1.lerp(_p2);
        return new ConstructionBox(center, width, height);
    }
    update() {
        if (!this._tainted) {
            return;
        }
        const center = this.center;
        const w2 = Vec2.fromDegAngle(this._angle, this._width / 2.0);
        const h2 = Vec2.fromDegAngle(this._angle + 90, this._height / 2.0);
        this._corners = [
            center.sub(w2).sub(h2), // lower left
            center.add(w2).sub(h2), // lower right
            center.add(w2).add(h2), // upper right
            center.sub(w2).add(h2), // upper left
        ];
        this._tainted = false;
    }
    /** `BoundingBox2d` of the box. */
    get boundingBox() {
        return new BoundingBox2d(this.corners);
    }
    /** Box center. */
    get center() {
        return this._center;
    }
    set center(c) {
        this._center = new Vec2(c);
        this._tainted = true;
    }
    /** Box width. */
    get width() {
        return this._width;
    }
    set width(w) {
        this._width = Math.abs(w);
        this._tainted = true;
    }
    /** Box height. */
    get height() {
        return this._height;
    }
    set height(h) {
        this._height = Math.abs(h);
        this._tainted = true;
    }
    /** Incircle radius. */
    get incircleRadius() {
        return Math.min(this._width, this._height) * 0.5;
    }
    /** Circum circle radius. */
    get circumcircleRadius() {
        return Math.hypot(this._width, this._height) * 0.5;
    }
    /** Rotation angle in degrees. */
    get angle() {
        return this._angle;
    }
    set angle(a) {
        this._angle = a;
        this._tainted = true;
    }
    /** Box corners as sequence of `Vec2` objects. */
    get corners() {
        this.update();
        return this._corners;
    }
    /** Iterable of box corners as `Vec2` objects. */
    *[Symbol.iterator]() {
        yield* this.corners;
    }
    /** Get corner by index `corner` (supports negative indices like Python). */
    at(corner) {
        const c = this.corners;
        const idx = corner < 0 ? c.length + corner : corner;
        const v = c[idx];
        if (v === undefined) {
            throw new RangeError("box index out of range");
        }
        return v;
    }
    toString() {
        return `ConstructionBox(${this.center.toString()}, ${this.width}, ${this.height}, ${this.angle})`;
    }
    /** Move box about `dx` in x-axis and about `dy` in y-axis. */
    translate(dx, dy) {
        this.center = this.center.add(new Vec2(dx, dy));
    }
    /** Expand box: `dw` expand width, `dh` expand height. */
    expand(dw, dh) {
        this.width += dw;
        this.height += dh;
    }
    /** Scale box: `sw` scales width, `sh` scales height. */
    scale(sw, sh) {
        this.width *= sw;
        this.height *= sh;
    }
    /** Rotate box by `angle` in degrees. */
    rotate(angle) {
        this.angle += angle;
    }
    /** Returns `true` if `point` is inside of box. */
    isInside(point) {
        const p = new Vec2(point);
        const delta = this.center.sub(p);
        if (Math.abs(this.angle) < ABS_TOL) {
            // fast path for horizontal rectangles
            return (Math.abs(delta.x) <= this._width / 2.0 &&
                Math.abs(delta.y) <= this._height / 2.0);
        }
        else {
            const distance = delta.magnitude;
            if (distance > this.circumcircleRadius) {
                return false;
            }
            else if (distance <= this.incircleRadius) {
                return true;
            }
            else {
                // inside if point is "left of line" of all borderlines.
                const [p1, p2, p3, p4] = this.corners;
                const edges = [
                    [p1, p2],
                    [p2, p3],
                    [p3, p4],
                    [p4, p1],
                ];
                return edges.every(([a, b]) => pointToLineRelation(p, a, b) < 1);
            }
        }
    }
    /** Returns `true` if any corner of `other` box is inside this box. */
    isAnyCornerInside(other) {
        return other.corners.some((p) => this.isInside(p));
    }
    /** Returns `true` if this box and `other` box do overlap. */
    isOverlapping(other) {
        const distance = this.center.sub(other.center).magnitude;
        const maxDistance = this.circumcircleRadius + other.circumcircleRadius;
        if (distance > maxDistance) {
            return false;
        }
        const minDistance = this.incircleRadius + other.incircleRadius;
        if (distance <= minDistance) {
            return true;
        }
        if (this.isAnyCornerInside(other)) {
            return true;
        }
        if (other.isAnyCornerInside(this)) {
            return true;
        }
        // no corner is inside of any box, maybe crossing boxes?
        // check intersection of diagonals
        const [c1, c2, c3, c4] = this.corners;
        const diag1 = new ConstructionLine(c1, c3);
        const diag2 = new ConstructionLine(c2, c4);
        const [t1, t2, t3, t4] = other.corners;
        let testDiag = new ConstructionLine(t1, t3);
        if (testDiag.hasIntersection(diag1) || testDiag.hasIntersection(diag2)) {
            return true;
        }
        testDiag = new ConstructionLine(t2, t4);
        if (testDiag.hasIntersection(diag1) || testDiag.hasIntersection(diag2)) {
            return true;
        }
        return false;
    }
    /** Returns borderlines of box as sequence of `ConstructionLine`. */
    borderLines() {
        const [p1, p2, p3, p4] = this.corners;
        return [
            new ConstructionLine(p1, p2),
            new ConstructionLine(p2, p3),
            new ConstructionLine(p3, p4),
            new ConstructionLine(p4, p1),
        ];
    }
    /**
     * Returns 0, 1 or 2 intersection points between `line` and box borderlines.
     */
    intersect(line) {
        // upstream uses a `set()` of Vec2 (exact float dedup) followed by sorted().
        const result = [];
        for (const borderLine of this.borderLines()) {
            const p = line.intersect(borderLine);
            if (p !== null && !result.some((q) => q.isEqual(p))) {
                result.push(p);
            }
        }
        result.sort((a, b) => (a.lt(b) ? -1 : b.lt(a) ? 1 : 0));
        return result;
    }
}
