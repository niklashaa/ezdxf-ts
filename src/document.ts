// Copyright (c) 2011-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/document.py — the `Drawing` class (the DXF document), the
// `MetaData` family (R12 + R2000 variants) and the module-level helpers. See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (waves W6/W7).
//
// ============================================================================
// PORT NOTES — file I/O surface
// ----------------------------------------------------------------------------
// Upstream `Drawing` reads/writes text and binary *streams* and Python file
// objects. The browser has no filesystem, so this port exposes a string /
// `Uint8Array` surface instead:
//   * `writeText(fmt?)     : string`      — DXF as ASCII text (was `write(fp)`)
//   * `encode(s)           : Uint8Array`  — encode a DXF string to bytes
//   * `static read(text)   : Drawing`     — load from a DXF text string
//   * `static readText`     alias of `read`
//   * `static load(tagLoader)` / `static fromTags(compiledTags)` — unchanged
// The stream-based `write(stream, fmt)` (an `AbstractTagWriter` sink) is kept
// for parity with the upstream export path and is what `writeText` builds on.
// `saveas` / `save` (filesystem writers) throw a PORT error — use `writeText`.
//
// PORT NOTES — browser-limited surface
// ----------------------------------------------------------------------------
//   * `save` / `saveas` (filesystem writers) throw a PORT error — the browser
//     has no filesystem; use `writeText()` (ASCII) / `writeBinary()` (binary) /
//     `encode()` instead.
//   * Binary DXF for legacy codepages (cp1252 …) is unsupported (CONVENTIONS.md);
//     `write(stream, "bin")` uses UTF-8, correct for R2007+ documents.
// ============================================================================

import * as ezdxf from "./options.js";
import { __version__ } from "./version.js";
import { Messenger } from "./messenger.js";
import * as msgtypes from "./msgtypes.js";
import { EntityDB } from "./entitydb.js";
import { Auditor } from "./audit.js";
import { groupby, type KeyFunc } from "./groupby.js";
import { Layouts } from "./layouts/layouts.js";
import type { Modelspace, Paperspace, Layout } from "./layouts/layout.js";
import * as const_ from "./lldxf/const.js";
import {
  BLK_XREF,
  BLK_EXTERNAL,
  DXF13,
  DXF14,
  DXF2000,
  DXF2007,
  DXF12,
  DXF2013,
  DXFVersionError,
  DXFStructureError,
  DXFValueError,
  DXFKeyError,
  MAX_STR_LEN,
} from "./lldxf/const.js";
import * as loader from "./lldxf/loader.js";
import { asciiTagsLoader, tagCompiler } from "./lldxf/tagger.js";
import {
  AbstractTagWriter,
  TagWriter,
  BinaryTagWriter,
  StringWriter,
  BytesWriter,
  type TextWriter,
  type BinaryWriter,
} from "./lldxf/tagwriter.js";
import { EntityQuery } from "./query.js";
import { DimensionRenderer } from "./render/dimension.js";
import {
  AcDsDataSection,
  newAcdsDataSection,
} from "./sections/acdsdata.js";
import { BlocksSection } from "./sections/blocks.js";
import { ClassesSection } from "./sections/classes.js";
import { EntitySection, StoredSection } from "./sections/entities.js";
import { HeaderSection } from "./sections/header.js";
import { ObjectsSection } from "./sections/objects.js";
import { TablesSection } from "./sections/tables.js";
import type {
  LayerTable,
  LinetypeTable,
  TextstyleTable,
  DimStyleTable,
  AppIDTable,
  UCSTable,
  ViewTable,
  ViewportTable,
  BlockRecordTable,
} from "./sections/table.js";
// PORT: PAGE_SIZES imported from the pure-data module (zero imports) rather than
// tools/standards.js (which pulls render/arrows etc.) to keep document.ts's
// init graph free of avoidable edges.
import { PAGE_SIZES } from "./tools/_standardsData.js";
import { START_HANDLE } from "./tools/handle.js";
import { guid } from "./tools/utils.js";
import { tocodepage, toencoding } from "./tools/codepage.js";
import { juliandate } from "./tools/juliandate.js";
import { safeString } from "./tools/text.js";
import type {
  DXFEntity,
  Dictionary,
  VPort,
  Block,
  ImageDef,
  UnderlayDefinition,
} from "./entities/index.js";
import type { DrawingLike } from "./graphicsfactory.js";
import type { Tags } from "./lldxf/tags.js";
import type { DXFTag } from "./lldxf/types.js";
import type { UVec } from "./math/index.js";

// PORT: `logging.getLogger("ezdxf")` — no-op stub like the other ported modules.
const logger = {
  info(_msg: string): void {},
  warning(_msg: string): void {},
};

export const CONST_GUID = "{00000000-0000-0000-0000-000000000000}";
export const CONST_MARKER_STRING = "0.0 @ 2000-01-01T00:00:00.000000+00:00";
export const CREATED_BY_EZDXF = "CREATED_BY_EZDXF";
export const WRITTEN_BY_EZDXF = "WRITTEN_BY_EZDXF";
export const EZDXF_META = "EZDXF_META";

function _validateHandleSeed(seed: string | null): string {
  if (seed == null) {
    seed = START_HANDLE;
  }
  const v = parseInt(seed, 16);
  if (Number.isNaN(v)) {
    seed = START_HANDLE;
  } else if (v < 1) {
    seed = START_HANDLE;
  }
  return seed;
}

/** PORT: Python truthiness of a DXF value (Vec2/Vec3 expose `toBool`). */
function truthy(value: unknown): boolean {
  if (value == null) {
    return false;
  }
  const bool = (value as { toBool?: () => boolean }).toBool;
  if (typeof bool === "function") {
    return bool.call(value);
  }
  return Boolean(value);
}

