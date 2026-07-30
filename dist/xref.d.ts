import { DXFInfo } from "./lldxf/validator.js";
import type { Tags } from "./lldxf/tags.js";
import type { Drawing } from "./document.js";
import { BaseLayout } from "./layouts/base.js";
import { Paperspace } from "./layouts/layout.js";
import { BlockLayout } from "./layouts/blocklayout.js";
import { DXFClass, BlockRecord, Layer, Linetype, Textstyle, DimStyle, UCSTableEntry, DXFLayout, VisualStyle, type DXFEntity, type Insert } from "./entities/index.js";
import { type UVec } from "./math/index.js";
export type FilterFunction = (entity: DXFEntity) => boolean;
export type LoadFunction = (filename: string) => Drawing;
export declare class XrefError extends Error {
}
export declare class XrefDefinitionError extends XrefError {
}
export declare class EntityError extends XrefError {
}
export declare class LayoutError extends XrefError {
}
/**
 * These conflict policies define how to handle resource name conflicts.
 *
 * PORT: `enum.Enum` with `enum.auto()` — reproduced as a numeric enum.
 */
export declare enum ConflictPolicy {
    KEEP = 1,
    XREF_PREFIX = 2,
    NUM_PREFIX = 3
}
/**
 * Scans the HEADER section of a DXF document and returns a {@link DXFInfo}
 * object.
 *
 * PORT: needs a filesystem — kept for structural completeness.
 */
export declare function dxfInfo(filename: string): DXFInfo;
/**
 * Add an external reference (xref) definition to a document.
 *
 * @throws {XrefDefinitionError} block with same name exist
 */
export declare function define(doc: Drawing, blockName: string, filename: string, overlay?: boolean): void;
export declare function makeXrefFlags(overlay: boolean): number;
/**
 * Attach the file `filename` to the host document as external reference (XREF)
 * and creates a default block reference for the XREF in the modelspace.
 *
 * @throws {XrefDefinitionError} block with same name exist
 */
export declare function attach(doc: Drawing, opts: {
    blockName: string;
    filename: string;
    insert?: UVec;
    scale?: number;
    rotation?: number;
    overlay?: boolean;
}): Insert;
/**
 * Returns the path of the XREF file.
 *
 * PORT: filesystem probing (`Path.exists()`) is unavailable; returns the first
 * candidate (the given filename).
 */
export declare function findXref(xrefFilename: string, _searchPaths: string[]): string;
/**
 * Loads the modelspace of the XREF as content into a block layout.
 *
 * PORT: needs `ezdxf.readfile` (filesystem); `readfile` throws in this port.
 */
export declare function embed(xref: BlockLayout, opts?: {
    loadFn?: LoadFunction;
    searchPaths?: Iterable<string>;
    conflictPolicy?: ConflictPolicy;
}): void;
/**
 * Write the content of `block` into the modelspace of a new DXF document and
 * convert `block` to an external reference (XREF).
 */
export declare function detach(block: BlockLayout, opts: {
    xrefFilename: string;
    overlay?: boolean;
}): Drawing;
/** Convert a block definition into an external reference. (internal API) */
export declare function blockToXref(block: BlockLayout, xrefFilename: string, overlay?: boolean): void;
/**
 * Write `entities` into the modelspace of a new DXF document.
 *
 * @throws {EntityError} virtual entities are not supported
 */
export declare function writeBlock(entities: readonly DXFEntity[], opts?: {
    origin?: UVec;
}): Drawing;
/**
 * Loads the modelspace content of the source document into the modelspace of
 * the target document.
 */
export declare function loadModelspace(sdoc: Drawing, tdoc: Drawing, filterFn?: FilterFunction, conflictPolicy?: ConflictPolicy): void;
/** Loads the paperspace layout `psp` into the target document. */
export declare function loadPaperspace(psp: Paperspace, tdoc: Drawing, filterFn?: FilterFunction, conflictPolicy?: ConflictPolicy): void;
declare abstract class LoadingCommand {
    registerResources(_registry: _Registry): void;
    execute(_transfer: _Transfer): void;
}
/**
 * Load entities and resources from the source DXF document `sdoc` into the
 * target DXF document.
 */
