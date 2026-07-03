// Copyright (c) 2017-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/audit.py — the `Auditor`, which checks a `Drawing` for
// structural and entity-level defects, fixes the recoverable ones, and records
// the rest. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `AuditError(IntEnum)` → numeric `enum` (values verified against upstream).
//   The previous phase-6 stub only declared the subset of codes referenced by
//   entity code; this is the complete enum.
// * `ErrorEntry` is a plain data class (no behavior).
// * `__len__`/`__bool__`/`__iter__` → `length` getter / (implicit truthiness via
//   `length`) / `[Symbol.iterator]`. Consumers use `errors`/`fixes` directly.
// * `print_error_report`/`print_fixed_errors` take a `TextStream` (only `write`
//   is required); the default writes to stdout/console. No ported test drives
//   the reports.
// * `BlockCycleDetector` reads the block-name key function from `doc.blocks`
//   (`BlocksSection.key`, lower-case) via the instance's constructor to avoid a
//   runtime import cycle (blocks.ts imports this module).
// * `NULLVEC.isclose(v)` → `NULLVEC.isClose(v)`.
// ============================================================================

import { DXFStructureError, VALID_DXF_LINEWEIGHT_VALUES } from "./lldxf/const.js";
import {
  makeTableKey,
  isValidLayerName,
  fixLineweight,
  isTransparency,
} from "./lldxf/validator.js";
import { isBound } from "./entities/factory.js";
import { NULLVEC } from "./math/index.js";
import type { DXFEntity } from "./entities/dxfentity.js";
import type { Drawing } from "./document.js";

export const __all__ = [
  "Auditor",
  "AuditError",
  "audit",
  "BlockCycleDetector",
] as const;

export enum AuditError {
  // DXF structure errors:
  MISSING_REQUIRED_ROOT_DICT_ENTRY = 1,
  DUPLICATE_TABLE_ENTRY_NAME = 2,
  POINTER_TARGET_NOT_EXIST = 3,
  TABLE_NOT_FOUND = 4,
  MISSING_SECTION_TAG = 5,
  MISSING_SECTION_NAME_TAG = 6,
  MISSING_ENDSEC_TAG = 7,
  FOUND_TAG_OUTSIDE_SECTION = 8,
  REMOVED_UNSUPPORTED_SECTION = 9,
  REMOVED_UNSUPPORTED_TABLE = 10,
  REMOVED_INVALID_GRAPHIC_ENTITY = 11,
  REMOVED_INVALID_DXF_OBJECT = 12,
  REMOVED_STANDALONE_ATTRIB_ENTITY = 13,
  MISPLACED_ROOT_DICT = 14,
  ROOT_DICT_NOT_FOUND = 15,
  REMOVED_ENTITY_WITH_INVALID_OWNER_HANDLE = 16,
  MODELSPACE_NOT_FOUND = 17,
  ACTIVE_PAPERSPACE_LAYOUT_NOT_FOUND = 18,

  UNDEFINED_LINETYPE = 100,
  UNDEFINED_DIMENSION_STYLE = 101,
  UNDEFINED_TEXT_STYLE = 102,
  UNDEFINED_BLOCK = 103,
  INVALID_BLOCK_REFERENCE_CYCLE = 104,
  REMOVE_EMPTY_GROUP = 105,
  GROUP_ENTITIES_IN_DIFFERENT_LAYOUTS = 106,
  MISSING_REQUIRED_SEQEND = 107,
  ORPHANED_LAYOUT_ENTITY = 108,
  ORPHANED_PAPER_SPACE_BLOCK_RECORD_ENTITY = 109,
  INVALID_TABLE_HANDLE = 110,
  DECODING_ERROR = 111,
  CREATED_MISSING_OBJECT = 112,
  RESET_MLINE_STYLE = 113,
  INVALID_GROUP_ENTITIES = 114,
  UNDEFINED_BLOCK_NAME = 115,
  INVALID_INTEGER_VALUE = 116,
  INVALID_FLOATING_POINT_VALUE = 117,
  MISSING_PERSISTENT_REACTOR = 118,
  BLOCK_NAME_MISMATCH = 119,