export class Drawing {
  entitydb: EntityDB;
  messenger: Messenger;
  private _dxfversion: string;
  private _loaded_dxfversion: string | null = null;
  isLoading = false;
  encoding = "cp1252";
  filename: string | null = null;

  // named objects dictionary + DXF sections (populated by _setup / _load)
  rootdict!: Dictionary;
  header!: HeaderSection;
  classes!: ClassesSection;
  tables!: TablesSection;
  blocks!: BlocksSection;
  entities!: EntitySection;
  objects!: ObjectsSection;
  acdsdata!: AcDsDataSection;

  stored_sections: StoredSection[] = [];
  layouts!: Layouts;
  groups: unknown;
  materials!: MaterialCollection;
  mleader_styles!: MLeaderStyleCollection;
  mline_styles!: MLineStyleCollection;

  private _acad_compatible = true;
  private _acad_incompatibility_reason = new Set<string>();
  private _dimension_renderer = new DimensionRenderer();
  private _post_init_commands: Array<() => void> | null = [];

  constructor(dxfversion: string = DXF2013) {
    this.entitydb = new EntityDB();
    this.messenger = new Messenger(this);
    const targetDxfversion = dxfversion.toUpperCase();
    this._dxfversion =
      const_.acad_release_to_dxf_version[targetDxfversion] ?? targetDxfversion;
    if (!const_.versions_supported_by_new.includes(this._dxfversion)) {
      throw new DXFVersionError(`Unsupported DXF version "${this.dxfversion}".`);
    }
    // Don't create any new entities here — new handles could collide with
    // handles loaded from a DXF file.
    if (this.entitydb.length !== 0) {
      throw new Error("assert len(self.entitydb) == 0");
    }
  }

  /**
   * Create a new drawing. Package users should use the factory function
   * `ezdxf.new`. (internal API)
   */
  static new(dxfversion: string = DXF2013): Drawing {
    const doc = new Drawing(dxfversion);
    doc._setup();
    doc._createEzdxfMetadata();
    return doc;
  }

  private _setup(): void {
    this.header = HeaderSection.new();
    this.classes = new ClassesSection(this as unknown as never);
    this.tables = new TablesSection(this as unknown as never);
    this.blocks = new BlocksSection(this as unknown as never);
    this.entities = new EntitySection(this as unknown as never);
    this.objects = new ObjectsSection(this as unknown as never);
    this.acdsdata = newAcdsDataSection(this);
    this.rootdict = this.objects.rootdict;
    // Create missing tables:
    this.objects.setupObjectManagementTables(this.rootdict);
    this.layouts = Layouts.setup(this as unknown as DrawingLike);
    this._finalizeSetup();
  }

  /** Common setup tasks for new and loaded DXF drawings. */
  private _finalizeSetup(): void {
    const collectionDoc = this as unknown as import("./entities/objectcollection.js").ObjectCollectionDoc;
    // PORT: dynamic imports of the collection classes to avoid an import cycle
    // (material/dxfgroups/mline/mleader import objectcollection, which imports
    // the OBJECTS section surface). They are ordinary value imports below.
    this.groups = new GroupCollection(collectionDoc);
    this.materials = new MaterialCollection(collectionDoc) as never;

    this.mline_styles = new MLineStyleCollection(collectionDoc);
    // all required internal structures are ready
    // now do the stuff to please AutoCAD
    this._createRequiredTableEntries();

    // mleader_styles requires text styles
    this.mleader_styles = new MLeaderStyleCollection(collectionDoc);
    this._setRequiredLayerAttributes();
    this._setupMetadata();
    this._executePostInitCommands();
  }

  private _executePostInitCommands(): void {
    if (this._post_init_commands) {
      for (const cmd of this._post_init_commands) {
        cmd();
      }
    }
    this._post_init_commands = null;
  }

  private _createRequiredTableEntries(): void {
    this._createRequiredVports();
    this._createRequiredLinetypes();
    this._createRequiredLayers();
    this._createRequiredStyles();
    this._createRequiredAppids();
    this._createRequiredDimstyles();
  }

  private _setRequiredLayerAttributes(): void {
    for (const layer of this.layers) {
      (layer as unknown as { setRequiredAttributes(): void }).setRequiredAttributes();
    }
  }

  private _createRequiredVports(): void {
    if (!this.viewports.hasEntry("*Active")) {
      this.viewports.new("*Active");
    }
  }

  private _createRequiredAppids(): void {
    if (!this.appids.hasEntry("ACAD")) {
      this.appids.new("ACAD");
    }
  }

  private _createRequiredLinetypes(): void {
    const linetypes = this.linetypes;
    for (const name of ["ByBlock", "ByLayer", "Continuous"]) {
      if (!linetypes.hasEntry(name)) {
        linetypes.new(name);
      }
    }
  }

  private _createRequiredDimstyles(): void {
    if (!this.dimstyles.hasEntry("Standard")) {
      this.dimstyles.new("Standard");
    }
  }

  private _createRequiredStyles(): void {
    if (!this.styles.hasEntry("Standard")) {
      this.styles.new("Standard");
    }
  }

  private _createRequiredLayers(): void {
    const layers = this.layers;
    if (!layers.hasEntry("0")) {
      layers.new("0");
    }
    if (!layers.hasEntry("Defpoints")) {
      layers.new("Defpoints", { plot: 0 }); // do not plot
    } else {
      // AutoCAD requires a plot flag = 0
      layers.get("Defpoints").dxf.plot = 0;
    }
  }

  private _setupMetadata(): void {
    this.header.set("$ACADVER", this.dxfversion);
    this.header.set("$TDCREATE", juliandate(new Date()));
    if (this.header.get("$FINGERPRINTGUID", CONST_GUID) === CONST_GUID) {
      this.resetFingerprintGuid();
    }
    if (this.header.get("$VERSIONGUID", CONST_GUID) === CONST_GUID) {
      this.resetVersionGuid();
    }
  }

