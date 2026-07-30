// Copyright (c) 2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/addons/meshex.py — mesh import/export for STL, OFF, OBJ,
// OpenSCAD and IFC4.
//
// PORT (float formatting): the ASCII exporters (STL/OFF/OBJ/OpenSCAD) format
// coordinates with Python's `str(float)`, which renders integral floats with a
// trailing ".0" ("1" -> "1.0") that JS `String()` drops. `floatStr()` restores
// it. Both Python `repr(float)` and V8 `Number.toString()` emit the shortest
// round-tripping decimal, so non-integral values match; only the exponential
// cross-over thresholds differ (Python: <1e-4 / >=1e16, JS: <1e-6 / >=1e21) —
// irrelevant for the coordinate ranges exercised here.
import { Vec3, normalVector3p, BoundingBox, ZeroDivisionError } from "../math/index.js";
import { MeshVertexMerger, MeshTransformer } from "../render/mesh.js";
import { __version__ } from "../version.js";
export class UnsupportedFileFormat extends Error {
    constructor(message) {
        super(message);
        this.name = "UnsupportedFileFormat";
    }
}
export class ParsingError extends Error {
    constructor(message) {
        super(message);
        this.name = "ParsingError";
    }
}
// --- Python stdlib shims (module-private) ------------------------------------
// PORT: control-flow sentinels mirroring the `ValueError`/`IndexError` that
// Python's `float()`/`int()`/sequence-indexing raise; caught locally to build
// `ParsingError`. Not exported.
class ValueError extends Error {
}
class IndexError extends Error {
}
/** PORT: `str.split()` with no args — split on runs of whitespace, drop empties. */
function pySplit(s) {
    const t = s.trim();
    if (t === "")
        return [];
    return t.split(/\s+/);
}
/** PORT: `str.strip(chars)` — strip the given characters from both ends. */
function pyStrip(s, chars) {
    let start = 0;
    let end = s.length;
    while (start < end && chars.includes(s[start]))
        start++;
    while (end > start && chars.includes(s[end - 1]))
        end--;
    return s.slice(start, end);
}
/** PORT: sequence `seq[i]` with Python semantics (negative index, IndexError). */
function pyIndex(seq, i) {
    let idx = i;
    if (idx < 0)
        idx += seq.length;
    if (idx < 0 || idx >= seq.length)
        throw new IndexError();
    return seq[idx];
}
/** PORT: `float(str)` — raises `ValueError` on invalid input. */
function pyFloat(s) {
    const t = s.trim();
    if (/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t))
        return Number(t);
    if (/^[+-]?(inf|infinity|nan)$/i.test(t)) {
        return Number(t.replace(/infinity/i, "Infinity"));
    }
    throw new ValueError();
}
/** PORT: `int(str)` (base 10) — raises `ValueError` on invalid input. */
function pyInt(s) {
    const t = s.trim();
    if (!/^[+-]?\d+$/.test(t))
        throw new ValueError();
    return parseInt(t, 10);
}
/**
 * PORT: `str(float)` — see the module header note. Integral floats get a
 * trailing ".0".
 */
function floatStr(x) {
    if (Number.isFinite(x) && Number.isInteger(x) && Math.abs(x) < 1e16) {
        return `${x}.0`;
    }
    return String(x);
}
/** PORT: `str(vec.xyz)` — Python 3-tuple repr, e.g. "(1.0, 2.0, 3.0)". */
function xyzTupleRepr(v) {
    const [x, y, z] = v.xyz;
    return `(${floatStr(x)}, ${floatStr(y)}, ${floatStr(z)})`;
}
// --- STL ---------------------------------------------------------------------
/**
 * Read ascii or binary STL file content as {@link MeshTransformer} instance.
 *
 * Node-only (uses `node:fs`).
 */
export function stlReadfile(filename) {
    const buffer = nodeFs().readFileSync(filename);
    // b"solid" == [115, 111, 108, 105, 100]
    const sig = [0x73, 0x6f, 0x6c, 0x69, 0x64];
    const startsWithSolid = buffer.length >= 5 && sig.every((b, i) => buffer[i] === b);
    if (startsWithSolid) {
        // PORT: decode("ascii", errors="ignore") — drop non-ascii bytes.
        const s = asciiDecodeIgnore(buffer);
        return stlLoads(s);
    }
    return stlLoadb(buffer);
}
/**
 * Load a mesh from an ascii STL content string as {@link MeshTransformer}.
 *
 * @throws {ParsingError} vertex parsing error
 */
