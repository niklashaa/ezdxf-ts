//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/mesh.py — convert ACIS bodies of flat polygonal faces to
// MeshBuilder meshes and vice versa.
//
// PORT: Python relies on `try: a.b.c except AttributeError` to skip broken /
// unsupported link chains (a NoneEntity has no such attribute). Here that is
// spelled out with explicit `.isNone` guards at each hop.
import { MeshVertexMerger, MeshTransformer, } from "../render/mesh.js";
import { Matrix44 } from "../math/matrix44.js";
import { NULLVEC, ZeroDivisionError } from "../math/vector.js";
import { BoundingBox } from "../math/bbox.js";
import * as entities from "./entities.js";
import { Body, Lump, NONE_REF, Face, Shell, Coedge, Edge, Loop, Vertex, Point, Plane, StraightCurve, } from "./entities.js";
/**
 * Returns a list of {@link MeshTransformer} instances from the given ACIS
 * {@link Body}. A single merged mesh if `mergeLumps` is true, otherwise one
 * mesh per {@link Lump}.
 */
export function meshFromBody(body, mergeLumps = true) {
    if (!(body instanceof Body)) {
        throw new TypeError(`expected a body entity, got: ${typeof body}`);
    }
    const meshes = [];
    let builder = new MeshVertexMerger();
    for (const faces of flatPolygonFacesFromBody(body)) {
        for (const face of faces) {
            builder.addFace(face);
        }
        if (!mergeLumps) {
            meshes.push(MeshTransformer.fromBuilder(builder));
            builder = new MeshVertexMerger();
        }
    }
    if (mergeLumps) {
        meshes.push(MeshTransformer.fromBuilder(builder));
    }
    return meshes;
}
/**
 * Yields all flat polygon faces from all lumps in the given {@link Body}, one
 * list of faces per linked {@link Lump}.
 */
export function* flatPolygonFacesFromBody(body) {
    if (!(body instanceof Body)) {
        throw new TypeError(`expected a body entity, got: ${typeof body}`);
    }
    let lump = body.lump;
    const transform = body.transform;
    let m = null;
    if (!transform.isNone) {
        m = transform.matrix;
    }
    while (!lump.isNone) {
        yield [...flatPolygonFacesFromLump(lump, m)];
        lump = lump.nextLump;
    }
}
/**
 * Yields all flat polygon faces from the given {@link Lump} as arrays of
 * {@link Vec3}, applying the transformation `m` if not null.
 */
export function* flatPolygonFacesFromLump(lump, m = null) {
    if (!(lump instanceof Lump)) {
        throw new TypeError(`expected a lump entity, got: ${typeof lump}`);
    }
    const shell = lump.shell;
    if (shell.isNone) {
        return; // not a shell
    }
    let vertices = [];
    let face = shell.face;
    while (!face.isNone) {
        let firstCoedge = NONE_REF;
        vertices = [];
        if (face.surface.type === "plane-surface") {
            // try: first_coedge = face.loop.coedge  (loop may be a none-entity)
            const loop = face.loop;
            if (!loop.isNone) {
                firstCoedge = loop.coedge;
            }
        }
        let coedge = firstCoedge;
        while (!coedge.isNone) {
            // invalid coedge or face is not closed
            // the edge entity contains the vertices and the curve type
            const edge = coedge.edge;
            // only straight lines as face edges supported:
            if (edge.isNone) {
                break; // edge.curve -> AttributeError
            }
            if (edge.curve.type !== "straight-curve") {
                break;
            }
            // add the first edge vertex to the face vertices
            const vertex = coedge.sense
                ? edge.endVertex // reversed sense of the underlying edge
                : edge.startVertex; // same sense as the underlying edge
            const loc = vertexLocation(vertex);
            if (loc === null) {
                break; // one of the involved entities is a none-entity -> ignore face
            }
            vertices.push(loc);
            coedge = coedge.nextCoedge;
            if (coedge === firstCoedge) {
                // a valid closed face
                if (m !== null) {
                    yield [...m.transformVertices(vertices)];
                }
                else {
                    yield [...vertices];
                }
                break;
            }
        }
        face = face.nextFace;
    }
}
/** PORT: `edge.<vertex>.point.location`, returning null where Python would
 * raise AttributeError (a none-entity in the chain). */
