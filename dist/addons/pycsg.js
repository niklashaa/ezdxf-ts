// License
// Copyright (c) 2011 Evan Wallace (http://madebyevan.com/), under the MIT license.
// Python port Copyright (c) 2012 Tim Knip (http://www.floorplanner.com), under the MIT license.
// Additions by Alex Pletzer (Pennsylvania State University)
// Integration as ezdxf add-on, Copyright (c) 2020, Manfred Moitzi, MIT License.
//
// Ported from ezdxf/src/ezdxf/addons/pycsg.py
//
// Implementation Details
// ----------------------
//
// All CSG operations are implemented in terms of two functions, clipTo() and
// invert(), which remove parts of a BSP tree inside another BSP tree and swap
// solid and empty space, respectively. To find the union of a and b, we
// want to remove everything in a inside b and everything in b inside a,
// then combine polygons from a and b into one solid:
//
//     a.clipTo(b)
//     b.clipTo(a)
//     a.build(b.allPolygons())
//
// The only tricky part is handling overlapping coplanar polygons in both trees.
// The code above keeps both copies, but we need to keep them in one tree and
// remove them in the other tree. To remove them from b we can clip the
// inverse of b against a. The code for union now looks like this:
//
//     a.clipTo(b)
//     b.clipTo(a)
//     b.invert()
//     b.clipTo(a)
//     b.invert()
//     a.build(b.allPolygons())
//
// Subtraction and intersection naturally follow from set operations. If
// union is A | B, subtraction is A - B = ~(~A | B) and intersection is
// A & B = ~(~A | ~B) where '~' is the complement operator.
import { bestFitNormal, normalVector3p, ZeroDivisionError, } from "../math/index.js";
import { MeshVertexMerger, MeshTransformer, } from "../render/index.js";
// PORT: __all__ = ["CSG"]. Plane/Polygon/BSPNode stay module-private (not
// exported) but usable within this module.
const COPLANAR = 0; // all the vertices are within EPSILON distance from plane
const FRONT = 1; // all the vertices are in front of the plane
const BACK = 2; // all the vertices are at the back of the plane
const SPANNING = 3; // some vertices are in front, some in the back
const PLANE_EPSILON = 1e-5; // Tolerance used by splitPolygon() to decide if a point is on the plane.
/** Represents a plane in 3D space. */
class Plane {
    normal;
    w;
    constructor(normal, w) {
        this.normal = normal;
        // w is the (perpendicular) distance of the plane from (0, 0, 0)
        this.w = w;
    }
    static fromPoints(a, b, c) {
        const n = normalVector3p(a, b, c);
        return new Plane(n, n.dot(a));
    }
    clone() {
        return new Plane(this.normal, this.w);
    }
    flip() {
        this.normal = this.normal.negate();
        this.w = -this.w;
    }
    toString() {
        return `Plane(${this.normal}, ${this.w})`;
    }
    /**
     * Split `polygon` by this plane if needed, then put the polygon or polygon
     * fragments in the appropriate lists. Coplanar polygons go into either
     * `coplanarFront` or `coplanarBack` depending on their orientation with
     * respect to this plane. Polygons in front or in back of this plane go into
     * either `front` or `back`.
     */
    splitPolygon(polygon, coplanarFront, coplanarBack, front, back) {
        let polygonType = 0;
        const vertexTypes = [];
        const vertices = polygon.vertices;
        const meshid = polygon.meshid; // mesh ID of the associated mesh
        // Classify each point as well as the entire polygon into one of four classes:
        // COPLANAR, FRONT, BACK, SPANNING = FRONT + BACK
        for (const vertex of vertices) {
            const distance = this.normal.dot(vertex) - this.w;
            let vertexType;
            if (distance < -PLANE_EPSILON) {
                vertexType = BACK;
            }
            else if (distance > PLANE_EPSILON) {
                vertexType = FRONT;
            }
            else {
                vertexType = COPLANAR;
            }
            polygonType |= vertexType;
            vertexTypes.push(vertexType);
        }
        // Put the polygon in the correct list, splitting it when necessary.
        if (polygonType === COPLANAR) {
            if (this.normal.dot(polygon.plane.normal) > 0) {
                coplanarFront.push(polygon);
            }
            else {
                coplanarBack.push(polygon);
            }
        }
        else if (polygonType === FRONT) {
            front.push(polygon);
        }
        else if (polygonType === BACK) {
            back.push(polygon);
        }
        else if (polygonType === SPANNING) {
            const frontVertices = [];
            const backVertices = [];
            const lenVertices = vertices.length;
            for (let index = 0; index < lenVertices; index++) {
                const nextIndex = (index + 1) % lenVertices;
                const vertexType = vertexTypes[index];
                const nextVertexType = vertexTypes[nextIndex];
                const vertex = vertices[index];
                const nextVertex = vertices[nextIndex];
                if (vertexType !== BACK) {
                    // FRONT or COPLANAR
                    frontVertices.push(vertex);
                }
                if (vertexType !== FRONT) {
                    // BACK or COPLANAR
                    backVertices.push(vertex);
                }
                if ((vertexType | nextVertexType) === SPANNING) {
                    const interpolationWeight = (this.w - this.normal.dot(vertex)) /
                        this.normal.dot(nextVertex.sub(vertex));
                    const planeIntersectionPoint = vertex.lerp(nextVertex, interpolationWeight);
                    frontVertices.push(planeIntersectionPoint);
                    backVertices.push(planeIntersectionPoint);
                }
            }
            if (frontVertices.length >= 3) {
                front.push(new Polygon(frontVertices, meshid));
            }
            if (backVertices.length >= 3) {
                back.push(new Polygon(backVertices, meshid));
            }
        }
    }
}
/**
 * Represents a convex polygon. The vertices used to initialize a polygon must
 * be coplanar and form a convex loop, the `meshid` argument associates a polygon
 * to a mesh.
 */
