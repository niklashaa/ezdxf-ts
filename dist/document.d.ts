import { Messenger } from "./messenger.js";
import { EntityDB } from "./entitydb.js";
import { Auditor } from "./audit.js";
import { type KeyFunc } from "./groupby.js";
import { Layouts } from "./layouts/layouts.js";
import type { Modelspace, Paperspace, Layout } from "./layouts/layout.js";
import { AbstractTagWriter, type TextWriter, type BinaryWriter } from "./lldxf/tagwriter.js";
import { EntityQuery } from "./query.js";
import { DimensionRenderer } from "./render/dimension.js";
import { AcDsDataSection } from "./sections/acdsdata.js";
import { BlocksSection } from "./sections/blocks.js";
import { ClassesSection } from "./sections/classes.js";
import { EntitySection, StoredSection } from "./sections/entities.js";
import { HeaderSection } from "./sections/header.js";
import { ObjectsSection } from "./sections/objects.js";
import { TablesSection } from "./sections/tables.js";
import type { LayerTable, LinetypeTable, TextstyleTable, DimStyleTable, AppIDTable, UCSTable, ViewTable, ViewportTable, BlockRecordTable } from "./sections/table.js";
import type { DXFEntity, Dictionary, VPort, ImageDef, UnderlayDefinition } from "./entities/index.js";
import type { DXFTag } from "./lldxf/types.js";
import type { UVec } from "./math/index.js";
export declare const CONST_GUID = "{00000000-0000-0000-0000-000000000000}";
export declare const CONST_MARKER_STRING = "0.0 @ 2000-01-01T00:00:00.000000+00:00";
export declare const CREATED_BY_EZDXF = "CREATED_BY_EZDXF";
export declare const WRITTEN_BY_EZDXF = "WRITTEN_BY_EZDXF";
export declare const EZDXF_META = "EZDXF_META";
export declare class Drawing {
    entitydb: EntityDB;
    messenger: Messenger;
    private _dxfversion;
    private _loaded_dxfversion;
    isLoading: boolean;
    encoding: string;
    filename: string | null;
    rootdict: Dictionary;
    header: HeaderSection;
    classes: ClassesSection;
    tables: TablesSection;
    blocks: BlocksSection;
    entities: EntitySection;
    objects: ObjectsSection;
    acdsdata: AcDsDataSection;
    stored_sections: StoredSection[];
    layouts: Layouts;
    groups: unknown;
    materials: MaterialCollection;
    mleader_styles: MLeaderStyleCollection;
    mline_styles: MLineStyleCollection;
    private _acad_compatible;
    private _acad_incompatibility_reason;
    private _dimension_renderer;
    private _post_init_commands;
    constructor(dxfversion?: string);
    /**
     * Create a new drawing. Package users should use the factory function
     * `ezdxf.new`. (internal API)
     */
    static new(dxfversion?: string): Drawing;
    private _setup;
    /** Common setup tasks for new and loaded DXF drawings. */
    private _finalizeSetup;
    private _executePostInitCommands;
    private _createRequiredTableEntries;
    private _setRequiredLayerAttributes;
    private _createRequiredVports;
    private _createRequiredAppids;
    private _createRequiredLinetypes;
    private _createRequiredDimstyles;
    private _createRequiredStyles;
    private _createRequiredLayers;
    private _setupMetadata;
    /** Get current DXF version. */
    get dxfversion(): string;
    /** Set current DXF version. */
    set dxfversion(version: string);
    get loadedDxfversion(): string | null;
    /** Returns required output encoding for writing to text streams. */
    get outputEncoding(): string;
    /**
     * Get/set the document/modelspace base units as enum. Requires DXF R2000 or
     * newer.
     */
    get units(): number;
    set units(unitEnum: number);
    private _validateDxfVersion;
    /** Open an existing drawing from a DXF text string. (was `read(stream)`) */
    static read(content: string): Drawing;
    /** PORT: alias of `read` — the string-based counterpart of the stream API. */
    static readText(content: string): Drawing;
    /** Load a DXF document from a DXF tag loader (an external untrusted source). */
    static load(tagLoader: Iterable<DXFTag>): Drawing;
    /** Create a new drawing from compiled tags. (internal API) */
    static fromTags(compiledTags: Iterable<DXFTag>): Drawing;
    private _load;
    /** Internal API to load a DXF document from a section dict. */
    private _loadSectionDict;
    /**
     * Load additional resources from entity database into DXF entities, e.g.
     * convert handles into DXFEntity objects.
     */
    private _2ndLoadingStage;
    /**
     * For upgrading DXF R12/13/14 files to R2000, it is necessary to create all
     * used arrow blocks before saving the DXF file, else `$HANDSEED` is not the
     * next available handle, which is a problem for AutoCAD.
     *
     * Create all known AutoCAD arrows to be on the safe side, because references
     * to arrow blocks can be in DIMSTYLE, DIMENSION override, LEADER override and
     * maybe other locations.
     */
    createAllArrowBlocks(): void;
    private _createRequiredBlockRecords;
    /** PORT: filesystem writer — use `writeText`. */
    saveas(filename: string): void;
    /** PORT: filesystem writer — no fs in the browser; use `writeText`. */
    save(): never;
    /** Encode string `s` with the correct output encoding. */
    encode(s: string): Uint8Array;
    /**
     * Write the drawing as ASCII DXF and return it as a string.
     * (PORT: replaces `write(text_stream)`.)
     */
    writeText(fmt?: string): string;
    /**
     * Write drawing as ASCII DXF to a text stream (`TextWriter`) or as binary DXF
     * to a binary stream (`BinaryWriter`). Use `fmt = "asc"` for ASCII DXF
     * (default) or `fmt = "bin"` for binary DXF; the stream kind must match the
     * requested format.
     */
    write(stream: TextWriter | BinaryWriter, fmt?: string): void;
    /**
     * Write the drawing as binary DXF and return it as a `Uint8Array`.
     * (PORT: binary counterpart of {@link writeText}, replacing
     * `write(binary_stream, "bin")`.)
     */
    writeBinary(fmt?: string): Uint8Array;
    /** Returns DXF document as base64 encoded binary data (as a base64 string). */
    encodeBase64(): string;
    /** DXF export sections. (internal API) */
    exportSections(tagwriter: AbstractTagWriter): void;
    commitPendingChanges(): void;
    updateAll(): void;
    updateExtents(): void;
    updateLimits(): void;
    private _updateHeaderVars;
    private _updateMetadata;
    /**
     * Returns the *ezdxf* `MetaData` object, which manages *ezdxf* and custom
     * metadata in DXF files.
     */
    ezdxfMetadata(): MetaData;
    private _createEzdxfMetadata;
    private _updateEzdxfMetadata;
    private _createAppidIfNotExist;
    private _createAppids;
    /** Returns the AutoCAD release abbreviation like "R12" or "R2000". */
    get acadRelease(): string;
    get layers(): LayerTable;
    get linetypes(): LinetypeTable;
    get styles(): TextstyleTable;
    get dimstyles(): DimStyleTable;
    get ucs(): UCSTable;
    get appids(): AppIDTable;
    get views(): ViewTable;
    get block_records(): BlockRecordTable;
    get viewports(): ViewportTable;
    get plotstyles(): Dictionary;
    get dimensionRenderer(): DimensionRenderer;
    set dimensionRenderer(renderer: DimensionRenderer);
    /** Returns the modelspace layout ("Model" tab). */
    modelspace(): Modelspace;
    /**
     * Returns paperspace layout `name` or the first layout in tab-order if no
     * name is given.
     *
     * @throws {DXFKeyError} layout `name` does not exist
     */
    layout(name?: string): Layout;
    /**
     * Returns paperspace layout `name` or the active paperspace if no name is
     * given.
     */
    paperspace(name?: string): Paperspace;
    /** Returns the active paperspace layout ("*Paper_Space"). */
    activeLayout(): Paperspace;
    /** Returns all layout names in arbitrary order. */
    layoutNames(): string[];
    /** Returns all layout names in tab-order, "Model" is always the first name. */
    layoutNamesInTaborder(): string[];
    /** Reset fingerprint GUID. */
    resetFingerprintGuid(): void;
    /** Reset version GUID. */
    resetVersionGuid(): void;
    get isAcadCompatible(): boolean;
    get acadIncompatibilityReasons(): string[];
    addAcadIncompatibilityMessage(msg: string): void;
    /** Entity query over all layouts and blocks. */
    query(query?: string): EntityQuery;
    /** Groups DXF entities of all layouts and blocks by a DXF attribute or key. */
    groupby(dxfattrib?: string, key?: KeyFunc | null): Map<unknown, DXFEntity[]>;
    /** Chain entity spaces of all layouts and blocks. */
    chainLayoutsAndBlocks(): Iterable<DXFEntity>;
    /** Iterate over all layouts and all block definitions. */
    layoutsAndBlocks(): Iterable<unknown>;
    /** Delete paperspace layout `name` and all entities owned by it. */
    deleteLayout(name: string): void;
    /**
     * Create a new paperspace layout `name`.
     *
     * @throws {DXFValueError} paperspace layout `name` already exists
     */
    newLayout(name: string, dxfattribs?: Record<string, unknown>): Paperspace;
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
    pageSetup(name?: string, fmt?: string, landscape?: boolean): Paperspace;
    /**
     * For standard AutoCAD and ezdxf arrows create block definitions if
     * required, otherwise check if block `name` exist. (internal API)
     */
    acquireArrow(name: string): void;
    /** Add an image definition ({@link ImageDef}) to the OBJECTS section. */
    addImageDef(filename: string, sizeInPixel: readonly [number, number], name?: string): ImageDef;
    /** Set raster variables (see {@link ObjectsSection.setRasterVariables}). */
    setRasterVariables(frame?: number, quality?: number, units?: string): void;
    /** Set wipeout variables (see {@link ObjectsSection.setWipeoutVariables}). */
    setWipeoutVariables(frame?: number): void;
    /** Add an {@link UnderlayDefinition} to the OBJECTS section. */
    addUnderlayDef(filename: string, fmt?: string, name?: string): UnderlayDefinition;
    /** Add an external reference (xref) definition to the blocks section. */
    addXrefDef(filename: string, name: string, flags?: number): void;
    /**
     * Checks document integrity and fixes all fixable problems, not fixable
     * problems are stored in `Auditor.errors`.
     *
     * If you are messing around with internal structures, call this method before
     * saving to be sure to export valid DXF documents, but be aware this is a
     * long-running task.
     */
    audit(): Auditor;
    /**
     * Simple way to run an audit process. Fixes all fixable problems, returns
     * `false` if not fixable errors occur. Prints a report of resolved and
     * unrecoverable errors, if requested.
     *
     * @param printReport print report to stdout
     * @returns `false` if unrecoverable errors exist
     */
    validate(printReport?: boolean): boolean;
    /**
     * Set initial view/zoom location for the modelspace; replaces the current
     * "*Active" viewport configuration and resets the coordinate system to WCS.
     */
    setModelspaceVport(height: number, center?: UVec, opts?: {
        dxfattribs?: Record<string, unknown>;
    }): VPort;
}
import { MaterialCollection } from "./entities/material.js";
import { MLineStyleCollection } from "./entities/mline.js";
import { MLeaderStyleCollection } from "./entities/mleader.js";
/**
 * Manage ezdxf meta-data by a dict-like interface. Values are limited to
 * strings with a maximum length of 254 characters.
 */
