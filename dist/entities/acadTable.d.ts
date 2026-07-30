import { Vec3 } from "../math/index.js";
import { Tags } from "../lldxf/tags.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { SubclassProcessor, DXFEntity, DXFTagStorage } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { DXFObject } from "./dxfobj.js";
import { ObjectCollection } from "./objectcollection.js";
import type { ObjectCollectionDoc } from "./objectcollection.js";
import { type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
export declare const acdb_block_reference: DefSubclass;
export declare const acdb_block_reference_group_codes: Map<number, string | string[]>;
export declare const acdb_table: DefSubclass;
export declare const acdb_table_group_codes: Map<number, string | string[]>;
/** DXF ACAD_TABLE entity */
export declare class AcadTable extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    data: unknown;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadTable(_tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportTable(_tagwriter: AbstractTagWriter): void;
    /** Support for the "ReferencedBlocks" protocol. */
    referencedBlocks(): readonly string[];
}
export declare const acdb_table_style: DefSubclass;
/**
 * DXF TABLESTYLE entity
 *
 * Every ACAD_TABLE has its own table style. Requires DXF version AC1021/R2007.
 *
 * PORT: NOT registered (mirrors upstream `# todo: implement TABLESTYLE`), so
 * TABLESTYLE loads as DXFTagStorage and round-trips verbatim.
 */
export declare class TableStyle extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
}
export declare class TableStyleManager extends ObjectCollection<TableStyle> {
    constructor(doc: ObjectCollectionDoc);
}
export declare class AcadTableBlockContent extends DXFTagStorage {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    proxyGraphicContent(): Iterable<DXFEntity>;
    private _blockContent;
    getBlockName(): string;
    getInsertLocation(): Vec3;
    /** Implements the SupportsVirtualEntities protocol. */
    virtualEntities(): IterableIterator<DXFEntity>;
}
/**
 * Converts the given ACAD_TABLE entity to a block reference (INSERT entity).
 *
 * The original ACAD_TABLE entity will be destroyed.
 */
export declare function acad_table_to_block(table: DXFEntity): void;
/**
 * Returns the content of an ACAD_TABLE entity as list of table rows.
 *
 * If the count of table rows or table columns is missing the complete content
 * is stored in the first row.
 */
export declare function read_acad_table_content(table: DXFTagStorage): string[][];
