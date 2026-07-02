// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/table.py — the generic `Table<T>` symbol-table base
// class and its nine concrete subclasses (LayerTable, LinetypeTable,
// TextstyleTable, ViewportTable, AppIDTable, ViewTable, BlockRecordTable,
// DimStyleTable, UCSTable). See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `TABLE_TYPE` is both a `static` class attribute (upstream `self.TABLE_TYPE`
//   resolves to the class attribute) AND a matching instance getter that reads
//   `this.constructor.TABLE_TYPE`, so `table.TABLE_TYPE` works on instances and
//   subclasses override only the static.
// * OrderedDict → JS `Map` (insertion order preserved). `key(name)` normalises
//   via `makeTableKey` for the case-insensitive lookups.
// * `key` is exposed as BOTH a static method (upstream `@staticmethod`) and an
//   instance method (upstream `self.key(...)`), both delegating to
//   `makeTableKey`.
// * Python subscript / membership / len / iter map to methods:
//     name in table   → table.hasEntry(name)   (`__contains__` = has_entry)
//     len(table)       → table.length           (`__len__`)
//     iter(table)      → table[Symbol.iterator] (`__iter__`)
// * `doc` is typed structurally (`TableDocument`) — the real `Drawing` lands in
//   phase-4 W6. Only `entitydb` (a real `EntityDB`) and `dxfversion` are used
//   directly; `factory.createDbEntry` / `factory.bind` take the same structural
//   `DrawingLike`.
// * ViewportTable stores LISTS of VPORT per key (a multi-viewport configuration
//   can consist of several VPORT entries with the same name). The base
//   `entries` map is `Map<string, T>`; ViewportTable reinterprets it as
//   `Map<string, VPort[]>` via casts, mirroring upstream's `# type: ignore`.
// ============================================================================

import { Auditor, AuditError } from "../audit.js";
import * as const_ from "../lldxf/const.js";
import {
  makeTableKey,
  isValidAciColor,
  isValidLineweight,
} from "../lldxf/validator.js";
import { TableHead } from "../entities/tablehead.js";
import {
  factory,
  DXFEntity,
  Layer,
  Linetype,
  Textstyle,
  VPort,
  View,
  AppID,
  UCSTableEntry,
  BlockRecord,
  DimStyle,
  isGraphicEntity,
} from "../entities/index.js";
import type { DrawingLike } from "../entities/factory.js";
import type { EntityDB } from "../entitydb.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: upstream `logging.getLogger("ezdxf")`; ezdxf-ts uses a no-op stub per
// module (see loader.ts / header.ts).
const logger = {
  warning(_msg: string): void {},
};

/**
 * PORT: structural stand-in for `Drawing` (phase-4 W6). A `Table` only touches
 * the entity database and the DXF version; `factory.createDbEntry` / `bind`
 * accept the wider `DrawingLike`.
 */
export interface TableDocument extends DrawingLike {
  entitydb: EntityDB;
  dxfversion: string;
}

export class Table<T extends DXFEntity> {
  static TABLE_TYPE = "UNKNOWN";

  doc: TableDocument | null = null;
  entries: Map<string, T> = new Map();
  protected _head: TableHead = new TableHead();

  /** PORT: instance mirror of the `TABLE_TYPE` class attribute. */
  get TABLE_TYPE(): string {
    return (this.constructor as typeof Table).TABLE_TYPE;
  }

  /** Loading interface. (internal API) */
  load(doc: TableDocument, entities: Iterator<DXFEntity>): void {
    this.doc = doc;
    const first = entities.next();
    const tableHead = first.done ? undefined : first.value;
    if (tableHead instanceof TableHead) {
      this._head = tableHead;
    } else {
      throw new const_.DXFStructureError(
        "Critical structure error in TABLES section.",
      );
    }
    const expectedEntryDxftype = this.TABLE_TYPE;
    for (let it = entities.next(); !it.done; it = entities.next()) {
      const tableEntry = it.value;
      if (tableEntry.dxftype() === expectedEntryDxftype) {
        this.append(tableEntry as T);
      } else {
        logger.warning(
          `Ignored invalid DXF entity type '${tableEntry.dxftype()}'` +
            ` in ${this.TABLE_TYPE} table.`,
        );
      }
    }
  }

