//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/dbg.py — the ACIS debugger / inspection helpers.
//
// PORT: Python `vars(entity).values()` filtered to AcisEntity == entity.entities().
// `vars(entity).items()` (all own attributes) == Object.entries(entity).
import { NONE_REF, Face, Vertex, } from "./entities.js";
import * as sab from "./sab.js";
import { Tags, ParsingError } from "./const.js";
export class AcisDebugger {
    _nextId;
    _root;
    entities = new Map();
    constructor(root = NONE_REF, startId = 1) {
        this._nextId = startId - 1;
        this._root = root;
        if (!root.isNone) {
            this._storeEntities(root);
        }
    }
    get root() {
        return this._root;
    }
    _getId() {
        this._nextId += 1;
        return this._nextId;
    }
    _storeEntities(entity) {
        if (!entity.isNone && entity.id === -1) {
            entity.id = this._getId();
        }
        this.entities.set(entity.id, entity);
        for (const e of entity.entities()) {
            if (e.id === -1) {
                this._storeEntities(e);
            }
        }
    }
    setEntities(entity) {
        this.entities.clear();
        this._root = entity;
        this._storeEntities(entity);
    }
    *walk(root = NONE_REF) {
        const done = new Set();
        const _walk = function* (entity) {
            if (entity.isNone) {
                return;
            }
            yield entity;
            done.add(entity.id);
            for (const e of entity.entities()) {
                if (!done.has(e.id)) {
                    yield* _walk(e);
                }
            }
        };
        if (root.isNone) {
            root = this._root;
        }
        yield* _walk(root);
    }
    *filter(func, entity = NONE_REF) {
        if (entity.isNone) {
            entity = this._root;
        }
        for (const e of this.walk(entity)) {
            if (func(e)) {
                yield e;
            }
        }
    }
    *filterType(name, entity = NONE_REF) {
        if (entity.isNone) {
            entity = this._root;
        }
        for (const e of this.walk(entity)) {
            if (e.type === name) {
                yield e;
            }
        }
    }
    static *entityAttributes(entity, indent = 0) {
        const indentStr = " ".repeat(indent);
        for (const [name, data] of Object.entries(entity)) {
            if (name === "id") {
                continue;
            }
            yield `${indentStr}${name}: ${String(data)}`;
        }
    }
    *faceLinkStructure(face, indent = 0) {
        const indentStr = " ".repeat(indent);
        while (!face.isNone) {
            const partnerFaces = [...AcisDebugger.partnerFaces(face)];
            let error = "";
            const linkedPartnerFaces = [];
            const unlinkedPartnerFaces = [];
            for (const pfaceId of partnerFaces) {
                const pface = this.entities.get(pfaceId);
                if (pface === undefined) {
                    error += ` face ${pfaceId} does not exist;`;
                }
                if (pface instanceof Face) {
                    const reverseFaces = [...AcisDebugger.partnerFaces(pface)];
                    if (reverseFaces.includes(face.id)) {
                        linkedPartnerFaces.push(pfaceId);
                    }
                    else {
                        unlinkedPartnerFaces.push(pfaceId);
                    }
                }
                else {
                    error += ` entity ${pfaceId} is not a face;`;
                }
            }
            if (unlinkedPartnerFaces.length) {
                error = `unlinked partner faces: ${JSON.stringify(unlinkedPartnerFaces)} ${error}`;
            }
            yield `${indentStr}${face.toString()} >> ${JSON.stringify(partnerFaces)} ${error}`;
            face = face.nextFace;
        }
    }
    static *partnerFaces(face) {
        const coedges = [];
        let loop = face.loop;
        while (!loop.isNone) {
            for (const co of loop.coedges()) {
                coedges.push(co);
            }
            loop = loop.nextLoop;
        }
        for (const coedge of coedges) {
            for (const partnerCoedge of coedge.partnerCoedges()) {
                yield partnerCoedge.loop.face.id;
            }
        }
    }
    static coedgeStructure(face, ident = 4) {
        const lines = [];
        const coedges = [];
        let loop = face.loop;
        while (!loop.isNone) {
            for (const co of loop.coedges()) {
                coedges.push(co);
            }
            loop = loop.nextLoop;
        }
        for (const coedge of coedges) {
            const edge1 = coedge.edge;
            const sense1 = coedge.sense;
            lines.push(`Coedge=${coedge.id} edge=${edge1.id} sense=${sense1}`);
            for (const partnerCoedge of coedge.partnerCoedges()) {
                const edge2 = partnerCoedge.edge;
                const sense2 = partnerCoedge.sense;
                lines.push(`    Partner Coedge=${partnerCoedge.id} edge=${edge2.id} sense=${sense2}`);
            }
        }
        const identStr = " ".repeat(ident);
        return lines.map((line) => identStr + line);
    }
    static loopVertices(loop, indent = 0) {
        const indentStr = " ".repeat(indent);
        return `${indentStr}${loop.toString()} >> ${JSON.stringify([...AcisDebugger.loopEdges(loop)])}`;
    }
    static *loopEdges(loop) {
        let coedge = loop.coedge;
        const first = coedge;
        while (!coedge.isNone) {
            const edge = coedge.edge;
            const sv = edge.startVertex;
            const ev = edge.endVertex;
            if (coedge.sense) {
                yield [ev.id, sv.id];
            }
            else {
                yield [sv.id, ev.id];
            }
            coedge = coedge.nextCoedge;
            if (coedge === first) {
                break;
            }
        }
    }
    *vertexToEdgeRelation() {
        for (const vertex of this.entities.values()) {
            if (!(vertex instanceof Vertex)) {
                continue;
            }
            const edge = vertex.edge;
            const sv = edge.startVertex;
            const ev = edge.endVertex;
            yield `${vertex.toString()}: parent edge is ${edge.id}; ${sv.id} => ${ev.id}; ${edge.curve.toString()}`;
        }
    }
    isManifold() {
        for (const coedge of this.filterType("coedge")) {
            if (coedge.partnerCoedges().length > 1) {
                return false;
            }
        }
        return true;
    }
}
export function* dumpSabAsText(data) {
    const entityData = function* (e) {
        for (const token of e) {
            const name = Tags[token.tag];
            yield `${name} = ${String(token.value)}`;
        }
    };
    const decoder = new sab.Decoder(data);
    const header = decoder.readHeader();
    yield* header.dumps();
    let index = 0;
    try {
        for (const record of decoder.readRecords()) {
            yield `--------------------- record: ${index}`;
            yield* entityData(record);
            index += 1;
        }
    }
    catch (e) {
        if (e instanceof ParsingError) {
            yield e.message;
        }
        else {
            throw e;
        }
    }
}