  /** Get current DXF version. */
  get dxfversion(): string {
    return this._dxfversion;
  }

  /** Set current DXF version. */
  set dxfversion(version: string) {
    this._dxfversion = this._validateDxfVersion(version);
    this.header.set("$ACADVER", version);
  }

  get loadedDxfversion(): string | null {
    return this._loaded_dxfversion;
  }

  /** Returns required output encoding for writing to text streams. */
  get outputEncoding(): string {
    return this.dxfversion >= DXF2007 ? "utf-8" : this.encoding;
  }

  /**
   * Get/set the document/modelspace base units as enum. Requires DXF R2000 or
   * newer.
   */
  get units(): number {
    return (this.header.get("$INSUNITS", 0) as number) ?? 0;
  }

  set units(unitEnum: number) {
    if (unitEnum >= 0 && unitEnum < 25) {
      if (this.dxfversion < DXF2000) {
        logger.warning(
          "Drawing units ($INSUNITS) are not exported for DXF R12.",
        );
      }
      this.header.set("$INSUNITS", unitEnum);
    } else {
      throw new RangeError(`Invalid units enum: ${unitEnum}`);
    }
  }

  private _validateDxfVersion(version: string): string {
    version = version.toUpperCase();
    // translates 'R12' -> 'AC1009'
    version = const_.acad_release_to_dxf_version[version] ?? version;
    if (!const_.versions_supported_by_save.includes(version)) {
      throw new DXFVersionError(`Unsupported DXF version "${version}".`);
    }
    if (version === DXF12) {
      if (this._dxfversion > DXF12) {
        logger.warning(
          `Downgrade from DXF ${this.acadRelease} to R12 may create an ` +
            `invalid DXF file.`,
        );
      }
    } else if (version < this._dxfversion) {
      logger.info(
        `Downgrade from DXF ${this.acadRelease} to ` +
          `${const_.acad_release[version]} can cause lost of features.`,
      );
    }
    return version;
  }

  /** Open an existing drawing from a DXF text string. (was `read(stream)`) */
  static read(content: string): Drawing {
    const tagLoader = asciiTagsLoader(content);
    return Drawing.load(tagLoader);
  }

  /** PORT: alias of `read` — the string-based counterpart of the stream API. */
  static readText(content: string): Drawing {
    return Drawing.read(content);
  }

  /** Load a DXF document from a DXF tag loader (an external untrusted source). */
  static load(tagLoader: Iterable<DXFTag>): Drawing {
    const compiled = tagCompiler(tagLoader);
    const doc = new Drawing();
    doc._load(compiled);
    return doc;
  }

  /** Create a new drawing from compiled tags. (internal API) */
  static fromTags(compiledTags: Iterable<DXFTag>): Drawing {
    const doc = new Drawing();
    doc._load(compiledTags);
    return doc;
  }

  private _load(tagger: Iterable<DXFTag>): void {
    // 1st loading stage: load complete DXF entity structure
    this.isLoading = true;
    const sections = loader.loadDxfStructure(tagger);
    if (sections.has("THUMBNAILIMAGE")) {
      sections.delete("THUMBNAILIMAGE");
    }
    this._loadSectionDict(sections);
  }

  /** Internal API to load a DXF document from a section dict. */
  private _loadSectionDict(sections: loader.SectionDict): void {
    this.isLoading = true;
    // Create header section:
    const headerEntities = (sections.get("HEADER") ?? []) as Tags[];
    if (headerEntities.length) {
      // All header tags are the first DXF structure entity
      this.header = HeaderSection.load(headerEntities[0]!);
    } else {
      // files without header are by default DXF R12
      this.header = HeaderSection.new(DXF12);
    }
    this._dxfversion = this.header.get("$ACADVER", DXF12) as string;

    // Store original DXF version of loaded file.
    this._loaded_dxfversion = this._dxfversion;

    // Content encoding:
    this.encoding = toencoding(this.header.get("$DWGCODEPAGE", "ANSI_1252") as string);

    // Set handle seed:
    const seed = this.header.get(
      "$HANDSEED",
      String(this.entitydb.handles),
    ) as string;
    this.entitydb.handles.reset(_validateHandleSeed(seed));

    // Store all necessary DXF entities in the entity database:
    loader.loadAndBindDxfContent(sections, this as unknown as never);

    // Create sections:
    this.classes = new ClassesSection(
      this as unknown as never,
      (sections.get("CLASSES") as unknown as DXFEntity[]) ?? null,
    );
    this.tables = new TablesSection(
      this as unknown as never,
      (sections.get("TABLES") as unknown as DXFEntity[]) ?? null,
    );

    // Create *Model_Space and *Paper_Space BLOCK_RECORDS:
    this._createRequiredBlockRecords();

    // At this point all table entries are required:
    this.blocks = new BlocksSection(
      this as unknown as never,
      (sections.get("BLOCKS") as unknown as DXFEntity[]) ?? null,
    );
    this.entities = new EntitySection(
      this as unknown as never,
      (sections.get("ENTITIES") as unknown as DXFEntity[]) ?? null,
    );
    this.objects = new ObjectsSection(
      this as unknown as never,
      (sections.get("OBJECTS") as unknown as never) ?? null,
    );

    // only DXF R2013+
    this.acdsdata = new AcDsDataSection(
      this,
      (sections.get("ACDSDATA") as unknown as Tags[]) ?? null,
    );

    // Store unmanaged sections as raw tags:
    for (const [name, data] of sections) {
      if (!const_.MANAGED_SECTIONS.has(name)) {
        this.stored_sections.push(new StoredSection(data as unknown as Tags[]));
      }
    }

    // Objects section is not initialized!
    this._2ndLoadingStage();

    // DXF version upgrades:
    if (this.dxfversion < DXF12) {
      logger.info("DXF version upgrade to DXF R12.");
      this.dxfversion = DXF12;
    }

    if (this.dxfversion === DXF12) {
      this.tables.createTableHandles();
    }

    if (this.dxfversion === DXF13 || this.dxfversion === DXF14) {
      logger.info("DXF version upgrade to DXF R2000.");
      this.dxfversion = DXF2000;
      this.createAllArrowBlocks();
    }

    // Objects section setup:
    const rootdict = this.objects.rootdict;
    if (rootdict.DXFTYPE !== "DICTIONARY") {
      throw new DXFStructureError(
        `invalid root dictionary entity ${String(rootdict)} `,
      );
    }
    this.rootdict = rootdict;

    // Create missing management tables (DICTIONARY):
    this.objects.setupObjectManagementTables(this.rootdict);

    // Setup modelspace- and paperspace layouts:
    this.layouts = Layouts.load(this as unknown as DrawingLike);

    // Additional work is common to the new and load process:
    this.isLoading = false;
    this._finalizeSetup();
  }