export function stlLoads(content) {
    // http://www.fabbers.com/tech/STL_Format#Sct_ASCII
    // This implementation is not very picky and grabs only lines which start
    // with "vertex" or "endloop" and ignores the rest.
    function parseVertex(line) {
        const data = pySplit(line);
        return new Vec3(pyFloat(pyIndex(data, 1)), pyFloat(pyIndex(data, 2)), pyFloat(pyIndex(data, 3)));
    }
    const mesh = new MeshVertexMerger();
    let face = [];
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
        const num = i + 1;
        const line = pyStrip(lines[i], " \r");
        if (line.startsWith("vertex")) {
            try {
                face.push(parseVertex(line));
            }
            catch (e) {
                if (e instanceof IndexError || e instanceof ValueError) {
                    throw new ParsingError(`STL parsing error in line ${num}: ${line}`);
                }
                throw e;
            }
        }
        else if (line.startsWith("endloop")) {
            if (face.length === 3) {
                mesh.addFace(face);
            }
            face = [];
        }
    }
    return MeshTransformer.fromBuilder(mesh);
}
/**
 * Load a mesh from binary STL data as {@link MeshTransformer}.
 *
 * @throws {ParsingError} invalid/corrupt data or not a binary STL file
 */
export function stlLoadb(buffer) {
    // http://www.fabbers.com/tech/STL_Format#Sct_ASCII
    const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
    let index = 80;
    let nFaces;
    try {
        nFaces = view.getUint32(index, true);
    }
    catch {
        throw new ParsingError("binary STL parsing error");
    }
    index += 4;
    const mesh = new MeshVertexMerger();
    for (let f = 0; f < nFaces; f++) {
        // struct.unpack_from("<12fH", buffer, index): 12 float32 + 1 uint16 = 50 bytes
        const values = [];
        try {
            for (let k = 0; k < 12; k++) {
                values.push(view.getFloat32(index + k * 4, true));
            }
        }
        catch {
            throw new ParsingError("binary STL parsing error");
        }
        index += 50;
        const v1 = new Vec3(values[3], values[4], values[5]);
        const v2 = new Vec3(values[6], values[7], values[8]);
        const v3 = new Vec3(values[9], values[10], values[11]);
        mesh.addFace([v1, v2, v3]);
    }
    return MeshTransformer.fromBuilder(mesh);
}
// --- OFF ---------------------------------------------------------------------
/**
 * Read OFF file content as {@link MeshTransformer} instance.
 *
 * Node-only (uses `node:fs`).
 */
export function offReadfile(filename) {
    const content = asciiDecodeIgnore(nodeFs().readFileSync(filename));
    return offLoads(content);
}
/**
 * Load a mesh from an OFF content string as {@link MeshTransformer}.
 *
 * @throws {ParsingError} vertex or face parsing error
 */
export function offLoads(content) {
    // https://en.wikipedia.org/wiki/OFF_(file_format)
    const mesh = new MeshVertexMerger();
    const lines = [];
    for (const raw of content.split("\n")) {
        const line = pyStrip(raw, " \n\r");
        // "OFF" in a single line
        if (line.startsWith("#") || line === "OFF" || line === "") {
            continue;
        }
        lines.push(line);
    }
    if (lines.length === 0) {
        throw new ParsingError("OFF format parsing error: no data");
    }
    if (lines[0].startsWith("OFF")) {
        // OFF v f e
        lines[0] = lines[0].slice(4);
    }
    const n = pySplit(lines[0]);
    let nVertices;
    let nFaces;
    try {
        nVertices = pyInt(pyIndex(n, 0));
        nFaces = pyInt(pyIndex(n, 1));
    }
    catch (e) {
        if (e instanceof ValueError) {
            throw new ParsingError(`OFF format parsing error: ${lines[0]}`);
        }
        throw e; // IndexError propagates, matching Python (only ValueError caught)
    }
    if (lines.length < nVertices + nFaces) {
        throw new ParsingError("OFF format parsing error: invalid data count");
    }
    for (const vertex of lines.slice(1, nVertices + 1)) {
        const v = pySplit(vertex);
        let vtx;
        try {
            vtx = new Vec3(pyFloat(pyIndex(v, 0)), pyFloat(pyIndex(v, 1)), pyFloat(pyIndex(v, 2)));
        }
        catch (e) {
            if (e instanceof ValueError || e instanceof IndexError) {
                throw new ParsingError(`OFF format vertex parsing error: ${vertex}`);
            }
            throw e;
        }
        mesh.vertices.push(vtx);
    }
    const start = nVertices + 1;
    const faceIndices = [];
    for (const face of lines.slice(start, start + nFaces)) {
        const f = pySplit(face);
        let vertexCount;
        try {
            vertexCount = pyInt(pyIndex(f, 0));
        }
        catch (e) {
            if (e instanceof ValueError) {
                throw new ParsingError(`OFF format face parsing error: ${face}`);
            }
            throw e;
        }
        for (let idx = 0; idx < vertexCount; idx++) {
            try {
                faceIndices.push(pyInt(pyIndex(f, 1 + idx)));
            }
            catch (e) {
                if (e instanceof ValueError || e instanceof IndexError) {
                    throw new ParsingError(`OFF format face index parsing error: ${face}`);
                }
                throw e;
            }
        }
        mesh.faces.push([...faceIndices]);
        faceIndices.length = 0;
    }
    return MeshTransformer.fromBuilder(mesh);
}
// --- OBJ ---------------------------------------------------------------------
/**
 * Read OBJ file content as a list of {@link MeshTransformer} instances.
 *
 * Node-only (uses `node:fs`).
 */