  /** Reset table. (internal API) */
  reset(doc: TableDocument, handle: string): void {
    this.doc = doc;
    this.setHead(this.TABLE_TYPE, handle);
    this.entries.clear();
  }

  protected setHead(name: string, handle: string | null = null): void {
    this._head = TableHead.new({
      handle,
      owner: "0",
      dxfattribs: { name },
      doc: this.doc,
    }) as TableHead;
  }

  /** Returns table head entry. */
  get head(): TableHead {
    return this._head;
  }

  get name(): string {
    return this.TABLE_TYPE;
  }

  /** Unified table entry key. */
  static key(name: string): string {
    return makeTableKey(name);
  }

  /** PORT: instance form of the `key` staticmethod (upstream `self.key`). */
  key(name: string): string {
    return makeTableKey(name);
  }

  /** Returns `true` if a table entry `name` exists. */
  hasEntry(name: string): boolean {
    return this.entries.has(this.key(name));
  }

  /** PORT: `__contains__` = `has_entry`. */
  contains(name: string): boolean {
    return this.hasEntry(name);
  }

  /** PORT: `__len__`. Count of table entries. */
  get length(): number {
    return this.entries.size;
  }

  /** PORT: `__iter__`. Iterable of all (alive) table entries. */
  *[Symbol.iterator](): IterableIterator<T> {
    for (const e of this.entries.values()) {
      if (e.isAlive) {
        yield e;
      }
    }
  }

  /**
   * Create a new table entry `name`.
   *
   * @throws {DXFTableEntryError} entry `name` already exists
   */
  new(name: string, dxfattribs?: Record<string, unknown>): T {
    if (this.hasEntry(name)) {
      throw new const_.DXFTableEntryError(
        `${this.TABLE_TYPE} '${name}' already exists!`,
      );
    }
    dxfattribs = dxfattribs || {};
    dxfattribs["name"] = name;
    dxfattribs["owner"] = this._head.dxf.handle;
    return this.newEntry(dxfattribs);
  }

  /**
   * Returns table entry `name` (case-insensitive).
   *
   * @throws {DXFTableEntryError} table entry does not exist
   */
  get(name: string): T {
    const entry = this.entries.get(this.key(name));
    if (entry !== undefined) {
      return entry;
    }
    throw new const_.DXFTableEntryError(name);
  }

  /**
   * Returns table entry by handle or `undefined` if entry does not exist.
   * (internal API)
   */
  getEntryByHandle(handle: string): T | undefined {
    const entry = this.doc!.entitydb.get(handle);
    if (entry && entry.dxftype() === this.TABLE_TYPE) {
      return entry as T;
    }
    return undefined;
  }

  /**
   * Returns the handle of table entry by `name` (case-insensitive), or an empty
   * string if no entry for the given name exists. (internal API)
   */
  getHandleOfEntry(name: string): string {
    const entry = this.entries.get(this.key(name));
    if (entry !== undefined) {
      return entry.dxf.handle as string;
    }
    return "";
  }

  /**
   * Removes table entry `name` (case-insensitive).
   *
   * @throws {DXFTableEntryError} table entry does not exist
   */
  remove(name: string): void {
    const key = this.key(name);
    const entry = this.get(name);
    this.entitydb.deleteEntity(entry);
    this.discard(key);
  }

  /**
   * Returns a new table entry `new_name` as copy of `name`, replaces entry
   * `new_name` if it already exists.
   *
   * @throws {DXFTableEntryError} table entry does not exist
   */
  duplicateEntry(name: string, newName: string): T {
    const entry = this.get(name);
    const entitydb = this.entitydb;
    let newEntry: DXFEntity;
    if (entitydb) {
      newEntry = entitydb.duplicateEntity(entry);
    } else {
      // only for testing!
      newEntry = entry.copy();
    }
    newEntry.dxf.name = newName;
    const typed = newEntry as T;
    this.append(typed);
    return typed;
  }

  /**
   * Remove table entry without destroying object (case-insensitive).
   * (internal API)
   */
  discard(name: string): void {
    // PORT: Python `del self.entries[key]` raises KeyError on a missing key;
    // `discard` is only reached after a successful `get`, so no throw needed.
    this.entries.delete(this.key(name));
  }

  /** Replace table entry `name` by new `entry`. (internal API) */
  replace(name: string, entry: T): void {
    this.discard(name);
    this.append(entry);
  }

