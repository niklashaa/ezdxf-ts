// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dxfobj.py — the OBJECTS-section base class `DXFObject`
// and its concrete entities `Placeholder`, `XRecord`, `VBAProject` and
// `SortEntsTable`, plus the unregistered `Field` stub and the `is_dxf_object`
// type guard. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * Registration — mirroring dxfentity.ts (`factory.setDefaultClass`), the four
//   `@register_entity`-decorated classes self-register at module load (bottom of
//   file). `Field` is NOT registered upstream (`# todo: implement FIELD /
//   register when done`) and is left unregistered here too.
// * `Tags.clear()` / `Tags.extend()` — upstream uses Python `list` methods; the
//   ported `Tags` extends `Array`, so `clear` is `.length = 0` and `extend` is a
//   `push` loop.
// * SortEntsTable.table is a `Map<string, string>` (not a plain object) to
//   preserve Python `dict` insertion order for numeric-looking handle keys.

import { isInIntegerRange } from "../lldxf/validator.js";
import { DXF2000, DXFStructureError, SUBCLASS_MARKER } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import { dxftag, DXFTag, DXFBinaryTag } from "../lldxf/types.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  RETURN_DEFAULT,
  groupCodeMapping,
  type ValidatorFn,
} from "../lldxf/attributes.js";
import { take2 } from "../tools/utils.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { DXFEntity, base_class, SubclassProcessor, DXFTagStorage } from "./dxfentity.js";
import * as factory from "./factory.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";

// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like the other ported
// modules; no ported test observes log output.
const logger = {
  info(_msg: string): void {},
  debug(_msg: string): void {},
};

/** Non-graphical entities stored in the OBJECTS section. */
export class DXFObject extends DXFEntity {
  static override MIN_DXF_VERSION_FOR_EXPORT: string = DXF2000;
}

export class Placeholder extends DXFObject {
  static override DXFTYPE = "ACDBPLACEHOLDER";
}

export const acdb_xrecord = new DefSubclass("AcDbXrecord", {
  // 0 = not applicable
  // 1 = keep existing
  // 2 = use clone
  // 3 = <xref>$0$<name>
  // 4 = $0$<name>
  // 5 = Unmangle name
  cloning: new DXFAttr(280, {
    default: 1,
    // PORT: `isInIntegerRange` (validator.ts) types its value param as `number`;
    // widen to `ValidatorFn`'s `unknown` param (strict function-type variance).
    validator: isInIntegerRange(0, 6) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});

// PORT: `totags` — yields DXFTag for each input, converting (code, value) tuples.
function* totags(
  tags: Iterable<DXFTag | readonly [number, unknown]>,
): Iterable<DXFTag> {
  for (const tag of tags) {
    if (tag instanceof DXFTag) {
      yield tag;
    } else {
      yield dxftag(tag[0], tag[1]);
    }
  }
}

/** DXF XRECORD entity */
export class XRecord extends DXFObject {
  static override DXFTYPE = "XRECORD";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_xrecord);

  tags: Tags;

  constructor() {
    super();
    this.tags = new Tags();
  }

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity.tags = new Tags(this.tags);
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      const tags = processor.subclasses[1];
      if (tags === undefined) {
        throw new DXFStructureError(
          `Missing subclass AcDbXrecord in XRecord (#${dxf.handle})`,
        );
      }
      let startIndex = 1;
      if (tags.length > 1) {
        // First tag is group code 280, but not for DXF R13/R14.
        // SUT: doc may be None, but then doc also can not
        // be R13/R14 - ezdxf does not create R13/R14
        if (this.doc === null || this.doc.dxfversion >= DXF2000) {
          const { code, value } = tags[1]!;
          if (code === 280) {
            dxf.cloning = value;
            startIndex = 2;
          } else {
            // just log recoverable error
            logger.info(
              `XRecord (#${dxf.handle}): expected group code 280 ` +
                `as first tag in AcDbXrecord`,
            );
          }
        }
      }
      this.tags = new Tags(tags.slice(startIndex));
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_xrecord.name);
    tagwriter.writeTag2(280, this.dxf.cloning);
    tagwriter.writeTags(new Tags(totags(this.tags)));
  }

  /** Reset DXF tags. */
  reset(tags: Iterable<DXFTag | readonly [number, unknown]>): void {
    this.tags.length = 0;
    for (const tag of totags(tags)) this.tags.push(tag);
  }

  /** Extend DXF tags. */
  extend(tags: Iterable<DXFTag | readonly [number, unknown]>): void {
    for (const tag of totags(tags)) this.tags.push(tag);
  }

  /** Remove all DXF tags. */
  clear(): void {
    this.tags.length = 0;
  }
}

