// Copyright (c) 2019-2024, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/bbox.py (AbstractBoundingBox, BoundingBox,
// BoundingBox2d). Ported per CONVENTIONS.md — behavior matched exactly.
// PORT: numpy min/max reductions in extents2d/extents3d are hand-rolled.
import { Vec2, Vec3 } from "./vector.js";
/**
 * Internal sentinel raised by `extents2d`/`extents3d` when no vertices are
 * given. Mirrors the `ValueError` caught inside the upstream constructors
 * (`try: ... except ValueError: pass`).
 */
class NoVerticesError extends Error {
    constructor() {
        super("no vertices given");
        this.name = "NoVerticesError";
    }
}
export class AbstractBoundingBox {
    extmin;
    extmax;
    copy() {
        const box = this.construct();
        box.extmin = this.extmin;
        box.extmax = this.extmax;
        return box;
    }
    toString() {
        return `[${this.extmin.toString()}, ${this.extmax.toString()}]`;
    }
    /** repr form: `Name([extmin, extmax])` or `Name()` when empty. */
    repr() {
        const name = this.constructor.name;
        if (this.hasData) {
            return `${name}(${this.toString()})`;
        }
        return `${name}()`;
    }
    *[Symbol.iterator]() {
        if (this.hasData) {
            yield this.extmin;
            yield this.extmax;
        }
    }
    /**
     * Returns `true` if the `other` bounding box is completely inside this
     * bounding box.
     */
    contains(other) {
        return this.inside(other.extmin) && this.inside(other.extmax);
    }
    /**
     * Returns `true` if any vertex is inside this bounding box. Vertices at the
     * box border are inside!
     */
    anyInside(vertices) {
        if (this.hasData) {
            for (const v of vertices) {
                if (this.inside(v)) {
                    return true;
                }
            }
            return false;
        }
        return false;
    }
    /**
     * Returns `true` if all vertices are inside this bounding box. Vertices at
     * the box border are inside!
     */
    allInside(vertices) {
        if (this.hasData) {
            // all() returns True for an empty set of vertices
            let hasAny = false;
            for (const v of vertices) {
                hasAny = true;
                if (!this.inside(v)) {
                    return false;
                }
            }
            return hasAny;
        }
        return false;
    }
    /** Returns `true` if the bounding box has known limits. */
    get hasData() {
        return Number.isFinite(this.extmin.x);
    }
    /** Returns size of bounding box. */
    get size() {
        return this.extmax.sub(this.extmin);
    }
    /** Returns center of bounding box. */
    get center() {
        return this.extmin.lerp(this.extmax);
    }
    /**
     * Returns a new bounding box as union of this and `other` bounding box.
     */
    union(other) {
        const vertices = [];
        if (this.hasData) {
            vertices.push(...this);
        }
        if (other.hasData) {
            vertices.push(...other);
        }
        return this.construct(vertices);
    }
    /**
     * Returns the corners of the bounding box in the xy-plane as `Vec2` objects.
     */
    rectVertices() {
        if (this.hasData) {
            const x0 = this.extmin.x;
            const y0 = this.extmin.y;
            const x1 = this.extmax.x;
            const y1 = this.extmax.y;
            return [
                new Vec2(x0, y0),
                new Vec2(x1, y0),
                new Vec2(x1, y1),
                new Vec2(x0, y1),
            ];
        }
        throw new Error("empty bounding box");
    }
    /**
     * Grow or shrink the bounding box by an uniform value in x, y and z-axis. A
     * negative value shrinks the bounding box. Raises an error for shrinking the
     * size of the bounding box to zero or below in any dimension.
     */
    grow(value) {
        if (this.hasData) {
            if (value < 0.0) {
                const minExt = Math.min(...this.size);
                if (-value >= minExt / 2.0) {
                    throw new Error("shrinking one or more dimensions <= 0");
                }
            }
            this.extmax = this.extmax.add(new Vec3(value, value, value));
            this.extmin = this.extmin.add(new Vec3(-value, -value, -value));
        }
    }
}
export class BoundingBox extends AbstractBoundingBox {
    constructor(vertices) {
        super();
        this.extmin = new Vec3(Infinity, Infinity, Infinity);
        this.extmax = this.extmin;
        if (vertices !== undefined && vertices !== null) {
            try {
                [this.extmin, this.extmax] = extents3d(vertices);
            }
            catch (e) {
                // No or invalid data creates an empty BoundingBox
                if (!(e instanceof NoVerticesError)) {
                    throw e;
                }
            }
        }
    }
    construct(vertices) {
        return new BoundingBox(vertices);
    }
    /**
     * Returns `true` if the bounding box is empty or has a size of 0 in any or
     * all dimensions or is undefined.
     */
    get isEmpty() {
        if (this.hasData) {
            const s = this.size;
            return s.x * s.y * s.z === 0.0;
        }
        return true;
    }
    /** Extend bounds by `vertices`. */
    extend(vertices) {
        const v = [...vertices];
        if (v.length === 0) {
            return;
        }
        if (this.hasData) {
            v.push(this.extmin, this.extmax);
        }
        [this.extmin, this.extmax] = extents3d(v);
    }
    /**
     * Returns `true` if `vertex` is inside this bounding box. Vertices at the
     * box border are inside!
     */
    inside(vertex) {
        if (!this.hasData) {
            return false;
        }
        const [x, y, z] = new Vec3(vertex).xyz;
        const [xmin, ymin, zmin] = this.extmin.xyz;
        const [xmax, ymax, zmax] = this.extmax.xyz;
        return (xmin <= x &&
            x <= xmax &&
            ymin <= y &&
            y <= ymax &&
            zmin <= z &&
            z <= zmax);
    }
    /**
     * Returns `true` if this bounding box intersects with `other` but does not
     * include touching bounding boxes.
     */
    hasIntersection(other) {
        // Source: https://gamemath.com/book/geomtests.html#intersection_two_aabbs
        if (!this.hasData || !other.hasData) {
            return false;
        }
        const oMin = new Vec3(other.extmin); // could be a 2D bounding box
        const oMax = new Vec3(other.extmax); // could be a 2D bounding box
        // Check for a separating axis:
        if (this.extmin.x >= oMax.x)
            return false;
        if (this.extmax.x <= oMin.x)
            return false;
        if (this.extmin.y >= oMax.y)
            return false;
        if (this.extmax.y <= oMin.y)
            return false;
        if (this.extmin.z >= oMax.z)
            return false;
        if (this.extmax.z <= oMin.z)
            return false;
        return true;
    }
    /**
     * Returns `true` if this bounding box intersects with `other` but in contrast
     * to `hasIntersection` includes touching bounding boxes too.
     */
    hasOverlap(other) {
        // Source: https://gamemath.com/book/geomtests.html#intersection_two_aabbs
        if (!this.hasData || !other.hasData) {
            return false;
        }
        const oMin = new Vec3(other.extmin); // could be a 2D bounding box
        const oMax = new Vec3(other.extmax); // could be a 2D bounding box
        // Check for a separating axis:
        if (this.extmin.x > oMax.x)
            return false;
        if (this.extmax.x < oMin.x)
            return false;
        if (this.extmin.y > oMax.y)
            return false;
        if (this.extmax.y < oMin.y)
            return false;
        if (this.extmin.z > oMax.z)
            return false;
        if (this.extmax.z < oMin.z)
            return false;
        return true;
    }
    /** Returns the 3D corners of the bounding box as `Vec3` objects. */
    cubeVertices() {
        if (this.hasData) {
            const [x0, y0, z0] = this.extmin.xyz;
            const [x1, y1, z1] = this.extmax.xyz;
            return [
                new Vec3(x0, y0, z0),
                new Vec3(x1, y0, z0),
                new Vec3(x1, y1, z0),
                new Vec3(x0, y1, z0),
                new Vec3(x0, y0, z1),
                new Vec3(x1, y0, z1),
                new Vec3(x1, y1, z1),
                new Vec3(x0, y1, z1),
            ];
        }
        throw new Error("empty bounding box");
    }
    /**
     * Returns the bounding box of the intersection cube of both 3D bounding
     * boxes. Returns an empty bounding box if the intersection volume is 0.
     */
    intersection(other) {
        const newBbox = this.construct();
        if (!this.hasIntersection(other)) {
            return newBbox;
        }
        const [sMinX, sMinY, sMinZ] = new Vec3(this.extmin).xyz;
        const [oMinX, oMinY, oMinZ] = new Vec3(other.extmin).xyz;
        const [sMaxX, sMaxY, sMaxZ] = new Vec3(this.extmax).xyz;
        const [oMaxX, oMaxY, oMaxZ] = new Vec3(other.extmax).xyz;
        newBbox.extend([
            [
                Math.max(sMinX, oMinX),
                Math.max(sMinY, oMinY),
                Math.max(sMinZ, oMinZ),
            ],
            [
                Math.min(sMaxX, oMaxX),
                Math.min(sMaxY, oMaxY),
                Math.min(sMaxZ, oMaxZ),
            ],
        ]);
        return newBbox;
    }
}
export class BoundingBox2d extends AbstractBoundingBox {
    constructor(vertices) {
        super();
        this.extmin = new Vec2(Infinity, Infinity);
        this.extmax = this.extmin;
        if (vertices !== undefined && vertices !== null) {
            try {
                [this.extmin, this.extmax] = extents2d(vertices);
            }
            catch (e) {
                // No or invalid data creates an empty BoundingBox
                if (!(e instanceof NoVerticesError)) {
                    throw e;
                }
            }
        }
    }
    construct(vertices) {
        return new BoundingBox2d(vertices);
    }
    /**
     * Returns `true` if the bounding box is empty. The bounding box has a size of
     * 0 in any or all dimensions or is undefined.
     */
    get isEmpty() {
        if (this.hasData) {
            const s = this.size;
            return s.x * s.y === 0.0;
        }
        return true;
    }
    /** Extend bounds by `vertices`. */
    extend(vertices) {
        const v = [...vertices];
        if (v.length === 0) {
            return;
        }
        if (this.hasData) {
            v.push(this.extmin, this.extmax);
        }
        [this.extmin, this.extmax] = extents2d(v);
    }
    /**
     * Returns `true` if `vertex` is inside this bounding box. Vertices at the
     * box border are inside!
     */
    inside(vertex) {
        if (!this.hasData) {
            return false;
        }
        const v = new Vec2(vertex);
        const min = this.extmin;
        const max = this.extmax;
        return min.x <= v.x && v.x <= max.x && min.y <= v.y && v.y <= max.y;
    }
    /**
     * Returns `true` if this bounding box intersects with `other` but does not
     * include touching bounding boxes.
     */
    hasIntersection(other) {
        // Source: https://gamemath.com/book/geomtests.html#intersection_two_aabbs
        if (!this.hasData || !other.hasData) {
            return false;
        }
        // Check for a separating axis:
        if (this.extmin.x >= other.extmax.x)
            return false;
        if (this.extmax.x <= other.extmin.x)
            return false;
        if (this.extmin.y >= other.extmax.y)
            return false;
        if (this.extmax.y <= other.extmin.y)
            return false;
        return true;
    }
    /**
     * Returns the bounding box of the intersection rectangle of both 2D bounding
     * boxes. Returns an empty bounding box if the intersection area is 0.
     */
    intersection(other) {
        const newBbox = this.construct();
        if (!this.hasIntersection(other)) {
            return newBbox;
        }
        const sMin = new Vec2(this.extmin);
        const oMin = new Vec2(other.extmin);
        const sMax = new Vec2(this.extmax);
        const oMax = new Vec2(other.extmax);
        const sMinX = sMin.x;
        const sMinY = sMin.y;
        const oMinX = oMin.x;
        const oMinY = oMin.y;
        const sMaxX = sMax.x;
        const sMaxY = sMax.y;
        const oMaxX = oMax.x;
        const oMaxY = oMax.y;
        newBbox.extend([
            [Math.max(sMinX, oMinX), Math.max(sMinY, oMinY)],
            [Math.min(sMaxX, oMaxX), Math.min(sMaxY, oMaxY)],
        ]);
        return newBbox;
    }
    /**
     * Returns `true` if this bounding box intersects with `other` but in contrast
     * to `hasIntersection` includes touching bounding boxes too.
     */
    hasOverlap(other) {
        // Source: https://gamemath.com/book/geomtests.html#intersection_two_aabbs
        if (!this.hasData || !other.hasData) {
            return false;
        }
        // Check for a separating axis:
        if (this.extmin.x > other.extmax.x)
            return false;
        if (this.extmax.x < other.extmin.x)
            return false;
        if (this.extmin.y > other.extmax.y)
            return false;
        if (this.extmax.y < other.extmin.y)
            return false;
        return true;
    }
}
/** Returns the extents of the bounding box as tuple (extmin, extmax). */
export function extents3d(vertices) {
    let minX = Infinity;
    let minY = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let maxZ = -Infinity;
    let count = 0;
    for (const vertex of vertices) {
        const [x, y, z] = new Vec3(vertex).xyz;
        if (x < minX)
            minX = x;
        if (y < minY)
            minY = y;
        if (z < minZ)
            minZ = z;
        if (x > maxX)
            maxX = x;
        if (y > maxY)
            maxY = y;
        if (z > maxZ)
            maxZ = z;
        count++;
    }
    if (count) {
        return [new Vec3(minX, minY, minZ), new Vec3(maxX, maxY, maxZ)];
    }
    throw new NoVerticesError();
}
/** Returns the extents of the bounding box as tuple (extmin, extmax). */
export function extents2d(vertices) {
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    let count = 0;
    for (const vertex of vertices) {
        const v = new Vec2(vertex);
        if (v.x < minX)
            minX = v.x;
        if (v.y < minY)
            minY = v.y;
        if (v.x > maxX)
            maxX = v.x;
        if (v.y > maxY)
            maxY = v.y;
        count++;
    }
    if (count) {
        return [new Vec2(minX, minY), new Vec2(maxX, maxY)];
    }
    throw new NoVerticesError();
}
