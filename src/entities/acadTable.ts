// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/acad_table.py — the ACAD_TABLE entity family. Mirrors
// upstream's partial implementation exactly:
//   * `AcadTable` (ACAD_TABLE as a DXFGraphic) is defined but NOT registered
//     (`# todo: implement ACAD_TABLE`); `load_table` / `export_table` are no-ops.
//   * `TableStyle` (TABLESTYLE) is defined but NOT registered
//     (`# todo: implement TABLESTYLE`); TABLESTYLE therefore loads as
//     DXFTagStorage and round-trips verbatim.
//   * `AcadTableBlockContent` is the only registered class for "ACAD_TABLE"
//     (a DXFTagStorage subclass that preserves the block content).
// See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * The block/layout-oriented helpers (`_block_content`, `__virtual_entities__`,
//   `acad_table_to_block`) reach into the `Drawing` surface (blocks, layouts)
//   beyond the shared `DrawingLike` interface; typed through a local structural
//   `AcadTableDoc` view. These paths are not exercised by round-trip loading.

import { Vec3, Matrix44 } from "../math/index.js";
import { Tags, groupTags } from "../lldxf/tags.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import {
  SUBCLASS_MARKER,
  DXF2007,
  DXFTypeError,
  DXFKeyError,
} from "../lldxf/const.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import * as factory from "./factory.js";
import {
  base_class,
  SubclassProcessor,
  DXFEntity,
  DXFTagStorage,
} from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import { DXFObject } from "./dxfobj.js";
import { ObjectCollection } from "./objectcollection.js";
import type { ObjectCollectionDoc } from "./objectcollection.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";

export const acdb_block_reference: DefSubclass = new DefSubclass(
  "AcDbBlockReference",
  {
    // Block name: an anonymous block begins with a *T value
    geometry: new DXFAttr(2),
    // Insertion point:
    insert: new DXFAttr(10, { xtype: XType.point3d, default: new Vec3(0, 0, 0) }),
  },
);
export const acdb_block_reference_group_codes = groupCodeMapping(
  acdb_block_reference,
);

export const acdb_table: DefSubclass = new DefSubclass("AcDbTable", {
  // Table data version number: 0 = 2010
  version: new DXFAttr(280),
  // Hard of the TABLESTYLE object:
  table_style_id: new DXFAttr(342),
  // Handle of the associated anonymous BLOCK containing the graphical
  // representation:
  block_record_handle: new DXFAttr(343),
  // Horizontal direction vector:
  horizontal_direction: new DXFAttr(11),
  // Flag for table value (unsigned integer):
  table_value: new DXFAttr(90),
  // Number of rows:
  n_rows: new DXFAttr(91),
  // Number of columns:
  n_cols: new DXFAttr(92),
  // Flag for an override:
  override_flag: new DXFAttr(93),
  // Flag for an override of border color:
  border_color_override_flag: new DXFAttr(94),
  // Flag for an override of border lineweight:
  border_lineweight_override_flag: new DXFAttr(95),
  // Flag for an override of border visibility:
  border_visibility_override_flag: new DXFAttr(96),
  // The cell/row/column data (group codes 141, 142, 171... etc.) is not modelled
  // as DXF attributes; see upstream for the full documented layout.
});
export const acdb_table_group_codes = groupCodeMapping(acdb_table);