export const acdb_vba_project = new DefSubclass("AcDbVbaProject", {
  // 90: Number of bytes of binary chunk data (contained in the group code
  //   310 records that follow)
  // 310: DXF: Binary object data (multiple entries containing VBA project data)
});

/** DXF VBA_PROJECT entity */
export class VBAProject extends DXFObject {
  static override DXFTYPE = "VBA_PROJECT";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_vba_project);

  data: Uint8Array;

  constructor() {
    super();
    this.data = new Uint8Array(0);
  }

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    // PORT: faithful to upstream `entity.data = entity.data` — a no-op that does
    // NOT copy `self.data` onto the clone (the clone keeps its empty bytes). The
    // binary data is immutable, so this quirk shares nothing either way.
    entity.data = entity.data;
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      this.loadByteData(processor.subclasses[1]!);
    }
    return dxf;
  }

  loadByteData(tags: Tags): void {
    // Translation from String to binary data happens in the tag compiler:
    const chunks: Uint8Array[] = [];
    for (const tag of tags) {
      if (tag.code === 310) {
        chunks.push(tag.value as Uint8Array);
      }
    }
    this.data = concatBytes(chunks);
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_vba_project.name);
    tagwriter.writeTag2(90, this.data.length);
    this.exportData(tagwriter);
  }

  exportData(tagwriter: AbstractTagWriter): void {
    let data = this.data;
    while (data.length) {
      tagwriter.writeTag(new DXFBinaryTag(310, data.slice(0, 127)));
      data = data.slice(127);
    }
  }

  clear(): void {
    this.data = new Uint8Array(0);
  }
}

export const acdb_sort_ents_table = new DefSubclass("AcDbSortentsTable", {
  // Soft-pointer ID/handle to owner (currently only the *MODEL_SPACE or
  // *PAPER_SPACE blocks) in ezdxf the block_record handle for a layout is
  // also called layout_key:
  block_record_handle: new DXFAttr(330),
  // 331: Soft-pointer ID/handle to an entity (zero or more entries may exist)
  //   5: Sort handle (zero or more entries may exist)
});
export const acdb_sort_ents_table_group_codes = groupCodeMapping(acdb_sort_ents_table);

/** DXF SORTENTSTABLE entity - sort entities table */
export class SortEntsTable extends DXFObject {
  static override DXFTYPE = "SORTENTSTABLE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_sort_ents_table);

  table: Map<string, string>;

