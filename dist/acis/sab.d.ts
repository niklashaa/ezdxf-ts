import { Vec3 } from "../math/vector.js";
import { AcisHeader } from "./hdr.js";
import { AbstractEntity, DataLoader, AbstractBuilder, DataExporter, EntityExporter } from "./abstract.js";
import type { AcisEntity } from "./entities.js";
/** Named tuple to store tagged value tokens of the SAB format. */
export declare class Token {
    tag: number;
    value: unknown;
    constructor(tag: number, value: unknown);
    toString(): string;
}
/** A SAB record is a list of tokens. */
export type SabRecord = Token[];
export declare class Decoder {
    data: Uint8Array;
    index: number;
    private view;
    constructor(data: Uint8Array);
    get hasData(): boolean;
    readHeader(): AcisHeader;
    forward(count: number): number;
    readByte(): number;
    readBytes(count: number): Uint8Array;
    readInt(): number;
    readFloat(): number;
    readFloats(count: number): number[];
    readStr(length: number): string;
    readStrTag(): string;
    readDoubleTag(): number;
    readRecord(): SabRecord;
    readRecords(): IterableIterator<SabRecord>;
}
/** Low level representation of an ACIS entity (node). */
export declare class SabEntity extends AbstractEntity {
    attrPtr: number;
    data: SabRecord;
    attributes: SabEntity;
    constructor(name: string, attrPtr?: number, id?: number, data?: SabRecord);
    toString(): string;
}
export declare const NULL_PTR: SabEntity;
export declare class SabDataLoader extends DataLoader {
    data: SabRecord;
    index: number;
    constructor(data: SabRecord, version: number);
    hasData(): boolean;
    readInt(_skipSat?: number): number;
    readDouble(): number;
    readInterval(): number;
    readVec3(): [number, number, number];
    readBool(_trueStr: string, _falseStr: string): boolean;
    readStr(): string;
    readPtr(): AbstractEntity;
    readTransform(): number[];
}
/** Low level data structure to manage ACIS SAB data files. */
export declare class SabBuilder extends AbstractBuilder<SabEntity> {
    constructor();
    /** Returns the SAB representation of the ACIS file as bytes. */
    dumpSab(): Uint8Array;
    /** Reset entities and bodies list. (internal API) */
    setEntities(entities: SabEntity[]): void;
}
export declare class SabExporter extends EntityExporter<SabEntity> {
    makeRecord(entity: AcisEntity): SabEntity;
    makeDataExporter(record: SabEntity): DataExporter;
    dumpSab(): Uint8Array;
}
export declare function buildEntities(records: Iterable<SabRecord>, version: number): IterableIterator<SabEntity>;
export declare function resolvePointers(entities: SabEntity[]): SabEntity[];
/**
 * Returns the {@link SabBuilder} for the ACIS SAB file content given as bytes.
 */
export declare function parseSab(data: Uint8Array): SabBuilder;
export declare class SabDataExporter extends DataExporter {
    exporter: SabExporter;
    data: Token[];
    constructor(exporter: SabExporter, data: Token[]);
    writeInt(value: number, _skipSat?: boolean): void;
    writeDouble(value: number): void;
    writeInterval(value: number): void;
    writeLocVec3(value: Vec3): void;
    writeDirVec3(value: Vec3): void;
    writeBool(value: boolean, _trueStr: string, _falseStr: string): void;
    writeStr(value: string): void;
    writeLiteralStr(value: string): void;
    writePtr(entity: AcisEntity): void;
    writeTransform(data: string[]): void;
}
export declare function encodeEntityType(name: string): Token[];
export declare function encodeEntityPtr(entity: SabEntity, entities: SabEntity[]): Token;
export declare function buildSabRecords(entities: SabEntity[]): IterableIterator<SabRecord>;
export declare class Encoder {
    buffer: Uint8Array[];
    writeRecord(record: SabRecord): void;
    writeToken(token: Token): void;
}
