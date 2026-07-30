import { AcisHeader } from "./hdr.js";
import type { Vec3 } from "../math/vector.js";
import type { AcisEntity } from "./entities.js";
/** Unified query interface for SAT and SAB data. */
export declare abstract class AbstractEntity {
    name: string;
    id: number;
    toString(): string;
    /** Returns ``true`` if this entity is the ``NULL_PTR`` entity. */
    get isNullPtr(): boolean;
}
/**
 * Data loading interface to create high level AcisEntity data from low level
 * AbstractEntity representation.
 */
export declare abstract class DataLoader {
    version: number;
    abstract hasData(): boolean;
    /**
     * There are sometimes additional int values in SAB files which are not
     * present in SAT files, maybe reference counters e.g. vertex, coedge.
     */
    abstract readInt(skipSat?: number): number;
    abstract readDouble(): number;
    abstract readInterval(): number;
    abstract readVec3(): [number, number, number];
    abstract readBool(trueStr: string, falseStr: string): boolean;
    abstract readStr(): string;
    abstract readPtr(): AbstractEntity;
    abstract readTransform(): number[];
}
export declare abstract class DataExporter {
    version: number;
    /**
     * There are sometimes additional int values in SAB files which are not
     * present in SAT files, maybe reference counters e.g. vertex, coedge.
     */
    abstract writeInt(value: number, skipSat?: boolean): void;
    abstract writeDouble(value: number): void;
    abstract writeInterval(value: number): void;
    abstract writeLocVec3(value: Vec3): void;
    abstract writeDirVec3(value: Vec3): void;
    abstract writeBool(value: boolean, trueStr: string, falseStr: string): void;
    abstract writeStr(value: string): void;
    abstract writeLiteralStr(value: string): void;
    abstract writePtr(entity: AcisEntity): void;
    abstract writeTransform(data: string[]): void;
}
export declare abstract class AbstractBuilder<T extends AbstractEntity> {
    header: AcisHeader;
    bodies: T[];
    entities: T[];
    reorderRecords(): void;
    resetIds(start?: number): void;
    clearIds(): void;
}
export declare abstract class EntityExporter<T extends AbstractEntity> {
    header: AcisHeader;
    version: number;
    protected _exportedEntities: Map<AcisEntity, T>;
    constructor(header: AcisHeader);
    exportRecords(): T[];
    abstract makeRecord(entity: AcisEntity): T;
    abstract makeDataExporter(record: T): DataExporter;
    getRecord(entity: AcisEntity): T;
    export(entity: AcisEntity): void;
    private _hasRecord;
    private _addRecord;
    private _makeAllRecords;
    private _exportData;
}