export function objReadfile(filename) {
    const content = asciiDecodeIgnore(nodeFs().readFileSync(filename));
    return objLoads(content);
}
/**
 * Load one or more meshes from an OBJ content string as a list of
 * {@link MeshTransformer} instances.
 *
 * @throws {ParsingError} vertex parsing error
 */
export function objLoads(content) {
    // https://en.wikipedia.org/wiki/Wavefront_.obj_file
    // This implementation is not very picky and grabs only lines which start
    // with "v", "g" or "f" and ignores the rest.
    function parseVertex(l) {
        const v = pySplit(l);
        return new Vec3(pyFloat(pyIndex(v, 0)), pyFloat(pyIndex(v, 1)), pyFloat(pyIndex(v, 2)));
    }
    function parseFace(l) {
        return pySplit(l).map((s) => pyInt(s.split("/")[0]));
    }
    const vertices = [new Vec3()]; // 1-indexed
    const meshes = [];
    let mesh = new MeshVertexMerger();
    const lines = content.split("\n");
    for (let i = 0; i < lines.length; i++) {
        const num = i + 1;
        const line = pyStrip(lines[i], " \r");
        if (line.startsWith("v")) {
            let vtx;
            try {
                vtx = parseVertex(line.slice(2));
            }
            catch (e) {
                if (e instanceof IndexError || e instanceof ValueError) {
                    throw new ParsingError(`OBJ vertex parsing error in line ${num}: ${line}`);
                }
                throw e;
            }
            vertices.push(vtx);
        }
        else if (line.startsWith("f")) {
            try {
                const indices = parseFace(line.slice(2)); // may throw ValueError
                mesh.addFace(indices.map((idx) => pyIndex(vertices, idx))); // may throw IndexError
            }
            catch (e) {
                if (e instanceof ValueError) {
                    throw new ParsingError(`OBJ face parsing error in line ${num}: ${line}`);
                }
                if (e instanceof IndexError) {
                    throw new ParsingError(`OBJ face index error (n=${vertices.length}) in line ${num}: ${line}`);
                }
                throw e;
            }
        }
        else if (line.startsWith("g") && mesh.vertices.length > 0) {
            meshes.push(MeshTransformer.fromBuilder(mesh));
            mesh = new MeshVertexMerger();
        }
    }
    if (mesh.vertices.length > 0) {
        meshes.push(MeshTransformer.fromBuilder(mesh));
    }
    return meshes;
}
// --- STL export --------------------------------------------------------------
/**
 * Returns the STL data as string for the given `mesh`. Triangulates faces
 * automatically because the STL format supports only triangles.
 */
