//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/sat.py — the SAT (text) format parser and exporter.

import * as const_ from "./const.js";
import { ParsingError, InvalidLinkStructure, floatToStr } from "./const.js";
// Re-export so `sat.ParsingError` matches upstream (Python `from .const import`).
export { ParsingError } from "./const.js";
import { AcisHeader, strptime } from "./hdr.js";
import {
  AbstractEntity,
  AbstractBuilder,
  DataLoader,
  DataExporter,
  EntityExporter,
} from "./abstract.js";
import type { AcisEntity } from "./entities.js";
import type { Vec3 } from "../math/vector.js";

/** A SAT record is a list of string tokens. */
export type SatRecord = string[];

/** Data token stored in a SatEntity: a raw string or a pointer to a SatEntity. */
export type SatData = string | SatEntity;

/** Low level representation of an ACIS entity (node). */
export class SatEntity extends AbstractEntity {
  attrPtr: string;
  data: SatData[];
  attributes!: SatEntity;

  constructor(name: string, attrPtr = "$-1", id = -1, data?: SatData[]) {
    super();
    this.name = name;
    this.attrPtr = attrPtr;
    this.id = id;
    this.data = data ?? [];
  }

  override toString(): string {
    return `${this.name}(${this.id})`;
  }
}

export const NULL_PTR = new SatEntity("null-ptr", "$-1", -1, []);

/**
 * Factory to create new ACIS entities.
 *
 * @param name entity type
 * @param attributes reference to the entity attributes or {@link NULL_PTR}.
 * @param id unique entity id as integer or -1
 * @param data generic data container as list
 */
export function newEntity(
  name: string,
  attributes: SatEntity = NULL_PTR,
  id = -1,
  data?: SatData[],
): SatEntity {
  const e = new SatEntity(name, "$-1", id, data);
  e.attributes = attributes;
  return e;
}

/** Returns ``true`` if the string `s` represents an entity pointer. */
export function isPtr(s: string): boolean {
  return s.length > 0 && s[0] === "$";
}

export function resolveStrPointers(entities: SatEntity[]): SatEntity[] {
  const ptr = (s: string): SatEntity => {
    const num = parseInt(s.slice(1), 10);
    if (num === -1) {
      return NULL_PTR;
    }
    return entities[num]!;
  };

  for (const entity of entities) {
    entity.attributes = ptr(entity.attrPtr);
    entity.attrPtr = "$-1";
    const data: SatData[] = [];
    for (const token of entity.data) {
      if (typeof token === "string" && isPtr(token)) {
        data.push(ptr(token));
      } else {
        data.push(token);
      }
    }
    entity.data = data;
  }
  return entities;
}

export class SatDataLoader extends DataLoader {
  data: SatData[];
  index = 0;

  constructor(data: SatData[], version: number) {
    super();
    this.version = version;
    this.data = data;
  }

  hasData(): boolean {
    return this.index <= this.data.length;
  }

  readInt(skipSat?: number): number {
    if (skipSat !== undefined) {
      return skipSat;
    }
    const entry = this.data[this.index];
    const value = Number(entry);
    if (typeof entry !== "string" || !Number.isInteger(value) || entry.trim() === "") {
      throw new ParsingError(`expected integer, got ${String(entry)}`);
    }
    this.index += 1;
    return value;
  }

  readDouble(): number {
    const entry = this.data[this.index];
    const value = Number(entry);
    if (typeof entry !== "string" || entry.trim() === "" || Number.isNaN(value)) {
      throw new ParsingError(`expected double, got ${String(entry)}`);
    }
    this.index += 1;
    return value;
  }

  readInterval(): number {
    const finite = this.readBool("F", "I");
    if (finite) {
      return this.readDouble();
    }
    return Infinity;
  }

  readVec3(): [number, number, number] {
    const x = this.readDouble();
    const y = this.readDouble();
    const z = this.readDouble();
    return [x, y, z];
  }

  readBool(trueStr: string, falseStr: string): boolean {
    const value = this.data[this.index];
    if (value === trueStr) {
      this.index += 1;
      return true;
    } else if (value === falseStr) {
      this.index += 1;
      return false;
    }
    throw new ParsingError(
      `expected bool string '${trueStr}' or '${falseStr}', got ${String(value)}`,
    );
  }

  readStr(): string {
    const value = this.data[this.index];
    if (
      this.version < const_.Features.AT ||
      (typeof value === "string" && value.startsWith("@"))
    ) {
      this.index += 2;
      return this.data[this.index - 1] as string;
    }
    throw new ParsingError(`expected string, got ${String(value)}`);
  }

