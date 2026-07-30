//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/entities.py — the high level ACIS entity object model plus
// the load / export_sat / export_sab entry points.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * Python `type` is a class attribute read both as `Cls.type` (register) and
//   `instance.type` (polymorphic). Here each class carries a `static type` and
//   the base defines an instance getter that reads `this.constructor.type`.
// * `entity.entities()` mirrors Python `vars(self)` filtered to AcisEntity
//   values: own enumerable properties holding a real (non-NONE) AcisEntity.
//   Entity-typed fields default to NONE_REF (a NoneEntity, not an AcisEntity),
//   so unset links are filtered out exactly like Python's instance-dict.
// * `@register` decorator -> explicit `register(Cls)` calls after each class.
// * `@abc.abstractmethod evaluate` is only a marker in upstream (the classes do
//   not use ABCMeta and are instantiable); the base implementations throw since
//   they are never invoked on bare Surface/Curve entities.
import { Matrix44 } from "../math/matrix44.js";
import { Vec3, NULLVEC } from "../math/vector.js";
import { pyRound } from "../python.js";
import * as const_ from "./const.js";
import { Features } from "./const.js";
import * as sab from "./sab.js";
import * as sat from "./sat.js";
import * as hdr from "./hdr.js";
export const ENTITY_TYPES = new Map();
const INF = Infinity;
/**
 * Returns a list of {@link Body} entities from SAT or SAB data. Accepts SAT
 * data as a single string or a sequence of strings and SAB data as bytes.
 */
export function load(data) {
    if (data instanceof Uint8Array) {
        return SabLoader.load(data);
    }
    return SatLoader.load(data);
}
/**
 * Export one or more {@link Body} entities as text based SAT data. ACIS version
 * 700 is sufficient for DXF R2000-R2010, later DXF versions require SAB data.
 */
export function exportSat(bodies, version = const_.DEFAULT_SAT_VERSION) {
    if (version < const_.MIN_EXPORT_VERSION) {
        throw new const_.ExportError(`invalid ACIS version: ${version}`);
    }
    const exporter = new sat.SatExporter(setupExportHeader(version));
    exporter.header.asmEndMarker = false;
    for (const body of bodies) {
        exporter.export(body);
    }
    return exporter.dumpSat();
}
/**
 * Export one or more {@link Body} entities as binary encoded SAB data. ACIS
 * version 21800 is sufficient for DXF R2013 and R2018.
 */
export function exportSab(bodies, version = const_.DEFAULT_SAB_VERSION) {
    if (version < const_.MIN_EXPORT_VERSION) {
        throw new const_.ExportError(`invalid ACIS version: ${version}`);
    }
    const exporter = new sab.SabExporter(setupExportHeader(version));
    exporter.header.asmEndMarker = true;
    for (const body of bodies) {
        exporter.export(body);
    }
    return exporter.dumpSab();
}
function setupExportHeader(version) {
    if (!const_.isValidExportVersion(version)) {
        throw new const_.ExportError(`invalid export version: ${version}`);
    }
    const header = new hdr.AcisHeader();
    header.setVersion(version);
    return header;
}
export function register(cls) {
    ENTITY_TYPES.set(cls.type, cls);
    return cls;
}
export class NoneEntity {
    static type = const_.NONE_ENTITY_NAME;
    get type() {
        return this.constructor.type;
    }
    get isNone() {
        return this.type === const_.NONE_ENTITY_NAME;
    }
}
/**
 * Base ACIS entity which also represents unsupported entities. The content of
 * unsupported entities is not loaded and is lost on export, therefore exporting
 * them raises an {@link const_.ExportError}.
 */