  // DXF entity property errors:
  INVALID_ENTITY_HANDLE = 201,
  INVALID_OWNER_HANDLE = 202,
  INVALID_LAYER_NAME = 203,
  INVALID_COLOR_INDEX = 204,
  INVALID_LINEWEIGHT = 205,
  INVALID_MLINESTYLE_HANDLE = 206,
  INVALID_DIMSTYLE = 207,

  // DXF entity geometry or content errors:
  INVALID_EXTRUSION_VECTOR = 210,
  INVALID_MAJOR_AXIS = 211,
  INVALID_VERTEX_COUNT = 212,
  INVALID_DICTIONARY_ENTRY = 213,
  INVALID_CHARACTER = 214,
  INVALID_MLINE_VERTEX = 215,
  INVALID_MLINESTYLE_ELEMENT_COUNT = 216,
  INVALID_SPLINE_DEFINITION = 217,
  INVALID_SPLINE_CONTROL_POINT_COUNT = 218,
  INVALID_SPLINE_FIT_POINT_COUNT = 219,
  INVALID_SPLINE_KNOT_VALUE_COUNT = 220,
  INVALID_SPLINE_WEIGHT_COUNT = 221,
  INVALID_DIMENSION_GEOMETRY_LOCATION = 222,
  INVALID_TRANSPARENCY = 223,
  INVALID_CREASE_VALUE_COUNT = 224,
  INVALID_ELLIPSE_RATIO = 225,
  INVALID_HATCH_BOUNDARY_PATH = 226,
  TAG_ATTRIBUTE_MISSING = 227,
  INVALID_MESH_DATA = 228,
}

export const REQUIRED_ROOT_DICT_ENTRIES = [
  "ACAD_GROUP",
  "ACAD_PLOTSTYLENAME",
] as const;

/** Minimal text stream: only `write` is required (like Python `TextIO`). */
export interface TextStream {
  write(s: string): void;
}

const DEFAULT_STREAM: TextStream = {
  write(s: string): void {
    // PORT: Python writes partial lines to sys.stdout. There is no exact
    // equivalent in a browser; write to stdout when available, else console.
    const proc = (globalThis as { process?: { stdout?: { write(s: string): void } } }).process;
    if (proc?.stdout) {
      proc.stdout.write(s);
    } else {
      // eslint-disable-next-line no-console
      console.log(s);
    }
  },
};

export class ErrorEntry {
  code: number;
  entity: DXFEntity | null;
  message: string;
  data: unknown;

  constructor(
    code: number,
    message = "",
    dxfEntity: DXFEntity | null = null,
    data: unknown = null,
  ) {
    this.code = code; // error code AuditError()
    this.entity = dxfEntity; // source entity of error
    this.message = message; // error message
    this.data = data; // additional data as an arbitrary object
  }
}

// PORT: structural view of a table with a `__contains__`-style `hasEntry`.
interface ContainsTable {
  hasEntry(name: string): boolean;
}

export class Auditor {
  doc: Drawing;
  private _rootdictHandle: string;
  errors: ErrorEntry[] = [];
  fixes: ErrorEntry[] = [];
  private _trashcan: ReturnType<Drawing["entitydb"]["newTrashcan"]> | null;
  private _postAuditJobs: Array<() => void> = [];

  constructor(doc: Drawing) {
    if (doc == null || doc.rootdict == null || doc.entitydb == null) {
      throw new Error("assert doc, rootdict and entitydb required");
    }
    this.doc = doc;
    this._rootdictHandle = doc.rootdict.dxf.handle as string;
    this._trashcan = doc.entitydb.newTrashcan();
  }

  reset(): void {
    this.errors.length = 0;
    this.fixes.length = 0;
    this.emptyTrashcan();
  }

  /** PORT: `__len__` — count of unfixed errors. */
  get length(): number {
    return this.errors.length;
  }

  /** PORT: `__iter__` — iterate over all unfixed errors. */
  [Symbol.iterator](): IterableIterator<ErrorEntry> {
    return this.errors[Symbol.iterator]();
  }