export function stlDumps(mesh) {
    const lines = [`solid STL generated by ezdxf ${__version__}`];
    for (const face of mesh.tessellation(3)) {
        if (face.length < 3)
            continue;
        let n;
        try {
            n = normalVector3p(face[0], face[1], face[2]);
        }
        catch (e) {
            if (e instanceof ZeroDivisionError)
                continue;
            throw e;
        }
        n = n.round(8);
        lines.push(`  facet normal ${floatStr(n.x)} ${floatStr(n.y)} ${floatStr(n.z)}`);
        lines.push("    outer loop");
        for (const v of face) {
            lines.push(`      vertex ${floatStr(v.x)} ${floatStr(v.y)} ${floatStr(v.z)}`);
        }
        lines.push("    endloop");
        lines.push("  endfacet");
    }
    lines.push("endsolid\n");
    return lines.join("\n");
}
// (b"STL generated ezdxf" + b" " * 80)[:80]
const STL_SIGNATURE = (() => {
    const text = "STL generated ezdxf";
    const sig = new Uint8Array(80).fill(0x20);
    for (let i = 0; i < text.length; i++)
        sig[i] = text.charCodeAt(i);
    return sig;
})();
/** Returns the STL binary data as bytes for the given `mesh`. */
export function stlDumpb(mesh) {
    const chunks = [STL_SIGNATURE, new Uint8Array(4)];
    let count = 0;
    for (const face of mesh.tessellation(3)) {
        let n;
        try {
            n = normalVector3p(face[0], face[1], face[2]);
        }
        catch (e) {
            if (e instanceof ZeroDivisionError)
                continue;
            throw e;
        }
        count += 1;
        const values = [...n.xyz];
        for (const v of face)
            values.push(...v.xyz);
        values.push(0);
        // struct.pack("<12fH", *values)
        const chunk = new Uint8Array(50);
        const dv = new DataView(chunk.buffer);
        for (let k = 0; k < 12; k++)
            dv.setFloat32(k * 4, values[k], true);
        dv.setUint16(48, values[12], true);
        chunks.push(chunk);
    }
    // data[1] = struct.pack("<I", count)
    const countBytes = new Uint8Array(4);
    new DataView(countBytes.buffer).setUint32(0, count, true);
    chunks[1] = countBytes;
    return concatBytes(chunks);
}
// --- OFF / OBJ / OpenSCAD export ---------------------------------------------
/** Returns the OFF data as string for the given `mesh`. Supports ngons. */
export function offDumps(mesh) {
    const lines = ["OFF", `${mesh.vertices.length} ${mesh.faces.length} 0`];
    for (let v of mesh.vertices) {
        v = v.round(6);
        lines.push(`${floatStr(v.x)} ${floatStr(v.y)} ${floatStr(v.z)}`);
    }
    for (const face of mesh.openFaces()) {
        lines.push(`${face.length} ${face.map((i) => String(i)).join(" ")}`);
    }
    lines[lines.length - 1] += "\n";
    return lines.join("\n");
}
/** Returns the OBJ data as string for the given `mesh`. Supports ngons. */
export function objDumps(mesh) {
    const lines = [`# OBJ generated by ezdxf ${__version__}`];
    for (let v of mesh.vertices) {
        v = v.round(6);
        lines.push(`v ${floatStr(v.x)} ${floatStr(v.y)} ${floatStr(v.z)}`);
    }
    for (const face of mesh.openFaces()) {
        // OBJ is 1-indexed
        lines.push("f " + face.map((i) => String(i + 1)).join(" "));
    }
    lines[lines.length - 1] += "\n";
    return lines.join("\n");
}
/**
 * Returns the OpenSCAD `polyhedron` definition as string for the given `mesh`.
 * Supports ngons.
 *
 * Important: OpenSCAD requires face normals pointing inwards; use
 * {@link MeshBuilder.flipNormals} to flip them in place before exporting.
 */