  get entitydb(): EntityDB {
    return this.doc!.entitydb;
  }

  /**
   * Create and add a new table-entry of type `self.TABLE_TYPE`.
   *
   * Does not check if an entry `dxfattribs['name']` already exists! Duplicate
   * entries are possible for Viewports.
   */
  newEntry(dxfattribs: Record<string, unknown>): T {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    const entry = factory.createDbEntry(
      this.TABLE_TYPE,
      dxfattribs,
      this.doc,
    ) as T;
    this.append(entry);
    return entry;
  }

  /**
   * Add a table entry, replaces existing entries with the same name.
   * (internal API)
   */
  protected append(entry: T): void {
    if (entry.dxftype() !== this.TABLE_TYPE) {
      throw new Error(`assert entry.dxftype() == ${this.TABLE_TYPE}`);
    }
    this.entries.set(this.key(entry.dxf.name as string), entry);
  }

  /**
   * Add a table `entry`, created by another object than this table.
   * (internal API)
   *
   * @throws {DXFTypeError} invalid table entry type
   * @throws {DXFTableEntryError} entry already exists
   */
  addEntry(entry: T): void {
    if (entry.dxftype() !== this.TABLE_TYPE) {
      throw new const_.DXFTypeError(
        `Invalid table entry type ${entry.dxftype()} ` +
          `for table ${this.TABLE_TYPE}`,
      );
    }
    const name = entry.dxf.name as string;
    if (this.hasEntry(name)) {
      throw new const_.DXFTableEntryError(
        `${this._head.dxf.name} ${name} already exists!`,
      );
    }
    if (this.doc) {
      factory.bind(entry, this.doc);
    }
    entry.dxf.owner = this._head.dxf.handle;
    this.append(entry);
  }

  /** Export DXF representation. (internal API) */
  exportDxf(tagwriter: AbstractTagWriter): void {
    this.updateOwnerHandles();
    // The table head itself has no owner and is therefore always '0':
    this._head.dxf.owner = "0";
    this._head.dxf.count = this.length;
    this._head.exportDxf(tagwriter);
    this.exportTableEntries(tagwriter);
    tagwriter.writeTag2(0, "ENDTAB");
  }

  exportTableEntries(tagwriter: AbstractTagWriter): void {
    for (const entry of this.entries.values()) {
      entry.exportDxf(tagwriter);
    }
  }

  updateOwnerHandles(): void {
    const ownerHandle = this._head.dxf.handle;
    for (const entry of this.entries.values()) {
      if (entry.isAlive) {
        entry.dxf.owner = ownerHandle;
      }
    }
  }

  /**
   * Set new `handle` for table, also updates the `owner` tag of table entries.
   * (internal API)
   */
  setHandle(handle: string): void {
    if (this._head.dxf.handle == null) {
      this._head.dxf.handle = handle;
      this.updateOwnerHandles();
    }
  }

  audit(auditor: Auditor): void {
    // The table entries are stored in the entity database and are already
    // audited!
    this.fixTableHead(auditor);
    this.fixEntryHandles(auditor);
  }

  protected fixEntryHandles(auditor: Auditor): void {
    // Why: see duplicate handle issue #604
    const entitydb = this.entitydb;
    for (const entry of this) {
      const entity = entitydb.get(entry.dxf.handle as string);
      if (entity !== entry) {
        // duplicate handle usage
        // This can break entities referring to this entity, but at least the
        // DXF is readable.
        entry.dxf.handle = entitydb.nextHandle();
        this.entitydb.add(entry);
        auditor.fixedError(
          AuditError.INVALID_TABLE_HANDLE,
          `Fixed invalid table entry handle in ${entry}`,
        );
      }
    }
  }

