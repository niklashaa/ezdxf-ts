export { ParsingError } from "./const.js";
import { AcisHeader } from "./hdr.js";
import { AbstractEntity, AbstractBuilder, DataLoader, DataExporter, EntityExporter } from "./abstract.js";
import type { AcisEntity } from "./entities.js";
import type { Vec3 } from "../math/vector.js";
/** A SAT record is a list of string tokens. */
export type SatRecord = string[];
/** Data token stored in a SatEntity: a raw string or a pointer to a SatEntity. */
export type SatData = string | SatEntity;
/** Low level representation of an ACIS entity (node). */
export declare class SatEntity extends AbstractEntity {
    attrPtr: string;
    data: SatData[];
    attributes: SatEntity;
    constructor(name: string, attrPtr?: string, id?: number, data?: SatData[]);
    toString(): string;
}
export declare const NULL_PTR: SatEntity;
/**
 * Factory to create new ACIS entities.
 *
 * @param name entity type
 * @param attributes reference to the entity attributes or {@link NULL_PTR}.
 * @param id unique entity id as integer or -1
 * @param data generic data container as list
 */
export declare function newEntity(name: string, attributes?: SatEntity, id?: number, data?: SatData[]): SatEntity;
/** Returns ``true`` if the string `s` represents an entity pointer. */
export declare function isPtr(s: string): boolean;
export declare function resolveStrPointers(entities: SatEntity[]): SatEntity[];
export declare class SatDataLoader extends DataLoader {
    data: SatData[];
    index: number;
    constructor(data: SatData[], version: number);
    hasData(): boolean;
    readInt(skipSat?: number): number;
    readDouble(): number;
    readInterval(): number;
    readVec3(): [number, number, number];
    readBool(trueStr: string, falseStr: string): boolean;
    readStr(): string;
    readPtr(): AbstractEntity;
    readTransform(): number[];
}
/** Low level data structure to manage ACIS SAT data files. */
export declare class SatBuilder extends AbstractBuilder<SatEntity> {
    constructor();
    /**
     * Returns the text representation of the ACIS file as list of strings without
     * line endings.
     */
    dumpSat(): string[];
    /** Reset entities and bodies list. (internal API) */
    setEntities(entities: SatEntity[]): void;
}
export declare class SatExporter extends EntityExporter<SatEntity> {
    makeRecord(entity: AcisEntity): SatEntity;
    makeDataExporter(record: SatEntity): DataExporter;
    dumpSat(): string[];
}
export declare function buildStrRecords(entities: SatEntity[], version: number): IterableIterator<string>;
export declare function parseHeaderStr(s: string): IterableIterator<string>;
export declare function parseHeader(data: readonly string[]): [AcisHeader, string[]];
export declare function mergeRecordStrings(data: readonly string[]): IterableIterator<string>;
export declare function parseRecords(data: readonly string[]): SatRecord[];
export declare function buildEntities(records: readonly SatRecord[], version: number): SatEntity[];
/**
 * Returns the {@link SatBuilder} for the ACIS SAT file content given as string
 * or list of strings.
 */
/** PORT: Python `str.splitlines()` — drops a single trailing newline's empty. */
export declare function splitlines(s: string): string[];
export declare function parseSat(s: string | readonly string[]): SatBuilder;
export declare class SatDataExporter extends DataExporter {
    exporter: SatExporter;
    data: SatData[];
    constructor(exporter: SatExporter, data: SatData[]);
    writeInt(value: number, skipSat?: boolean): void;
    writeDouble(value: number): void;
    writeInterval(value: number): void;
    writeLocVec3(value: Vec3): void;
    writeDirVec3(value: Vec3): void;
    writeBool(value: boolean, trueStr: string, falseStr: string): void;
    writeStr(value: string): void;
    writeLiteralStr(value: string): void;
    writePtr(entity: AcisEntity): void;
    writeTransform(data: string[]): void;
}