export declare class Loader {
    sdoc: Drawing;
    tdoc: Drawing;
    conflictPolicy: ConflictPolicy;
    private _commands;
    constructor(sdoc: Drawing, tdoc: Drawing, conflictPolicy?: ConflictPolicy);
    addCommand(command: LoadingCommand): void;
    /** Loads the content of the modelspace of the source document. */
    loadModelspace(targetLayout?: BaseLayout, filterFn?: FilterFunction): void;
    /** Loads a paperspace layout as a new paperspace layout into the target document. */
    loadPaperspaceLayout(psp: Paperspace, filterFn?: FilterFunction): void;
    /** Loads the content of a paperspace layout into an existing layout. */
    loadPaperspaceLayoutInto(psp: Paperspace, targetLayout: BaseLayout, filterFn?: FilterFunction): void;
    /** Loads a block layout (block definition) as a new block layout. */
    loadBlockLayout(blockLayout: BlockLayout): void;
    /** Loads the content of a block layout into an existing layout. */
    loadBlockLayoutInto(blockLayout: BlockLayout, targetLayout: BaseLayout): void;
    loadLayers(names: readonly string[]): void;
    loadLinetypes(names: readonly string[]): void;
    loadTextStyles(names: readonly string[]): void;
    loadDimStyles(names: readonly string[]): void;
    loadMlineStyles(names: readonly string[]): void;
    loadMleaderStyles(names: readonly string[]): void;
    loadMaterials(names: readonly string[]): void;
    /**
     * Execute all loading commands. The `xrefPrefix` string is used as XREF name
     * when the conflict policy `XREF_PREFIX` is applied.
     */
    execute(xrefPrefix?: string): void;
}
declare class _Registry {
    sourceDoc: Drawing;
    targetDoc: Drawing;
    sourceBlocks: Map<string, Map<string, DXFEntity>>;
    appids: Set<string>;
    debugMessages: string[];
    constructor(sdoc: Drawing, tdoc: Drawing);
    debug(msg: string): void;
    addEntity(entity: DXFEntity, opts?: {
        blockKey?: string;
    }): void;
    addBlock(blockRecord: BlockRecord): void;
    /**
     * Add resource by handle (table entry or object), cannot add graphic entities.
     *
     * @throws {EntityError} cannot add graphic entity
     */
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
    addTextStyle(name: string): void;
    addDimStyle(name: string): void;
    addBlockName(name: string): void;
    addAppid(name: string): void;
}
declare class _Transfer {
    registry: _Registry;
    copiedBlocks: Map<string, Map<string, DXFEntity>>;
    copiedObjects: Map<string, DXFEntity>;
    copyErrors: Set<string>;
    conflictPolicy: ConflictPolicy;
    xrefPrefix: string;
    layerMapping: Map<string, string>;
    linetypeMapping: Map<string, string>;
    textStyleMapping: Map<string, string>;
    dimStyleMapping: Map<string, string>;
    blockNameMapping: Map<string, string>;
    handleMapping: Map<string, string>;
    private _replaceHandles;
    debugMessages: string[];
    constructor(registry: _Registry, copies: Map<string, Map<string, DXFEntity>>, objects: Map<string, DXFEntity>, handleMapping: Map<string, string>, conflictPolicy: ConflictPolicy, copyErrors: Set<string>);
    debug(msg: string): void;
    getHandle(handle: string, default_?: string): string;
    getReferenceOfCopy(handle: string): DXFEntity | undefined;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    getTextStyle(name: string): string;
    getDimStyle(name: string): string;
    getBlockName(name: string): string;
    /** Returns the copy of graphic entities. */
    getEntityCopy(entity: DXFEntity): DXFEntity | undefined;
    mapResourcesOfCopy(entity: DXFEntity): void;
    mapPointers(tags: Tags, newOwnerHandle?: string): void;
    /**
     * Map and add `entity` to a top level ACAD dictionary `dictName` in root
     * dictionary.
     */
    mapAcadDictEntry(dictName: string, entryName: string, entity: DXFEntity): [string, DXFEntity | null];
    /**
     * Map handle attribute if the original handle exist and the referenced entity
     * was really copied.
     */
    mapExistingHandle(source: DXFEntity, clone: DXFEntity, attribName: string, opts?: {
        optional?: boolean;
    }): void;
    /** Register copied table-entries in resource tables of the target document. */
    registerTableResources(): void;
    /** Register copied objects in object collections of the target document. */
    registerObjectResources(): void;
    replaceHandleMapping(oldTarget: string, newTarget: string): void;
    /**
     * Redirect handle mapping from copied entity to a handle of an existing entity
     * in the target document.
     */
    redirectHandleMapping(): void;
    registerAppids(): void;
    registerClasses(classes: readonly DXFClass[]): void;
    mapEntityResources(): void;
    mapObjectResources(): void;
    addLayerEntry(layer: Layer): void;
    addLinetypeEntry(linetype: Linetype): void;
    addTextStyleEntry(textStyle: Textstyle): void;
    addShapeFileEntry(textStyle: Textstyle): void;
    addDimStyleEntry(dimStyle: DimStyle): void;
    addBlockRecordEntry(blockRecord: BlockRecord, handle: string): void;
    restoreBlockContent(blockRecord: BlockRecord, handle: string): void;
    addUcsEntry(ucs: UCSTableEntry): void;
    addTableEntry(table: TableLike, entity: DXFEntity): void;
    addCollectionEntry(collection: _CollectionLike, entry: DXFEntity, systemEntries: Set<string>): void;
    addVisualstyleEntry(visualstyle: VisualStyle): void;
    createEmptyPaperspaceLayout(layout: DXFLayout): void;
    /** Add copied DXF objects to the OBJECTS section of the target document. */
    addObjectCopies(copies: Map<string, DXFEntity>): void;
    copySettings(): void;
    copyRasterVars(): void;
    copyWipeoutVars(): void;
    finalize(): void;
}
interface TableLike {
    hasEntry(name: string): boolean;
    get(name: string): DXFEntity;
    addEntry(entry: DXFEntity): void;
}
interface _CollectionLike {
    objectDict: {
        get(name: string): unknown;
        add(name: string, entity: DXFEntity): void;
    };
    get(name: string): DXFEntity | null;
    hasEntry(name: string): boolean;
    handle: string;
}
export declare function isAnonymousBlockName(name: string): boolean;
export {};