// todo: implement ACAD_TABLE
/** DXF ACAD_TABLE entity */
export class AcadTable extends DXFGraphic {
  static override DXFTYPE = "ACAD_TABLE";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_block_reference,
    acdb_table,
  );
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2007;

  data: unknown = null;

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    // Copy data.
    // PORT: `copy.deepcopy(self.data)` — `data` is always null (load_table is a
    // no-op), so this is a null pass-through.
    entity.data = this.data;
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_block_reference_group_codes, 2);
      const tags = processor.fastLoadDxfattribs(dxf, acdb_table_group_codes, 3, {
        log: false,
      });
      this.loadTable(tags);
    }
    return dxf;
  }

  loadTable(_tags: Tags): void {}

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_block_reference.name);
    this.dxf.exportDxfAttribs(tagwriter, ["geometry", "insert"]);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_table.name);
    this.exportTable(tagwriter);
  }

  exportTable(_tagwriter: AbstractTagWriter): void {}

  /** Support for the "ReferencedBlocks" protocol. */
  referencedBlocks(): readonly string[] {
    if (this.doc) {
      const blockRecordHandle = this.dxf.get("block_record_handle", null);
      if (blockRecordHandle) {
        return [blockRecordHandle as string];
      }
    }
    return [];
  }
}

export const acdb_table_style: DefSubclass = new DefSubclass("AcDbTableStyle", {
  // Table style version: 0 = 2010
  version: new DXFAttr(280),
  // Table style description (string; 255 characters maximum):
  name: new DXFAttr(3),
  // FlowDirection (integer): 0 = Down, 1 = Up
  flow_direction: new DXFAttr(7),
  // Flags (bit-coded)
  flags: new DXFAttr(7),
  // Horizontal cell margin (real; default = 0.06)
  horizontal_cell_margin: new DXFAttr(40),
  // Vertical cell margin (real; default = 0.06)
  vertical_cell_margin: new DXFAttr(41),
  // Flag for whether the title is suppressed: 0/1 = not suppressed/suppressed
  suppress_title: new DXFAttr(280),
  // Flag for whether the column heading is suppressed:
  // 0/1 = not suppressed/suppressed
  suppress_column_header: new DXFAttr(281),
  // Per-cell group codes (7, 140, 170, 62, 63, 283, 90, 91, 274-279, 284-289,
  // 64-69) are repeated per cell and not modelled as DXF attributes.
});

// todo: implement TABLESTYLE
/**
 * DXF TABLESTYLE entity
 *
 * Every ACAD_TABLE has its own table style. Requires DXF version AC1021/R2007.
 *
 * PORT: NOT registered (mirrors upstream `# todo: implement TABLESTYLE`), so
 * TABLESTYLE loads as DXFTagStorage and round-trips verbatim.
 */
export class TableStyle extends DXFObject {
  static override DXFTYPE = "TABLESTYLE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_table_style);
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2007;
}

export class TableStyleManager extends ObjectCollection<TableStyle> {
  constructor(doc: ObjectCollectionDoc) {
    super(doc, "ACAD_TABLESTYLE", "TABLESTYLE");
  }
}

// PORT: structural view of the `Drawing` surface reached by the block-content
// helpers below (blocks + layouts); beyond the shared `DrawingLike` interface.
interface AcadTableDoc {
  blocks: { get(name: string, def: Iterable<DXFGraphic>): Iterable<DXFGraphic> };
  layouts: {
    getLayoutByKey(key: string): {
      addBlockref(
        name: string,
        options: { insert: Vec3; dxfattribs: Record<string, unknown> },
      ): unknown;
      deleteEntity(entity: DXFEntity): void;
    };
  };
}

export class AcadTableBlockContent extends DXFTagStorage {
  static override DXFTYPE = "ACAD_TABLE";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_block_reference,
    acdb_table,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_block_reference_group_codes, 2);
      processor.fastLoadDxfattribs(dxf, acdb_table_group_codes, 3, {
        log: false,
      });
    }
    return dxf;
  }

  proxyGraphicContent(): Iterable<DXFEntity> {
    return super.virtualEntities();
  }

  private _blockContent(): Iterable<DXFGraphic> {
    const blockName = this.getBlockName();
    return (this.doc as unknown as AcadTableDoc).blocks.get(blockName, []);
  }

  getBlockName(): string {
    return this.dxf.get("geometry", "") as string;
  }

  getInsertLocation(): Vec3 {
    return this.dxf.get("insert", new Vec3()) as Vec3;
  }

  /** Implements the SupportsVirtualEntities protocol. */
  override *virtualEntities(): IterableIterator<DXFEntity> {
    const insert = new Vec3(this.getInsertLocation());
    let m: Matrix44 | null = null;
    if (!insert.isNull) {
      // TODO: OCS transformation (extrusion) is ignored yet
      m = Matrix44.translate(insert.x, insert.y, insert.z);
    }

    for (const entity of this._blockContent()) {
      let clone: DXFGraphic;
      try {
        clone = entity.copy() as DXFGraphic;
      } catch (e) {
        if (e instanceof DXFTypeError) {
          continue;
        }
        throw e;
      }
      if (m !== null) {
        try {
          clone.transform(m);
        } catch {
          // skip entity at any transformation issue
          continue;
        }
      }
      yield clone;
    }
  }
}

