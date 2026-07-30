// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/tables.py — the `TablesSection` that owns the nine
// symbol tables and handles loading / export ordering. See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * Upstream `_load_table` uses `getattr(self, TABLENAMES[name])`; ported as an
//   explicit name → table lookup built from the live table instances.
// * `doc` is the structural `TableDocument` (phase-4 W6 `Drawing` stand-in).
// * The `__getattr__`-driven "upper-case attribute raises AttributeError" tests
//   in test_404a are Python-specific and are skipped in the TS port.
import { DXFStructureError, DXF12 } from "../lldxf/const.js";
import { Table, ViewportTable, TextstyleTable, LayerTable, LinetypeTable, AppIDTable, ViewTable, BlockRecordTable, DimStyleTable, UCSTable, } from "./table.js";
// PORT: upstream `logging.getLogger("ezdxf")`; no-op stub per module.
const logger = {
    debug(_msg) { },
};
const TABLENAMES = {
    LAYER: "layers",
    LTYPE: "linetypes",
    APPID: "appids",
    DIMSTYLE: "dimstyles",
    STYLE: "styles",
    UCS: "ucs",
    VIEW: "views",
    VPORT: "viewports",
    BLOCK_RECORD: "block_records",
};
export class TablesSection {
    doc;
    // not loaded tables: table.doc is null
    layers = new LayerTable();
    linetypes = new LinetypeTable();
    appids = new AppIDTable();
    dimstyles = new DimStyleTable();
    styles = new TextstyleTable();
    ucs = new UCSTable();
    views = new ViewTable();
    viewports = new ViewportTable();
    block_records = new BlockRecordTable();
    constructor(doc, entities = null) {
        if (doc == null) {
            throw new Error("assert doc is not None");
        }
        this.doc = doc;
        if (entities !== null) {
            this._load(entities);
        }
        this._resetNotLoadedTables();
    }
    tables() {
        return [
            this.layers,
            this.linetypes,
            this.appids,
            this.dimstyles,
            this.styles,
            this.ucs,
            this.views,
            this.viewports,
            this.block_records,
        ];
    }
    _load(entities) {
        const sectionHead = entities[0];
        if (sectionHead.dxftype() !== "SECTION" ||
            !sectionHead.baseClass[1]?.isEqual([2, "TABLES"])) {
            throw new DXFStructureError("Critical structure error in TABLES section.");
        }
        entities.shift(); // delete first entity (0, SECTION)
        let tableRecords = [];
        let tableName = null;
        for (const entity of entities) {
            if (entity.dxftype() === "TABLE") {
                if (tableRecords.length) {
                    // TABLE entity without preceding ENDTAB entity, should we care?
                    logger.debug(`Ignore missing ENDTAB entity in table "${tableName}".`);
                    this._loadTable(tableName, tableRecords);
                }
                tableName = entity.dxf.name;
                tableRecords = [entity]; // collect table head
            }
            else if (entity.dxftype() === "ENDTAB") {
                // do not collect (0, 'ENDTAB')
                this._loadTable(tableName, tableRecords);
                tableRecords = []; // collect entities outside of tables, but ignore it
            }
            else {
                // collect table entries
                tableRecords.push(entity);
            }
        }
        if (tableRecords.length) {
            // last ENDTAB entity is missing, should we care?
            logger.debug(`Ignore missing ENDTAB entity in table "${tableName}".`);
            this._loadTable(tableName, tableRecords);
        }
    }
    /** Load table from tags. `name` is the table name e.g. VPORT. */
    _loadTable(name, tableEntities) {
        const table = this[TABLENAMES[name]];
        if (table instanceof Table) {
            table.load(this.doc, tableEntities[Symbol.iterator]());
        }
    }
    _resetNotLoadedTables() {
        const entitydb = this.doc.entitydb;
        for (const table of this.tables()) {
            if (table.doc == null) {
                const handle = entitydb.nextHandle();
                table.reset(this.doc, handle);
                entitydb.add(table.head);
            }
        }
    }
    exportDxf(tagwriter) {
        tagwriter.writeStr("  0\nSECTION\n  2\nTABLES\n");
        const version = tagwriter.dxfversion;
        this.viewports.exportDxf(tagwriter);
        this.linetypes.exportDxf(tagwriter);
        this.layers.exportDxf(tagwriter);
        this.styles.exportDxf(tagwriter);
        this.views.exportDxf(tagwriter);
        this.ucs.exportDxf(tagwriter);
        this.appids.exportDxf(tagwriter);
        this.dimstyles.exportDxf(tagwriter);
        if (version > DXF12) {
            this.block_records.exportDxf(tagwriter);
        }
        tagwriter.writeTag2(0, "ENDSEC");
    }
    createTableHandles() {
        // DXF R12: TABLE does not require a handle and owner tag
        // DXF R2000+: TABLE requires a handle and an owner tag
        for (const table of this.tables()) {
            const handle = this.doc.entitydb.nextHandle();
            table.setHandle(handle);
        }
    }
}