class Polygon {
    vertices;
    plane;
    meshid;
    constructor(vertices, meshid = 0) {
        this.vertices = vertices;
        let normal;
        try {
            normal = normalVector3p(vertices[0], vertices[1], vertices[2]);
        }
        catch (e) {
            // PORT: Python catches ZeroDivisionError from normal_vector_3p on three
            // colinear vertices. TS `normalVector3p` calls `.normalize()`, which
            // throws `ZeroDivisionError` (src/math/vector.ts) when the cross product
            // is the zero vector — same degenerate case. Fall back to bestFitNormal.
            if (e instanceof ZeroDivisionError) {
                normal = bestFitNormal(vertices);
            }
            else {
                throw e;
            }
        }
        this.plane = new Plane(normal, normal.dot(vertices[0]));
        // number of mesh, this polygon is associated to
        this.meshid = meshid;
    }
    clone() {
        return new Polygon([...this.vertices], this.meshid);
    }
    flip() {
        this.vertices.reverse();
        this.plane.flip();
    }
    toString() {
        const v = this.vertices.map((vertex) => `${vertex}`).join(", ");
        return `Polygon([${v}], mesh=${this.meshid})`;
    }
}
/**
 * Holds a node in a BSP tree. A BSP tree is built from a collection of polygons
 * by picking a polygon to split along. That polygon (and all other coplanar
 * polygons) are added directly to that node and the other polygons are added to
 * the front and/or back subtrees. This is not a leafy BSP tree since there is
 * no distinction between internal and leaf nodes.
 */
class BSPNode {
    plane;
    front;
    back;
    polygons;
    constructor(polygons) {
        this.plane = null;
        this.front = null;
        this.back = null;
        this.polygons = [];
        if (polygons && polygons.length > 0) {
            this.build(polygons);
        }
    }
    clone() {
        const node = new BSPNode();
        if (this.plane) {
            node.plane = this.plane.clone();
        }
        if (this.front) {
            node.front = this.front.clone();
        }
        if (this.back) {
            node.back = this.back.clone();
        }
        node.polygons = this.polygons.map((p) => p.clone());
        return node;
    }
    /** Convert solid space to empty space and empty space to solid space. */
    invert() {
        for (const poly of this.polygons) {
            poly.flip();
        }
        if (this.plane === null) {
            throw new Error("plane must not be null");
        }
        this.plane.flip();
        if (this.front) {
            this.front.invert();
        }
        if (this.back) {
            this.back.invert();
        }
        const tmp = this.front;
        this.front = this.back;
        this.back = tmp;
    }
    /**
     * Recursively remove all polygons in `polygons` that are inside this
     * BSP tree.
     */
    clipPolygons(polygons) {
        if (this.plane === null) {
            return polygons.slice();
        }
        let front = [];
        let back = [];
        for (const polygon of polygons) {
            this.plane.splitPolygon(polygon, front, back, front, back);
        }
        if (this.front) {
            front = this.front.clipPolygons(front);
        }
        if (this.back) {
            back = this.back.clipPolygons(back);
        }
        else {
            back = [];
        }
        front.push(...back);
        return front;
    }
    /**
     * Remove all polygons in this BSP tree that are inside the other BSP
     * tree `bsp`.
     */
    clipTo(bsp) {
        this.polygons = bsp.clipPolygons(this.polygons);
        if (this.front) {
            this.front.clipTo(bsp);
        }
        if (this.back) {
            this.back.clipTo(bsp);
        }
    }
    /** Return a list of all polygons in this BSP tree. */
    allPolygons() {
        const polygons = this.polygons.slice();
        if (this.front) {
            polygons.push(...this.front.allPolygons());
        }
        if (this.back) {
            polygons.push(...this.back.allPolygons());
        }
        return polygons;
    }
    /**
     * Build a BSP tree out of `polygons`. When called on an existing tree, the
     * new polygons are filtered down to the bottom of the tree and become new
     * nodes there. Each set of polygons is partitioned using the first polygon
     * (no heuristic is used to pick a good split).
     */
    build(polygons) {
        if (polygons.length === 0) {
            return;
        }
        if (this.plane === null) {
            // do a wise choice and pick the first polygon as split-plane ;)
            this.plane = polygons[0].plane.clone();
        }
        // add first polygon to this node
        this.polygons.push(polygons[0]);
        const front = [];
        const back = [];
        // split all other polygons at the split plane
        for (const poly of polygons.slice(1)) {
            // coplanar front and back polygons go into this.polygons
            this.plane.splitPolygon(poly, this.polygons, this.polygons, front, back);
        }
        // recursively build the BSP tree
        if (front.length > 0) {
            if (this.front === null) {
                this.front = new BSPNode();
            }
            this.front.build(front);
        }
        if (back.length > 0) {
            if (this.back === null) {
                this.back = new BSPNode();
            }
            this.back.build(back);
        }
    }
}
/**
 * Constructive Solid Geometry (CSG) is a modeling technique that uses Boolean
 * operations like union and intersection to combine 3D solids. This class
 * implements CSG operations on meshes.
 *
 * New 3D solids are created from {@link MeshBuilder} objects and results can be
 * exported as {@link MeshTransformer} objects to `ezdxf` by method
 * {@link CSG.mesh}.
 */