  get entitydb(): Drawing["entitydb"] | null {
    if (this.doc) {
      return this.doc.entitydb;
    }
    return null;
  }

  /** `true` if any unrecoverable errors were detected. */
  get hasErrors(): boolean {
    return this.errors.length > 0;
  }

  /** `true` if any recoverable errors were fixed while auditing. */
  get hasFixes(): boolean {
    return this.fixes.length > 0;
  }

  /** `true` if the DXF document has any errors or fixes. */
  get hasIssues(): boolean {
    return this.hasFixes || this.hasErrors;
  }

  printErrorReport(
    errors: ErrorEntry[] | null = null,
    stream: TextStream = DEFAULT_STREAM,
  ): void {
    const entityStr = (count: number, code: number, entity: DXFEntity | null): string => {
      if (entity != null && entity.isAlive) {
        return `${padCount(count)}. Error [${code}] in ${String(entity)}.`;
      }
      return `${padCount(count)}. Error [${code}].`;
    };

    const errs = errors === null ? this.errors : [...errors];
    if (errs.length === 0) {
      stream.write("No unrecoverable errors found.\n\n");
    } else {
      stream.write(`${errs.length} errors found.\n\n`);
      errs.forEach((error, index) => {
        stream.write(entityStr(index + 1, error.code, error.entity) + "\n");
        stream.write("   " + error.message + "\n\n");
      });
    }
  }

  printFixedErrors(stream: TextStream = DEFAULT_STREAM): void {
    const entityStr = (count: number, code: number, entity: DXFEntity | null): string => {
      if (entity != null && entity.isAlive) {
        return `${padCount(count)}. Issue [${code}] fixed in ${String(entity)}.`;
      }
      return `${padCount(count)}. Issue [${code}] fixed.`;
    };

    if (this.fixes.length === 0) {
      stream.write("No issues fixed.\n\n");
    } else {
      stream.write(`${this.fixes.length} issues fixed.\n\n`);
      this.fixes.forEach((error, index) => {
        stream.write(entityStr(index + 1, error.code, error.entity) + "\n");
        stream.write("   " + error.message + "\n\n");
      });
    }
  }

  addError(
    code: number,
    message = "",
    dxfEntity: DXFEntity | null = null,
    data: unknown = null,
  ): void {
    this.errors.push(new ErrorEntry(code, message, dxfEntity, data));
  }

  fixedError(
    code: number,
    message = "",
    dxfEntity: DXFEntity | null = null,
    data: unknown = null,
  ): void {
    this.fixes.push(new ErrorEntry(code, message, dxfEntity, data));
  }

  /**
   * Remove error messages NOT defined by integer error `codes`.
   *
   * This is useful to remove errors which are not important for a specific file
   * usage.
   */
  purge(codes: Set<number>): void {
    this.errors = this.errors.filter((err) => codes.has(err.code));
  }

  run(): ErrorEntry[] {
    if (!this.checkRootDict()) {
      // no root dict found: abort audit process
      return this.errors;
    }
    this.doc.entitydb.audit(this);
    this.checkRootDictEntries();
    this.checkModelspaceExist();
    this.checkActiveLayoutExist();
    this.checkTables();
    this.doc.objects.audit(this);
    this.doc.blocks.audit(this);
    (this.doc.groups as { audit(a: Auditor): void }).audit(this);
    this.doc.layouts.audit(this);
    this.auditAllDatabaseEntities();
    this.checkBlockReferenceCycles();
    this.emptyTrashcan();
    this.doc.objects.purge();
    return this.errors;
  }

  emptyTrashcan(): void {
    if (this.hasTrashcan) {
      this._trashcan!.clear();
    }
  }

  trash(entity: DXFEntity | null | undefined): void {
    if (entity == null || !entity.isAlive) {
      return;
    }
    if (this.hasTrashcan && entity.dxf.handle != null) {
      this._trashcan!.add(entity.dxf.handle as string);
    } else {
      entity.destroy();
    }
  }

  get hasTrashcan(): boolean {
    return this._trashcan !== null;
  }