  readPtr(): AbstractEntity {
    const entity = this.data[this.index];
    if (entity instanceof AbstractEntity) {
      this.index += 1;
      return entity;
    }
    throw new ParsingError(`expected pointer, got ${typeof entity}`);
  }

  readTransform(): number[] {
    // 4th column is not stored. Read only the matrix values; the additional
    // data are only hints for the kernel (rotation, reflection, scaling...).
    const out: number[] = [];
    for (let i = 0; i < 12; i++) {
      out.push(this.readDouble());
    }
    return out;
  }
}

/** Low level data structure to manage ACIS SAT data files. */
export class SatBuilder extends AbstractBuilder<SatEntity> {
  constructor() {
    super();
    this.header = new AcisHeader();
    this.bodies = [];
    this.entities = [];
  }

  /**
   * Returns the text representation of the ACIS file as list of strings without
   * line endings.
   */
  dumpSat(): string[] {
    this.reorderRecords();
    this.header.nEntities = this.bodies.length + (this.header.hasAsmHeader ? 1 : 0);
    if (this.header.version === 700) {
      this.header.nRecords = 0; // ignored for old versions
    } else {
      this.header.nRecords = this.entities.length;
    }
    const data = this.header.dumps();
    for (const rec of buildStrRecords(this.entities, this.header.version)) {
      data.push(rec);
    }
    data.push(this.header.satEndMarker());
    return data;
  }

  /** Reset entities and bodies list. (internal API) */
  setEntities(entities: SatEntity[]): void {
    this.bodies = entities.filter((e) => e.name === "body");
    this.entities = entities;
  }
}

export class SatExporter extends EntityExporter<SatEntity> {
  makeRecord(entity: AcisEntity): SatEntity {
    const record = new SatEntity(entity.type, "$-1", entity.id);
    record.attributes = NULL_PTR;
    return record;
  }

  makeDataExporter(record: SatEntity): DataExporter {
    return new SatDataExporter(this, record.data);
  }

  dumpSat(): string[] {
    const builder = new SatBuilder();
    builder.header = this.header;
    builder.setEntities(this.exportRecords());
    return builder.dumpSat();
  }
}

export function* buildStrRecords(
  entities: SatEntity[],
  version: number,
): IterableIterator<string> {
  const ptrStr = (e: SatEntity): string => {
    if (e === NULL_PTR) {
      return "$-1";
    }
    const idx = entities.indexOf(e);
    if (idx === -1) {
      throw new InvalidLinkStructure(
        `entity ${e.toString()} not in record storage`,
      );
    }
    return `$${idx}`;
  };

  for (const entity of entities) {
    const tokens: string[] = [entity.name];
    tokens.push(ptrStr(entity.attributes));
    if (version >= 700) {
      tokens.push(String(entity.id));
    }
    for (const data of entity.data) {
      if (data instanceof SatEntity) {
        tokens.push(ptrStr(data));
      } else {
        tokens.push(String(data));
      }
    }
    tokens.push("#");
    yield tokens.join(" ");
  }
}

export function* parseHeaderStr(s: string): IterableIterator<string> {
  let num = "";
  let collect = 0;
  let token = "";
  for (const c of s.replace(/\s+$/, "")) {
    if (collect > 0) {
      token += c;
      collect -= 1;
      if (collect === 0) {
        yield token;
        token = "";
      }
    } else if (c === "@") {
      continue;
    } else if ("0123456789".includes(c)) {
      num += c;
    } else if (c === " " && num) {
      collect = parseInt(num, 10);
      num = "";
    }
  }
}

export function parseHeader(data: readonly string[]): [AcisHeader, string[]] {
  const header = new AcisHeader();
  let tokens = data[0]!.split(/\s+/).filter((t) => t.length > 0);
  header.version = parseInt(tokens[0]!, 10);
  // try: n_records, n_entities, flags  (except IndexError/ValueError: pass)
  const n1 = Number(tokens[1]);
  const n2 = Number(tokens[2]);
  const n3 = Number(tokens[3]);
  if (
    tokens[1] !== undefined &&
    tokens[2] !== undefined &&
    tokens[3] !== undefined &&
    Number.isInteger(n1) &&
    Number.isInteger(n2) &&
    Number.isInteger(n3)
  ) {
    header.nRecords = n1;
    header.nEntities = n2;
    header.flags = n3;
  }
  const htokens = [...parseHeaderStr(data[1]!)];
  if (htokens[0] !== undefined) {
    header.productId = htokens[0];
  }
  if (htokens[1] !== undefined) {
    header.acisVersion = htokens[1];
  }
  if (htokens.length > 2) {
    try {
      // Sat Jan  1 10:00:00 2022
      header.creationDate = strptime(htokens[2]!);
    } catch {
      // ignore ValueError
    }
  }
  tokens = data[2]!.split(/\s+/).filter((t) => t.length > 0);
  const u = Number(tokens[0]);
  if (tokens[0] !== undefined && !Number.isNaN(u)) {
    header.unitsInMm = u;
  }
  return [header, data.slice(3)];
}

