//  Copyright (c) 2022-2026, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/sab.py — the SAB (binary) format parser and exporter.
//
// PORT: Python uses `struct.pack/unpack_from`; here a DataView over a
// Uint8Array does the little-endian encoding/decoding. Token is a small class
// (Python NamedTuple) with `tag`/`value` fields compared structurally in tests.
import * as const_ from "./const.js";
import { ParsingError, Tags, InvalidLinkStructure } from "./const.js";
import { AcisHeader, strptime } from "./hdr.js";
import { AbstractEntity, DataLoader, AbstractBuilder, DataExporter, EntityExporter, } from "./abstract.js";
/** Named tuple to store tagged value tokens of the SAB format. */
export class Token {
    tag;
    value;
    constructor(tag, value) {
        this.tag = tag;
        this.value = value;
    }
    toString() {
        return `(0x${this.tag.toString(16).padStart(2, "0")}, ${String(this.value)})`;
    }
}
export class Decoder {
    data;
    index = 0;
    view;
    constructor(data) {
        this.data = data;
        this.view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    }
    get hasData() {
        return this.index < this.data.length;
    }
    readHeader() {
        const header = new AcisHeader();
        let found = false;
        for (const signature of const_.SIGNATURES) {
            if (startsWith(this.data, signature)) {
                this.index = signature.length;
                found = true;
                break;
            }
        }
        if (!found) {
            throw new ParsingError("not a SAB file");
        }
        header.version = this.readInt();
        header.nRecords = this.readInt();
        header.nEntities = this.readInt();
        header.flags = this.readInt();
        header.productId = this.readStrTag();
        header.acisVersion = this.readStrTag();
        const date = this.readStrTag();
        header.creationDate = strptime(date);
        header.unitsInMm = this.readDoubleTag();
        // tolerances are ignored
        this.readDoubleTag(); // res_tol
        this.readDoubleTag(); // nor_tol
        return header;
    }
    forward(count) {
        const pos = this.index;
        this.index += count;
        return pos;
    }
    readByte() {
        const pos = this.forward(1);
        return this.data[pos];
    }
    readBytes(count) {
        const pos = this.forward(count);
        return this.data.subarray(pos, pos + count);
    }
    readInt() {
        const pos = this.forward(4);
        return this.view.getInt32(pos, true);
    }
    readFloat() {
        const pos = this.forward(8);
        return this.view.getFloat64(pos, true);
    }
    readFloats(count) {
        const out = [];
        for (let i = 0; i < count; i++) {
            out.push(this.readFloat());
        }
        return out;
    }
    readStr(length) {
        const text = this.readBytes(length);
        return new TextDecoder().decode(text);
    }
    readStrTag() {
        const tag = this.readByte();
        if (tag !== Tags.STR) {
            throw new ParsingError("string tag (7) not found");
        }
        return this.readStr(this.readByte());
    }
    readDoubleTag() {
        const tag = this.readByte();
        if (tag !== Tags.DOUBLE) {
            throw new ParsingError("double tag (6) not found");
        }
        return this.readFloat();
    }
    readRecord() {
        const values = [];
        const entityType = [];
        let subtypeLevel = 0;
        const entityName = () => entityType.join("-");
        for (;;) {
            if (!this.hasData) {
                if (values.length) {
                    const token = values[0];
                    if (const_.DATA_END_MARKERS.includes(token.value)) {
                        return values;
                    }
                }
                throw new ParsingError("pre-mature end of data");
            }
            const tag = this.readByte();
            if (tag === Tags.INT) {
                values.push(new Token(tag, this.readInt()));
            }
            else if (tag === Tags.DOUBLE) {
                values.push(new Token(tag, this.readFloat()));
            }
            else if (tag === Tags.STR) {
                values.push(new Token(tag, this.readStr(this.readByte())));
            }
            else if (tag === Tags.POINTER) {
                values.push(new Token(tag, this.readInt()));
            }
            else if (tag === Tags.BOOL_TRUE) {
                values.push(new Token(tag, true));
            }
            else if (tag === Tags.BOOL_FALSE) {
                values.push(new Token(tag, false));
            }
            else if (tag === Tags.LITERAL_STR) {
                values.push(new Token(tag, this.readStr(this.readInt())));
            }
            else if (tag === Tags.ENTITY_TYPE_EX) {
                entityType.push(this.readStr(this.readByte()));
            }
            else if (tag === Tags.ENTITY_TYPE) {
                entityType.push(this.readStr(this.readByte()));
                values.push(new Token(tag, entityName()));
                entityType.length = 0;
            }
            else if (tag === Tags.LOCATION_VEC) {
                values.push(new Token(tag, this.readFloats(3)));
            }
            else if (tag === Tags.DIRECTION_VEC) {
                values.push(new Token(tag, this.readFloats(3)));
            }
            else if (tag === Tags.ENUM) {
                values.push(new Token(tag, this.readInt()));
            }
            else if (tag === Tags.UNKNOWN_0x17) {
                values.push(new Token(tag, this.readFloat()));
            }
            else if (tag === Tags.SUBTYPE_START) {
                subtypeLevel += 1;
                values.push(new Token(tag, subtypeLevel));
            }
            else if (tag === Tags.SUBTYPE_END) {
                values.push(new Token(tag, subtypeLevel));
                subtypeLevel -= 1;
            }
            else if (tag === Tags.RECORD_END) {
                return values;
            }
            else {
                throw new ParsingError(`unknown SAB tag: 0x${tag.toString(16)} (${tag}) in entity '${String(values[0]?.value)}'`);
            }
        }
    }
    *readRecords() {
        for (;;) {
            // PORT: Python catches IndexError from over-reads; here an over-read past
            // the DataView bounds throws a RangeError, treated the same way (stop).
            try {
                if (this.hasData) {
                    yield this.readRecord();
                }
                else {
                    return;
                }
            }
            catch (e) {
                if (e instanceof RangeError) {
                    return;
                }
                throw e;
            }
        }
    }
}
function startsWith(data, prefix) {
    if (data.length < prefix.length)
        return false;
    for (let i = 0; i < prefix.length; i++) {
        if (data[i] !== prefix[i])
            return false;
    }
    return true;
}
/** Low level representation of an ACIS entity (node). */
export class SabEntity extends AbstractEntity {
    attrPtr;
    data;
    attributes;
    constructor(name, attrPtr = -1, id = -1, data) {
        super();
        this.name = name;
        this.attrPtr = attrPtr;
        this.id = id;
        this.data = data ?? [];
    }
    toString() {
        return `${this.name}(${this.id})`;
    }
}
export const NULL_PTR = new SabEntity(const_.NULL_PTR_NAME, -1, -1, []);
export class SabDataLoader extends DataLoader {
    data;
    index = 0;
    constructor(data, version) {
        super();
        this.version = version;
        this.data = data;
    }
    hasData() {
        return this.index <= this.data.length;
    }
    readInt(_skipSat) {
        const token = this.data[this.index];
        if (token.tag === Tags.INT) {
            this.index += 1;
            return token.value;
        }
        throw new ParsingError(`expected int token, got ${token.toString()}`);
    }
    readDouble() {
        const token = this.data[this.index];
        if (token.tag === Tags.DOUBLE) {
            this.index += 1;
            return token.value;
        }
        throw new ParsingError(`expected double token, got ${token.toString()}`);
    }
    readInterval() {
        const finite = this.readBool("F", "I");
        if (finite) {
            return this.readDouble();
        }
        return Infinity;
    }
    readVec3() {
        const token = this.data[this.index];
        if (token.tag === Tags.LOCATION_VEC || token.tag === Tags.DIRECTION_VEC) {
            this.index += 1;
            return token.value;
        }
        throw new ParsingError(`expected vector token, got ${token.toString()}`);
    }
    readBool(_trueStr, _falseStr) {
        const token = this.data[this.index];
        if (token.tag === Tags.BOOL_TRUE) {
            this.index += 1;
            return true;
        }
        else if (token.tag === Tags.BOOL_FALSE) {
            this.index += 1;
            return false;
        }
        throw new ParsingError(`expected bool token, got ${token.toString()}`);
    }
    readStr() {
        const token = this.data[this.index];
        if (token.tag === Tags.STR || token.tag === Tags.LITERAL_STR) {
            this.index += 1;
            return token.value;
        }
        throw new ParsingError(`expected str token, got ${token.toString()}`);
    }
    readPtr() {
        const token = this.data[this.index];
        if (token.tag === Tags.POINTER) {
            this.index += 1;
            return token.value;
        }
        throw new ParsingError(`expected pointer token, got ${token.toString()}`);
    }
    readTransform() {
        // Transform matrix is stored as literal string like in the SAT format!
        const values = this.readStr().split(" ");
        return values.slice(0, 12).map((v) => Number(v));
    }
}
/** Low level data structure to manage ACIS SAB data files. */
export class SabBuilder extends AbstractBuilder {
    constructor() {
        super();
        this.header = new AcisHeader();
        this.bodies = [];
        this.entities = [];
    }
    /** Returns the SAB representation of the ACIS file as bytes. */
    dumpSab() {
        this.reorderRecords();
        this.header.nEntities = this.bodies.length + (this.header.hasAsmHeader ? 1 : 0);
        this.header.nRecords = 0; // is always 0
        this.header.flags = 12; // important for 21800 - meaning unknown
        const data = [this.header.dumpb()];
        const encoder = new Encoder();
        for (const record of buildSabRecords(this.entities)) {
            encoder.writeRecord(record);
        }
        data.push(...encoder.buffer);
        data.push(this.header.sabEndMarker());
        return concatBytes(data);
    }
    /** Reset entities and bodies list. (internal API) */
    setEntities(entities) {
        this.bodies = entities.filter((e) => e.name === "body");
        this.entities = entities;
    }
}
export class SabExporter extends EntityExporter {
    makeRecord(entity) {
        const record = new SabEntity(entity.type, -1, entity.id);
        record.attributes = NULL_PTR;
        return record;
    }
    makeDataExporter(record) {
        return new SabDataExporter(this, record.data);
    }
    dumpSab() {
        const builder = new SabBuilder();
        builder.header = this.header;
        builder.setEntities(this.exportRecords());
        return builder.dumpSab();
    }
}
export function* buildEntities(records, version) {
    for (const record of records) {
        // assert record[0].tag == ENTITY_TYPE
        const name = record[0].value; // 1. entity-name
        if (const_.DATA_END_MARKERS.includes(name)) {
            yield new SabEntity(name);
            return;
        }
        // assert record[1].tag == POINTER
        const attr = record[1].value; // 2. attribute record pointer
        let id_ = -1;
        let data;
        if (version >= 700) {
            // assert record[2].tag == INT
            id_ = record[2].value; // 3. int id
            data = record.slice(3);
        }
        else {
            data = record.slice(2);
        }
        yield new SabEntity(name, attr, id_, data);
    }
}
export function resolvePointers(entities) {
    const ptr = (num) => {
        if (num === -1) {
            return NULL_PTR;
        }
        return entities[num];
    };
    for (const entity of entities) {
        entity.attributes = ptr(entity.attrPtr);
        entity.attrPtr = -1;
        for (let index = 0; index < entity.data.length; index++) {
            const token = entity.data[index];
            if (token.tag === Tags.POINTER) {
                entity.data[index] = new Token(token.tag, ptr(token.value));
            }
        }
    }
    return entities;
}
/**
 * Returns the {@link SabBuilder} for the ACIS SAB file content given as bytes.
 */