  /**
   * Load additional resources from entity database into DXF entities, e.g.
   * convert handles into DXFEntity objects.
   */
  private _2ndLoadingStage(): void {
    const db = this.entitydb;
    for (const entity of db.values()) {
      // post_load_hook() can return a callable, executed once the DXF document
      // is fully initialized.
      const cmd = entity.postLoadHook(this as unknown as never);
      if (cmd != null) {
        this._post_init_commands!.push(cmd);
      }
    }
  }

  /**
   * For upgrading DXF R12/13/14 files to R2000, it is necessary to create all
   * used arrow blocks before saving the DXF file, else `$HANDSEED` is not the
   * next available handle, which is a problem for AutoCAD.
   *
   * Create all known AutoCAD arrows to be on the safe side, because references
   * to arrow blocks can be in DIMSTYLE, DIMENSION override, LEADER override and
   * maybe other locations.
   */
  createAllArrowBlocks(): void {
    for (const arrowName of ARROWS.acadArrows) {
      ARROWS.createBlock(this.blocks as never, arrowName);
    }
  }

  private _createRequiredBlockRecords(): void {
    if (!this.block_records.hasEntry("*Model_Space")) {
      this.block_records.new("*Model_Space");
    }
    if (!this.block_records.hasEntry("*Paper_Space")) {
      this.block_records.new("*Paper_Space");
    }
  }

  /** PORT: filesystem writer — use `writeText`. */
  saveas(filename: string): void {
    this.filename = String(filename);
    this.save();
  }

  /** PORT: filesystem writer — no fs in the browser; use `writeText`. */
  save(): never {
    throw new Error("PORT: no filesystem; use writeText() / encode()");
  }

  /** Encode string `s` with the correct output encoding. */
  encode(s: string): Uint8Array {
    // PORT: `s.encode(output_encoding, errors="dxfreplace")`. Legacy codepages
    // (cp1252 …) are deferred (CONVENTIONS.md); UTF-8 is used, which matches
    // AutoCAD for R2007+ and is ASCII-identical for prior versions.
    return new TextEncoder().encode(s);
  }

  /**
   * Write the drawing as ASCII DXF and return it as a string.
   * (PORT: replaces `write(text_stream)`.)
   */
  writeText(fmt = "asc"): string {
    const stream = new StringWriter();
    this.write(stream, fmt);
    return stream.getValue();
  }

  /**
   * Write drawing as ASCII DXF to a text stream (`TextWriter`) or as binary DXF
   * to a binary stream (`BinaryWriter`). Use `fmt = "asc"` for ASCII DXF
   * (default) or `fmt = "bin"` for binary DXF; the stream kind must match the
   * requested format.
   */
  write(stream: TextWriter | BinaryWriter, fmt = "asc"): void {
    // These changes may alter the document content and have to be done before
    // the export and the update of internal structures.
    this.commitPendingChanges();

    const dxfversion = this.dxfversion;
    let handles: boolean;
    if (dxfversion === DXF12) {
      handles = Boolean(this.header.get("$HANDLING", 0));
    } else {
      handles = true;
    }
    if (dxfversion > DXF12) {
      this.classes.addRequiredClasses(dxfversion);
    }

    this.updateAll();
    let tagwriter: AbstractTagWriter;
    if (fmt.startsWith("asc")) {
      tagwriter = new TagWriter(stream as TextWriter, dxfversion, handles);
    } else if (fmt.startsWith("bin")) {
      const binaryWriter = new BinaryTagWriter(
        stream as BinaryWriter,
        dxfversion,
        handles,
        this.outputEncoding,
      );
      binaryWriter.writeSignature();
      tagwriter = binaryWriter;
    } else {
      throw new RangeError(`Unknown output format: '${fmt}'.`);
    }
    this.exportSections(tagwriter);
  }

  /**
   * Write the drawing as binary DXF and return it as a `Uint8Array`.
   * (PORT: binary counterpart of {@link writeText}, replacing
   * `write(binary_stream, "bin")`.)
   */
  writeBinary(fmt = "bin"): Uint8Array {
    const stream = new BytesWriter();
    this.write(stream, fmt);
    return stream.getValue();
  }

  /** Returns DXF document as base64 encoded binary data (as a base64 string). */
  encodeBase64(): string {
    const text = this.writeText();
    // Create binary data, Windows line endings and base64:
    const binary = this.encode(text.replace(/\n/g, "\r\n"));
    return bytesToBase64(binary);
  }