  addPostAuditJob(job: () => void): void {
    this._postAuditJobs.push(job);
  }

  checkRootDict(): boolean {
    const rootdict = this.doc.rootdict;
    if (rootdict.dxftype() !== "DICTIONARY") {
      this.addError(
        AuditError.ROOT_DICT_NOT_FOUND,
        `Critical error - first object in OBJECTS section is not the expected ` +
          `root dictionary, found ${String(rootdict)}.`,
      );
      return false;
    }
    if (rootdict.dxf.get("owner") !== "0") {
      rootdict.dxf.owner = "0";
      this.fixedError(
        AuditError.INVALID_OWNER_HANDLE,
        `Fixed invalid owner handle in root ${String(rootdict)}.`,
      );
    }
    return true;
  }

  checkRootDictEntries(): void {
    const rootdict = this.doc.rootdict;
    if (rootdict.dxftype() !== "DICTIONARY") {
      return;
    }
    for (const name of REQUIRED_ROOT_DICT_ENTRIES) {
      if (!rootdict.has(name)) {
        this.addError(
          AuditError.MISSING_REQUIRED_ROOT_DICT_ENTRY,
          `Missing rootdict entry: ${name}`,
          rootdict as unknown as DXFEntity,
        );
      }
    }
  }

  checkModelspaceExist(): void {
    const msp = this.doc.modelspace();
    if (!msp.isAlive) {
      this.addError(
        AuditError.MODELSPACE_NOT_FOUND,
        `Required modelspace layout not found.`,
      );
    }
  }

  checkActiveLayoutExist(): void {
    let layout: { isAlive: boolean } | null;
    try {
      layout = this.doc.activeLayout();
    } catch (e) {
      if (e instanceof DXFStructureError) {
        layout = null;
      } else {
        throw e;
      }
    }

    if (layout === null || layout.isAlive === false) {
      this.addError(
        AuditError.ACTIVE_PAPERSPACE_LAYOUT_NOT_FOUND,
        `Required active paperspace layout not found.`,
      );
    }
  }

  checkTables(): void {
    const tableSection = this.doc.tables;
    tableSection.viewports.audit(this);
    tableSection.linetypes.audit(this);
    tableSection.layers.audit(this);
    tableSection.styles.audit(this);
    tableSection.views.audit(this);
    tableSection.ucs.audit(this);
    tableSection.appids.audit(this);
    tableSection.dimstyles.audit(this);
    tableSection.block_records.audit(this);
  }

  /** Audit all entities stored in the entity database. */
  auditAllDatabaseEntities(): void {
    // Destruction of entities can occur while auditing.
    // Best practice to delete entities is to move them into the trashcan:
    // Auditor.trash(entity)
    const db = this.doc.entitydb;
    db.locked = true;
    // To create new entities while auditing, add a post audit job by calling
    // Auditor.addPostAuditJob() with a callable object or function as argument.
    this._postAuditJobs = [];
    for (const entity of db.values()) {
      if (entity.isAlive) {
        entity.audit(this);
      }
    }
    db.locked = false;
    this.emptyTrashcan();
    this.execPostAuditJobs();
  }

  execPostAuditJobs(): void {
    for (const call of this._postAuditJobs) {
      call();
    }
    this._postAuditJobs = [];
  }

  /**
   * Check for usage of undefined line types. AutoCAD does not load DXF files
   * with undefined line types.
   */
  checkEntityLinetype(entity: DXFEntity): void {
    assertSameDoc(this, entity);
    if (!entity.dxf.hasattr("linetype")) {
      return;
    }
    const linetype = makeTableKey(entity.dxf.linetype as string);
    // No table entry in linetypes required:
    if (linetype === "bylayer" || linetype === "byblock") {
      return;
    }

    if (!(this.doc.linetypes as unknown as ContainsTable).hasEntry(linetype)) {
      // Defaults to 'BYLAYER'
      entity.dxf.discard("linetype");
      this.fixedError(
        AuditError.UNDEFINED_LINETYPE,
        `Removed undefined linetype ${linetype} in ${String(entity)}`,
        entity,
        linetype,
      );
    }
  }