export function scadDumps(mesh) {
    // polyhedron( points = [ [X0, Y0, Z0], ... ], faces = [ [P0, P1, ...], ... ], convexity = N);
    const lines = ["polyhedron(points = ["];
    for (let v of mesh.vertices) {
        v = v.round(6);
        lines.push(`  [${floatStr(v.x)}, ${floatStr(v.y)}, ${floatStr(v.z)}],`);
    }
    // OpenSCAD accepts the trailing ","
    lines.push("], faces = [");
    for (const face of mesh.openFaces()) {
        lines.push("  [" + face.map((i) => String(i)).join(", ") + "],");
    }
    // OpenSCAD accepts the trailing ","
    lines.push("], convexity = 10);\n");
    return lines.join("\n");
}
/** Returns the PLY binary data as bytes for the given `mesh`. Supports ngons. */
export function plyDumpb(mesh) {
    const wide = mesh.faces.some((f) => f.length > 255);
    const faceHdrFmt = wide
        ? "property list int int vertex_index"
        : "property list uchar int vertex_index";
    const header = encodeAscii([
        "ply",
        "format binary_little_endian 1.0",
        `comment generated by ezdxf ${__version__}`,
        `element vertex ${mesh.vertices.length}`,
        "property float x",
        "property float y",
        "property float z",
        `element face ${mesh.faces.length}`,
        faceHdrFmt,
        "end_header\n",
    ].join("\n"));
    const chunks = [header];
    for (const vertex of mesh.vertices) {
        // struct.pack("<3f", x, y, z)
        const chunk = new Uint8Array(12);
        const dv = new DataView(chunk.buffer);
        dv.setFloat32(0, vertex.x, true);
        dv.setFloat32(4, vertex.y, true);
        dv.setFloat32(8, vertex.z, true);
        chunks.push(chunk);
    }
    for (const face of mesh.openFaces()) {
        const count = face.length;
        // wide:  "<i{count}i" (int32 count + count int32)
        // narrow:"<B{count}i" (uint8 count + count int32)
        const headerSize = wide ? 4 : 1;
        const chunk = new Uint8Array(headerSize + count * 4);
        const dv = new DataView(chunk.buffer);
        if (wide)
            dv.setInt32(0, count, true);
        else
            dv.setUint8(0, count);
        for (let i = 0; i < count; i++) {
            dv.setInt32(headerSize + i * 4, face[i], true);
        }
        chunks.push(chunk);
    }
    return concatBytes(chunks);
}
// --- IFC4 --------------------------------------------------------------------
export function ifcGuid() {
    // PORT: uuid.uuid4().hex → randomUUID() without dashes.
    return guidCompress(cryptoRandomUUIDHex());
}
// PORT: exported (upstream `_guid_compress`) because the upstream test suite
// exercises it directly.
export function guidCompress(g) {
    // https://github.com/IfcOpenShell/IfcOpenShell/blob/master/src/ifcopenshell-python/ifcopenshell/guid.py#L56
    const chars = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$";
    const bs = [];
    for (let i = 0; i < g.length; i += 2) {
        bs.push(parseInt(g.slice(i, i + 2), 16));
    }
    function b64(v, size = 4) {
        const out = [];
        for (let i = 0; i < size; i++) {
            out.push(chars[Math.floor(v / 64 ** i) % 64]);
        }
        return out.reverse().join("");
    }
    const parts = [b64(bs[0], 2)];
    for (let i = 1; i < 16; i += 3) {
        parts.push(b64((bs[i] << 16) + (bs[i + 1] << 8) + bs[i + 2]));
    }
    return parts.join("");
}
// PORT: Python `enum.Enum` with string values; comparisons only, never
// serialized, so a string enum preserves the exact member values.
export var IfcEntityType;
(function (IfcEntityType) {
    IfcEntityType["POLYGON_FACE_SET"] = "POLY_FACE_SET";
    IfcEntityType["CLOSED_SHELL"] = "CLOSED_SHELL";
    IfcEntityType["OPEN_SHELL"] = "OPEN_SHELL";
})(IfcEntityType || (IfcEntityType = {}));
export class Records {
    // Record numbers are 1-based, record index in list is 0-based!
    // records[0] is record #1
    records = [];
    get lastNum() {
        // list index
        return this.records.length;
    }
    get prevNum() {
        // list index
        return this.lastNum - 1;
    }
    get nextNum() {
        // list index
        return this.lastNum + 1;
    }
    add(record, num = 0) {
        if (!record.endsWith(");")) {
            throw new Error("invalid structure");
        }
        this.records.push(record);
        if (num !== 0 && num !== this.records.length) {
            throw new ValueError("unexpected record number");
        }
        num = this.records.length;
        return `#${num}`;
    }
    addDummy() {
        this.records.push("");
    }
    get(num) {
        return this.records[num - 1];
    }
    updateAll(tag, recordNum) {
        for (let index = 0; index < this.records.length; index++) {
            if (this.records[index].includes(tag)) {
                this.updateRecord(index, tag, recordNum);
            }
        }
    }
    updateRecord(index, tag, recordNum) {
        // PORT: Python str.replace replaces every occurrence → replaceAll.
        this.records[index] = this.records[index].replaceAll(tag, recordNum);
    }
    dumps() {
        const out = [];
        this.records.forEach((data, num) => {
            if (data)
                out.push(`#${num + 1}= ${data}`);
        });
        return out.join("\n");
    }
}
/**
 * Returns the IFC4 string for the given `mesh`. The caller is responsible for
 * checking whether the mesh is a closed or open surface (e.g.
 * `mesh.diagnose().eulerCharacteristic === 2`) and picking the appropriate
 * entity type.
 */