  /** DXF export sections. (internal API) */
  exportSections(tagwriter: AbstractTagWriter): void {
    const dxfversion = tagwriter.dxfversion;
    this.header.exportDxf(tagwriter);
    if (dxfversion > DXF12) {
      this.classes.exportDxf(tagwriter);
    }
    this.tables.exportDxf(tagwriter);
    this.blocks.exportDxf(tagwriter);
    this.entities.exportDxf(tagwriter);
    if (dxfversion > DXF12) {
      this.objects.exportDxf(tagwriter);
    }
    if (this.acdsdata.isValid) {
      this.acdsdata.exportDxf(tagwriter);
    }
    for (const section of this.stored_sections) {
      section.exportDxf(tagwriter);
    }
    tagwriter.writeTag2(0, "EOF");
  }

  commitPendingChanges(): void {
    this.messenger.broadcast(msgtypes.COMMIT_PENDING_CHANGES);
  }

  updateAll(): void {
    if (this.dxfversion > DXF12) {
      this.classes.addRequiredClasses(this.dxfversion);
    }
    this._createAppids();
    this._updateHeaderVars();
    this.updateExtents();
    this.updateLimits();
    this._updateMetadata();
  }

  updateExtents(): void {
    const msp = this.modelspace();
    // many applications do not maintain these values
    const extmin = msp.dxf.extmin;
    const extmax = msp.dxf.extmax;
    if (truthy(extmin) && truthy(extmax)) {
      this.header.set("$EXTMIN", extmin);
      this.header.set("$EXTMAX", extmax);
    }
    const activeLayout = this.activeLayout();
    this.header.set("$PEXTMIN", activeLayout.dxf.extmin);
    this.header.set("$PEXTMAX", activeLayout.dxf.extmax);
  }

  updateLimits(): void {
    const msp = this.modelspace();
    this.header.set("$LIMMIN", msp.dxf.limmin);
    this.header.set("$LIMMAX", msp.dxf.limmax);
    const activeLayout = this.activeLayout();
    this.header.set("$PLIMMIN", activeLayout.dxf.limmin);
    this.header.set("$PLIMMAX", activeLayout.dxf.limmax);
  }

  private _updateHeaderVars(): void {
    // set or correct $CMATERIAL handle
    const material = this.entitydb.get(
      this.header.get("$CMATERIAL", null) as string,
    );
    if (material == null || material.dxftype() !== "MATERIAL") {
      let handle = "0";
      if (this.materials.has("ByLayer")) {
        handle = (this.materials.get("ByLayer") as DXFEntity).dxf.handle as string;
      } else if (this.materials.has("Global")) {
        handle = (this.materials.get("Global") as DXFEntity).dxf.handle as string;
      }
      this.header.set("$CMATERIAL", handle);
    }
    // set ACAD maintenance version - same values as used by BricsCAD
    this.header.set("$ACADMAINTVER", const_.acad_maint_ver[this.dxfversion] ?? 0);
  }

  private _updateMetadata(): void {
    this._updateEzdxfMetadata();
    if (ezdxf.options.writeFixedMetaDataForTesting) {
      const fixedDate = juliandate(new Date(Date.UTC(2000, 0, 1, 0, 0)));
      this.header.set("$TDCREATE", fixedDate);
      this.header.set("$TDUCREATE", fixedDate);
      this.header.set("$TDUPDATE", fixedDate);
      this.header.set("$TDUUPDATE", fixedDate);
      this.header.set("$VERSIONGUID", CONST_GUID);
      this.header.set("$FINGERPRINTGUID", CONST_GUID);
    } else {
      const now = new Date();
      this.header.set("$TDUPDATE", juliandate(now));
      this.resetVersionGuid();
    }
    this.header.set("$HANDSEED", String(this.entitydb.handles)); // next handle
    this.header.set("$DWGCODEPAGE", tocodepage(this.encoding));
  }

  /**
   * Returns the *ezdxf* `MetaData` object, which manages *ezdxf* and custom
   * metadata in DXF files.
   */
  ezdxfMetadata(): MetaData {
    return this.dxfversion <= DXF12
      ? new R12MetaData(this)
      : new R2000MetaData(this);
  }

  private _createEzdxfMetadata(): void {
    const ezdxfMeta = this.ezdxfMetadata();
    ezdxfMeta.setItem(CREATED_BY_EZDXF, ezdxfMarkerString());
  }

  private _updateEzdxfMetadata(): void {
    const ezdxfMeta = this.ezdxfMetadata();
    ezdxfMeta.setItem(WRITTEN_BY_EZDXF, ezdxfMarkerString());
  }

  private _createAppidIfNotExist(name: string, flags = 0): void {
    if (!this.appids.hasEntry(name)) {
      this.appids.new(name, { flags });
    }
  }

  private _createAppids(): void {
    this._createAppidIfNotExist("HATCHBACKGROUNDCOLOR", 0);
    this._createAppidIfNotExist("EZDXF", 0);
  }

  /** Returns the AutoCAD release abbreviation like "R12" or "R2000". */
  get acadRelease(): string {
    return const_.acad_release[this.dxfversion] ?? "unknown";
  }

  get layers(): LayerTable {
    return this.tables.layers;
  }
  get linetypes(): LinetypeTable {
    return this.tables.linetypes;
  }
  get styles(): TextstyleTable {
    return this.tables.styles;
  }
  get dimstyles(): DimStyleTable {
    return this.tables.dimstyles;
  }
  get ucs(): UCSTable {
    return this.tables.ucs;
  }
  get appids(): AppIDTable {
    return this.tables.appids;
  }
  get views(): ViewTable {
    return this.tables.views;
  }
  get block_records(): BlockRecordTable {
    return this.tables.block_records;
  }
  get viewports(): ViewportTable {
    return this.tables.viewports;
  }
  get plotstyles(): Dictionary {
    return this.rootdict.at("ACAD_PLOTSTYLENAME") as unknown as Dictionary;
  }