  protected fixTableHead(auditor: Auditor): void {
    const head = this.head;
    const entitydb = this.entitydb;
    // fix silently for older DXF versions
    const log =
      (auditor.doc as { dxfversion: string }).dxfversion > const_.DXF12;

    const fixHead = (): void => {
      head.dxf.handle = entitydb.nextHandle();
      entitydb.add(head);
      if (log) {
        auditor.fixedError(
          AuditError.INVALID_TABLE_HANDLE,
          `Fixed invalid table head handle in table ${this.name}`,
        );
      }
    };

    // Another exception for an invalid owner tag, but this usage is covered in
    // Auditor.check_owner_exist():
    head.dxf.owner = "0";
    const handle = head.dxf.handle as string | null;
    if (handle == null || handle === "0") {
      // Entity database does not assign new handle:
      fixHead();
    } else {
      // Why: see duplicate handle issue #604
      const entry = this.entitydb.get(handle);
      if (entry !== head) {
        // another entity has the same handle!
        fixHead();
      }
    }
    // Just to be sure owner handle is valid in every circumstance:
    this.updateOwnerHandles();
  }
}

export class LayerTable extends Table<Layer> {
  static override TABLE_TYPE = "LAYER";

  override newEntry(dxfattribs: Record<string, unknown>): Layer {
    const layer = super.newEntry(dxfattribs);
    if (this.doc) {
      layer.setRequiredAttributes();
    }
    return layer;
  }

  add(
    name: string,
    options: {
      color?: number;
      trueColor?: number | null;
      linetype?: string;
      lineweight?: number;
      plot?: boolean;
      transparency?: number | null;
      dxfattribs?: Record<string, unknown> | null;
    } = {},
  ): Layer {
    const {
      color = const_.BYLAYER,
      trueColor = null,
      linetype = "Continuous",
      lineweight = const_.LINEWEIGHT_BYLAYER,
      plot = true,
      transparency = null,
      dxfattribs: dxfattribsArg = null,
    } = options;
    const dxfattribs: Record<string, unknown> = { ...(dxfattribsArg || {}) };
    if (isValidAciColor(color)) {
      dxfattribs["color"] = color;
    } else {
      throw new const_.DXFValueError(`invalid color: ${color}`);
    }
    dxfattribs["linetype"] = linetype;
    if (isValidLineweight(lineweight)) {
      dxfattribs["lineweight"] = lineweight;
    } else {
      throw new const_.DXFValueError(`invalid lineweight: ${lineweight}`);
    }
    if (trueColor != null) {
      dxfattribs["true_color"] = Math.trunc(trueColor);
    }
    dxfattribs["plot"] = plot ? 1 : 0;
    const layer = this.new(name, dxfattribs);
    if (transparency != null) {
      layer.transparency = transparency;
    }
    return layer;
  }

  /** Create table entries for all referenced layers if they don't exist. */
  createReferencedLayers(): void {
    if (this.doc == null) {
      return;
    }
    for (const e of this.doc.entitydb.values()) {
      if (!isGraphicEntity(e)) {
        continue;
      }
      const layerName = (e.dxf.get("layer", "") as string) || "";
      if (layerName && !this.hasEntry(layerName)) {
        // create layer table entry with default settings
        this.add(layerName);
      }
    }
  }
}

export class LinetypeTable extends Table<Linetype> {
  static override TABLE_TYPE = "LTYPE";

  override newEntry(dxfattribs: Record<string, unknown>): Linetype {
    const pattern = ("pattern" in dxfattribs
      ? dxfattribs["pattern"]
      : [0.0]) as readonly number[] | string;
    const length = ("length" in dxfattribs ? dxfattribs["length"] : 0) as number;
    delete dxfattribs["pattern"];
    delete dxfattribs["length"];
    const ltype = super.newEntry(dxfattribs);
    ltype.setupPattern(pattern, length);
    return ltype;
  }

  add(
    name: string,
    pattern: readonly number[] | string,
    options: {
      description?: string;
      length?: number;
      dxfattribs?: Record<string, unknown> | null;
    } = {},
  ): Linetype {
    const { description = "", length = 0.0, dxfattribs: dxfattribsArg = null } =
      options;
    const dxfattribs: Record<string, unknown> = { ...(dxfattribsArg || {}) };
    dxfattribs["name"] = name;
    dxfattribs["description"] = String(description);
    dxfattribs["pattern"] = pattern;
    dxfattribs["length"] = Number(length);
    return this.newEntry(dxfattribs);
  }
}

export class TextstyleTable extends Table<Textstyle> {
  static override TABLE_TYPE = "STYLE";

  shxFiles: Map<string, Textstyle> = new Map();

  override exportTableEntries(tagwriter: AbstractTagWriter): void {
    super.exportTableEntries(tagwriter);
    for (const shxFile of this.shxFiles.values()) {
      shxFile.exportDxf(tagwriter);
    }
  }

