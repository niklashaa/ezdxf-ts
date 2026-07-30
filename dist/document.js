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
import { groupby } from "./groupby.js";
import { Layouts } from "./layouts/layouts.js";
import * as const_ from "./lldxf/const.js";
import { BLK_XREF, BLK_EXTERNAL, DXF13, DXF14, DXF2000, DXF2007, DXF12, DXF2013, DXFVersionError, DXFStructureError, DXFValueError, DXFKeyError, MAX_STR_LEN, } from "./lldxf/const.js";
import * as loader from "./lldxf/loader.js";
import { asciiTagsLoader, tagCompiler } from "./lldxf/tagger.js";
import { TagWriter, BinaryTagWriter, StringWriter, BytesWriter, } from "./lldxf/tagwriter.js";
import { EntityQuery } from "./query.js";
import { DimensionRenderer } from "./render/dimension.js";
import { AcDsDataSection, newAcdsDataSection, } from "./sections/acdsdata.js";
import { BlocksSection } from "./sections/blocks.js";
import { ClassesSection } from "./sections/classes.js";
import { EntitySection, StoredSection } from "./sections/entities.js";
import { HeaderSection } from "./sections/header.js";
import { ObjectsSection } from "./sections/objects.js";
import { TablesSection } from "./sections/tables.js";
// PORT: PAGE_SIZES imported from the pure-data module (zero imports) rather than
// tools/standards.js (which pulls render/arrows etc.) to keep document.ts's
// init graph free of avoidable edges.
import { PAGE_SIZES } from "./tools/_standardsData.js";
import { START_HANDLE } from "./tools/handle.js";
import { guid } from "./tools/utils.js";
import { tocodepage, toencoding } from "./tools/codepage.js";
import { juliandate } from "./tools/juliandate.js";
import { safeString } from "./tools/text.js";
// PORT: `logging.getLogger("ezdxf")` — no-op stub like the other ported modules.
const logger = {
    info(_msg) { },
    warning(_msg) { },
};
export const CONST_GUID = "{00000000-0000-0000-0000-000000000000}";
export const CONST_MARKER_STRING = "0.0 @ 2000-01-01T00:00:00.000000+00:00";
export const CREATED_BY_EZDXF = "CREATED_BY_EZDXF";
export const WRITTEN_BY_EZDXF = "WRITTEN_BY_EZDXF";
export const EZDXF_META = "EZDXF_META";
function _validateHandleSeed(seed) {
    if (seed == null) {
        seed = START_HANDLE;
    }
    const v = parseInt(seed, 16);
    if (Number.isNaN(v)) {
        seed = START_HANDLE;
    }
    else if (v < 1) {
        seed = START_HANDLE;
    }
    return seed;
}
/** PORT: Python truthiness of a DXF value (Vec2/Vec3 expose `toBool`). */
function truthy(value) {
    if (value == null) {
        return false;
    }
    const bool = value.toBool;
    if (typeof bool === "function") {
        return bool.call(value);
    }
    return Boolean(value);
}
export class Drawing {
    entitydb;
    messenger;
    _dxfversion;
    _loaded_dxfversion = null;
    isLoading = false;
    encoding = "cp1252";
    filename = null;
    // named objects dictionary + DXF sections (populated by _setup / _load)
    rootdict;
    header;
    classes;
    tables;
    blocks;
    entities;
    objects;
    acdsdata;
    stored_sections = [];
    layouts;
    groups;
    materials;
    mleader_styles;
    mline_styles;
    _acad_compatible = true;
    _acad_incompatibility_reason = new Set();
    _dimension_renderer = new DimensionRenderer();
    _post_init_commands = [];
    constructor(dxfversion = DXF2013) {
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
    static new(dxfversion = DXF2013) {
        const doc = new Drawing(dxfversion);
        doc._setup();
        doc._createEzdxfMetadata();
        return doc;
    }
    _setup() {
        this.header = HeaderSection.new();
        this.classes = new ClassesSection(this);
        this.tables = new TablesSection(this);
        this.blocks = new BlocksSection(this);
        this.entities = new EntitySection(this);
        this.objects = new ObjectsSection(this);
        this.acdsdata = newAcdsDataSection(this);
        this.rootdict = this.objects.rootdict;
        // Create missing tables:
        this.objects.setupObjectManagementTables(this.rootdict);
        this.layouts = Layouts.setup(this);
        this._finalizeSetup();
    }
    /** Common setup tasks for new and loaded DXF drawings. */
    _finalizeSetup() {
        const collectionDoc = this;
        // PORT: dynamic imports of the collection classes to avoid an import cycle
        // (material/dxfgroups/mline/mleader import objectcollection, which imports
        // the OBJECTS section surface). They are ordinary value imports below.
        this.groups = new GroupCollection(collectionDoc);
        this.materials = new MaterialCollection(collectionDoc);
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
    _executePostInitCommands() {
        if (this._post_init_commands) {
            for (const cmd of this._post_init_commands) {
                cmd();
            }
        }
        this._post_init_commands = null;
    }
    _createRequiredTableEntries() {
        this._createRequiredVports();
        this._createRequiredLinetypes();
        this._createRequiredLayers();
        this._createRequiredStyles();
        this._createRequiredAppids();
        this._createRequiredDimstyles();
    }
    _setRequiredLayerAttributes() {
        for (const layer of this.layers) {
            layer.setRequiredAttributes();
        }
    }
    _createRequiredVports() {
        if (!this.viewports.hasEntry("*Active")) {
            this.viewports.new("*Active");
        }
    }
    _createRequiredAppids() {
        if (!this.appids.hasEntry("ACAD")) {
            this.appids.new("ACAD");
        }
    }
    _createRequiredLinetypes() {
        const linetypes = this.linetypes;
        for (const name of ["ByBlock", "ByLayer", "Continuous"]) {
            if (!linetypes.hasEntry(name)) {
                linetypes.new(name);
            }
        }
    }
    _createRequiredDimstyles() {
        if (!this.dimstyles.hasEntry("Standard")) {
            this.dimstyles.new("Standard");
        }
    }
    _createRequiredStyles() {
        if (!this.styles.hasEntry("Standard")) {
            this.styles.new("Standard");
        }
    }
    _createRequiredLayers() {
        const layers = this.layers;
        if (!layers.hasEntry("0")) {
            layers.new("0");
        }
        if (!layers.hasEntry("Defpoints")) {
            layers.new("Defpoints", { plot: 0 }); // do not plot
        }
        else {
            // AutoCAD requires a plot flag = 0
            layers.get("Defpoints").dxf.plot = 0;
        }
    }
    _setupMetadata() {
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
    get dxfversion() {
        return this._dxfversion;
    }
    /** Set current DXF version. */
    set dxfversion(version) {
        this._dxfversion = this._validateDxfVersion(version);
        this.header.set("$ACADVER", version);
    }
    get loadedDxfversion() {
        return this._loaded_dxfversion;
    }
    /** Returns required output encoding for writing to text streams. */
    get outputEncoding() {
        return this.dxfversion >= DXF2007 ? "utf-8" : this.encoding;
    }
    /**
     * Get/set the document/modelspace base units as enum. Requires DXF R2000 or
     * newer.
     */
    get units() {
        return this.header.get("$INSUNITS", 0) ?? 0;
    }
    set units(unitEnum) {
        if (unitEnum >= 0 && unitEnum < 25) {
            if (this.dxfversion < DXF2000) {
                logger.warning("Drawing units ($INSUNITS) are not exported for DXF R12.");
            }
            this.header.set("$INSUNITS", unitEnum);
        }
        else {
            throw new RangeError(`Invalid units enum: ${unitEnum}`);
        }
    }
    _validateDxfVersion(version) {
        version = version.toUpperCase();
        // translates 'R12' -> 'AC1009'
        version = const_.acad_release_to_dxf_version[version] ?? version;
        if (!const_.versions_supported_by_save.includes(version)) {
            throw new DXFVersionError(`Unsupported DXF version "${version}".`);
        }
        if (version === DXF12) {
            if (this._dxfversion > DXF12) {
                logger.warning(`Downgrade from DXF ${this.acadRelease} to R12 may create an ` +
                    `invalid DXF file.`);
            }
        }
        else if (version < this._dxfversion) {
            logger.info(`Downgrade from DXF ${this.acadRelease} to ` +
                `${const_.acad_release[version]} can cause lost of features.`);
        }
        return version;
    }
    /** Open an existing drawing from a DXF text string. (was `read(stream)`) */
    static read(content) {
        const tagLoader = asciiTagsLoader(content);
        return Drawing.load(tagLoader);
    }
    /** PORT: alias of `read` — the string-based counterpart of the stream API. */
    static readText(content) {
        return Drawing.read(content);
    }
    /** Load a DXF document from a DXF tag loader (an external untrusted source). */
    static load(tagLoader) {
        const compiled = tagCompiler(tagLoader);
        const doc = new Drawing();
        doc._load(compiled);
        return doc;
    }
    /** Create a new drawing from compiled tags. (internal API) */
    static fromTags(compiledTags) {
        const doc = new Drawing();
        doc._load(compiledTags);
        return doc;
    }
    _load(tagger) {
        // 1st loading stage: load complete DXF entity structure
        this.isLoading = true;
        const sections = loader.loadDxfStructure(tagger);
        if (sections.has("THUMBNAILIMAGE")) {
            sections.delete("THUMBNAILIMAGE");
        }
        this._loadSectionDict(sections);
    }
    /** Internal API to load a DXF document from a section dict. */
    _loadSectionDict(sections) {
        this.isLoading = true;
        // Create header section:
        const headerEntities = (sections.get("HEADER") ?? []);
        if (headerEntities.length) {
            // All header tags are the first DXF structure entity
            this.header = HeaderSection.load(headerEntities[0]);
        }
        else {
            // files without header are by default DXF R12
            this.header = HeaderSection.new(DXF12);
        }
        this._dxfversion = this.header.get("$ACADVER", DXF12);
        // Store original DXF version of loaded file.
        this._loaded_dxfversion = this._dxfversion;
        // Content encoding:
        this.encoding = toencoding(this.header.get("$DWGCODEPAGE", "ANSI_1252"));
        // Set handle seed:
        const seed = this.header.get("$HANDSEED", String(this.entitydb.handles));
        this.entitydb.handles.reset(_validateHandleSeed(seed));
        // Store all necessary DXF entities in the entity database:
        loader.loadAndBindDxfContent(sections, this);
        // Create sections:
        this.classes = new ClassesSection(this, sections.get("CLASSES") ?? null);
        this.tables = new TablesSection(this, sections.get("TABLES") ?? null);
        // Create *Model_Space and *Paper_Space BLOCK_RECORDS:
        this._createRequiredBlockRecords();
        // At this point all table entries are required:
        this.blocks = new BlocksSection(this, sections.get("BLOCKS") ?? null);
        this.entities = new EntitySection(this, sections.get("ENTITIES") ?? null);
        this.objects = new ObjectsSection(this, sections.get("OBJECTS") ?? null);
        // only DXF R2013+
        this.acdsdata = new AcDsDataSection(this, sections.get("ACDSDATA") ?? null);
        // Store unmanaged sections as raw tags:
        for (const [name, data] of sections) {
            if (!const_.MANAGED_SECTIONS.has(name)) {
                this.stored_sections.push(new StoredSection(data));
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
            throw new DXFStructureError(`invalid root dictionary entity ${String(rootdict)} `);
        }
        this.rootdict = rootdict;
        // Create missing management tables (DICTIONARY):
        this.objects.setupObjectManagementTables(this.rootdict);
        // Setup modelspace- and paperspace layouts:
        this.layouts = Layouts.load(this);
        // Additional work is common to the new and load process:
        this.isLoading = false;
        this._finalizeSetup();
    }
    /**
     * Load additional resources from entity database into DXF entities, e.g.
     * convert handles into DXFEntity objects.
     */
    _2ndLoadingStage() {
        const db = this.entitydb;
        for (const entity of db.values()) {
            // post_load_hook() can return a callable, executed once the DXF document
            // is fully initialized.
            const cmd = entity.postLoadHook(this);
            if (cmd != null) {
                this._post_init_commands.push(cmd);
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
    createAllArrowBlocks() {
        for (const arrowName of ARROWS.acadArrows) {
            ARROWS.createBlock(this.blocks, arrowName);
        }
    }
    _createRequiredBlockRecords() {
        if (!this.block_records.hasEntry("*Model_Space")) {
            this.block_records.new("*Model_Space");
        }
        if (!this.block_records.hasEntry("*Paper_Space")) {
            this.block_records.new("*Paper_Space");
        }
    }
    /** PORT: filesystem writer — use `writeText`. */
    saveas(filename) {
        this.filename = String(filename);
        this.save();
    }
    /** PORT: filesystem writer — no fs in the browser; use `writeText`. */
    save() {
        throw new Error("PORT: no filesystem; use writeText() / encode()");
    }
    /** Encode string `s` with the correct output encoding. */
    encode(s) {
        // PORT: `s.encode(output_encoding, errors="dxfreplace")`. Legacy codepages
        // (cp1252 …) are deferred (CONVENTIONS.md); UTF-8 is used, which matches
        // AutoCAD for R2007+ and is ASCII-identical for prior versions.
        return new TextEncoder().encode(s);
    }
    /**
     * Write the drawing as ASCII DXF and return it as a string.
     * (PORT: replaces `write(text_stream)`.)
     */
    writeText(fmt = "asc") {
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
    write(stream, fmt = "asc") {
        // These changes may alter the document content and have to be done before
        // the export and the update of internal structures.
        this.commitPendingChanges();
        const dxfversion = this.dxfversion;
        let handles;
        if (dxfversion === DXF12) {
            handles = Boolean(this.header.get("$HANDLING", 0));
        }
        else {
            handles = true;
        }
        if (dxfversion > DXF12) {
            this.classes.addRequiredClasses(dxfversion);
        }
        this.updateAll();
        let tagwriter;
        if (fmt.startsWith("asc")) {
            tagwriter = new TagWriter(stream, dxfversion, handles);
        }
        else if (fmt.startsWith("bin")) {
            const binaryWriter = new BinaryTagWriter(stream, dxfversion, handles, this.outputEncoding);
            binaryWriter.writeSignature();
            tagwriter = binaryWriter;
        }
        else {
            throw new RangeError(`Unknown output format: '${fmt}'.`);
        }
        this.exportSections(tagwriter);
    }
    /**
     * Write the drawing as binary DXF and return it as a `Uint8Array`.
     * (PORT: binary counterpart of {@link writeText}, replacing
     * `write(binary_stream, "bin")`.)
     */
    writeBinary(fmt = "bin") {
        const stream = new BytesWriter();
        this.write(stream, fmt);
        return stream.getValue();
    }
    /** Returns DXF document as base64 encoded binary data (as a base64 string). */
    encodeBase64() {
        const text = this.writeText();
        // Create binary data, Windows line endings and base64:
        const binary = this.encode(text.replace(/\n/g, "\r\n"));
        return bytesToBase64(binary);
    }
    /** DXF export sections. (internal API) */
    exportSections(tagwriter) {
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
    commitPendingChanges() {
        this.messenger.broadcast(msgtypes.COMMIT_PENDING_CHANGES);
    }
    updateAll() {
        if (this.dxfversion > DXF12) {
            this.classes.addRequiredClasses(this.dxfversion);
        }
        this._createAppids();
        this._updateHeaderVars();
        this.updateExtents();
        this.updateLimits();
        this._updateMetadata();
    }
    updateExtents() {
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
    updateLimits() {
        const msp = this.modelspace();
        this.header.set("$LIMMIN", msp.dxf.limmin);
        this.header.set("$LIMMAX", msp.dxf.limmax);
        const activeLayout = this.activeLayout();
        this.header.set("$PLIMMIN", activeLayout.dxf.limmin);
        this.header.set("$PLIMMAX", activeLayout.dxf.limmax);
    }
    _updateHeaderVars() {
        // set or correct $CMATERIAL handle
        const material = this.entitydb.get(this.header.get("$CMATERIAL", null));
        if (material == null || material.dxftype() !== "MATERIAL") {
            let handle = "0";
            if (this.materials.has("ByLayer")) {
                handle = this.materials.get("ByLayer").dxf.handle;
            }
            else if (this.materials.has("Global")) {
                handle = this.materials.get("Global").dxf.handle;
            }
            this.header.set("$CMATERIAL", handle);
        }
        // set ACAD maintenance version - same values as used by BricsCAD
        this.header.set("$ACADMAINTVER", const_.acad_maint_ver[this.dxfversion] ?? 0);
    }
    _updateMetadata() {
        this._updateEzdxfMetadata();
        if (ezdxf.options.writeFixedMetaDataForTesting) {
            const fixedDate = juliandate(new Date(Date.UTC(2000, 0, 1, 0, 0)));
            this.header.set("$TDCREATE", fixedDate);
            this.header.set("$TDUCREATE", fixedDate);
            this.header.set("$TDUPDATE", fixedDate);
            this.header.set("$TDUUPDATE", fixedDate);
            this.header.set("$VERSIONGUID", CONST_GUID);
            this.header.set("$FINGERPRINTGUID", CONST_GUID);
        }
        else {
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
    ezdxfMetadata() {
        return this.dxfversion <= DXF12
            ? new R12MetaData(this)
            : new R2000MetaData(this);
    }
    _createEzdxfMetadata() {
        const ezdxfMeta = this.ezdxfMetadata();
        ezdxfMeta.setItem(CREATED_BY_EZDXF, ezdxfMarkerString());
    }
    _updateEzdxfMetadata() {
        const ezdxfMeta = this.ezdxfMetadata();
        ezdxfMeta.setItem(WRITTEN_BY_EZDXF, ezdxfMarkerString());
    }
    _createAppidIfNotExist(name, flags = 0) {
        if (!this.appids.hasEntry(name)) {
            this.appids.new(name, { flags });
        }
    }
    _createAppids() {
        this._createAppidIfNotExist("HATCHBACKGROUNDCOLOR", 0);
        this._createAppidIfNotExist("EZDXF", 0);
    }
    /** Returns the AutoCAD release abbreviation like "R12" or "R2000". */
    get acadRelease() {
        return const_.acad_release[this.dxfversion] ?? "unknown";
    }
    get layers() {
        return this.tables.layers;
    }
    get linetypes() {
        return this.tables.linetypes;
    }
    get styles() {
        return this.tables.styles;
    }
    get dimstyles() {
        return this.tables.dimstyles;
    }
    get ucs() {
        return this.tables.ucs;
    }
    get appids() {
        return this.tables.appids;
    }
    get views() {
        return this.tables.views;
    }
    get block_records() {
        return this.tables.block_records;
    }
    get viewports() {
        return this.tables.viewports;
    }
    get plotstyles() {
        return this.rootdict.at("ACAD_PLOTSTYLENAME");
    }
    get dimensionRenderer() {
        return this._dimension_renderer;
    }
    set dimensionRenderer(renderer) {
        this._dimension_renderer = renderer;
    }
    /** Returns the modelspace layout ("Model" tab). */
    modelspace() {
        return this.layouts.modelspace();
    }
    /**
     * Returns paperspace layout `name` or the first layout in tab-order if no
     * name is given.
     *
     * @throws {DXFKeyError} layout `name` does not exist
     */
    layout(name = "") {
        return this.layouts.get(name);
    }
    /**
     * Returns paperspace layout `name` or the active paperspace if no name is
     * given.
     */
    paperspace(name = "") {
        if (name) {
            const psp = this.layouts.get(name);
            if (psp.constructor.name === "Paperspace" || isPaperspace(psp)) {
                return psp;
            }
            throw new DXFKeyError("use method modelspace() to acquire the modelspace.");
        }
        return this.activeLayout();
    }
    /** Returns the active paperspace layout ("*Paper_Space"). */
    activeLayout() {
        return this.layouts.activeLayout();
    }
    /** Returns all layout names in arbitrary order. */
    layoutNames() {
        return this.layouts.names();
    }
    /** Returns all layout names in tab-order, "Model" is always the first name. */
    layoutNamesInTaborder() {
        return this.layouts.namesInTaborder();
    }
    /** Reset fingerprint GUID. */
    resetFingerprintGuid() {
        this.header.set("$FINGERPRINTGUID", guid());
    }
    /** Reset version GUID. */
    resetVersionGuid() {
        this.header.set("$VERSIONGUID", guid());
    }
    get isAcadCompatible() {
        return this._acad_compatible;
    }
    get acadIncompatibilityReasons() {
        return [...this._acad_incompatibility_reason];
    }
    addAcadIncompatibilityMessage(msg) {
        this._acad_compatible = false;
        if (!this._acad_incompatibility_reason.has(msg)) {
            this._acad_incompatibility_reason.add(msg);
            logger.warning(`DXF document is not compatible to AutoCAD! ${msg}.`);
        }
    }
    /** Entity query over all layouts and blocks. */
    query(query = "*") {
        return new EntityQuery(this.chainLayoutsAndBlocks(), query);
    }
    /** Groups DXF entities of all layouts and blocks by a DXF attribute or key. */
    groupby(dxfattrib = "", key = null) {
        return groupby(this.chainLayoutsAndBlocks(), dxfattrib, key);
    }
    /** Chain entity spaces of all layouts and blocks. */
    chainLayoutsAndBlocks() {
        const result = [];
        for (const layout of this.layoutsAndBlocks()) {
            for (const entity of layout) {
                result.push(entity);
            }
        }
        return result;
    }
    /** Iterate over all layouts and all block definitions. */
    layoutsAndBlocks() {
        return this.blocks;
    }
    /** Delete paperspace layout `name` and all entities owned by it. */
    deleteLayout(name) {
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
    newLayout(name, dxfattribs) {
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
    pageSetup(name = "Layout1", fmt = "ISO A3", landscape = true) {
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
        let psp;
        try {
            psp = this.paperspace(name);
        }
        catch (err) {
            if (err instanceof DXFKeyError) {
                psp = this.newLayout(name);
            }
            else {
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
    acquireArrow(name) {
        if (ARROWS.isAcadArrow(name) || ARROWS.isEzdxfArrow(name)) {
            ARROWS.createBlock(this.blocks, name);
        }
        else if (!this.blocks.has(name)) {
            throw new DXFValueError(`Arrow block "${name}" does not exist.`);
        }
    }
    /** Add an image definition ({@link ImageDef}) to the OBJECTS section. */
    addImageDef(filename, sizeInPixel, name) {
        if (!this.rootdict.has("ACAD_IMAGE_VARS")) {
            this.objects.setRasterVariables(0, 1, "m");
        }
        if (name === undefined) {
            name = filename;
        }
        return this.objects.addImageDef(filename, sizeInPixel, name);
    }
    /** Set raster variables (see {@link ObjectsSection.setRasterVariables}). */
    setRasterVariables(frame = 0, quality = 1, units = "m") {
        this.objects.setRasterVariables(frame, quality, units);
    }
    /** Set wipeout variables (see {@link ObjectsSection.setWipeoutVariables}). */
    setWipeoutVariables(frame = 0) {
        this.objects.setWipeoutVariables(frame);
    }
    /** Add an {@link UnderlayDefinition} to the OBJECTS section. */
    addUnderlayDef(filename, fmt = "pdf", name) {
        return this.objects.addUnderlayDef(filename, fmt, name);
    }
    /** Add an external reference (xref) definition to the blocks section. */
    addXrefDef(filename, name, flags = BLK_XREF | BLK_EXTERNAL) {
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
    audit() {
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
    validate(printReport = true) {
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
    setModelspaceVport(height, center = [0, 0], opts = {}) {
        this.viewports.deleteConfig("*Active");
        const dxfattribs = { ...(opts.dxfattribs ?? {}) };
        const vport = this.viewports.new("*Active", dxfattribs);
        vport.dxf.center = center;
        vport.dxf.height = height;
        vport.resetWcs();
        this.header.resetWcs();
        return vport;
    }
}
/** PORT: structural check replacing `isinstance(psp, Paperspace)`. */
function isPaperspace(layout) {
    return !layout.isModelspace;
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
export class MetaData {
    /** Returns the value for `key`, or `default` if `key` does not exist. */
    get(key, def = "") {
        try {
            return this.getItem(key);
        }
        catch (err) {
            if (err instanceof DXFKeyError || err instanceof Error) {
                return safeString(def, MAX_STR_LEN);
            }
            throw err;
        }
    }
    /** Remove `key`; does not raise if `key` does not exist. */
    discard(key) {
        try {
            this.delItem(key);
        }
        catch (err) {
            if (err instanceof DXFKeyError) {
                return;
            }
            throw err;
        }
    }
}
export function ezdxfMarkerString() {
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
    _mspBlock;
    _data;
    constructor(doc) {
        super();
        // storing XDATA in layer 0 does not work (Autodesk!)
        this._mspBlock = doc.modelspace().blockRecord.block;
        this._data = this._load();
    }
    has(key) {
        return this._data.has(safeString(key, MAX_STR_LEN));
    }
    getItem(key) {
        const k = safeString(key, MAX_STR_LEN);
        if (!this._data.has(k)) {
            throw new DXFKeyError(k);
        }
        return this._data.get(k);
    }
    setItem(key, value) {
        this._data.set(safeString(key), safeString(value, MAX_STR_LEN));
        this._commit();
    }
    delItem(key) {
        const k = safeString(key, MAX_STR_LEN);
        if (!this._data.has(k)) {
            throw new DXFKeyError(k);
        }
        this._data.delete(k);
        this._commit();
    }
    _commit() {
        // write all metadata as strings with group code 1000
        const tags = [];
        for (const [key, value] of this._data) {
            tags.push([1000, String(key)]);
            tags.push([1000, String(value)]);
        }
        this._mspBlock.setXdata("EZDXF", tags);
    }
    _load() {
        const data = new Map();
        if (this._mspBlock.hasXdata("EZDXF")) {
            const xdata = this._mspBlock.getXdata("EZDXF");
            let index = 0;
            const count = xdata.length - 1;
            while (index < count) {
                const name = xdata[index].value;
                data.set(name, xdata[index + 1].value);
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
    _data;
    constructor(doc) {
        super();
        this._data = doc.rootdict.getRequiredDict(EZDXF_META, true);
    }
    has(key) {
        return this._data.has(safeString(key, MAX_STR_LEN));
    }
    getItem(key) {
        const v = this._data.at(safeString(key, MAX_STR_LEN));
        return v.dxf.get("value", "");
    }
    setItem(key, value) {
        this._data.setOrAddDictVar(safeString(key, MAX_STR_LEN), safeString(value, MAX_STR_LEN));
    }
    delItem(key) {
        this._data.remove(safeString(key, MAX_STR_LEN));
    }
}
// ---------------------------------------------------------------------------
// PORT: base64 helpers (Python `base64.encodebytes` / `b64decode`). A compact,
// dependency-free codec; `encodebytes` line-wrapping is not reproduced because
// `decodeBase64` tolerates missing newlines (whitespace is ignored on decode).
// ---------------------------------------------------------------------------
const B64_CHARS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function bytesToBase64(bytes) {
    let out = "";
    let i = 0;
    for (; i + 2 < bytes.length; i += 3) {
        const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
        out +=
            B64_CHARS[(n >> 18) & 63] +
                B64_CHARS[(n >> 12) & 63] +
                B64_CHARS[(n >> 6) & 63] +
                B64_CHARS[n & 63];
    }
    const rem = bytes.length - i;
    if (rem === 1) {
        const n = bytes[i] << 16;
        out += B64_CHARS[(n >> 18) & 63] + B64_CHARS[(n >> 12) & 63] + "==";
    }
    else if (rem === 2) {
        const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
        out +=
            B64_CHARS[(n >> 18) & 63] +
                B64_CHARS[(n >> 12) & 63] +
                B64_CHARS[(n >> 6) & 63] +
                "=";
    }
    return out;
}
export function base64ToBytes(b64) {
    const lookup = new Int16Array(256).fill(-1);
    for (let i = 0; i < B64_CHARS.length; i++) {
        lookup[B64_CHARS.charCodeAt(i)] = i;
    }
    // Strip whitespace and '=' padding — the group size follows from length % 4.
    const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
    const bytes = [];
    let i = 0;
    for (; i + 4 <= clean.length; i += 4) {
        const n = (lookup[clean.charCodeAt(i)] << 18) |
            (lookup[clean.charCodeAt(i + 1)] << 12) |
            (lookup[clean.charCodeAt(i + 2)] << 6) |
            lookup[clean.charCodeAt(i + 3)];
        bytes.push((n >> 16) & 255, (n >> 8) & 255, n & 255);
    }
    const rest = clean.length - i;
    if (rest === 2) {
        const n = (lookup[clean.charCodeAt(i)] << 18) | (lookup[clean.charCodeAt(i + 1)] << 12);
        bytes.push((n >> 16) & 255);
    }
    else if (rest === 3) {
        const n = (lookup[clean.charCodeAt(i)] << 18) |
            (lookup[clean.charCodeAt(i + 1)] << 12) |
            (lookup[clean.charCodeAt(i + 2)] << 6);
        bytes.push((n >> 16) & 255, (n >> 8) & 255);
    }
    return Uint8Array.from(bytes);
}
/** Load a DXF document from base64 encoded binary data. */
export function decodeBase64(data) {
    const binary = base64ToBytes(data);
    // Replace windows line ending '\r\n' by universal line ending '\n':
    const text = new TextDecoder("utf-8").decode(binary).replace(/\r\n/g, "\n");
    return Drawing.read(text);
}