  /** Check for usage of undefined text styles. */
  checkTextStyle(entity: DXFEntity): void {
    assertSameDoc(this, entity);
    if (!entity.dxf.hasattr("style")) {
      return;
    }
    const style = entity.dxf.style as string;
    if (!(this.doc.styles as unknown as ContainsTable).hasEntry(style)) {
      // Defaults to 'Standard'
      entity.dxf.discard("style");
      this.fixedError(
        AuditError.UNDEFINED_TEXT_STYLE,
        `Removed undefined text style "${style}" from ${String(entity)}.`,
        entity,
        style,
      );
    }
  }

  /** Check for usage of undefined dimension styles. */
  checkDimensionStyle(entity: DXFEntity): void {
    assertSameDoc(this, entity);
    if (!entity.dxf.hasattr("dimstyle")) {
      return;
    }
    const dimstyle = entity.dxf.dimstyle as string;
    if (!(this.doc.dimstyles as unknown as ContainsTable).hasEntry(dimstyle)) {
      // The dimstyle attribute is not optional:
      entity.dxf.dimstyle = "Standard";
      this.fixedError(
        AuditError.UNDEFINED_DIMENSION_STYLE,
        `Replaced undefined dimstyle "${dimstyle}" in ` +
          `${String(entity)} by "Standard".`,
        entity,
        dimstyle,
      );
    }
  }

  /** Check layer names for invalid characters: <>/\":;?*|=' */
  checkForValidLayerName(entity: DXFEntity): void {
    const name = entity.dxf.layer as string;
    if (!isValidLayerName(name)) {
      // This error can't be fixed !?
      this.addError(
        AuditError.INVALID_LAYER_NAME,
        `Invalid layer name "${name}" in ${String(entity)}`,
        entity,
        name,
      );
    }
  }

  checkEntityColorIndex(entity: DXFEntity): void {
    const color = entity.dxf.color as number;
    // 0 == BYBLOCK
    // 256 == BYLAYER
    // 257 == BYOBJECT
    if (color < 0 || color > 257) {
      entity.dxf.discard("color");
      this.fixedError(
        AuditError.INVALID_COLOR_INDEX,
        `Removed invalid color index of ${String(entity)}.`,
        entity,
        color,
      );
    }
  }

  checkEntityLineweight(entity: DXFEntity): void {
    const weight = entity.dxf.lineweight as number;
    if (!VALID_DXF_LINEWEIGHT_VALUES.has(weight)) {
      entity.dxf.lineweight = fixLineweight(weight);
      this.fixedError(
        AuditError.INVALID_LINEWEIGHT,
        `Fixed invalid lineweight of ${String(entity)}.`,
        entity,
      );
    }
  }

  checkOwnerExist(entity: DXFEntity): void {
    assertSameDoc(this, entity);
    if (!entity.dxf.hasattr("owner")) {
      // important for recover mode
      return;
    }
    const doc = this.doc;
    const ownerHandle = entity.dxf.owner as string;
    const handle = entity.dxf.get("handle", "0") as string;
    if (ownerHandle === "0") {
      // Root-Dictionary or Table-Head:
      if (handle === this._rootdictHandle || entity.dxftype() === "TABLE") {
        return; // '0' handle as owner is valid
      }
    }
    if (!doc.entitydb.has(ownerHandle)) {
      if (handle === this._rootdictHandle) {
        entity.dxf.owner = "0";
        this.fixedError(
          AuditError.INVALID_OWNER_HANDLE,
          `Fixed invalid owner handle in root ${String(entity)}.`,
        );
      } else if (entity.dxftype() === "TABLE") {
        const name = entity.dxf.get("name", "UNKNOWN") as string;
        entity.dxf.owner = "0";
        this.fixedError(
          AuditError.INVALID_OWNER_HANDLE,
          `Fixed invalid owner handle for ${name} table.`,
        );
      } else {
        this.fixedError(
          AuditError.INVALID_OWNER_HANDLE,
          `Deleted ${String(entity)} entity with invalid owner ` +
            `handle #${ownerHandle}.`,
        );
        this.trash(doc.entitydb.get(handle));
      }
    }
  }