export function ifc4Dumps(mesh, entityType = IfcEntityType.POLYGON_FACE_SET, options = {}) {
    const layer = options.layer ?? "MeshExport";
    const color = options.color ?? [1.0, 1.0, 1.0];
    if (mesh.vertices.length === 0) {
        return "";
    }
    const bbox = new BoundingBox(mesh.vertices);
    let emin = new Vec3();
    // bbox has data because mesh.vertices is non-empty (Python: assert extmin is not None)
    const extmin = bbox.extmin;
    if (extmin.x < 0 || extmin.y < 0 || extmin.z < 0) {
        // Allplan (IFC?) requires all mesh vertices in the all-positive octant
        // (non-negative). Record #27 does the final placement at the correct
        // location.
        emin = extmin;
        const t = MeshTransformer.fromBuilder(mesh);
        t.translate(-emin.x, -emin.y, -emin.z);
        mesh = t;
    }
    function makeHeader() {
        // PORT: datetime.now().isoformat()[:-7] — local time, seconds precision.
        const date = localIsoformatSeconds();
        return `ISO-10303-21;
HEADER;
FILE_DESCRIPTION(('ViewDefinition [CoordinationView_V2.0]'),'2;1');
FILE_NAME('undefined.ifc','${date}',('Undefined'),('Undefined'),'ezdxf ${__version__}','ezdxf ${__version__}','Undefined');
FILE_SCHEMA(('IFC4'));
ENDSEC;

DATA;
`;
    }
    function makePolygonFaceSet(records) {
        const entity = records.add(`IFCPOLYGONALFACESET(#${records.nextNum + 1},$,($FACES$), $);`);
        const entityNum = records.lastNum;
        const vertices = mesh.vertices.map((v) => xyzTupleRepr(v)).join(",");
        records.add(`IFCCARTESIANPOINTLIST3D((${vertices}));`);
        const faceRecords = [];
        for (const face of mesh.openFaces()) {
            const indices = face.map((i) => String(i + 1)).join(","); // 1-based indexing
            faceRecords.push(records.add(`IFCINDEXEDPOLYGONALFACE((${indices}));`));
        }
        // list index required
        records.updateRecord(entityNum - 1, "$FACES$", faceRecords.join(","));
        return entity;
    }
    function makeShell(records) {
        let entity;
        if (entityType === IfcEntityType.CLOSED_SHELL) {
            entity = records.add(`IFCFACETEDBREP(#${records.nextNum + 1});`);
            records.add("IFCCLOSEDSHELL(($FACES$));");
        }
        else if (entityType === IfcEntityType.OPEN_SHELL) {
            entity = records.add(`IFCSHELLBASEDSURFACEMODEL((#${records.nextNum + 1}));`);
            records.add("IFCOPENSHELL(($FACES$));");
        }
        else {
            throw new ValueError(`invalid entity type: ${entityType}`);
        }
        const shellNum = records.lastNum;
        // add vertices
        const firstVertex = records.nextNum;
        for (const v of mesh.vertices) {
            records.add(`IFCCARTESIANPOINT(${xyzTupleRepr(v)});`);
        }
        // add faces
        const faceRecords = [];
        for (const face of mesh.openFaces()) {
            const vertices = face.map((i) => "#" + String(firstVertex + i)).join(",");
            records.add(`IFCPOLYLOOP((${vertices}));`);
            records.add(`IFCFACEOUTERBOUND(#${records.prevNum + 1},.T.);`);
            faceRecords.push(records.add(`IFCFACE((#${records.prevNum + 1}));`));
        }
        // list index required
        records.updateRecord(shellNum - 1, "$FACES$", faceRecords.join(","));
        return entity;
    }
    function makeDataRecords() {
        const records = new Records();
        let kind;
        if (entityType === IfcEntityType.POLYGON_FACE_SET) {
            kind = "SurfaceModel";
        }
        else if (entityType === IfcEntityType.OPEN_SHELL) {
            kind = "SurfaceModel";
        }
        else if (entityType === IfcEntityType.CLOSED_SHELL) {
            kind = "Brep";
        }
        else {
            throw new ValueError(`invalid entity type: ${entityType}`);
        }
        // for simplicity the first part has absolute record numbering:
        records.add(`IFCPROJECT('${ifcGuid()}',#2,'MeshExport',$,$,$,$,(#7),#13);`, 1);
        records.add("IFCOWNERHISTORY(#3,#6,$,$,$,$,$,0);", 2);
        records.add("IFCPERSONANDORGANIZATION(#4,#5,$);", 3);
        records.add("IFCPERSON($,$,'Undefined',$,$,$,$,$);", 4);
        records.add("IFCORGANIZATION($,'Undefined',$,$,$);", 5);
        records.add(`IFCAPPLICATION(#5,'${__version__}','ezdxf','ezdxf');`, 6);
        records.add("IFCGEOMETRICREPRESENTATIONCONTEXT($,'Model',3,1.000000000000000E-05,#8,#12);", 7);
        records.add("IFCAXIS2PLACEMENT3D(#9,#10,#11);", 8);
        records.add("IFCCARTESIANPOINT((0.,0.,0.));", 9);
        records.add("IFCDIRECTION((0.,0.,1.));", 10);
        records.add("IFCDIRECTION((1.,0.,0.));", 11);
        records.add("IFCDIRECTION((1.,0.));", 12);
        records.add("IFCUNITASSIGNMENT((#14,#15,#16,#17,#18,#19));", 13);
        records.add("IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.);", 14);
        records.add("IFCSIUNIT(*,.AREAUNIT.,$,.SQUARE_METRE.);", 15);
        records.add("IFCSIUNIT(*,.VOLUMEUNIT.,$,.CUBIC_METRE.);", 16);
        records.add("IFCSIUNIT(*,.PLANEANGLEUNIT.,$,.RADIAN.);", 17);
        records.add("IFCSIUNIT(*,.TIMEUNIT.,$,.SECOND.);", 18);
        records.add("IFCSIUNIT(*,.MASSUNIT.,$,.GRAM.);", 19);
        records.add("IFCLOCALPLACEMENT($,#8);", 20);
        const building = records.add(`IFCBUILDING('${ifcGuid()}',#2,'MeshExport',$,$, #20,$,$,.ELEMENT.,$,$,$);`, 21);
        records.addDummy(); // I don't wanna redo the absolute record numbering
        const proxy = records.add(`IFCBUILDINGELEMENTPROXY('${ifcGuid()}',#2,$,$,$,#24,#29,$,$);`, 23);
        records.add("IFCLOCALPLACEMENT(#25,#26);", 24);
        records.add("IFCLOCALPLACEMENT(#20,#8);", 25);
        records.add("IFCAXIS2PLACEMENT3D(#27,#10,#28);", 26);
        records.add(`IFCCARTESIANPOINT((${floatStr(emin.x)},${floatStr(emin.y)},${floatStr(emin.z)}));`, 27);
        records.add("IFCDIRECTION((1.,0.,0.));", 28);
        records.add("IFCPRODUCTDEFINITIONSHAPE($,$,(#30));", 29);
        const shape = records.add(`IFCSHAPEREPRESENTATION(#31,'Body','${kind}',($ENTITY$));`, 30);
        records.add("IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Body','Model',*,*,*,*,#7,$,.MODEL_VIEW.,$);", 31);
        // from here on only relative record numbering:
        let entity = "#0";
        if (entityType === IfcEntityType.POLYGON_FACE_SET) {
            entity = makePolygonFaceSet(records);
        }
        else if (entityType === IfcEntityType.CLOSED_SHELL) {
            entity = makeShell(records);
        }
        else if (entityType === IfcEntityType.OPEN_SHELL) {
            entity = makeShell(records);
        }
        const colorStr = `IFCCOLOURRGB($,${color[0].toFixed(3)},${color[1].toFixed(3)},${color[2].toFixed(3)});`;
        records.add(colorStr);
        records.add(`IFCSURFACESTYLESHADING(#${records.prevNum + 1},0.);`);
        records.add(`IFCSURFACESTYLE($,.POSITIVE.,(#${records.prevNum + 1}));`);
        records.add(`IFCPRESENTATIONSTYLEASSIGNMENT((#${records.prevNum + 1}));`);
        records.add(`IFCSTYLEDITEM($ENTITY$,(#${records.prevNum + 1}),$);`);
        records.add(`IFCPRESENTATIONLAYERWITHSTYLE('${layer}',$,(${shape}),$,.T.,.F.,.F.,(#${records.nextNum + 1}));`);
        records.add(`IFCSURFACESTYLE($,.POSITIVE.,(#${records.nextNum + 1}));`);
        records.add(`IFCSURFACESTYLESHADING(#${records.nextNum + 1},0.);`);
        records.add(colorStr);
        records.add(`IFCRELCONTAINEDINSPATIALSTRUCTURE('${ifcGuid()}',#2,$,$,(${proxy}),${building});`);
        records.add(`IFCRELAGGREGATES('${ifcGuid()}',#2,$,$,#1,(${building}));`);
        records.updateAll("$ENTITY$", entity);
        return records;
    }
    const header = makeHeader();
    const data = makeDataRecords();
    return header + data.dumps() + "\nENDSEC;\nEND-ISO-10303-21;\n";
}
/**
 * Export the given `mesh` as a zip-compressed IFC4 file. The filename suffix
 * should be `.ifcZIP`. For more information see {@link ifc4Dumps}.
 *
 * Node-only (uses `node:fs` + `node:zlib`).
 *
 * @throws IO error when opening the zip-file for writing.
 */