export function parseSab(data) {
    const builder = new SabBuilder();
    const decoder = new Decoder(data);
    builder.header = decoder.readHeader();
    const entities = [...buildEntities(decoder.readRecords(), builder.header.version)];
    builder.setEntities(resolvePointers(entities));
    return builder;
}
export class SabDataExporter extends DataExporter {
    exporter;
    data;
    constructor(exporter, data) {
        super();
        this.version = exporter.version;
        this.exporter = exporter;
        this.data = data;
    }
    writeInt(value, _skipSat = false) {
        this.data.push(new Token(Tags.INT, value));
    }
    writeDouble(value) {
        this.data.push(new Token(Tags.DOUBLE, value));
    }
    writeInterval(value) {
        if (!Number.isFinite(value)) {
            this.data.push(new Token(Tags.BOOL_FALSE, false)); // infinite "I"
        }
        else {
            this.data.push(new Token(Tags.BOOL_TRUE, true)); // finite "F"
            this.writeDouble(value);
        }
    }
    writeLocVec3(value) {
        this.data.push(new Token(Tags.LOCATION_VEC, value));
    }
    writeDirVec3(value) {
        this.data.push(new Token(Tags.DIRECTION_VEC, value));
    }
    writeBool(value, _trueStr, _falseStr) {
        if (value) {
            this.data.push(new Token(Tags.BOOL_TRUE, true));
        }
        else {
            this.data.push(new Token(Tags.BOOL_FALSE, false));
        }
    }
    writeStr(value) {
        this.data.push(new Token(Tags.STR, value));
    }
    writeLiteralStr(value) {
        this.data.push(new Token(Tags.LITERAL_STR, value));
    }
    writePtr(entity) {
        let record = NULL_PTR;
        if (!entity.isNone) {
            record = this.exporter.getRecord(entity);
        }
        this.data.push(new Token(Tags.POINTER, record));
    }
    writeTransform(data) {
        // The last space is important!
        this.writeLiteralStr(data.join(" ") + " ");
    }
}
export function encodeEntityType(name) {
    if (name === const_.NULL_PTR_NAME) {
        throw new InvalidLinkStructure(`invalid record type: ${const_.NULL_PTR_NAME}`);
    }
    const parts = name.split("-");
    const tokens = parts
        .slice(0, -1)
        .map((part) => new Token(Tags.ENTITY_TYPE_EX, part));
    tokens.push(new Token(Tags.ENTITY_TYPE, parts[parts.length - 1]));
    return tokens;
}
export function encodeEntityPtr(entity, entities) {
    if (entity.isNullPtr) {
        return new Token(Tags.POINTER, -1);
    }
    const idx = entities.indexOf(entity);
    if (idx === -1) {
        throw new InvalidLinkStructure(`entity ${entity.toString()} not in record storage`);
    }
    return new Token(Tags.POINTER, idx);
}
export function* buildSabRecords(entities) {
    for (const entity of entities) {
        const record = [];
        record.push(...encodeEntityType(entity.name));
        // 1. attribute record pointer
        record.push(encodeEntityPtr(entity.attributes, entities));
        // 2. int id
        record.push(new Token(Tags.INT, entity.id));
        for (const token of entity.data) {
            if (token.tag === Tags.POINTER) {
                record.push(encodeEntityPtr(token.value, entities));
            }
            else if (token.tag === Tags.ENTITY_TYPE) {
                record.push(...encodeEntityType(token.value));
            }
            else {
                record.push(token);
            }
        }
        yield record;
    }
}
const END_OF_RECORD = Uint8Array.from([Tags.RECORD_END]);
const TRUE_RECORD = Uint8Array.from([Tags.BOOL_TRUE]);
const FALSE_RECORD = Uint8Array.from([Tags.BOOL_FALSE]);
const SUBTYPE_START_RECORD = Uint8Array.from([Tags.SUBTYPE_START]);
const SUBTYPE_END_RECORD = Uint8Array.from([Tags.SUBTYPE_END]);
export class Encoder {
    buffer = [];
    writeRecord(record) {
        for (const token of record) {
            this.writeToken(token);
        }
        this.buffer.push(END_OF_RECORD);
    }
    writeToken(token) {
        const tag = token.tag;
        if (tag === Tags.INT || tag === Tags.POINTER || tag === Tags.ENUM) {
            const out = new Uint8Array(5);
            out[0] = tag;
            new DataView(out.buffer).setInt32(1, token.value, true);
            this.buffer.push(out);
        }
        else if (tag === Tags.DOUBLE) {
            const out = new Uint8Array(9);
            out[0] = tag;
            new DataView(out.buffer).setFloat64(1, token.value, true);
            this.buffer.push(out);
        }
        else if (tag === Tags.STR) {
            const data = new TextEncoder().encode(token.value);
            const out = new Uint8Array(2 + data.length);
            out[0] = tag;
            out[1] = data.length;
            out.set(data, 2);
            this.buffer.push(out);
        }
        else if (tag === Tags.LITERAL_STR) {
            const data = new TextEncoder().encode(token.value);
            const out = new Uint8Array(5 + data.length);
            out[0] = tag;
            new DataView(out.buffer).setInt32(1, data.length, true);
            out.set(data, 5);
            this.buffer.push(out);
        }
        else if (tag === Tags.ENTITY_TYPE || tag === Tags.ENTITY_TYPE_EX) {
            const data = new TextEncoder().encode(token.value);
            const out = new Uint8Array(2 + data.length);
            out[0] = tag;
            out[1] = data.length;
            out.set(data, 2);
            this.buffer.push(out);
        }
        else if (tag === Tags.LOCATION_VEC || tag === Tags.DIRECTION_VEC) {
            const v = token.value;
            const out = new Uint8Array(25);
            out[0] = tag;
            const dv = new DataView(out.buffer);
            dv.setFloat64(1, v.x, true);
            dv.setFloat64(9, v.y, true);
            dv.setFloat64(17, v.z, true);
            this.buffer.push(out);
        }
        else if (tag === Tags.BOOL_TRUE) {
            this.buffer.push(TRUE_RECORD);
        }
        else if (tag === Tags.BOOL_FALSE) {
            this.buffer.push(FALSE_RECORD);
        }
        else if (tag === Tags.SUBTYPE_START) {
            this.buffer.push(SUBTYPE_START_RECORD);
        }
        else if (tag === Tags.SUBTYPE_END) {
            this.buffer.push(SUBTYPE_END_RECORD);
        }
        else {
            throw new Error(`invalid tag in token: ${token.toString()}`);
        }
    }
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