export declare abstract class MetaData {
    /**
     * Returns the value for `key`.
     *
     * @throws {DXFKeyError} `key` does not exist (Python `KeyError`)
     */
    abstract getItem(key: string): string;
    /** Returns the value for `key`, or `default` if `key` does not exist. */
    get(key: string, def?: string): string;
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
    discard(key: string): void;
}
export declare function ezdxfMarkerString(): string;
/**
 * Manage ezdxf meta data for DXF version R12 as XDATA of layer "0". Layer "0"
 * is mandatory and can not be deleted.
 */
export declare class R12MetaData extends MetaData {
    private _mspBlock;
    private _data;
    constructor(doc: Drawing);
    has(key: string): boolean;
    getItem(key: string): string;
    setItem(key: string, value: string): void;
    delItem(key: string): void;
    private _commit;
    private _load;
}
/**
 * Manage ezdxf metadata for DXF version R2000+ as a DICTIONARY object in the
 * rootdict.
 */
export declare class R2000MetaData extends MetaData {
    private _data;
    constructor(doc: Drawing);
    has(key: string): boolean;
    getItem(key: string): string;
    setItem(key: string, value: string): void;
    delItem(key: string): void;
}
export declare function bytesToBase64(bytes: Uint8Array): string;
export declare function base64ToBytes(b64: string): Uint8Array;
/** Load a DXF document from base64 encoded binary data. */
export declare function decodeBase64(data: string): Drawing;
