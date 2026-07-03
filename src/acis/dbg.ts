//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/dbg.py — the ACIS debugger / inspection helpers.
//
// PORT: Python `vars(entity).values()` filtered to AcisEntity == entity.entities().
// `vars(entity).items()` (all own attributes) == Object.entries(entity).

import {
  AcisEntity,
  NONE_REF,
  Face,
  Coedge,
  Loop,
  Vertex,
  Edge,
} from "./entities.js";
import * as sab from "./sab.js";
import { Tags, ParsingError } from "./const.js";

export class AcisDebugger {
  private _nextId: number;
  private _root: AcisEntity;
  entities = new Map<number, AcisEntity>();

  constructor(root: AcisEntity = NONE_REF, startId = 1) {
    this._nextId = startId - 1;
    this._root = root;
    if (!root.isNone) {
      this._storeEntities(root);
    }
  }

  get root(): AcisEntity {
    return this._root;
  }

  private _getId(): number {
    this._nextId += 1;
    return this._nextId;
  }

  private _storeEntities(entity: AcisEntity): void {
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

  setEntities(entity: AcisEntity): void {
    this.entities.clear();
    this._root = entity;
    this._storeEntities(entity);
  }

  *walk(root: AcisEntity = NONE_REF): IterableIterator<AcisEntity> {
    const done = new Set<number>();
    const _walk = function* (entity: AcisEntity): IterableIterator<AcisEntity> {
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

  *filter(
    func: (e: AcisEntity) => boolean,
    entity: AcisEntity = NONE_REF,
  ): IterableIterator<AcisEntity> {
    if (entity.isNone) {
      entity = this._root;
    }
    for (const e of this.walk(entity)) {
      if (func(e)) {
        yield e;
      }
    }
  }

  *filterType(
    name: string,
    entity: AcisEntity = NONE_REF,
  ): IterableIterator<AcisEntity> {
    if (entity.isNone) {
      entity = this._root;
    }
    for (const e of this.walk(entity)) {
      if (e.type === name) {
        yield e;
      }
    }
  }

  static *entityAttributes(
    entity: AcisEntity,
    indent = 0,
  ): IterableIterator<string> {
    const indentStr = " ".repeat(indent);
    for (const [name, data] of Object.entries(entity)) {
      if (name === "id") {
        continue;
      }
      yield `${indentStr}${name}: ${String(data)}`;
    }
  }

  *faceLinkStructure(face: AcisEntity, indent = 0): IterableIterator<string> {
    const indentStr = " ".repeat(indent);
    while (!face.isNone) {
      const partnerFaces = [...AcisDebugger.partnerFaces(face as Face)];
      let error = "";
      const linkedPartnerFaces: number[] = [];
      const unlinkedPartnerFaces: number[] = [];
      for (const pfaceId of partnerFaces) {
        const pface = this.entities.get(pfaceId);
        if (pface === undefined) {
          error += ` face ${pfaceId} does not exist;`;
        }
        if (pface instanceof Face) {
          const reverseFaces = [...AcisDebugger.partnerFaces(pface)];
          if (reverseFaces.includes((face as Face).id)) {
            linkedPartnerFaces.push(pfaceId);
          } else {
            unlinkedPartnerFaces.push(pfaceId);
          }
        } else {
          error += ` entity ${pfaceId} is not a face;`;
        }
      }
      if (unlinkedPartnerFaces.length) {
        error = `unlinked partner faces: ${JSON.stringify(unlinkedPartnerFaces)} ${error}`;
      }
      yield `${indentStr}${face.toString()} >> ${JSON.stringify(partnerFaces)} ${error}`;
      face = (face as Face).nextFace;
    }
  }

  static *partnerFaces(face: Face): IterableIterator<number> {
    const coedges: Coedge[] = [];
    let loop = face.loop;
    while (!loop.isNone) {
      for (const co of (loop as Loop).coedges()) {
        coedges.push(co);
      }
      loop = (loop as Loop).nextLoop;
    }
    for (const coedge of coedges) {
      for (const partnerCoedge of coedge.partnerCoedges()) {
        yield ((partnerCoedge.loop as Loop).face as Face).id;
      }
    }
  }

  static coedgeStructure(face: Face, ident = 4): string[] {
    const lines: string[] = [];
    const coedges: Coedge[] = [];
    let loop = face.loop;
    while (!loop.isNone) {
      for (const co of (loop as Loop).coedges()) {
        coedges.push(co);
      }
      loop = (loop as Loop).nextLoop;
    }
    for (const coedge of coedges) {
      const edge1 = coedge.edge;
      const sense1 = coedge.sense;
      lines.push(`Coedge=${coedge.id} edge=${edge1.id} sense=${sense1}`);
      for (const partnerCoedge of coedge.partnerCoedges()) {
        const edge2 = partnerCoedge.edge;
        const sense2 = partnerCoedge.sense;
        lines.push(
          `    Partner Coedge=${partnerCoedge.id} edge=${edge2.id} sense=${sense2}`,
        );
      }
    }
    const identStr = " ".repeat(ident);
    return lines.map((line) => identStr + line);
  }

  static loopVertices(loop: Loop, indent = 0): string {
    const indentStr = " ".repeat(indent);
    return `${indentStr}${loop.toString()} >> ${JSON.stringify([...AcisDebugger.loopEdges(loop)])}`;
  }

  static *loopEdges(loop: Loop): IterableIterator<number[]> {
    let coedge = loop.coedge;
    const first = coedge;
    while (!coedge.isNone) {
      const edge = (coedge as Coedge).edge as Edge;
      const sv = edge.startVertex;
      const ev = edge.endVertex;
      if ((coedge as Coedge).sense) {
        yield [ev.id, sv.id];
      } else {
        yield [sv.id, ev.id];
      }
      coedge = (coedge as Coedge).nextCoedge;
      if (coedge === first) {
        break;
      }
    }
  }

  *vertexToEdgeRelation(): IterableIterator<string> {
    for (const vertex of this.entities.values()) {
      if (!(vertex instanceof Vertex)) {
        continue;
      }
      const edge = vertex.edge as Edge;
      const sv = edge.startVertex;
      const ev = edge.endVertex;
      yield `${vertex.toString()}: parent edge is ${edge.id}; ${sv.id} => ${ev.id}; ${edge.curve.toString()}`;
    }
  }

  isManifold(): boolean {
    for (const coedge of this.filterType("coedge")) {
      if ((coedge as Coedge).partnerCoedges().length > 1) {
        return false;
      }
    }
    return true;
  }
}

export function* dumpSabAsText(data: Uint8Array): IterableIterator<string> {
  const entityData = function* (e: sab.SabRecord): IterableIterator<string> {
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
  } catch (e) {
    if (e instanceof ParsingError) {
      yield e.message;
    } else {
      throw e;
    }
  }
}