export class AcisEntity extends NoneEntity {
    static type = "unsupported-entity";
    id = -1;
    attributes = NONE_REF;
    toString() {
        return `${this.type}(${this.id})`;
    }
    /** Load the ACIS entity content from `loader`. */
    load(loader, entityFactory) {
        this.restoreCommon(loader, entityFactory);
        this.restoreData(loader);
    }
    /** Load the common part of an ACIS entity. */
    restoreCommon(_loader, _entityFactory) { }
    /** Load the data part of an ACIS entity. */
    restoreData(_loader) { }
    /** Write the ACIS entity content to `exporter`. */
    export(exporter) {
        this.writeCommon(exporter);
        this.writeData(exporter);
    }
    /**
     * Write the common part of the ACIS entity. Exporting a Body that includes
     * unsupported entities would cause data loss or corruption.
     */
    writeCommon(_exporter) {
        throw new const_.ExportError(`unsupported entity type: ${this.type}`);
    }
    /** Write the data part of the ACIS entity. */
    writeData(_exporter) { }
    /** Yield all attributes of this entity of type AcisEntity. */
    *entities() {
        for (const value of Object.values(this)) {
            if (value instanceof AcisEntity) {
                yield value;
            }
        }
    }
}
export const NONE_REF = new NoneEntity();
export function restoreEntity(expectedType, loader, entityFactory) {
    const rawEntity = loader.readPtr();
    if (rawEntity.isNullPtr) {
        return NONE_REF;
    }
    if (rawEntity.name.endsWith(expectedType)) {
        return entityFactory(rawEntity);
    }
    throw new const_.ParsingError(`expected entity type '${expectedType}', got '${rawEntity.name}'`);
}
export class Transform extends AcisEntity {
    static type = "transform";
    matrix = new Matrix44();
    restoreData(loader) {
        const data = loader.readTransform();
        // insert values of the 4th matrix column (0, 0, 0, 1)
        data.splice(3, 0, 0.0);
        data.splice(7, 0, 0.0);
        data.splice(11, 0, 0.0);
        data.push(1.0);
        this.matrix = new Matrix44(data);
    }
    writeCommon(exporter) {
        const data = [];
        const writeDouble = (value) => {
            data.push(const_.floatToStr(value));
        };
        for (const row of this.matrix.rows()) {
            writeDouble(row[0]);
            writeDouble(row[1]);
            writeDouble(row[2]);
        }
        const testVector = new Vec3(1, 0, 0);
        const result = this.matrix.transformDirection(testVector);
        // A uniform scaling in x- y- and z-axis is assumed:
        writeDouble(pyRound(result.magnitude, 6)); // scale factor
        const isRotated = !result.normalize().isclose(testVector);
        data.push(isRotated ? "rotate" : "no_rotate");
        data.push("no_reflect");
        data.push("no_shear");
        exporter.writeTransform(data);
    }
}
export class AsmHeader extends AcisEntity {
    static type = "asmheader";
    version;
    constructor(version = "") {
        super();
        this.version = version;
    }
    restoreCommon(loader, _entityFactory) {
        this.version = loader.readStr();
    }
    writeCommon(exporter) {
        exporter.writeStr(this.version);
    }
}
export class SupportsPattern extends AcisEntity {
    pattern = NONE_REF;
    restoreCommon(loader, entityFactory) {
        if (loader.version >= Features.PATTERN) {
            this.pattern = restoreEntity("pattern", loader, entityFactory);
        }
    }
    writeCommon(exporter) {
        exporter.writePtr(this.pattern);
    }
}
export class Body extends SupportsPattern {
    static type = "body";
    lump = NONE_REF;
    wire = NONE_REF;
    transform = NONE_REF;
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.lump = restoreEntity("lump", loader, entityFactory);
        this.wire = restoreEntity("wire", loader, entityFactory);
        this.transform = restoreEntity("transform", loader, entityFactory);
    }
    writeCommon(exporter) {
        super.writeCommon(exporter);
        exporter.writePtr(this.lump);
        exporter.writePtr(this.wire);
        exporter.writePtr(this.transform);
    }
    /** Append a {@link Lump} entity as last lump. */
    appendLump(lump) {
        lump.body = this;
        if (this.lump.isNone) {
            this.lump = lump;
        }
        else {
            let currentLump = this.lump;
            while (!currentLump.nextLump.isNone) {
                currentLump = currentLump.nextLump;
            }
            currentLump.nextLump = lump;
        }
    }
    /** Returns all linked {@link Lump} entities as a list. */
    lumps() {
        const lumps = [];
        let currentLump = this.lump;
        while (!currentLump.isNone) {
            lumps.push(currentLump);
            currentLump = currentLump.nextLump;
        }
        return lumps;
    }
}
export class Wire extends SupportsPattern {
    static type = "wire";
} // not implemented
export class Pattern extends AcisEntity {
    static type = "pattern";
} // not implemented
export class Lump extends SupportsPattern {
    static type = "lump";
    nextLump = NONE_REF;
    shell = NONE_REF;
    body = NONE_REF;
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.nextLump = restoreEntity("lump", loader, entityFactory);
        this.shell = restoreEntity("shell", loader, entityFactory);
        this.body = restoreEntity("body", loader, entityFactory);
    }
    writeCommon(exporter) {
        super.writeCommon(exporter);
        exporter.writePtr(this.nextLump);
        exporter.writePtr(this.shell);
        exporter.writePtr(this.body);
    }
    /** Append a {@link Shell} entity as last shell. */
    appendShell(shell) {
        shell.lump = this;
        if (this.shell.isNone) {
            this.shell = shell;
        }
        else {
            let currentShell = this.shell;
            while (!currentShell.nextShell.isNone) {
                currentShell = currentShell.nextShell;
            }
            currentShell.nextShell = shell;
        }
    }
    /** Returns all linked {@link Shell} entities as a list. */
    shells() {
        const shells = [];
        let currentShell = this.shell;
        while (!currentShell.isNone) {
            shells.push(currentShell);
            currentShell = currentShell.nextShell;
        }
        return shells;
    }
}
export class Shell extends SupportsPattern {
    static type = "shell";
    nextShell = NONE_REF;
    subshell = NONE_REF;
    face = NONE_REF;
    wire = NONE_REF;
    lump = NONE_REF;
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.nextShell = restoreEntity("next_shell", loader, entityFactory);
        this.subshell = restoreEntity("subshell", loader, entityFactory);
        this.face = restoreEntity("face", loader, entityFactory);
        this.wire = restoreEntity("wire", loader, entityFactory);
        this.lump = restoreEntity("lump", loader, entityFactory);
    }
    writeCommon(exporter) {
        super.writeCommon(exporter);
        exporter.writePtr(this.nextShell);
        exporter.writePtr(this.subshell);
        exporter.writePtr(this.face);
        exporter.writePtr(this.wire);
        exporter.writePtr(this.lump);
    }
    /** Append a {@link Face} entity as last face. */
    appendFace(face) {
        face.shell = this;
        if (this.face.isNone) {
            this.face = face;
        }
        else {
            let currentFace = this.face;
            while (!currentFace.nextFace.isNone) {
                currentFace = currentFace.nextFace;
            }
            currentFace.nextFace = face;
        }
    }
    /** Returns all linked {@link Face} entities as a list. */
    faces() {
        const faces = [];
        let currentFace = this.face;
        while (!currentFace.isNone) {
            faces.push(currentFace);
            currentFace = currentFace.nextFace;
        }
        return faces;
    }
}
export class Subshell extends SupportsPattern {
    static type = "subshell";
} // not implemented
export class Face extends SupportsPattern {
    static type = "face";
    nextFace = NONE_REF;
    loop = NONE_REF;
    shell = NONE_REF;
    subshell = NONE_REF;
    surface = NONE_REF;
    // sense: face normal with respect to the surface
    sense = false; // True = reversed; False = forward
    doubleSided = false; // True = double (hollow body); False = single (solid body)
    containment = false; // if double_sided: True = in, False = out
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.nextFace = restoreEntity("face", loader, entityFactory);
        this.loop = restoreEntity("loop", loader, entityFactory);
        this.shell = restoreEntity("shell", loader, entityFactory);
        this.subshell = restoreEntity("subshell", loader, entityFactory);
        this.surface = restoreEntity("surface", loader, entityFactory);
        this.sense = loader.readBool("reversed", "forward");
        this.doubleSided = loader.readBool("double", "single");
        if (this.doubleSided) {
            this.containment = loader.readBool("in", "out");
        }
    }
    writeCommon(exporter) {
        super.writeCommon(exporter);
        exporter.writePtr(this.nextFace);
        exporter.writePtr(this.loop);
        exporter.writePtr(this.shell);
        exporter.writePtr(this.subshell);
        exporter.writePtr(this.surface);
        exporter.writeBool(this.sense, "reversed", "forward");
        exporter.writeBool(this.doubleSided, "double", "single");
        if (this.doubleSided) {
            exporter.writeBool(this.containment, "in", "out");
        }
    }
    /** Append a {@link Loop} entity as last loop. */
    appendLoop(loop) {
        loop.face = this;
        if (this.loop.isNone) {
            this.loop = loop;
        }
        else {
            // order of coedges is important! (right-hand rule)
            let currentLoop = this.loop;
            while (!currentLoop.nextLoop.isNone) {
                currentLoop = currentLoop.nextLoop;
            }
            currentLoop.nextLoop = loop;
        }
    }
    /** Returns all linked {@link Loop} entities as a list. */
    loops() {
        const loops = [];
        let currentLoop = this.loop;
        while (!currentLoop.isNone) {
            loops.push(currentLoop);
            currentLoop = currentLoop.nextLoop;
        }
        return loops;
    }
}
export class Surface extends SupportsPattern {
    static type = "surface";
    uBounds = [INF, INF];
    vBounds = [INF, INF];
    restoreData(loader) {
        this.uBounds = [loader.readInterval(), loader.readInterval()];
        this.vBounds = [loader.readInterval(), loader.readInterval()];
    }
    writeData(exporter) {
        exporter.writeInterval(this.uBounds[0]);
        exporter.writeInterval(this.uBounds[1]);
        exporter.writeInterval(this.vBounds[0]);
        exporter.writeInterval(this.vBounds[1]);
    }
    /** Returns the spatial location at the parametric surface for `u` and `v`. */
    evaluate(_u, _v) {
        throw new Error("abstract method");
    }
}
export class Plane extends Surface {
    static type = "plane-surface";
    origin = new Vec3(0, 0, 0);
    normal = new Vec3(0, 0, 1); // pointing outside
    uDir = new Vec3(1, 0, 0); // unit vector!
    vDir = new Vec3(0, 1, 0); // unit vector!
    // reverse_v:
    // True: "reverse_v" - the normal vector does not follow the right-hand rule
    // False: "forward_v" - the normal vector follows right-hand rule
    reverseV = false;
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.origin = new Vec3(loader.readVec3());
        this.normal = new Vec3(loader.readVec3());
        this.uDir = new Vec3(loader.readVec3());
        this.reverseV = loader.readBool("reverse_v", "forward_v");
        this.updateVDir();
    }
    writeCommon(exporter) {
        super.writeCommon(exporter);
        exporter.writeLocVec3(this.origin);
        exporter.writeDirVec3(this.normal);
        exporter.writeDirVec3(this.uDir);
        exporter.writeBool(this.reverseV, "reverse_v", "forward_v");
        // v_dir is not exported
    }
    updateVDir() {
        let vDir = this.normal.cross(this.uDir);
        if (this.reverseV) {
            vDir = vDir.negate();
        }
        this.vDir = vDir;
    }
    evaluate(u, v) {
        return this.origin.add(this.uDir.mul(u)).add(this.vDir.mul(v));
    }
}
export class Loop extends SupportsPattern {
    static type = "loop";
    nextLoop = NONE_REF;
    coedge = NONE_REF;
    face = NONE_REF; // parent/owner
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.nextLoop = restoreEntity("loop", loader, entityFactory);
        this.coedge = restoreEntity("coedge", loader, entityFactory);
        this.face = restoreEntity("face", loader, entityFactory);
    }
    writeCommon(exporter) {
        super.writeCommon(exporter);
        exporter.writePtr(this.nextLoop);
        exporter.writePtr(this.coedge);
        exporter.writePtr(this.face);
    }
    /** Set all coedges of a loop at once. */
    setCoedges(coedges, close = true) {
        // assert len(coedges) > 0
        this.coedge = coedges[0];
        const nextCoedges = coedges.slice(1);
        const prevCoedges = coedges.slice(0, -1);
        if (close) {
            nextCoedges.push(coedges[0]);
            prevCoedges.unshift(coedges[coedges.length - 1]);
        }
        else {
            nextCoedges.push(NONE_REF);
            prevCoedges.unshift(NONE_REF);
        }
        for (let i = 0; i < coedges.length; i++) {
            const coedge = coedges[i];
            coedge.loop = this;
            coedge.prevCoedge = prevCoedges[i];
            coedge.nextCoedge = nextCoedges[i];
        }
    }
    /** Returns all linked {@link Coedge} entities as a list. */
    coedges() {
        const coedges = [];
        let currentCoedge = this.coedge;
        while (!currentCoedge.isNone) {
            // open loop if none
            coedges.push(currentCoedge);
            currentCoedge = currentCoedge.nextCoedge;
            if (currentCoedge === this.coedge) {
                // circular linked list!
                break; // closed loop
            }
        }
        return coedges;
    }
}
export class Coedge extends SupportsPattern {
    static type = "coedge";
    nextCoedge = NONE_REF;
    prevCoedge = NONE_REF;
    // The partner_coedge points to the coedge of an adjacent face.
    partnerCoedge = NONE_REF;
    edge = NONE_REF;
    // sense: True = reversed; False = forward; coedge has the same direction as
    // the underlying edge
    sense = true;
    loop = NONE_REF; // parent/owner
    unknown = 0; // only in SAB file!?
    pcurve = NONE_REF;
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.nextCoedge = restoreEntity("coedge", loader, entityFactory);
        this.prevCoedge = restoreEntity("coedge", loader, entityFactory);
        this.partnerCoedge = restoreEntity("coedge", loader, entityFactory);
        this.edge = restoreEntity("edge", loader, entityFactory);
        this.sense = loader.readBool("reversed", "forward");
        this.loop = restoreEntity("loop", loader, entityFactory);
        this.unknown = loader.readInt(0);
        this.pcurve = restoreEntity("pcurve", loader, entityFactory);
    }
    writeCommon(exporter) {
        super.writeCommon(exporter);
        exporter.writePtr(this.nextCoedge);
        exporter.writePtr(this.prevCoedge);
        exporter.writePtr(this.partnerCoedge);
        exporter.writePtr(this.edge);
        exporter.writeBool(this.sense, "reversed", "forward");
        exporter.writePtr(this.loop);
        exporter.writeInt(0, true);
        exporter.writePtr(this.pcurve);
    }
    addPartnerCoedge(coedge) {
        // assert coedge.partner_coedge.is_none
        let partnerCoedge = this.partnerCoedge;
        if (partnerCoedge.isNone) {
            partnerCoedge = this;
        }
        // insert new coedge as first partner coedge:
        this.partnerCoedge = coedge;
        coedge.partnerCoedge = partnerCoedge;
        this.orderPartnerCoedges();
    }
    orderPartnerCoedges() {
        // todo: the referenced faces of non-manifold coedges have to be ordered by
        //  the right-hand rule around this edge.
    }
    /** Returns all partner coedges of this coedge without `self`. */
    partnerCoedges() {
        const coedges = [];
        let partnerCoedge = this.partnerCoedge;
        if (partnerCoedge.isNone) {
            return coedges;
        }
        for (;;) {
            coedges.push(partnerCoedge);
            partnerCoedge = partnerCoedge.partnerCoedge;
            if (partnerCoedge.isNone || partnerCoedge === this) {
                break;
            }
        }
        return coedges;
    }
}
export class Edge extends SupportsPattern {
    static type = "edge";
    // The parent edge of the start_vertex doesn't have to be this edge!
    startVertex = NONE_REF;
    startParam = 0.0;
    // The parent edge of the end_vertex doesn't have to be this edge!
    endVertex = NONE_REF;
    endParam = 0.0;
    coedge = NONE_REF;
    curve = NONE_REF;
    // sense: True = reversed; False = forward; forward: edge has the same
    // direction as the underlying curve
    sense = false;
    convexity = "unknown";
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.startVertex = restoreEntity("vertex", loader, entityFactory);
        if (loader.version >= Features.TOL_MODELING) {
            this.startParam = loader.readDouble();
        }
        this.endVertex = restoreEntity("vertex", loader, entityFactory);
        if (loader.version >= Features.TOL_MODELING) {
            this.endParam = loader.readDouble();
        }
        this.coedge = restoreEntity("coedge", loader, entityFactory);
        this.curve = restoreEntity("curve", loader, entityFactory);
        this.sense = loader.readBool("reversed", "forward");
        if (loader.version >= Features.TOL_MODELING) {
            this.convexity = loader.readStr();
        }
    }
    writeCommon(exporter) {
        // write support >= version 700 only
        super.writeCommon(exporter);
        exporter.writePtr(this.startVertex);
        exporter.writeDouble(this.startParam);
        exporter.writePtr(this.endVertex);
        exporter.writeDouble(this.endParam);
        exporter.writePtr(this.coedge);
        exporter.writePtr(this.curve);
        exporter.writeBool(this.sense, "reversed", "forward");
        exporter.writeStr(this.convexity);
    }
}
export class PCurve extends SupportsPattern {
    static type = "pcurve";
} // not implemented
export class Vertex extends SupportsPattern {
    static type = "vertex";
    edge = NONE_REF;
    refCount = 0; // only in SAB files
    point = NONE_REF;
    restoreCommon(loader, entityFactory) {
        super.restoreCommon(loader, entityFactory);
        this.edge = restoreEntity("edge", loader, entityFactory);
        this.refCount = loader.readInt(0);
        this.point = restoreEntity("point", loader, entityFactory);
    }
    writeCommon(exporter) {
        super.writeCommon(exporter);
        exporter.writePtr(this.edge);
        exporter.writeInt(this.refCount, true);
        exporter.writePtr(this.point);
    }
}
export class Curve extends SupportsPattern {
    static type = "curve";
    bounds = [INF, INF];
    restoreData(loader) {
        this.bounds = [loader.readInterval(), loader.readInterval()];
    }
    writeData(exporter) {
        exporter.writeInterval(this.bounds[0]);
        exporter.writeInterval(this.bounds[1]);
    }
    /** Returns the spatial location at the parametric curve for `param`. */
    evaluate(_param) {
        throw new Error("abstract method");
    }
}
export class StraightCurve extends Curve {
    static type = "straight-curve";
    origin = new Vec3(0, 0, 0);
    direction = new Vec3(1, 0, 0);
    restoreData(loader) {
        this.origin = new Vec3(loader.readVec3());
        this.direction = new Vec3(loader.readVec3());
        super.restoreData(loader);
    }
    writeData(exporter) {
        exporter.writeLocVec3(this.origin);
        exporter.writeDirVec3(this.direction);
        super.writeData(exporter);
    }
    evaluate(param) {
        return this.origin.add(this.direction.mul(param));
    }
}
export class Point extends SupportsPattern {
    static type = "point";
    location = NULLVEC;
    restoreData(loader) {
        this.location = new Vec3(loader.readVec3());
    }
    writeData(exporter) {
        exporter.writeLocVec3(this.location);
    }
}
// Register all supported entity types (upstream @register decorator).
for (const cls of [
    Transform,
    AsmHeader,
    Body,
    Wire,
    Pattern,
    Lump,
    Shell,
    Subshell,
    Face,
    Surface,
    Plane,
    Loop,
    Coedge,
    Edge,
    PCurve,
    Vertex,
    Curve,
    StraightCurve,
    Point,
]) {
    register(cls);
}
class FileLoader {
    records;
    entities = new Map();
    version;
    constructor(version) {
        this.version = version;
    }
    entityFactory = (rawEntity) => {
        const existing = this.entities.get(rawEntity);
        if (existing !== undefined) {
            return existing;
        }
        const Cls = ENTITY_TYPES.get(rawEntity.name) ?? AcisEntity;
        const entity = new Cls();
        this.entities.set(rawEntity, entity);
        return entity;
    };
    bodies() {
        return [...this.entities.values()].filter((e) => e instanceof Body);
    }
    loadEntities() {
        const entityFactory = this.entityFactory;
        for (const rawEntity of this.records) {
            const entity = entityFactory(rawEntity);
            entity.id = rawEntity.id;
            const attributes = rawEntity.attributes;
            if (!attributes.isNullPtr) {
                entity.attributes = entityFactory(attributes);
            }
            const dataLoader = this.makeDataLoader(rawEntity.data);
            entity.load(dataLoader, entityFactory);
        }
    }
}
class SabLoader extends FileLoader {
    constructor(data) {
        const builder = sab.parseSab(data);
        super(builder.header.version);
        this.records = builder.entities;
    }
    makeDataLoader(data) {
        return new sab.SabDataLoader(data, this.version);
    }
    static load(data) {
        const loader = new SabLoader(data);
        loader.loadEntities();
        return loader.bodies();
    }
}
class SatLoader extends FileLoader {
    constructor(data) {
        const builder = sat.parseSat(data);
        super(builder.header.version);
        this.records = builder.entities;
    }
    makeDataLoader(data) {
        return new sat.SatDataLoader(data, this.version);
    }
    static load(data) {
        const loader = new SatLoader(data);
        loader.loadEntities();
        return loader.bodies();
    }
}