function vertexLocation(vertex) {
    if (vertex.isNone) {
        return null; // vertex.point -> AttributeError
    }
    const point = vertex.point;
    if (point.isNone) {
        return null; // point.location -> AttributeError
    }
    return point.location;
}
/**
 * Returns an ACIS {@link Body} from a {@link MeshBuilder} instance. A closed
 * mesh creates a solid body, an open mesh an open (hollow) shell. Coincident
 * vertices are merged automatically.
 */
export function bodyFromMesh(mesh, precision = 6) {
    const optimized = mesh.optimizeVertices(precision);
    const body = new Body();
    const bbox = new BoundingBox(optimized.vertices);
    const center = bbox.center;
    if (!center.isNull) {
        optimized.translate(center.negate());
        const transform = new entities.Transform();
        transform.matrix = Matrix44.translate(center.x, center.y, center.z);
        body.transform = transform;
    }
    for (const sub of optimized.separateMeshes()) {
        const lump = lumpFromMesh(sub);
        body.appendLump(lump);
    }
    return body;
}
/**
 * Returns a {@link Lump} entity from a single body or shell {@link MeshBuilder}.
 */
export function lumpFromMesh(mesh) {
    const lump = new Lump();
    const shell = new Shell();
    lump.appendShell(shell);
    const faceBuilder = new PolyhedronFaceBuilder(mesh);
    for (const face of faceBuilder.acisFaces()) {
        shell.appendFace(face);
    }
    return lump;
}
export class PolyhedronFaceBuilder {
    vertices;
    faces;
    normals;
    acisVertices = [];
    doubleSided;
    // coedges and edges ledger, keyed by "index1,index2" where index1 <= index2
    partnerCoedges = new Map();
    edges = new Map();
    constructor(mesh) {
        const meshCopy = mesh.copy();
        meshCopy.normalizeFaces(); // open faces without duplicates!
        this.vertices = meshCopy.vertices;
        this.faces = meshCopy.faces;
        this.normals = [...meshCopy.faceNormals()];
        // double_sided:
        // - True: open shell, each side of the face is outside (environment side)
        // - False: closed solid body, one side outwards and one side inwards
        this.doubleSided = meshCopy.diagnose().isEdgeBalanceBroken;
    }
    reset() {
        this.acisVertices = [...makeVertices(this.vertices)];
        this.partnerCoedges.clear();
        this.edges.clear();
    }
    acisFaces() {
        this.reset();
        const faces = [];
        for (let i = 0; i < this.faces.length; i++) {
            const face = this.faces[i];
            const faceNormal = this.normals[i];
            if (faceNormal.isNull) {
                continue;
            }
            const acisFace = new Face();
            const plane = this.makePlane(face);
            if (plane === null) {
                continue;
            }
            plane.normal = faceNormal;
            const loop = this.makeLoop(face);
            if (loop === null) {
                continue;
            }
            acisFace.appendLoop(loop);
            acisFace.surface = plane;
            acisFace.sense = false; // face normal is plane normal
            acisFace.doubleSided = this.doubleSided;
            faces.push(acisFace);
        }
        // The link structure of all entities is only completed at the end of the
        // building process. Do not yield faces from the body of the loop!
        return faces;
    }
    makePlane(face) {
        // assert len(face) > 1, "face requires least 2 vertices"
        const plane = new Plane();
        // normal is always calculated by the right-hand rule:
        plane.reverseV = false;
        plane.origin = this.vertices[face[0]];
        try {
            plane.uDir = this.vertices[face[1]].sub(plane.origin).normalize();
        }
        catch (e) {
            if (isZeroDivision(e)) {
                return null; // vertices are too close together
            }
            throw e;
        }
        return plane;
    }
    makeLoop(face) {
        const coedges = [];
        const face2 = [...face.slice(1)];
        if (face[0] !== face[face.length - 1]) {
            face2.push(face[0]);
        }
        for (let i = 0; i < face.length && i < face2.length; i++) {
            const i1 = face[i];
            const i2 = face2[i];
            const coedge = this.makeCoedge(i1, i2);
            const [edge, sense] = this.makeEdge(i1, i2, coedge);
            coedge.edge = edge;
            coedge.sense = sense;
            coedges.push(coedge);
        }
        const loop = new Loop();
        loop.setCoedges(coedges, true);
        return loop;
    }
    makeCoedge(index1, index2) {
        const key = index1 > index2 ? `${index2},${index1}` : `${index1},${index2}`;
        const coedge = new Coedge();
        const partnerCoedge = this.partnerCoedges.get(key);
        if (partnerCoedge === undefined) {
            this.partnerCoedges.set(key, coedge);
        }
        else {
            partnerCoedge.addPartnerCoedge(coedge);
        }
        return coedge;
    }
    makeEdge(index1, index2, parent) {
        let sense = false;
        let ex1 = index1; // vertex index of unified edges
        let ex2 = index2; // vertex index of unified edges
        if (ex1 > ex2) {
            sense = true;
            [ex1, ex2] = [ex2, ex1];
        }
        const key = `${ex1},${ex2}`;
        const existing = this.edges.get(key);
        if (existing !== undefined) {
            return [existing, sense];
        }
        const makeVertex = (index) => {
            const vertex = this.acisVertices[index];
            vertex.refCount += 1;
            // assign first edge which references the vertex as parent edge (?):
            if (vertex.edge.isNone) {
                vertex.edge = edge;
            }
            return vertex;
        };
        // The edge has always the same direction as the underlying straight curve:
        const edge = new Edge();
        edge.coedge = parent; // first coedge which references this edge
        edge.sense = false;
        edge.startVertex = makeVertex(ex1);
        edge.startParam = 0.0;
        edge.endVertex = makeVertex(ex2);
        edge.endParam = this.vertices[ex1].distance(this.vertices[ex2]);
        edge.curve = this.makeRay(ex1, ex2);
        this.edges.set(key, edge);
        return [edge, sense];
    }
    makeRay(index1, index2) {
        const v1 = this.vertices[index1];
        const v2 = this.vertices[index2];
        const ray = new StraightCurve();
        ray.origin = v1;
        try {
            ray.direction = v2.sub(v1).normalize();
        }
        catch (e) {
            if (isZeroDivision(e)) {
                ray.direction = NULLVEC; // avoided by normalize_faces()
            }
            else {
                throw e;
            }
        }
        return ray;
    }
}
function* makeVertices(vertices) {
    for (const v of vertices) {
        const point = new Point();
        point.location = v;
        const vertex = new Vertex();
        vertex.point = point;
        yield vertex;
    }
}
/**
 * Returns all stored vertices in the given {@link Body}. The result is not
 * optimized: vertices are in no particular order and there are duplicates.
 */