  protected override append(entry: Textstyle): void {
    if (entry.dxf.name === "" && ((entry.dxf.flags as number) & 1)) {
      // shx shape file
      this.shxFiles.set(this.key(entry.dxf.font as string), entry);
    } else {
      this.entries.set(this.key(entry.dxf.name as string), entry);
    }
  }

  override updateOwnerHandles(): void {
    super.updateOwnerHandles();
    const ownerHandle = this._head.dxf.handle;
    for (const entry of this.shxFiles.values()) {
      entry.dxf.owner = ownerHandle;
    }
  }

  add(
    name: string,
    options: { font: string; dxfattribs?: Record<string, unknown> | null },
  ): Textstyle {
    const dxfattribs: Record<string, unknown> = { ...(options.dxfattribs || {}) };
    dxfattribs["name"] = name;
    dxfattribs["font"] = String(options.font);
    dxfattribs["last_height"] = 2.5; // maybe required by AutoCAD
    return this.newEntry(dxfattribs);
  }

  /**
   * Add a new shape font (SHX file) entry. These special text style entries
   * have no name.
   *
   * @throws {DXFTableEntryError} entry already exists
   */
  addShx(
    shxFileName: string,
    options: { dxfattribs?: Record<string, unknown> | null } = {},
  ): Textstyle {
    if (this.findShx(shxFileName) !== undefined) {
      throw new const_.DXFTableEntryError(
        `${this._head.dxf.name} shape file entry for ` +
          `'${shxFileName}' already exists!`,
      );
    }
    const dxfattribs: Record<string, unknown> = { ...(options.dxfattribs || {}) };
    dxfattribs["name"] = ""; // shape file entry has no name
    dxfattribs["flags"] = 1; // shape file flag
    dxfattribs["font"] = shxFileName;
    dxfattribs["last_height"] = 2.5; // maybe required by AutoCAD
    return this.newEntry(dxfattribs);
  }

  /** Get existing entry for a shape file (SHX file), or create a new entry. */
  getShx(shxFileName: string): Textstyle {
    const shapeFile = this.findShx(shxFileName);
    if (shapeFile === undefined) {
      return this.addShx(shxFileName);
    }
    return shapeFile;
  }

  /** Find the shape file (SHX file) text style entry, case-insensitive. */
  findShx(shxFileName: string): Textstyle | undefined {
    return this.shxFiles.get(this.key(shxFileName));
  }

  /** Discard the shape file (SHX file) entry; no error if it does not exist. */
  discardShx(shxFileName: string): void {
    this.shxFiles.delete(this.key(shxFileName));
  }
}

export class ViewportTable extends Table<VPort> {
  static override TABLE_TYPE = "VPORT";
  // Viewport-Table can have multiple entries with the same name; each table
  // entry is a list of VPORT entries.

  /** PORT: reinterpret the base `entries` map as lists of VPORT. */
  private get vpEntries(): Map<string, VPort[]> {
    return this.entries as unknown as Map<string, VPort[]>;
  }

  override exportTableEntries(tagwriter: AbstractTagWriter): void {
    for (const entry of this.vpEntries.values()) {
      for (const e of entry) {
        e.exportDxf(tagwriter);
      }
    }
  }

  /** Create a new table entry. */
  override new(name: string, dxfattribs?: Record<string, unknown>): VPort {
    dxfattribs = dxfattribs || {};
    dxfattribs["name"] = name;
    return this.newEntry(dxfattribs);
  }

  /**
   * Add a new modelspace viewport entry. A modelspace viewport configuration
   * can consist of multiple viewport entries with the same name.
   */
  add(
    name: string,
    options: { dxfattribs?: Record<string, unknown> | null } = {},
  ): VPort {
    const dxfattribs: Record<string, unknown> = { ...(options.dxfattribs || {}) };
    dxfattribs["name"] = name;
    return this.newEntry(dxfattribs);
  }

  /** Remove table-entry from table and entitydb by name. */
  override remove(name: string): void {
    const key = this.key(name);
    const entries = this.get(name) as unknown as VPort[];
    for (const entry of entries) {
      this.entitydb.deleteEntity(entry);
    }
    this.vpEntries.delete(key);
  }