function* _filterRecords(data: readonly string[]): IterableIterator<string> {
  for (const line of data) {
    if (
      line.startsWith(const_.END_OF_ACIS_DATA_SAT) ||
      line.startsWith(const_.BEGIN_OF_ACIS_HISTORY_DATA)
    ) {
      return;
    }
    yield line;
  }
}

export function* mergeRecordStrings(
  data: readonly string[],
): IterableIterator<string> {
  const mergedData = [..._filterRecords(data)].join(" ");
  for (let record of mergedData.split("#")) {
    record = record.trim();
    if (record) {
      yield record;
    }
  }
}

export function parseRecords(data: readonly string[]): SatRecord[] {
  let expectedSeqNum = 0;
  const records: SatRecord[] = [];
  for (const line of mergeRecordStrings(data)) {
    const tokens: SatRecord = line.split(/\s+/).filter((t) => t.length > 0);
    const firstToken = tokens[0]!.trim();
    if (firstToken.startsWith("-")) {
      const num = -parseInt(firstToken, 10);
      if (num !== expectedSeqNum) {
        throw new ParsingError("non-continuous sequence numbers not supported");
      }
      tokens.shift();
    }
    records.push(tokens);
    expectedSeqNum += 1;
  }
  return records;
}

export function buildEntities(
  records: readonly SatRecord[],
  version: number,
): SatEntity[] {
  const entities: SatEntity[] = [];
  for (const record of records) {
    const name = record[0]!;
    const attr = record[1]!;
    let id_ = -1;
    let data: SatData[];
    if (version >= 700) {
      id_ = parseInt(record[2]!, 10);
      data = record.slice(3);
    } else {
      data = record.slice(2);
    }
    entities.push(new SatEntity(name, attr, id_, data));
  }
  return entities;
}

/**
 * Returns the {@link SatBuilder} for the ACIS SAT file content given as string
 * or list of strings.
 */
/** PORT: Python `str.splitlines()` — drops a single trailing newline's empty. */
export function splitlines(s: string): string[] {
  const lines = s.split(/\r\n|\r|\n/);
  if (lines.length > 0 && lines[lines.length - 1] === "") {
    lines.pop();
  }
  return lines;
}

export function parseSat(s: string | readonly string[]): SatBuilder {
  const data: string[] = typeof s === "string" ? splitlines(s) : [...s];
  const builder = new SatBuilder();
  const [header, rest] = parseHeader(data);
  builder.header = header;
  const records = parseRecords(rest);
  const entities = buildEntities(records, header.version);
  builder.setEntities(resolveStrPointers(entities));
  return builder;
}

export class SatDataExporter extends DataExporter {
  exporter: SatExporter;
  data: SatData[];

  constructor(exporter: SatExporter, data: SatData[]) {
    super();
    this.version = exporter.version;
    this.exporter = exporter;
    this.data = data;
  }

  writeInt(value: number, skipSat = false): void {
    if (!skipSat) {
      this.data.push(String(value));
    }
  }

  writeDouble(value: number): void {
    this.data.push(floatToStr(value));
  }

  writeInterval(value: number): void {
    if (!Number.isFinite(value)) {
      this.data.push("I"); // infinite
    } else {
      this.data.push("F"); // finite
      this.writeDouble(value);
    }
  }

  writeLocVec3(value: Vec3): void {
    this.writeDouble(value.x);
    this.writeDouble(value.y);
    this.writeDouble(value.z);
  }

  writeDirVec3(value: Vec3): void {
    this.writeDouble(value.x);
    this.writeDouble(value.y);
    this.writeDouble(value.z);
  }

  writeBool(value: boolean, trueStr: string, falseStr: string): void {
    this.data.push(value ? trueStr : falseStr);
  }

  writeStr(value: string): void {
    this.data.push(`@${value.length}`);
    this.data.push(String(value));
  }

  writeLiteralStr(value: string): void {
    this.writeStr(value); // just for SAB files important
  }

  writePtr(entity: AcisEntity): void {
    let record: SatEntity = NULL_PTR;
    if (!entity.isNone) {
      record = this.exporter.getRecord(entity);
    }
    this.data.push(record);
  }

  writeTransform(data: string[]): void {
    this.data.push(...data);
  }
}
