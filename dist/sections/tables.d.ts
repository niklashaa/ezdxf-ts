import { Table, ViewportTable, TextstyleTable, LayerTable, LinetypeTable, AppIDTable, ViewTable, BlockRecordTable, DimStyleTable, UCSTable, type TableDocument } from "./table.js";
import type { DXFEntity } from "../entities/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare class TablesSection {
    doc: TableDocument;
    layers: LayerTable;
    linetypes: LinetypeTable;
    appids: AppIDTable;
    dimstyles: DimStyleTable;
    styles: TextstyleTable;
    ucs: UCSTable;
    views: ViewTable;
    viewports: ViewportTable;
    block_records: BlockRecordTable;
    constructor(doc: TableDocument, entities?: DXFEntity[] | null);
    tables(): Table<DXFEntity>[];
    private _load;
    /** Load table from tags. `name` is the table name e.g. VPORT. */
    private _loadTable;
    private _resetNotLoadedTables;
    exportDxf(tagwriter: AbstractTagWriter): void;
    createTableHandles(): void;
}