  constructor() {
    super();
    this.table = new Map();
  }

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    // PORT: faithful to upstream `entity.table = dict(entity.table)` — copies the
    // clone's own (empty) table, not `self.table`.
    entity.table = new Map(entity.table);
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      const tags = processor.fastLoadDxfattribs(
        dxf,
        acdb_sort_ents_table_group_codes,
        1,
        { log: false },
      );
      this.loadTable(tags);
    }
    return dxf;
  }

  loadTable(tags: Tags): void {
    for (const [handle, sortHandle] of take2(tags)) {
      if (handle.code !== 331) {
        throw new DXFStructureError(
          `Invalid handle code ${handle.code}, expected 331`,
        );
      }
      if (sortHandle.code !== 5) {
        // PORT: upstream interpolates `handle.code` here (not sort_handle.code) —
        // kept as-is.
        throw new DXFStructureError(
          `Invalid sort handle code ${handle.code}, expected 5`,
        );
      }
      this.table.set(handle.value as string, sortHandle.value as string);
    }
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_sort_ents_table.name);
    tagwriter.writeTag2(330, this.dxf.block_record_handle);
    this.exportTable(tagwriter);
  }

  exportTable(tagwriter: AbstractTagWriter): void {
    for (const [handle, sortHandle] of this.table) {
      tagwriter.writeTag2(331, handle);
      tagwriter.writeTag2(5, sortHandle);
    }
  }

  /** PORT: `__len__`. */
  get length(): number {
    return this.table.size;
  }

  /**
   * PORT: `__iter__` — yields all redraw associations as
   * `[object_handle, sort_handle]` tuples.
   */
  *[Symbol.iterator](): IterableIterator<[string, string]> {
    yield* this.table.entries();
  }

  /**
   * Append redraw association (handle, sort_handle).
   *
   * @param handle DXF entity handle (uppercase hex value without leading '0x')
   * @param sortHandle sort handle (uppercase hex value without leading '0x')
   */
  append(handle: string, sortHandle: string): void {
    this.table.set(handle, sortHandle);
  }

  /** Remove all handles from redraw order table. */
  clear(): void {
    this.table = new Map();
  }

  /**
   * Set all redraw associations from iterable `handles`, after removing all
   * existing associations.
   *
   * @param handles iterable yielding (object_handle, sort_handle) tuples
   */
  setHandles(handles: Iterable<readonly [string, string]>): void {
    // The sort_handle doesn't have to be unique, same or all handles can share
    // the same sort_handle and sort_handles can use existing handles too.
    //
    // The '0' handle can be used, but this sort_handle will be drawn as latest
    // (on top of all other entities) and not as first as expected. Invalid
    // entity handles will be ignored by AutoCAD.
    this.table = new Map(handles);
  }

  /** Remove all handles which do not exist in the drawing database. */
  removeInvalidHandles(): void {
    if (this.doc === null) {
      return;
    }
    const entitydb = this.doc.entitydb;
    const table = new Map<string, string>();
    for (const [handle, sortHandle] of this.table) {
      if (entitydb.has(handle)) {
        table.set(handle, sortHandle);
      }
    }
    this.table = table;
  }

  /**
   * Remove handle of DXF entity from redraw order table.
   *
   * @param handle DXF entity handle (uppercase hex value without leading '0x')
   */
  removeHandle(handle: string): void {
    // no error if handle does not exist (Python del/KeyError -> Map.delete)
    this.table.delete(handle);
  }
}

export const acdb_field = new DefSubclass("AcDbField", {
  evaluator_id: new DXFAttr(1),
  field_code: new DXFAttr(2),
  // Overflow of field code string
  field_code_overflow: new DXFAttr(3),
  // Number of child fields
  n_child_fields: new DXFAttr(90),
  // 360:  Child field ID (AcDbHardOwnershipId); repeats for number of children
  //  97:  Number of object IDs used in the field code
  // 331:  Object ID used in the field code (AcDbSoftPointerId); repeats for
  //       the number of object IDs used in the field code
  //  93:  Number of the data set in the field
  //   6:  Key string for the field data; a key-field pair is repeated for the
  //       number of data sets in the field
  //   7:  Key string for the evaluated cache; this key is hard-coded
  //       as ACFD_FIELD_VALUE
  //  90:  Data type of field value
  //  91:  Long value (if data type of field value is long)
  // 140:  Double value (if data type of field value is double)
  // 330:  ID value, AcDbSoftPointerId (if data type of field value is ID)
  //  92:  Binary data buffer size (if data type of field value is binary)
  // 310:  Binary data (if data type of field value is binary)
  // 301:  Format string
  //   9:  Overflow of Format string
  //  98:  Length of format string
});

// PORT: upstream `# todo: implement FIELD / register when done` — FIELD is NOT
// decorated with @register_entity, so it stays unregistered here as well.
/** DXF FIELD entity */
export class Field extends DXFObject {
  static override DXFTYPE = "FIELD";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_field);
}

/**
 * Returns `true` if the `entity` is a DXF object from the OBJECTS section,
 * otherwise the entity is a table or class entry or a graphic entity which can
 * not reside in the OBJECTS section.
 */
export function is_dxf_object(entity: DXFEntity): entity is DXFObject {
  if (entity instanceof DXFObject) {
    return true;
  }
  if (entity instanceof DXFTagStorage && !entity.isGraphicEntity) {
    return true;
  }
  return false;
}

// PORT: `b"".join(chunks)` — concatenate the 310 binary chunks into one buffer.
function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let size = 0;
  for (const c of chunks) size += c.length;
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

// PORT: `@register_entity` — self-register the decorated classes at module load.
factory.registerEntity(Placeholder as unknown as typeof DXFEntity);
factory.registerEntity(XRecord as unknown as typeof DXFEntity);
factory.registerEntity(VBAProject as unknown as typeof DXFEntity);
factory.registerEntity(SortEntsTable as unknown as typeof DXFEntity);