  get dimensionRenderer(): DimensionRenderer {
    return this._dimension_renderer;
  }

  set dimensionRenderer(renderer: DimensionRenderer) {
    this._dimension_renderer = renderer;
  }

  /** Returns the modelspace layout ("Model" tab). */
  modelspace(): Modelspace {
    return this.layouts.modelspace();
  }

  /**
   * Returns paperspace layout `name` or the first layout in tab-order if no
   * name is given.
   *
   * @throws {DXFKeyError} layout `name` does not exist
   */
  layout(name = ""): Layout {
    return this.layouts.get(name);
  }

  /**
   * Returns paperspace layout `name` or the active paperspace if no name is
   * given.
   */
  paperspace(name = ""): Paperspace {
    if (name) {
      const psp = this.layouts.get(name);
      if (psp.constructor.name === "Paperspace" || isPaperspace(psp)) {
        return psp as Paperspace;
      }
      throw new DXFKeyError("use method modelspace() to acquire the modelspace.");
    }
    return this.activeLayout();
  }

  /** Returns the active paperspace layout ("*Paper_Space"). */
  activeLayout(): Paperspace {
    return this.layouts.activeLayout();
  }

  /** Returns all layout names in arbitrary order. */
  layoutNames(): string[] {
    return this.layouts.names();
  }

  /** Returns all layout names in tab-order, "Model" is always the first name. */
  layoutNamesInTaborder(): string[] {
    return this.layouts.namesInTaborder();
  }

  /** Reset fingerprint GUID. */
  resetFingerprintGuid(): void {
    this.header.set("$FINGERPRINTGUID", guid());
  }

  /** Reset version GUID. */
  resetVersionGuid(): void {
    this.header.set("$VERSIONGUID", guid());
  }

  get isAcadCompatible(): boolean {
    return this._acad_compatible;
  }

  get acadIncompatibilityReasons(): string[] {
    return [...this._acad_incompatibility_reason];
  }

  addAcadIncompatibilityMessage(msg: string): void {
    this._acad_compatible = false;
    if (!this._acad_incompatibility_reason.has(msg)) {
      this._acad_incompatibility_reason.add(msg);
      logger.warning(`DXF document is not compatible to AutoCAD! ${msg}.`);
    }
  }

  /** Entity query over all layouts and blocks. */
  query(query = "*"): EntityQuery {
    return new EntityQuery(this.chainLayoutsAndBlocks(), query);
  }

  /** Groups DXF entities of all layouts and blocks by a DXF attribute or key. */
  groupby(dxfattrib = "", key: KeyFunc | null = null): Map<unknown, DXFEntity[]> {
    return groupby(
      this.chainLayoutsAndBlocks() as Iterable<never>,
      dxfattrib,
      key,
    ) as unknown as Map<unknown, DXFEntity[]>;
  }

  /** Chain entity spaces of all layouts and blocks. */
  chainLayoutsAndBlocks(): Iterable<DXFEntity> {
    const result: DXFEntity[] = [];
    for (const layout of this.layoutsAndBlocks()) {
      for (const entity of layout as Iterable<DXFEntity>) {
        result.push(entity);
      }
    }
    return result;
  }

  /** Iterate over all layouts and all block definitions. */
  layoutsAndBlocks(): Iterable<unknown> {
    return this.blocks;
  }

  /** Delete paperspace layout `name` and all entities owned by it. */
  deleteLayout(name: string): void {
    if (!this.layouts.has(name)) {
      throw new DXFValueError(`Layout '${name}' does not exist.`);
    }
    this.layouts.delete(name);
  }

  /**
   * Create a new paperspace layout `name`.
   *
   * @throws {DXFValueError} paperspace layout `name` already exists
   */
  newLayout(name: string, dxfattribs?: Record<string, unknown>): Paperspace {
    if (this.layouts.has(name)) {
      throw new DXFValueError(`Layout '${name}' already exists.`);
    }
    return this.layouts.new(name, dxfattribs);
  }

  /**
   * Creates a new paperspace layout if `name` does not exist or resets the
   * existing layout. This method requires DXF R2000 or newer. The paper format
   * name `fmt` defines one of the standard paper sizes (see `PAGE_SIZES`),
   * measured in landscape orientation.
   *
   * The layout uses the associated units of the paper format as drawing units,
   * has no margins or offset defined and the scale of the paperspace layout is
   * 1:1.
   *
   * @param name paperspace layout name
   * @param fmt paper format
   * @param landscape `true` for landscape orientation, `false` for portrait
   */
  pageSetup(name = "Layout1", fmt = "ISO A3", landscape = true): Paperspace {
    if (this.acadRelease === "R12") {
      throw new DXFVersionError("method call no supported for DXF R12");
    }
    const size = PAGE_SIZES[fmt];
    if (size === undefined) {
      throw new RangeError(`unknown paper format: ${fmt}`);
    }
    const [units] = size;
    let [, width, height] = size;
    if (!landscape) {
      [width, height] = [height, width];
    }
    let psp: Paperspace;
    try {
      psp = this.paperspace(name);
    } catch (err) {
      if (err instanceof DXFKeyError) {
        psp = this.newLayout(name);
      } else {
        throw err;
      }
    }
    psp.pageSetup({
      size: [width, height],
      margins: [0, 0, 0, 0],
      units,
    });
    return psp;
  }

  /**
   * For standard AutoCAD and ezdxf arrows create block definitions if
   * required, otherwise check if block `name` exist. (internal API)
   */
  acquireArrow(name: string): void {
    if (ARROWS.isAcadArrow(name) || ARROWS.isEzdxfArrow(name)) {
      ARROWS.createBlock(this.blocks as never, name);
    } else if (!this.blocks.has(name)) {
      throw new DXFValueError(`Arrow block "${name}" does not exist.`);
    }
  }

