import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { DXFEntity, SubclassProcessor } from "./dxfentity.js";
import { type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
/** Non-graphical entities stored in the OBJECTS section. */
export declare class DXFObject extends DXFEntity {
    static MIN_DXF_VERSION_FOR_EXPORT: string;
}
export declare class Placeholder extends DXFObject {
    static DXFTYPE: string;
}
export declare const acdb_xrecord: DefSubclass;
/** DXF XRECORD entity */
export declare class XRecord extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    tags: Tags;
    constructor();
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Reset DXF tags. */
    reset(tags: Iterable<DXFTag | readonly [number, unknown]>): void;
    /** Extend DXF tags. */
    extend(tags: Iterable<DXFTag | readonly [number, unknown]>): void;
    /** Remove all DXF tags. */
    clear(): void;
}
export declare const acdb_vba_project: DefSubclass;
/** DXF VBA_PROJECT entity */
export declare class VBAProject extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    data: Uint8Array;
    constructor();
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadByteData(tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportData(tagwriter: AbstractTagWriter): void;
    clear(): void;
}
export declare const acdb_sort_ents_table: DefSubclass;
export declare const acdb_sort_ents_table_group_codes: Map<number, string | string[]>;
/** DXF SORTENTSTABLE entity - sort entities table */
export declare class SortEntsTable extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    table: Map<string, string>;
    constructor();
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadTable(tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportTable(tagwriter: AbstractTagWriter): void;
    /** PORT: `__len__`. */
    get length(): number;
    /**
     * PORT: `__iter__` — yields all redraw associations as
     * `[object_handle, sort_handle]` tuples.
     */
    [Symbol.iterator](): IterableIterator<[string, string]>;
    /**
     * Append redraw association (handle, sort_handle).
     *
     * @param handle DXF entity handle (uppercase hex value without leading '0x')
     * @param sortHandle sort handle (uppercase hex value without leading '0x')
     */
    append(handle: string, sortHandle: string): void;
    /** Remove all handles from redraw order table. */
    clear(): void;
    /**
     * Set all redraw associations from iterable `handles`, after removing all
     * existing associations.
     *
     * @param handles iterable yielding (object_handle, sort_handle) tuples
     */
    setHandles(handles: Iterable<readonly [string, string]>): void;
    /** Remove all handles which do not exist in the drawing database. */
    removeInvalidHandles(): void;
    /**
     * Remove handle of DXF entity from redraw order table.
     *
     * @param handle DXF entity handle (uppercase hex value without leading '0x')
     */
    removeHandle(handle: string): void;
}
export declare const acdb_field: DefSubclass;
/** DXF FIELD entity */
export declare class Field extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
}
/**
 * Returns `true` if the `entity` is a DXF object from the OBJECTS section,
 * otherwise the entity is a table or class entry or a graphic entity which can
 * not reside in the OBJECTS section.
 */
export declare function is_dxf_object(entity: DXFEntity): entity is DXFObject;