  checkExtrusionVector(entity: DXFEntity): void {
    if (NULLVEC.isclose(entity.dxf.extrusion)) {
      entity.dxf.discard("extrusion");
      this.fixedError(
        AuditError.INVALID_EXTRUSION_VECTOR,
        `Fixed extrusion vector for entity: ${String(entity)}.`,
        entity,
      );
    }
  }

  checkTransparency(entity: DXFEntity): void {
    const value = entity.dxf.transparency;
    if (value == null) {
      return;
    }
    if (!isTransparency(value)) {
      entity.dxf.discard("transparency");
      this.fixedError(
        AuditError.INVALID_TRANSPARENCY,
        `Fixed invalid transparency for entity: ${String(entity)}.`,
        entity,
      );
    }
  }

  checkBlockReferenceCycles(): void {
    const cycleDetector = new BlockCycleDetector(this.doc);
    for (const block of this.doc.blocks) {
      if (cycleDetector.hasCycle(block.name)) {
        this.addError(
          AuditError.INVALID_BLOCK_REFERENCE_CYCLE,
          `Invalid block reference cycle detected in ` +
            `block "${block.name}".`,
          block.blockRecord as unknown as DXFEntity,
        );
      }
    }
  }
}

/** PORT: `f"{count:4d}"` — right-justify count in a 4-char field. */
function padCount(count: number): string {
  return String(count).padStart(4, " ");
}

/** PORT: `assert self.doc is entity.doc, "Entity from different DXF document."` */
function assertSameDoc(auditor: Auditor, entity: DXFEntity): void {
  if (auditor.doc !== entity.doc) {
    throw new Error("Entity from different DXF document.");
  }
}

export class BlockCycleDetector {
  key: (name: string) => string;
  blocks: Record<string, Set<string>>;

  constructor(doc: Drawing) {
    // PORT: `doc.blocks.key` (BlocksSection.key, lower-case). Read via the
    // instance's constructor to avoid importing blocks.ts (import cycle).
    const keyFn = (doc.blocks.constructor as unknown as { key(n: string): string }).key;
    this.key = (name: string) => keyFn(name);
    this.blocks = this._buildBlockLedger(doc.blocks);
  }

  private _buildBlockLedger(
    blocks: Iterable<{ name: string; query(q: string): Iterable<DXFEntity> }>,
  ): Record<string, Set<string>> {
    const ledger: Record<string, Set<string>> = {};
    for (const block of blocks) {
      const inserts = new Set<string>();
      for (const insert of block.query("INSERT")) {
        inserts.add(this.key(insert.dxf.get("name", "") as string));
      }
      ledger[this.key(block.name)] = inserts;
    }
    return ledger;
  }

  hasCycle(blockName: string): boolean {
    const path: string[] = [];
    const check = (name: string): boolean => {
      // block 'name' does not exist: ignore this error, because it is not the
      // task of this method to detect not existing block definitions
      const inserts = this.blocks[name];
      if (inserts === undefined) {
        return false; // Not existing blocks can't create cycles.
      }
      path.push(name);
      for (const n of inserts) {
        if (path.includes(n)) {
          return true;
        } else if (check(n)) {
          return true;
        }
      }
      path.pop();
      return false;
    };

    return check(this.key(blockName));
  }
}

/**
 * Setup an `Auditor` object, run the audit process for `entity` and return the
 * result as `Auditor` object.
 *
 * @param entity DXF entity to validate
 * @param doc bounded DXF document of `entity`
 */
export function audit(entity: DXFEntity, doc: Drawing): Auditor {
  if (!entity.isAlive) {
    throw new TypeError("Entity is destroyed.");
  }

  // Validation of unbound entities is possible, but it is not useful to
  // validate entities against a different DXF document:
  if (entity.dxf.handle != null && !isBound(entity, doc as never)) {
    throw new Error("Entity is bound to different DXF document.");
  }

  const auditor = new Auditor(doc);
  entity.audit(auditor);
  return auditor;
}