  /** Add an image definition ({@link ImageDef}) to the OBJECTS section. */
  addImageDef(
    filename: string,
    sizeInPixel: readonly [number, number],
    name?: string,
  ): ImageDef {
    if (!this.rootdict.has("ACAD_IMAGE_VARS")) {
      this.objects.setRasterVariables(0, 1, "m");
    }
    if (name === undefined) {
      name = filename;
    }
    return this.objects.addImageDef(filename, sizeInPixel, name);
  }

  /** Set raster variables (see {@link ObjectsSection.setRasterVariables}). */
  setRasterVariables(frame = 0, quality = 1, units = "m"): void {
    this.objects.setRasterVariables(frame, quality, units);
  }

  /** Set wipeout variables (see {@link ObjectsSection.setWipeoutVariables}). */
  setWipeoutVariables(frame = 0): void {
    this.objects.setWipeoutVariables(frame);
  }

  /** Add an {@link UnderlayDefinition} to the OBJECTS section. */
  addUnderlayDef(filename: string, fmt = "pdf", name?: string): UnderlayDefinition {
    return this.objects.addUnderlayDef(filename, fmt, name);
  }

  /** Add an external reference (xref) definition to the blocks section. */
  addXrefDef(
    filename: string,
    name: string,
    flags: number = BLK_XREF | BLK_EXTERNAL,
  ): void {
    this.blocks.new(name, undefined, { flags, xref_path: filename });
  }

  /**
   * Checks document integrity and fixes all fixable problems, not fixable
   * problems are stored in `Auditor.errors`.
   *
   * If you are messing around with internal structures, call this method before
   * saving to be sure to export valid DXF documents, but be aware this is a
   * long-running task.
   */
  audit(): Auditor {
    const auditor = new Auditor(this);
    auditor.run();
    return auditor;
  }

  /**
   * Simple way to run an audit process. Fixes all fixable problems, returns
   * `false` if not fixable errors occur. Prints a report of resolved and
   * unrecoverable errors, if requested.
   *
   * @param printReport print report to stdout
   * @returns `false` if unrecoverable errors exist
   */
  validate(printReport = true): boolean {
    const auditor = this.audit();
    if (printReport) {
      auditor.printFixedErrors();
      auditor.printErrorReport();
      if (!this.isAcadCompatible) {
        // eslint-disable-next-line no-console
        console.log("DXF document is not AutoCAD compatible:");
        for (const msg of this.acadIncompatibilityReasons) {
          // eslint-disable-next-line no-console
          console.log(msg);
        }
      }
    }
    return auditor.errors.length === 0;
  }

  /**
   * Set initial view/zoom location for the modelspace; replaces the current
   * "*Active" viewport configuration and resets the coordinate system to WCS.
   */
  setModelspaceVport(
    height: number,
    center: UVec = [0, 0],
    opts: { dxfattribs?: Record<string, unknown> } = {},
  ): VPort {
    this.viewports.deleteConfig("*Active");
    const dxfattribs = { ...(opts.dxfattribs ?? {}) };
    const vport = this.viewports.new("*Active", dxfattribs) as VPort;
    vport.dxf.center = center;
    vport.dxf.height = height;
    vport.resetWcs();
    this.header.resetWcs();
    return vport;
  }
}

/** PORT: structural check replacing `isinstance(psp, Paperspace)`. */
function isPaperspace(layout: Layout): boolean {
  return !(layout as unknown as { isModelspace?: boolean }).isModelspace;
}

// ---------------------------------------------------------------------------
// PORT: value imports of the collection classes are placed after the Drawing
// class to make the module-eval-order cycle explicit (each collection imports
// objectcollection, which only references the OBJECTS-section surface as a
// type). Hoisted class imports would be identical at runtime.
// ---------------------------------------------------------------------------
import { GroupCollection } from "./entities/dxfgroups.js";
import { MaterialCollection } from "./entities/material.js";
import { MLineStyleCollection } from "./entities/mline.js";
import { MLeaderStyleCollection } from "./entities/mleader.js";
import { ARROWS } from "./render/arrows.js";

// ===========================================================================
// MetaData
// ===========================================================================

/**
 * Manage ezdxf meta-data by a dict-like interface. Values are limited to
 * strings with a maximum length of 254 characters.
 */
export abstract class MetaData {
  /**
   * Returns the value for `key`.
   *
   * @throws {DXFKeyError} `key` does not exist (Python `KeyError`)
   */
  abstract getItem(key: string): string;

  /** Returns the value for `key`, or `default` if `key` does not exist. */
  get(key: string, def = ""): string {
    try {
      return this.getItem(key);
    } catch (err) {
      if (err instanceof DXFKeyError || err instanceof Error) {
        return safeString(def, MAX_STR_LEN);
      }
      throw err;
    }
  }

  /** Set `self[key]` to `value`. */
  abstract setItem(key: string, value: string): void;

  /**
   * Delete `self[key]`.
   *
   * @throws {DXFKeyError} `key` does not exist (Python `KeyError`)
   */
  abstract delItem(key: string): void;

  /** Returns `key in self`. */
  abstract has(key: string): boolean;

  /** Remove `key`; does not raise if `key` does not exist. */
  discard(key: string): void {
    try {
      this.delItem(key);
    } catch (err) {
      if (err instanceof DXFKeyError) {
        return;
      }
      throw err;
    }
  }
}

export function ezdxfMarkerString(): string {
  if (ezdxf.options.writeFixedMetaDataForTesting) {
    return CONST_MARKER_STRING;
  }
  return `${__version__} @ ${new Date().toISOString()}`;
}