export function exportIfcZip(filename, mesh, entityType = IfcEntityType.POLYGON_FACE_SET, options = {}) {
    const name = basename(filename) + ".ifc";
    const content = ifc4Dumps(mesh, entityType, options);
    const archive = buildZipDeflated(name, encodeAscii(content));
    nodeFs().writeFileSync(filename, archive);
}
function nodeRequire(id) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const req = globalThis.require;
    if (typeof req !== "function") {
        throw new Error(`meshex: '${id}' is only available in a Node.js environment`);
    }
    return req(id);
}
function nodeFs() {
    return nodeRequire("node:fs");
}
function nodeZlib() {
    return nodeRequire("node:zlib");
}
function basename(p) {
    const parts = p.split(/[\\/]/);
    return parts[parts.length - 1] ?? p;
}
function encodeAscii(s) {
    return new TextEncoder().encode(s);
}
/** PORT: `bytes.decode("ascii", errors="ignore")` — drop bytes >= 0x80. */
function asciiDecodeIgnore(buffer) {
    let out = "";
    for (const b of buffer) {
        if (b < 0x80)
            out += String.fromCharCode(b);
    }
    return out;
}
function cryptoRandomUUIDHex() {
    return crypto.randomUUID().replace(/-/g, "");
}
/** PORT: local `datetime.now().isoformat()` truncated to seconds precision. */
function localIsoformatSeconds() {
    const d = new Date();
    const p = (n, w = 2) => String(n).padStart(w, "0");
    return (`${p(d.getFullYear(), 4)}-${p(d.getMonth() + 1)}-${p(d.getDate())}` +
        `T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`);
}
function concatBytes(chunks) {
    let total = 0;
    for (const c of chunks)
        total += c.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
        out.set(c, offset);
        offset += c.length;
    }
    return out;
}
// CRC-32 (ISO 3309 / zip) --------------------------------------------------
const CRC32_TABLE = (() => {
    const table = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
        let c = n;
        for (let k = 0; k < 8; k++) {
            c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        }
        table[n] = c >>> 0;
    }
    return table;
})();
function crc32(data) {
    let crc = 0xffffffff;
    for (const b of data) {
        crc = CRC32_TABLE[(crc ^ b) & 0xff] ^ (crc >>> 8);
    }
    return (crc ^ 0xffffffff) >>> 0;
}
/**
 * PORT: `zipfile.ZipFile(mode="w", ZIP_DEFLATED).writestr(name, data)` — build
 * a minimal single-entry ZIP archive (local header + central directory + EOCD).
 */
