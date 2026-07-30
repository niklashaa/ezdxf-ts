import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export interface AcDsDataSectionDoc {
    dxfversion: string;
}
export interface AcDsEntity {
    exportDxf(tagwriter: AbstractTagWriter): void;
    dxftype(): string;
}
export declare class AcDsDataSection {
    static readonly name = "ACDSDATA";
    doc: AcDsDataSectionDoc | null;
    entities: AcDsEntity[];
    sectionInfo: Tags;
    constructor(doc: AcDsDataSectionDoc | null, entities?: Iterable<Tags> | null);
    /** PORT: instance getter mirroring the `name` class attribute for `section.name`. */
    get name(): string;
    get isValid(): boolean;
    get hasRecords(): boolean;
    loadTags(entities: Iterator<Tags>): void;
    append(entity: AcDsData): void;
    exportDxf(tagwriter: AbstractTagWriter): void;
    acdsrecords(): IterableIterator<AcDsRecord>;
    getAcisData(handle: string): Uint8Array;
    setAcisData(handle: string, sabData: Uint8Array): void;
    newAcisData(handle: string, sabData: Uint8Array): void;
    delAcisData(handle: string): void;
    findAcisRecord(handle: string): AcDsRecord | null;
}
export declare class AcDsData implements AcDsEntity {
    tags: Tags;
    constructor(tags: Tags);
    exportDxf(tagwriter: AbstractTagWriter): void;
    dxftype(): string;
}
/** PORT: `class Section(Tags)` — a Tags subclass with name/type/data views. */
export declare class Section extends Tags {
    get name(): string;
    get type(): string;
    get data(): Tags;
}
export declare class AcDsRecord implements AcDsEntity {
    private _dxftype;
    flags: DXFTag;
    sections: Section[];
    constructor(tags: Tags);
    dxftype(): string;
    hasSection(name: string): boolean;
    getSection(name: string, def?: unknown): Section;
    index(name: string): number;
    replace(section: Section): void;
    append(section: Section): void;
    get length(): number;
    at(item: number): Section;
    private _writeHeader;
    exportDxf(tagwriter: AbstractTagWriter): void;
}
export declare function getAcisData(record: AcDsRecord): Uint8Array[];
export declare function isAcisData(record: AcDsRecord): boolean;
export declare function acisEntityHandle(record: AcDsRecord): string;
export declare function setAcisData(record: AcDsRecord, data: Uint8Array): void;
export declare function newAcisRecord(handle: string, sabData: Uint8Array): AcDsRecord;
export declare function newAcdsDataSection(doc: AcDsDataSectionDoc): AcDsDataSection;