/**
 * Converts the given ACAD_TABLE entity to a block reference (INSERT entity).
 *
 * The original ACAD_TABLE entity will be destroyed.
 */
export function acad_table_to_block(table: DXFEntity): void {
  if (!(table instanceof AcadTableBlockContent)) {
    return;
  }
  const doc = table.doc;
  const owner = table.dxf.owner;
  const blockName = table.getBlockName();
  if (doc === null || blockName === "" || owner === null) {
    return;
  }
  let layout: ReturnType<AcadTableDoc["layouts"]["getLayoutByKey"]>;
  try {
    layout = (doc as unknown as AcadTableDoc).layouts.getLayoutByKey(
      owner as string,
    );
  } catch (e) {
    if (e instanceof DXFKeyError) {
      return;
    }
    throw e;
  }
  // replace ACAD_TABLE entity by INSERT entity
  layout.addBlockref(blockName, {
    insert: table.getInsertLocation(),
    dxfattribs: { layer: table.dxf.get("layer", "0") },
  });
  layout.deleteEntity(table);
}

/**
 * Returns the content of an ACAD_TABLE entity as list of table rows.
 *
 * If the count of table rows or table columns is missing the complete content
 * is stored in the first row.
 */
export function read_acad_table_content(table: DXFTagStorage): string[][] {
  if (table.dxftype() !== "ACAD_TABLE") {
    throw new DXFTypeError(`Expected ACAD_TABLE entity, got ${String(table)}`);
  }
  const acdbTableTags = table.xtags.getSubclass("AcDbTable");

  const nrows = acdbTableTags.getFirstValue(91, 0) as number;
  const ncols = acdbTableTags.getFirstValue(92, 0) as number;
  let splitCode = 171; // DXF R2004
  if (acdbTableTags.hasTag(302)) {
    splitCode = 301; // DXF R2007 and later
  }
  const values = loadTableValues(acdbTableTags, splitCode);
  if (nrows * ncols === 0) {
    return [values];
  }
  const content: string[][] = [];
  for (let index = 0; index < nrows; index++) {
    const start = index * ncols;
    content.push(values.slice(start, start + ncols));
  }
  return content;
}

function loadTableValues(tags: Tags, splitCode: number): string[] {
  const values: string[] = [];
  for (const group of groupTags(tags, splitCode)) {
    const gTags = new Tags(group);
    if (gTags.hasTag(302)) {
      // DXF R2007 and later: contains all text as one long string
      values.push(gTags.getFirstValue(302) as string);
    } else {
      // DXF R2004: text divided into chunks (2, 2, ..., 1) or (3, 3, ..., 1);
      // DXF reference says group code 2, BricsCAD writes group code 3
      let s = "";
      for (const tag of gTags) {
        if (tag.code >= 1 && tag.code <= 3) {
          s += tag.value as string;
        }
      }
      values.push(s);
    }
  }
  return values;
}

// PORT: only `AcadTableBlockContent` carries `@factory.register_entity` upstream;
// `AcadTable` and `TableStyle` are intentionally left unregistered.
factory.registerEntity(AcadTableBlockContent as unknown as typeof DXFEntity);