function buildZipDeflated(name, data) {
    const nameBytes = encodeAscii(name);
    const compressed = nodeZlib().deflateRawSync(data);
    const crc = crc32(data);
    const method = 8; // deflate
    const localHeader = new Uint8Array(30 + nameBytes.length);
    const lh = new DataView(localHeader.buffer);
    lh.setUint32(0, 0x04034b50, true); // local file header signature
    lh.setUint16(4, 20, true); // version needed
    lh.setUint16(6, 0, true); // flags
    lh.setUint16(8, method, true); // compression method
    lh.setUint16(10, 0, true); // mod time
    lh.setUint16(12, 0x21, true); // mod date (1980-01-01)
    lh.setUint32(14, crc, true); // crc-32
    lh.setUint32(18, compressed.length, true); // compressed size
    lh.setUint32(22, data.length, true); // uncompressed size
    lh.setUint16(26, nameBytes.length, true); // filename length
    lh.setUint16(28, 0, true); // extra length
    localHeader.set(nameBytes, 30);
    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const ch = new DataView(centralHeader.buffer);
    ch.setUint32(0, 0x02014b50, true); // central dir signature
    ch.setUint16(4, 20, true); // version made by
    ch.setUint16(6, 20, true); // version needed
    ch.setUint16(8, 0, true); // flags
    ch.setUint16(10, method, true); // compression method
    ch.setUint16(12, 0, true); // mod time
    ch.setUint16(14, 0x21, true); // mod date
    ch.setUint32(16, crc, true); // crc-32
    ch.setUint32(20, compressed.length, true); // compressed size
    ch.setUint32(24, data.length, true); // uncompressed size
    ch.setUint16(28, nameBytes.length, true); // filename length
    ch.setUint16(30, 0, true); // extra length
    ch.setUint16(32, 0, true); // comment length
    ch.setUint16(34, 0, true); // disk number start
    ch.setUint16(36, 0, true); // internal attributes
    ch.setUint32(38, 0, true); // external attributes
    ch.setUint32(42, 0, true); // local header offset
    centralHeader.set(nameBytes, 46);
    const localAndData = concatBytes([localHeader, compressed]);
    const centralOffset = localAndData.length;
    const centralSize = centralHeader.length;
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true); // EOCD signature
    ev.setUint16(4, 0, true); // disk number
    ev.setUint16(6, 0, true); // disk with central dir
    ev.setUint16(8, 1, true); // entries on this disk
    ev.setUint16(10, 1, true); // total entries
    ev.setUint32(12, centralSize, true); // central dir size
    ev.setUint32(16, centralOffset, true); // central dir offset
    ev.setUint16(20, 0, true); // comment length
    return concatBytes([localAndData, centralHeader, eocd]);
}