  override *[Symbol.iterator](): IterableIterator<VPort> {
    for (const entries of this.vpEntries.values()) {
      yield* entries;
    }
  }

  private *flatten(): IterableIterator<VPort> {
    for (const entries of this.vpEntries.values()) {
      yield* entries;
    }
  }

  override get length(): number {
    // calling the iterator invokes recursion!
    return [...this.flatten()].length;
  }

  override newEntry(dxfattribs: Record<string, unknown>): VPort {
    if (this.doc == null) {
      throw new Error("valid DXF document expected");
    }
    const entry = factory.createDbEntry(
      this.TABLE_TYPE,
      dxfattribs,
      this.doc,
    ) as VPort;
    this.append(entry);
    return entry;
  }

  override duplicateEntry(_name: string, _newName: string): VPort {
    throw new Error("NotImplementedError");
  }

  protected override append(entry: VPort): void {
    const key = this.key(entry.dxf.name as string);
    const existing = this.vpEntries.get(key);
    if (existing !== undefined) {
      existing.push(entry);
    } else {
      this.vpEntries.set(key, [entry]); // store list of VPORT
    }
  }

  override replace(name: string, entry: VPort | VPort[]): void {
    this.discard(name);
    const config: VPort[] = Array.isArray(entry) ? entry : [entry];
    if (config.length === 0) {
      return;
    }
    const key = this.key(config[0]!.dxf.name as string);
    this.vpEntries.set(key, config);
  }

  override updateOwnerHandles(): void {
    const ownerHandle = this._head.dxf.handle;
    for (const entries of this.vpEntries.values()) {
      for (const entry of entries) {
        entry.dxf.owner = ownerHandle;
      }
    }
  }

  /**
   * Returns the list of {@link VPort} objects for the multi-viewport
   * configuration `name`.
   *
   * @throws {DXFTableEntryError} configuration does not exist
   */
  getConfig(name: string): VPort[] {
    const entries = this.vpEntries.get(this.key(name));
    if (entries === undefined) {
      throw new const_.DXFTableEntryError(name);
    }
    return entries;
  }

  /** Delete all {@link VPort} objects of the multi-viewport config `name`. */
  deleteConfig(name: string): void {
    this.remove(name);
  }
}

export class AppIDTable extends Table<AppID> {
  static override TABLE_TYPE = "APPID";

  add(
    name: string,
    options: { dxfattribs?: Record<string, unknown> | null } = {},
  ): AppID {
    const dxfattribs: Record<string, unknown> = { ...(options.dxfattribs || {}) };
    dxfattribs["name"] = name;
    return this.newEntry(dxfattribs);
  }
}

export class ViewTable extends Table<View> {
  static override TABLE_TYPE = "VIEW";

  add(
    name: string,
    options: { dxfattribs?: Record<string, unknown> | null } = {},
  ): View {
    const dxfattribs: Record<string, unknown> = { ...(options.dxfattribs || {}) };
    dxfattribs["name"] = name;
    return this.newEntry(dxfattribs);
  }
}

export class BlockRecordTable extends Table<BlockRecord> {
  static override TABLE_TYPE = "BLOCK_RECORD";

  add(
    name: string,
    options: { dxfattribs?: Record<string, unknown> | null } = {},
  ): BlockRecord {
    const dxfattribs: Record<string, unknown> = { ...(options.dxfattribs || {}) };
    dxfattribs["name"] = name;
    return this.newEntry(dxfattribs);
  }
}

export class DimStyleTable extends Table<DimStyle> {
  static override TABLE_TYPE = "DIMSTYLE";

  add(
    name: string,
    options: { dxfattribs?: Record<string, unknown> | null } = {},
  ): DimStyle {
    const dxfattribs: Record<string, unknown> = { ...(options.dxfattribs || {}) };
    dxfattribs["name"] = name;
    return this.newEntry(dxfattribs);
  }
}

export class UCSTable extends Table<UCSTableEntry> {
  static override TABLE_TYPE = "UCS";

  add(
    name: string,
    options: { dxfattribs?: Record<string, unknown> | null } = {},
  ): UCSTableEntry {
    const dxfattribs: Record<string, unknown> = { ...(options.dxfattribs || {}) };
    dxfattribs["name"] = name;
    return this.newEntry(dxfattribs);
  }
}