/**
 * Manage ezdxf meta data for DXF version R12 as XDATA of layer "0". Layer "0"
 * is mandatory and can not be deleted.
 */
export class R12MetaData extends MetaData {
  private _mspBlock: Block;
  private _data: Map<string, string>;

  constructor(doc: Drawing) {
    super();
    // storing XDATA in layer 0 does not work (Autodesk!)
    this._mspBlock = doc.modelspace().blockRecord.block as Block;
    this._data = this._load();
  }

  override has(key: string): boolean {
    return this._data.has(safeString(key, MAX_STR_LEN));
  }

  override getItem(key: string): string {
    const k = safeString(key, MAX_STR_LEN);
    if (!this._data.has(k)) {
      throw new DXFKeyError(k);
    }
    return this._data.get(k)!;
  }

  override setItem(key: string, value: string): void {
    this._data.set(safeString(key), safeString(value, MAX_STR_LEN));
    this._commit();
  }

  override delItem(key: string): void {
    const k = safeString(key, MAX_STR_LEN);
    if (!this._data.has(k)) {
      throw new DXFKeyError(k);
    }
    this._data.delete(k);
    this._commit();
  }

  private _commit(): void {
    // write all metadata as strings with group code 1000
    const tags: Array<readonly [number, string]> = [];
    for (const [key, value] of this._data) {
      tags.push([1000, String(key)]);
      tags.push([1000, String(value)]);
    }
    this._mspBlock.setXdata("EZDXF", tags);
  }

  private _load(): Map<string, string> {
    const data = new Map<string, string>();
    if (this._mspBlock.hasXdata("EZDXF")) {
      const xdata = this._mspBlock.getXdata("EZDXF");
      let index = 0;
      const count = xdata.length - 1;
      while (index < count) {
        const name = xdata[index]!.value as string;
        data.set(name, xdata[index + 1]!.value as string);
        index += 2;
      }
    }
    return data;
  }
}

/**
 * Manage ezdxf metadata for DXF version R2000+ as a DICTIONARY object in the
 * rootdict.
 */
export class R2000MetaData extends MetaData {
  private _data: Dictionary;

  constructor(doc: Drawing) {
    super();
    this._data = doc.rootdict.getRequiredDict(EZDXF_META, true);
  }

  override has(key: string): boolean {
    return this._data.has(safeString(key, MAX_STR_LEN));
  }

  override getItem(key: string): string {
    const v = this._data.at(safeString(key, MAX_STR_LEN));
    return (v as { dxf: { get(name: string, def: string): string } }).dxf.get(
      "value",
      "",
    );
  }

  override setItem(key: string, value: string): void {
    this._data.setOrAddDictVar(
      safeString(key, MAX_STR_LEN),
      safeString(value, MAX_STR_LEN),
    );
  }

  override delItem(key: string): void {
    this._data.remove(safeString(key, MAX_STR_LEN));
  }
}

// ---------------------------------------------------------------------------
// PORT: base64 helpers (Python `base64.encodebytes` / `b64decode`). A compact,
// dependency-free codec; `encodebytes` line-wrapping is not reproduced because
// `decodeBase64` tolerates missing newlines (whitespace is ignored on decode).
// ---------------------------------------------------------------------------
const B64_CHARS =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8) | bytes[i + 2]!;
    out +=
      B64_CHARS[(n >> 18) & 63]! +
      B64_CHARS[(n >> 12) & 63]! +
      B64_CHARS[(n >> 6) & 63]! +
      B64_CHARS[n & 63]!;
  }
  const rem = bytes.length - i;
  if (rem === 1) {
    const n = bytes[i]! << 16;
    out += B64_CHARS[(n >> 18) & 63]! + B64_CHARS[(n >> 12) & 63]! + "==";
  } else if (rem === 2) {
    const n = (bytes[i]! << 16) | (bytes[i + 1]! << 8);
    out +=
      B64_CHARS[(n >> 18) & 63]! +
      B64_CHARS[(n >> 12) & 63]! +
      B64_CHARS[(n >> 6) & 63]! +
      "=";
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const lookup = new Int16Array(256).fill(-1);
  for (let i = 0; i < B64_CHARS.length; i++) {
    lookup[B64_CHARS.charCodeAt(i)] = i;
  }
  // Strip whitespace and '=' padding — the group size follows from length % 4.
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const bytes: number[] = [];
  let i = 0;
  for (; i + 4 <= clean.length; i += 4) {
    const n =
      (lookup[clean.charCodeAt(i)]! << 18) |
      (lookup[clean.charCodeAt(i + 1)]! << 12) |
      (lookup[clean.charCodeAt(i + 2)]! << 6) |
      lookup[clean.charCodeAt(i + 3)]!;
    bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255);
  }
  const rest = clean.length - i;
  if (rest === 2) {
    const n =
      (lookup[clean.charCodeAt(i)]! << 18) | (lookup[clean.charCodeAt(i + 1)]! << 12);
    bytes.push((n >> 16) & 255);
  } else if (rest === 3) {
    const n =
      (lookup[clean.charCodeAt(i)]! << 18) |
      (lookup[clean.charCodeAt(i + 1)]! << 12) |
      (lookup[clean.charCodeAt(i + 2)]! << 6);
    bytes.push((n >> 16) & 255, (n >> 8) & 255);
  }
  return Uint8Array.from(bytes);
}

/** Load a DXF document from base64 encoded binary data. */
export function decodeBase64(data: string): Drawing {
  const binary = base64ToBytes(data);
  // Replace windows line ending '\r\n' by universal line ending '\n':
  const text = new TextDecoder("utf-8").decode(binary).replace(/\r\n/g, "\n");
  return Drawing.read(text);
}