class CSG {
    polygons;
    /**
     * @param mesh a {@link MeshBuilder} or inherited object
     * @param meshid individual mesh ID to separate result meshes, `0` is default
     */
    constructor(mesh, meshid = 0) {
        if (mesh === undefined || mesh === null) {
            this.polygons = [];
        }
        else {
            const meshCopy = mesh.copy();
            meshCopy.normalizeFaces();
            this.polygons = [];
            for (const face of meshCopy.facesAsVertices()) {
                this.polygons.push(new Polygon(face, meshid));
            }
        }
    }
    static fromPolygons(polygons) {
        const csg = new CSG();
        csg.polygons = polygons;
        return csg;
    }
    /**
     * Returns a {@link MeshTransformer} object.
     *
     * @param meshid individual mesh ID, `0` is default
     */
    mesh(meshid = 0) {
        const mesh = new MeshVertexMerger();
        for (const face of this.polygons) {
            if (meshid === face.meshid) {
                mesh.addFace(face.vertices);
            }
        }
        return MeshTransformer.fromBuilder(mesh);
    }
    clone() {
        return CSG.fromPolygons(this.polygons.map((p) => p.clone()));
    }
    /**
     * Return a new CSG solid representing space in either this solid or in the
     * solid `other`. Neither this solid nor the solid `other` are modified.
     *
     * PORT: Python aliases `__add__ = union`.
     */
    union(other) {
        const a = new BSPNode(this.clone().polygons);
        const b = new BSPNode(other.clone().polygons);
        a.clipTo(b);
        b.clipTo(a);
        b.invert();
        b.clipTo(a);
        b.invert();
        a.build(b.allPolygons());
        return CSG.fromPolygons(a.allPolygons());
    }
    /**
     * Return a new CSG solid representing space in this solid but not in the
     * solid `other`. Neither this solid nor the solid `other` are modified.
     *
     * PORT: Python aliases `__sub__ = subtract`.
     */
    subtract(other) {
        const a = new BSPNode(this.clone().polygons);
        const b = new BSPNode(other.clone().polygons);
        a.invert();
        a.clipTo(b);
        b.clipTo(a);
        b.invert();
        b.clipTo(a);
        b.invert();
        a.build(b.allPolygons());
        a.invert();
        return CSG.fromPolygons(a.allPolygons());
    }
    /**
     * Return a new CSG solid representing space both this solid and in the
     * solid `other`. Neither this solid nor the solid `other` are modified.
     *
     * PORT: Python aliases `__mul__ = intersect`.
     */
    intersect(other) {
        const a = new BSPNode(this.clone().polygons);
        const b = new BSPNode(other.clone().polygons);
        a.invert();
        b.clipTo(a);
        b.invert();
        a.clipTo(b);
        b.clipTo(a);
        a.build(b.allPolygons());
        a.invert();
        return CSG.fromPolygons(a.allPolygons());
    }
    /**
     * Return a new CSG solid with solid and empty space switched. This solid is
     * not modified.
     */
    inverse() {
        const csg = this.clone();
        for (const p of csg.polygons) {
            p.flip();
        }
        return csg;
    }
}
export { CSG };
// PORT: Plane, Polygon, BSPNode are exported below only for the upstream test
// suite (test_805_pycsg imports BSPNode and Polygon directly). They remain
// module-private in spirit — not re-exported from src/addons/index.ts.
export { Plane, Polygon, BSPNode };