export function verticesFromBody(body) {
    if (!(body instanceof Body)) {
        throw new TypeError(`expected a body entity, got: ${typeof body}`);
    }
    let lump = body.lump;
    const transform = body.transform;
    const vertices = [];
    let m = null;
    if (!transform.isNone) {
        m = transform.matrix;
    }
    while (!lump.isNone) {
        vertices.push(...verticesFromLump(lump, m));
        lump = lump.nextLump;
    }
    return vertices;
}
/**
 * Returns all stored vertices from a given {@link Lump}, applying the
 * transformation `m` if not null.
 */
export function verticesFromLump(lump, m = null) {
    if (!(lump instanceof Lump)) {
        throw new TypeError(`expected a lump entity, got: ${typeof lump}`);
    }
    let vertices = [];
    const shell = lump.shell;
    if (shell.isNone) {
        return vertices; // not a shell
    }
    let face = shell.face;
    while (!face.isNone) {
        let firstCoedge = NONE_REF;
        const loop = face.loop;
        if (!loop.isNone) {
            firstCoedge = loop.coedge;
        }
        let coedge = firstCoedge;
        while (!coedge.isNone) {
            const edge = coedge.edge;
            const startLoc = edge.isNone
                ? null
                : vertexLocation(edge.startVertex);
            const endLoc = edge.isNone
                ? null
                : vertexLocation(edge.endVertex);
            if (startLoc === null || endLoc === null) {
                break; // a none-entity in the chain -> ignore this face
            }
            vertices.push(startLoc);
            vertices.push(endLoc);
            coedge = coedge.nextCoedge;
            if (coedge === firstCoedge) {
                break; // a valid closed face
            }
        }
        face = face.nextFace;
    }
    if (m !== null) {
        vertices = [...m.transformVertices(vertices)];
    }
    return vertices;
}
function isZeroDivision(e) {
    return e instanceof ZeroDivisionError;
}
