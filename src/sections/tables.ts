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
import {
  Table,
  ViewportTable,
  TextstyleTable,
  LayerTable,
  LinetypeTable,
  AppIDTable,
  ViewTable,
  BlockRecordTable,
  DimStyleTable,
  UCSTable,
  type TableDocument,
} from "./table.js";
import type { DXFEntity, DXFTagStorage } from "../entities/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: upstream `logging.getLogger("ezdxf")`; no-op stub per module.
const logger = {
  debug(_msg: string): void {},
};

const TABLENAMES: Record<string, keyof TablesSection> = {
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
  doc: TableDocument;
  // not loaded tables: table.doc is null
  layers: LayerTable = new LayerTable();
  linetypes: LinetypeTable = new LinetypeTable();
  appids: AppIDTable = new AppIDTable();
  dimstyles: DimStyleTable = new DimStyleTable();
  styles: TextstyleTable = new TextstyleTable();
  ucs: UCSTable = new UCSTable();
  views: ViewTable = new ViewTable();
  viewports: ViewportTable = new ViewportTable();
  block_records: BlockRecordTable = new BlockRecordTable();

  constructor(doc: TableDocument, entities: DXFEntity[] | null = null) {
    if (doc == null) {
      throw new Error("assert doc is not None");
    }
    this.doc = doc;
    if (entities !== null) {
      this._load(entities);
    }
    this._resetNotLoadedTables();
  }

  tables(): Table<DXFEntity>[] {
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
    ] as unknown as Table<DXFEntity>[];
  }

  private _load(entities: DXFEntity[]): void {
    const sectionHead = entities[0] as unknown as DXFTagStorage;
    if (
      sectionHead.dxftype() !== "SECTION" ||
      !sectionHead.baseClass[1]?.isEqual([2, "TABLES"])
    ) {
      throw new DXFStructureError(
        "Critical structure error in TABLES section.",
      );
    }
    entities.shift(); // delete first entity (0, SECTION)

    let tableRecords: DXFEntity[] = [];
    let tableName: string | null = null;
    for (const entity of entities) {
      if (entity.dxftype() === "TABLE") {
        if (tableRecords.length) {
          // TABLE entity without preceding ENDTAB entity, should we care?
          logger.debug(
            `Ignore missing ENDTAB entity in table "${tableName}".`,
          );
          this._loadTable(tableName as string, tableRecords);
        }
        tableName = entity.dxf.name as string;
        tableRecords = [entity]; // collect table head
      } else if (entity.dxftype() === "ENDTAB") {
        // do not collect (0, 'ENDTAB')
        this._loadTable(tableName as string, tableRecords);
        tableRecords = []; // collect entities outside of tables, but ignore it
      } else {
        // collect table entries
        tableRecords.push(entity);
      }
    }

    if (tableRecords.length) {
      // last ENDTAB entity is missing, should we care?
      logger.debug(`Ignore missing ENDTAB entity in table "${tableName}".`);
      this._loadTable(tableName as string, tableRecords);
    }
  }

  /** Load table from tags. `name` is the table name e.g. VPORT. */
  private _loadTable(name: string, tableEntities: Iterable<DXFEntity>): void {
    const table = this[TABLENAMES[name]!] as unknown;
    if (table instanceof Table) {
      table.load(this.doc, tableEntities[Symbol.iterator]());
    }
  }

  private _resetNotLoadedTables(): void {
    const entitydb = this.doc.entitydb;
    for (const table of this.tables()) {
      if (table.doc == null) {
        const handle = entitydb.nextHandle();
        table.reset(this.doc, handle);
        entitydb.add(table.head);
      }
    }
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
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

  createTableHandles(): void {
    // DXF R12: TABLE does not require a handle and owner tag
    // DXF R2000+: TABLE requires a handle and an owner tag
    for (const table of this.tables()) {
      const handle = this.doc.entitydb.nextHandle();
      table.setHandle(handle);
    }
  }
}
