// Port of upstream/src/ezdxf/xref.py
// Copyright (c) 2023-2024, Manfred Moitzi
// License: MIT License
//
// Resource management module for transferring DXF resources between documents.
//
// PORT NOTES / DEVIATIONS
// -----------------------
// * `Registry` / `ResourceMapper` are Python `Protocol`s; here the concrete
//   `_Registry` / `_Transfer` classes structurally satisfy the per-entity
//   `RegistryLike` / `ResourceMapperLike` interfaces the phase-3..5 entity
//   `registerResources` / `mapResources` hooks are typed against.
// * `registry.addEntity(entity, {blockKey})` — the entity hooks pass the layout
//   key as an options object (not a positional arg like upstream).
// * File-I/O helpers (`dxfInfo`, `findXref`) and `embed` depend on a filesystem
//   / `ezdxf.readfile`, which this browser-targeted port stubs. They are ported
//   for structural completeness; `readfile` throws at runtime. `write_block`,
//   `attach`, `detach` and all `Loader` machinery need no filesystem and work.
// * `ezdxf.options.debug` does not exist in the port; debug logging is elided.
import { new as newDoc, readfile } from "./filemanagement.js";
import * as const_ from "./lldxf/const.js";
import * as validator from "./lldxf/validator.js";
import { DXFTag, isTranslatablePointer, isHardOwner, } from "./lldxf/types.js";
import { BaseLayout } from "./layouts/base.js";
import { Paperspace } from "./layouts/layout.js";
import { BlockLayout } from "./layouts/blocklayout.js";
import { isGraphicEntity, is_dxf_object, DXFClass, BlockRecord, Layer, Linetype, Textstyle, DimStyle, UCSTableEntry, Material, MLineStyle, MLeaderStyle, Block, EndBlk, DXFLayout, VisualStyle, } from "./entities/index.js";
import * as factory from "./entities/factory.js";
import { CopyStrategy, makeCopySettings } from "./entities/copy.js";
import { Vec3 } from "./math/index.js";
const NO_BLOCK = "0";
const DEFAULT_LINETYPES = new Set(["CONTINUOUS", "BYLAYER", "BYBLOCK"]);
const DEFAULT_LAYER = "0";
const STANDARD = "STANDARD";
// no-op logger (mirrors the other ported modules)
const logger = {
    debug(_msg) { },
    warning(_msg) { },
    info(_msg) { },
};
export class XrefError extends Error {
}
export class XrefDefinitionError extends XrefError {
}
export class EntityError extends XrefError {
}
export class LayoutError extends XrefError {
}
class InternalError extends XrefError {
}
/**
 * These conflict policies define how to handle resource name conflicts.
 *
 * PORT: `enum.Enum` with `enum.auto()` — reproduced as a numeric enum.
 */
export var ConflictPolicy;
(function (ConflictPolicy) {
    ConflictPolicy[ConflictPolicy["KEEP"] = 1] = "KEEP";
    ConflictPolicy[ConflictPolicy["XREF_PREFIX"] = 2] = "XREF_PREFIX";
    ConflictPolicy[ConflictPolicy["NUM_PREFIX"] = 3] = "NUM_PREFIX";
})(ConflictPolicy || (ConflictPolicy = {}));
/**
 * Scans the HEADER section of a DXF document and returns a {@link DXFInfo}
 * object.
 *
 * PORT: needs a filesystem — kept for structural completeness.
 */
export function dxfInfo(filename) {
    throw new const_.DXFError(`dxfInfo(${filename}): reading files from disk is not supported in this ` +
        `browser-targeted port`);
}
/**
 * Add an external reference (xref) definition to a document.
 *
 * @throws {XrefDefinitionError} block with same name exist
 */
export function define(doc, blockName, filename, overlay = false) {
    if (doc.blocks.has(blockName)) {
        throw new XrefDefinitionError(`block '${blockName}' already exist`);
    }
    doc.blocks.new(blockName, undefined, {
        flags: makeXrefFlags(overlay),
        xref_path: filename,
    });
}
export function makeXrefFlags(overlay) {
    if (overlay) {
        return const_.BLK_XREF_OVERLAY | const_.BLK_EXTERNAL;
    }
    else {
        return const_.BLK_XREF | const_.BLK_EXTERNAL;
    }
}
/**
 * Attach the file `filename` to the host document as external reference (XREF)
 * and creates a default block reference for the XREF in the modelspace.
 *
 * @throws {XrefDefinitionError} block with same name exist
 */
export function attach(doc, opts) {
    const { blockName, filename, insert = [0, 0, 0], scale = 1.0, rotation = 0.0, overlay = false, } = opts;
    define(doc, blockName, filename, overlay);
    const dxfattribs = {};
    if (rotation) {
        dxfattribs["rotation"] = Number(rotation);
    }
    if (scale !== 1.0) {
        const s = Number(scale);
        dxfattribs["xscale"] = s;
        dxfattribs["yscale"] = s;
        dxfattribs["zscale"] = s;
    }
    const location = new Vec3(insert);
    const msp = doc.modelspace();
    return msp.addBlockref(blockName, location, dxfattribs);
}
/**
 * Returns the path of the XREF file.
 *
 * PORT: filesystem probing (`Path.exists()`) is unavailable; returns the first
 * candidate (the given filename).
 */
export function findXref(xrefFilename, _searchPaths) {
    return xrefFilename;
}
/**
 * Loads the modelspace of the XREF as content into a block layout.
 *
 * PORT: needs `ezdxf.readfile` (filesystem); `readfile` throws in this port.
 */
export function embed(xref, opts = {}) {
    const { loadFn, searchPaths = [], conflictPolicy = ConflictPolicy.XREF_PREFIX } = opts;
    // assert isinstance(xref, BlockLayout)
    const targetDoc = xref.doc;
    if (targetDoc == null) {
        throw new Error("valid DXF document required");
    }
    const block = xref.block;
    if (!(block instanceof Block)) {
        throw new Error("expected BLOCK definition of XREF");
    }
    if (!block.isXref) {
        throw new XrefDefinitionError("argument 'xref' is not a XREF definition");
    }
    const xrefPath = block.dxf.get("xref_path", "");
    if (!xrefPath) {
        throw new XrefDefinitionError("no xref path defined");
    }
    const searchPathsList = [...searchPaths];
    const filepath = findXref(xrefPath, searchPathsList);
    const sourceDoc = loadFn ? loadFn(filepath) : readfile();
    if (sourceDoc.dxfversion > targetDoc.dxfversion) {
        throw new const_.DXFVersionError("cannot embed a XREF with a newer DXF version into the host document");
    }
    const loader = new Loader(sourceDoc, targetDoc, conflictPolicy);
    loader.loadModelspace(xref);
    loader.execute(xref.name);
    // reset XREF flags:
    block.setFlagState(const_.BLK_XREF | const_.BLK_EXTERNAL, false);
    // update BLOCK origin:
    const origin = sourceDoc.header.get("$INSBASE");
    if (origin) {
        block.dxf.base_point = new Vec3(origin);
    }
}
/**
 * Write the content of `block` into the modelspace of a new DXF document and
 * convert `block` to an external reference (XREF).
 */
export function detach(block, opts) {
    const { xrefFilename, overlay = false } = opts;
    const sourceDoc = block.doc;
    if (sourceDoc == null) {
        throw new Error("valid DXF document required");
    }
    const targetDoc = newDoc(sourceDoc.dxfversion, { units: block.units });
    const loader = new Loader(sourceDoc, targetDoc, ConflictPolicy.KEEP);
    loader.loadBlockLayoutInto(block, targetDoc.modelspace());
    loader.execute();
    targetDoc.header.set("$INSBASE", block.basePoint);
    blockToXref(block, xrefFilename, overlay);
    return targetDoc;
}
/** Convert a block definition into an external reference. (internal API) */
export function blockToXref(block, xrefFilename, overlay = false) {
    block.deleteAllEntities();
    const blockEntity = block.block;
    if (blockEntity == null) {
        throw new Error("invalid BlockLayout");
    }
    blockEntity.dxf.xref_path = String(xrefFilename);
    blockEntity.dxf.flags = makeXrefFlags(overlay);
}
/**
 * Write `entities` into the modelspace of a new DXF document.
 *
 * @throws {EntityError} virtual entities are not supported
 */
export function writeBlock(entities, opts = {}) {
    const { origin = [0, 0, 0] } = opts;
    if (entities.length === 0) {
        return newDoc();
    }
    if (entities.some((e) => e.dxf.owner == null)) {
        throw new EntityError("virtual entities are not supported");
    }
    const sourceDoc = entities[0].doc;
    if (sourceDoc == null) {
        throw new Error("expected a valid source document");
    }
    const targetDoc = newDoc(sourceDoc.dxfversion, { units: sourceDoc.units });
    const loader = new Loader(sourceDoc, targetDoc);
    loader.addCommand(new LoadEntities(entities, targetDoc.modelspace()));
    loader.execute();
    targetDoc.header.set("$INSBASE", new Vec3(origin));
    return targetDoc;
}
/**
 * Loads the modelspace content of the source document into the modelspace of
 * the target document.
 */
export function loadModelspace(sdoc, tdoc, filterFn, conflictPolicy = ConflictPolicy.KEEP) {
    const loader = new Loader(sdoc, tdoc, conflictPolicy);
    loader.loadModelspace(undefined, filterFn);
    loader.execute();
}
/** Loads the paperspace layout `psp` into the target document. */
export function loadPaperspace(psp, tdoc, filterFn, conflictPolicy = ConflictPolicy.KEEP) {
    if (psp.doc === tdoc) {
        throw new LayoutError("Source paperspace layout cannot be from target document.");
    }
    const loader = new Loader(psp.doc, tdoc, conflictPolicy);
    loader.loadPaperspaceLayout(psp, filterFn);
    loader.execute();
}
// ---------------------------------------------------------------------------
// Loading commands
// ---------------------------------------------------------------------------
class LoadingCommand {
    registerResources(_registry) { }
    execute(_transfer) { }
}
/** Loads all given entities into the target layout. */
class LoadEntities extends LoadingCommand {
    entities;
    targetLayout;
    constructor(entities, targetLayout) {
        super();
        this.entities = entities;
        if (!(targetLayout instanceof BaseLayout)) {
            throw new LayoutError(`invalid target layout type`);
        }
        this.targetLayout = targetLayout;
    }
    registerResources(registry) {
        for (const e of this.entities) {
            registry.addEntity(e, { blockKey: e.dxf.owner });
        }
    }
    execute(transfer) {
        const targetLayout = this.targetLayout;
        for (const entity of this.entities) {
            const clone = transfer.getEntityCopy(entity);
            if (clone == null) {
                transfer.debug(`xref:cannot copy ${String(entity)}`);
                continue;
            }
            if (isGraphicEntity(clone)) {
                targetLayout.addEntity(clone);
            }
            else {
                transfer.debug(`found non-graphic entity ${String(clone)} as layout content`);
            }
        }
        if (targetLayout instanceof Paperspace) {
            reorganizePaperspaceViewports(targetLayout);
        }
    }
}
function reorganizePaperspaceViewports(paperspace) {
    let mainVp = paperspace.mainViewport();
    if (mainVp == null) {
        mainVp = paperspace.addNewMainViewport();
    }
    // destroy loaded main VIEWPORT entities
    for (const vp of paperspace.viewports()) {
        if (vp.dxf.id === 1 && vp !== mainVp) {
            paperspace.deleteEntity(vp);
        }
    }
    paperspace.setCurrentViewportHandle(mainVp.dxf.handle);
}
/**
 * Loads a paperspace layout as a new paperspace layout into the target
 * document. If a paperspace layout with same name already exists the layout
 * will be renamed to "<layout name> (x)".
 */
class LoadPaperspaceLayout extends LoadingCommand {
    paperspaceLayout;
    filterFn;
    constructor(psp, filterFn) {
        super();
        if (!(psp instanceof Paperspace)) {
            throw new LayoutError(`invalid paperspace layout type`);
        }
        this.paperspaceLayout = psp;
        this.filterFn = filterFn;
    }
    sourceEntities() {
        const filterFn = this.filterFn;
        if (filterFn) {
            return [...this.paperspaceLayout].filter(filterFn);
        }
        else {
            return [...this.paperspaceLayout];
        }
    }
    registerResources(registry) {
        registry.addEntity(this.paperspaceLayout.dxfLayout);
        const blockKey = this.paperspaceLayout.layoutKey;
        for (const e of this.sourceEntities()) {
            registry.addEntity(e, { blockKey });
        }
    }
    execute(transfer) {
        const sourceDxfLayout = this.paperspaceLayout.dxfLayout;
        const targetDxfLayout = transfer.getReferenceOfCopy(sourceDxfLayout.dxf.handle);
        if (!(targetDxfLayout instanceof DXFLayout)) {
            throw new InternalError("expected DXFLayout copy");
        }
        const targetLayout = transfer.registry.targetDoc.paperspace(targetDxfLayout.dxf.name);
        for (const entity of this.sourceEntities()) {
            const clone = transfer.getEntityCopy(entity);
            if (clone && isGraphicEntity(clone)) {
                targetLayout.addEntity(clone);
            }
            else {
                transfer.debug(`found non-graphic entity ${String(clone)} as layout content`);
            }
        }
        reorganizePaperspaceViewports(targetLayout);
    }
}
/** Loads a block layout as a new block layout into the target document. */
class LoadBlockLayout extends LoadingCommand {
    blockLayout;
    constructor(block) {
        super();
        if (!(block instanceof BlockLayout)) {
            throw new LayoutError(`invalid block layout type`);
        }
        this.blockLayout = block;
    }
    registerResources(registry) {
        const blockRecord = this.blockLayout.blockRecord;
        if (blockRecord instanceof BlockRecord) {
            registry.addEntity(blockRecord);
        }
    }
}
/** Loads table entries into the target document. */
class LoadResources extends LoadingCommand {
    entities;
    constructor(entities) {
        super();
        this.entities = entities;
    }
    registerResources(registry) {
        for (const e of this.entities) {
            registry.addEntity(e, { blockKey: NO_BLOCK });
        }
    }
}
/**
 * Load entities and resources from the source DXF document `sdoc` into the
 * target DXF document.
 */
export class Loader {
    sdoc;
    tdoc;
    conflictPolicy;
    _commands = [];
    constructor(sdoc, tdoc, conflictPolicy = ConflictPolicy.KEEP) {
        if (sdoc === tdoc) {
            throw new Error("source and target document cannot be the same");
        }
        if (tdoc.dxfversion < sdoc.dxfversion) {
            logger.warning("target document has older DXF version than the source document");
        }
        this.sdoc = sdoc;
        this.tdoc = tdoc;
        this.conflictPolicy = conflictPolicy;
    }
    addCommand(command) {
        this._commands.push(command);
    }
    /** Loads the content of the modelspace of the source document. */
    loadModelspace(targetLayout, filterFn) {
        if (targetLayout === undefined) {
            targetLayout = this.tdoc.modelspace();
        }
        else if (!(targetLayout instanceof BaseLayout)) {
            throw new LayoutError(`invalid target layout type`);
        }
        if (targetLayout.doc !== this.tdoc) {
            throw new LayoutError("given target layout does not belong to the target document");
        }
        let entities;
        if (filterFn === undefined) {
            entities = [...this.sdoc.modelspace()];
        }
        else {
            entities = [...this.sdoc.modelspace()].filter(filterFn);
        }
        this.addCommand(new LoadEntities(entities, targetLayout));
    }
    /** Loads a paperspace layout as a new paperspace layout into the target document. */
    loadPaperspaceLayout(psp, filterFn) {
        if (!(psp instanceof Paperspace)) {
            throw new const_.DXFTypeError(`invalid paperspace layout type`);
        }
        if (psp.doc !== this.sdoc) {
            throw new LayoutError("given paperspace layout does not belong to the source document");
        }
        this.addCommand(new LoadPaperspaceLayout(psp, filterFn));
    }
    /** Loads the content of a paperspace layout into an existing layout. */
    loadPaperspaceLayoutInto(psp, targetLayout, filterFn) {
        if (!(psp instanceof Paperspace)) {
            throw new LayoutError(`invalid paperspace layout type`);
        }
        if (!(targetLayout instanceof BaseLayout)) {
            throw new LayoutError(`invalid target layout type`);
        }
        if (psp.doc !== this.sdoc) {
            throw new LayoutError("given paperspace layout does not belong to the source document");
        }
        if (targetLayout.doc !== this.tdoc) {
            throw new LayoutError("given target layout does not belong to the target document");
        }
        let entities;
        if (filterFn === undefined) {
            entities = [...psp];
        }
        else {
            entities = [...psp].filter(filterFn);
        }
        this.addCommand(new LoadEntities(entities, targetLayout));
    }
    /** Loads a block layout (block definition) as a new block layout. */
    loadBlockLayout(blockLayout) {
        if (!(blockLayout instanceof BlockLayout)) {
            throw new LayoutError(`invalid block layout type`);
        }
        if (blockLayout.doc !== this.sdoc) {
            throw new LayoutError("given block layout does not belong to the source document");
        }
        this.addCommand(new LoadBlockLayout(blockLayout));
    }
    /** Loads the content of a block layout into an existing layout. */
    loadBlockLayoutInto(blockLayout, targetLayout) {
        if (!(blockLayout instanceof BlockLayout)) {
            throw new LayoutError(`invalid block layout type`);
        }
        if (!(targetLayout instanceof BaseLayout)) {
            throw new LayoutError(`invalid target layout type`);
        }
        if (blockLayout.doc !== this.sdoc) {
            throw new LayoutError("given block layout does not belong to the source document");
        }
        if (targetLayout.doc !== this.tdoc) {
            throw new LayoutError("given target layout does not belong to the target document");
        }
        this.addCommand(new LoadEntities([...blockLayout], targetLayout));
    }
    loadLayers(names) {
        const entities = getTableEntries(names, this.sdoc.layers);
        this.addCommand(new LoadResources(entities));
    }
    loadLinetypes(names) {
        const entities = getTableEntries(names, this.sdoc.linetypes);
        this.addCommand(new LoadResources(entities));
    }
    loadTextStyles(names) {
        const entities = getTableEntries(names, this.sdoc.styles);
        this.addCommand(new LoadResources(entities));
    }
    loadDimStyles(names) {
        const entities = getTableEntries(names, this.sdoc.dimstyles);
        this.addCommand(new LoadResources(entities));
    }
    loadMlineStyles(names) {
        const entities = getCollectionEntries(names, this.sdoc.mline_styles);
        this.addCommand(new LoadResources(entities));
    }
    loadMleaderStyles(names) {
        const entities = getCollectionEntries(names, this.sdoc.mleader_styles);
        this.addCommand(new LoadResources(entities));
    }
    loadMaterials(names) {
        const entities = getCollectionEntries(names, this.sdoc.materials);
        this.addCommand(new LoadResources(entities));
    }
    /**
     * Execute all loading commands. The `xrefPrefix` string is used as XREF name
     * when the conflict policy `XREF_PREFIX` is applied.
     */
    execute(xrefPrefix = "") {
        const registry = new _Registry(this.sdoc, this.tdoc);
        for (const cmd of this._commands) {
            cmd.registerResources(registry);
        }
        const cpm = new CopyMachine(this.tdoc);
        cpm.copyBlocks(registry.sourceBlocks);
        const transfer = new _Transfer(registry, cpm.copies, cpm.objects, cpm.handleMapping, this.conflictPolicy, cpm.copyErrors);
        if (xrefPrefix) {
            transfer.xrefPrefix = String(xrefPrefix);
        }
        transfer.addObjectCopies(cpm.objects);
        transfer.registerClasses(cpm.classes);
        transfer.registerTableResources();
        transfer.registerObjectResources();
        transfer.redirectHandleMapping();
        transfer.mapObjectResources();
        transfer.mapEntityResources();
        transfer.copySettings();
        for (const cmd of this._commands) {
            cmd.execute(transfer);
        }
        transfer.finalize();
    }
}
function getTableEntries(names, table) {
    const entities = [];
    for (const name of names) {
        try {
            const entry = table.get(name);
            if (entry) {
                entities.push(entry);
            }
        }
        catch (err) {
            if (!(err instanceof const_.DXFTableEntryError))
                throw err;
        }
    }
    return entities;
}
function getCollectionEntries(names, collection) {
    // PORT: MLINE/MLEADER/MATERIAL styles live in object collections, not tables;
    // `_get_table_entries` uses `table.get(name)` which for collections returns
    // `null` for a missing entry (no exception).
    const entities = [];
    for (const name of names) {
        const entry = collection.get(name);
        if (entry) {
            entities.push(entry);
        }
    }
    return entities;
}
// ---------------------------------------------------------------------------
// _Registry — resource collector (first pass)
// ---------------------------------------------------------------------------
class _Registry {
    sourceDoc;
    targetDoc;
    // key: owner handle (layout key); value: Map<source-entity-handle, entity>.
    // entry NO_BLOCK contains table entries and DXF objects.
    sourceBlocks = new Map([[NO_BLOCK, new Map()]]);
    appids = new Set();
    debugMessages = [];
    constructor(sdoc, tdoc) {
        this.sourceDoc = sdoc;
        this.targetDoc = tdoc;
    }
    debug(msg) {
        this.debugMessages.push(msg);
    }
    addEntity(entity, opts = {}) {
        const blockKey = opts.blockKey ?? NO_BLOCK;
        let block = this.sourceBlocks.get(blockKey);
        if (block === undefined) {
            block = new Map();
            this.sourceBlocks.set(blockKey, block);
        }
        const entityHandle = entity.dxf.handle;
        if (block.has(entityHandle)) {
            return;
        }
        block.set(entityHandle, entity);
        entity.registerResources(this);
    }
    addBlock(blockRecord) {
        // add resource entity BLOCK_RECORD to NO_BLOCK
        this.addEntity(blockRecord);
        // block content in block <block_key>
        const blockHandle = blockRecord.dxf.handle;
        this.addEntity(blockRecord.block, { blockKey: blockHandle });
        for (const entity of blockRecord.entitySpace) {
            this.addEntity(entity, { blockKey: blockHandle });
        }
        this.addEntity(blockRecord.endblk, { blockKey: blockHandle });
    }
    /**
     * Add resource by handle (table entry or object), cannot add graphic entities.
     *
     * @throws {EntityError} cannot add graphic entity
     */
    addHandle(handle) {
        if (handle == null || handle === "0") {
            return;
        }
        const entity = this.sourceDoc.entitydb.get(handle);
        if (entity === undefined) {
            this.debug(`source entity #${handle} does not exist`);
            return;
        }
        if (isGraphicEntity(entity)) {
            throw new EntityError(`cannot add graphic entity: ${String(entity)}`);
        }
        this.addEntity(entity);
    }
    addLayer(name) {
        if (name === DEFAULT_LAYER) {
            // Layer name "0" gets never mangled and always exist in the target document.
            return;
        }
        try {
            const layer = this.sourceDoc.layers.get(name);
            this.addEntity(layer);
        }
        catch (err) {
            if (!(err instanceof const_.DXFTableEntryError))
                throw err;
            this.debug(`source layer '${name}' does not exist`);
        }
    }
    addLinetype(name) {
        // These linetype names get never mangled and always exist in the target document.
        if (DEFAULT_LINETYPES.has(name.toUpperCase())) {
            return;
        }
        try {
            const linetype = this.sourceDoc.linetypes.get(name);
            this.addEntity(linetype);
        }
        catch (err) {
            if (!(err instanceof const_.DXFTableEntryError))
                throw err;
            this.debug(`source linetype '${name}' does not exist`);
        }
    }
    addTextStyle(name) {
        try {
            const textStyle = this.sourceDoc.styles.get(name);
            this.addEntity(textStyle);
        }
        catch (err) {
            if (!(err instanceof const_.DXFTableEntryError))
                throw err;
            this.debug(`source text style '${name}' does not exist`);
        }
    }
    addDimStyle(name) {
        try {
            const dimStyle = this.sourceDoc.dimstyles.get(name);
            this.addEntity(dimStyle);
        }
        catch (err) {
            if (!(err instanceof const_.DXFTableEntryError))
                throw err;
            this.debug(`source dimension style '${name}' does not exist`);
        }
    }
    addBlockName(name) {
        try {
            const blockRecord = this.sourceDoc.block_records.get(name);
            this.addEntity(blockRecord);
        }
        catch (err) {
            if (!(err instanceof const_.DXFTableEntryError))
                throw err;
            this.debug(`source block '${name}' does not exist`);
        }
    }
    addAppid(name) {
        this.appids.add(name.toUpperCase());
    }
}
// ---------------------------------------------------------------------------
// _Transfer — resource registration + mapping (second pass)
// ---------------------------------------------------------------------------
class _Transfer {
    registry;
    copiedBlocks;
    copiedObjects;
    copyErrors;
    conflictPolicy;
    xrefPrefix;
    layerMapping = new Map();
    linetypeMapping = new Map();
    textStyleMapping = new Map();
    dimStyleMapping = new Map();
    blockNameMapping = new Map();
    handleMapping;
    _replaceHandles = new Map();
    debugMessages = [];
    constructor(registry, copies, objects, handleMapping, conflictPolicy, copyErrors) {
        this.registry = registry;
        this.copiedBlocks = copies;
        this.copiedObjects = objects;
        this.copyErrors = copyErrors;
        this.conflictPolicy = conflictPolicy;
        this.xrefPrefix = getXrefName(registry.sourceDoc);
        this.handleMapping = handleMapping;
    }
    debug(msg) {
        this.debugMessages.push(msg);
    }
    getHandle(handle, default_ = "0") {
        return this.handleMapping.get(handle) ?? default_;
    }
    getReferenceOfCopy(handle) {
        const handleOfCopy = this.handleMapping.get(handle);
        if (handleOfCopy) {
            return this.registry.targetDoc.entitydb.get(handleOfCopy);
        }
        return undefined;
    }
    getLayer(name) {
        return this.layerMapping.get(name) ?? name;
    }
    getLinetype(name) {
        return this.linetypeMapping.get(name) ?? name;
    }
    getTextStyle(name) {
        return this.textStyleMapping.get(name) ?? name;
    }
    getDimStyle(name) {
        return this.dimStyleMapping.get(name) ?? name;
    }
    getBlockName(name) {
        return this.blockNameMapping.get(name) ?? name;
    }
    /** Returns the copy of graphic entities. */
    getEntityCopy(entity) {
        return this.copiedBlocks
            .get(entity.dxf.owner)
            ?.get(entity.dxf.handle);
    }
    mapResourcesOfCopy(entity) {
        const clone = this.getEntityCopy(entity);
        if (clone != null) {
            entity.mapResources(clone, this);
        }
        else if (this.copyErrors.has(entity.dxf.handle)) {
            // pass
        }
        else {
            throw new InternalError(`copy of ${String(entity)} not found`);
        }
    }
    mapPointers(tags, newOwnerHandle = "") {
        for (let index = 0; index < tags.length; index++) {
            const tag = tags[index];
            if (isTranslatablePointer(tag)) {
                const handle = this.getHandle(tag.value, "0");
                tags[index] = new DXFTag(tag.code, handle);
                if (newOwnerHandle && isHardOwner(tag)) {
                    const copiedObject = this.registry.targetDoc.entitydb.get(handle);
                    if (copiedObject == null) {
                        continue;
                    }
                    copiedObject.dxf.owner = newOwnerHandle;
                }
            }
        }
    }
    /**
     * Map and add `entity` to a top level ACAD dictionary `dictName` in root
     * dictionary.
     */
    mapAcadDictEntry(dictName, entryName, entity) {
        const tdoc = this.registry.targetDoc;
        const acadDict = tdoc.rootdict.getRequiredDict(dictName);
        const existingEntry = acadDict.get(entryName);
        // DICTIONARY entries are only renamed if they exist, this is different to
        // TABLE entries:
        if (existingEntry != null) {
            if (this.conflictPolicy === ConflictPolicy.KEEP) {
                return [entryName, existingEntry];
            }
            else if (this.conflictPolicy === ConflictPolicy.XREF_PREFIX) {
                entryName = getUniqueDictKey(entryName, this.xrefPrefix, acadDict);
            }
            else if (this.conflictPolicy === ConflictPolicy.NUM_PREFIX) {
                entryName = getUniqueDictKey(entryName, "", acadDict);
            }
        }
        const loadedEntry = this.getReferenceOfCopy(entity.dxf.handle);
        if (loadedEntry == null) {
            return ["", entity];
        }
        acadDict.add(entryName, loadedEntry);
        loadedEntry.dxf.owner = acadDict.dxf.handle;
        return [entryName, loadedEntry];
    }
    /**
     * Map handle attribute if the original handle exist and the referenced entity
     * was really copied.
     */
    mapExistingHandle(source, clone, attribName, opts = {}) {
        const handle = source.dxf.get(attribName, "");
        if (!handle) {
            return; // handle does not exist in source entity
        }
        const newHandle = this.getHandle(handle);
        if (newHandle && newHandle !== "0") {
            // copied entity exist
            clone.dxf.set(attribName, newHandle);
        }
        else {
            if (opts.optional) {
                clone.dxf.discard(attribName);
            }
            else {
                clone.dxf.set(attribName, "0");
            }
        }
    }
    /** Register copied table-entries in resource tables of the target document. */
    registerTableResources() {
        this.registerAppids();
        // process copied table-entries, layout key is "0":
        for (const [sourceEntityHandle, entity] of this.copiedBlocks.get(NO_BLOCK) ?? []) {
            if (entity.dxf.owner != null) {
                continue; // already processed!
            }
            if (entity instanceof Layer) {
                this.addLayerEntry(entity);
            }
            else if (entity instanceof Linetype) {
                this.addLinetypeEntry(entity);
            }
            else if (entity instanceof Textstyle) {
                if (entity.isShapeFile) {
                    this.addShapeFileEntry(entity);
                }
                else {
                    this.addTextStyleEntry(entity);
                }
            }
            else if (entity instanceof DimStyle) {
                this.addDimStyleEntry(entity);
            }
            else if (entity instanceof BlockRecord) {
                this.addBlockRecordEntry(entity, sourceEntityHandle);
            }
            else if (entity instanceof UCSTableEntry) {
                this.addUcsEntry(entity);
            }
        }
    }
    /** Register copied objects in object collections of the target document. */
    registerObjectResources() {
        const tdoc = this.registry.targetDoc;
        for (const [, entity] of this.copiedObjects) {
            if (entity instanceof Material) {
                this.addCollectionEntry(tdoc.materials, entity, new Set(["GLOBAL", "BYLAYER", "BYBLOCK"]));
            }
            else if (entity instanceof MLineStyle) {
                this.addCollectionEntry(tdoc.mline_styles, entity, new Set([STANDARD]));
            }
            else if (entity instanceof MLeaderStyle) {
                this.addCollectionEntry(tdoc.mleader_styles, entity, new Set([STANDARD]));
            }
            else if (entity instanceof VisualStyle) {
                this.addVisualstyleEntry(entity);
            }
            else if (entity instanceof DXFLayout) {
                this.createEmptyPaperspaceLayout(entity);
            }
            // TODO: GROUP → ACAD_GROUP, SCALE → ACAD_SCALELIST, TABLESTYLE → ACAD_TABLESTYLE
        }
    }
    replaceHandleMapping(oldTarget, newTarget) {
        this._replaceHandles.set(oldTarget, newTarget);
    }
    /**
     * Redirect handle mapping from copied entity to a handle of an existing entity
     * in the target document.
     */
    redirectHandleMapping() {
        const tempMapping = new Map();
        const replaceHandles = this._replaceHandles;
        // redirect source entity -> new target entity
        for (const [sourceHandle, targetHandle] of this.handleMapping) {
            if (replaceHandles.has(targetHandle)) {
                tempMapping.set(sourceHandle, replaceHandles.get(targetHandle));
            }
        }
        for (const [sourceHandle, newTargetHandle] of tempMapping) {
            this.handleMapping.set(sourceHandle, newTargetHandle);
        }
    }
    registerAppids() {
        const tdoc = this.registry.targetDoc;
        for (const appid of this.registry.appids) {
            try {
                tdoc.appids.new(appid);
            }
            catch (err) {
                if (!(err instanceof const_.DXFTableEntryError))
                    throw err;
            }
        }
    }
    registerClasses(classes) {
        this.registry.targetDoc.classes.register(classes);
    }
    mapEntityResources() {
        const sourceDb = this.registry.sourceDoc.entitydb;
        for (const [, block] of this.copiedBlocks) {
            for (const [sourceEntityHandle, clone] of block) {
                const sourceEntity = sourceDb.get(sourceEntityHandle);
                if (sourceEntity === undefined) {
                    throw new InternalError("database error, source entity not found");
                }
                if (clone != null && clone.isAlive) {
                    sourceEntity.mapResources(clone, this);
                }
            }
        }
    }
    mapObjectResources() {
        const sourceDb = this.registry.sourceDoc.entitydb;
        for (const [sourceObjectHandle, clone] of this.copiedObjects) {
            const sourceEntity = sourceDb.get(sourceObjectHandle);
            if (sourceEntity === undefined) {
                throw new InternalError("database error, source object not found");
            }
            if (clone != null && clone.isAlive) {
                sourceEntity.mapResources(clone, this);
            }
        }
    }
    addLayerEntry(layer) {
        const tdoc = this.registry.targetDoc;
        const layerName = layer.dxf.name.toUpperCase();
        // special layers - only copy if not exist
        if (layerName === "0" ||
            layerName === "DEFPOINTS" ||
            validator.isAdskSpecialLayer(layerName)) {
            let special = null;
            try {
                special = tdoc.layers.get(layerName);
            }
            catch (err) {
                if (!(err instanceof const_.DXFTableEntryError))
                    throw err;
                special = null;
            }
            if (special) {
                // map copied layer handle to existing special layer
                this.replaceHandleMapping(layer.dxf.handle, special.dxf.handle);
                layer.destroy();
                return;
            }
        }
        const oldName = layer.dxf.name;
        this.addTableEntry(tdoc.layers, layer);
        if (layer.isAlive) {
            this.layerMapping.set(oldName, layer.dxf.name);
        }
    }
    addLinetypeEntry(linetype) {
        const tdoc = this.registry.targetDoc;
        if (DEFAULT_LINETYPES.has(linetype.dxf.name.toUpperCase())) {
            const standard = tdoc.linetypes.get(linetype.dxf.name);
            this.replaceHandleMapping(linetype.dxf.handle, standard.dxf.handle);
            linetype.destroy();
            return;
        }
        const oldName = linetype.dxf.name;
        this.addTableEntry(tdoc.linetypes, linetype);
        if (linetype.isAlive) {
            this.linetypeMapping.set(oldName, linetype.dxf.name);
        }
    }
    addTextStyleEntry(textStyle) {
        const tdoc = this.registry.targetDoc;
        const oldName = textStyle.dxf.name;
        this.addTableEntry(tdoc.styles, textStyle);
        if (textStyle.isAlive) {
            this.textStyleMapping.set(oldName, textStyle.dxf.name);
        }
    }
    addShapeFileEntry(textStyle) {
        // A shape file (SHX file) entry is a special text style entry whose name is "".
        const shapeFileName = textStyle.dxf.font;
        if (!shapeFileName) {
            return;
        }
        const tdoc = this.registry.targetDoc;
        let shapeFile = tdoc.styles.findShx(shapeFileName);
        if (shapeFile === undefined) {
            shapeFile = tdoc.styles.addShx(shapeFileName);
        }
        this.replaceHandleMapping(textStyle.dxf.handle, shapeFile.dxf.handle);
    }
    addDimStyleEntry(dimStyle) {
        const tdoc = this.registry.targetDoc;
        const oldName = dimStyle.dxf.name;
        this.addTableEntry(tdoc.dimstyles, dimStyle);
        if (dimStyle.isAlive) {
            this.dimStyleMapping.set(oldName, dimStyle.dxf.name);
        }
    }
    addBlockRecordEntry(blockRecord, handle) {
        const tdoc = this.registry.targetDoc;
        const blockName = blockRecord.dxf.name.toUpperCase();
        const oldName = blockRecord.dxf.name;
        // is anonymous block name?
        if (blockName.length > 1 && blockName[0] === "*") {
            // anonymous block names are always translated to another non-existing
            // anonymous block name in the target document of the same type:
            // e.g. "*D01" -> "*D0815"
            blockRecord.dxf.name = tdoc.blocks.anonymousBlockName(blockName[1]);
            tdoc.block_records.addEntry(blockRecord);
        }
        else {
            // Standard arrow blocks are handled the same way as every other block.
            this.addTableEntry(tdoc.block_records, blockRecord);
        }
        if (blockRecord.isAlive) {
            this.blockNameMapping.set(oldName, blockRecord.dxf.name);
            this.restoreBlockContent(blockRecord, handle);
            tdoc.blocks.add(blockRecord); // create BlockLayout
        }
    }
    restoreBlockContent(blockRecord, handle) {
        const content = this.copiedBlocks.get(handle) ?? new Map();
        let block = null;
        let endblk = null;
        for (const entity of content.values()) {
            if (entity instanceof Block || entity instanceof EndBlk) {
                if (entity instanceof Block) {
                    block = entity;
                }
                else {
                    endblk = entity;
                }
            }
            else if (isGraphicEntity(entity)) {
                blockRecord.addEntity(entity);
            }
            else {
                const name = blockRecord.dxf.name;
                const msg = `skipping non-graphic DXF entity in BLOCK_RECORD('${name}', #${handle}): ${String(entity)}`;
                logger.warning(msg);
                this.debug(msg);
            }
        }
        if (block instanceof Block && endblk instanceof EndBlk) {
            blockRecord.setBlock(block, endblk);
        }
        else {
            throw new InternalError("invalid BLOCK_RECORD copy");
        }
    }
    addUcsEntry(ucs) {
        // name mapping is not supported for UCS table entries
        const tdoc = this.registry.targetDoc;
        this.addTableEntry(tdoc.ucs, ucs);
    }
    addTableEntry(table, entity) {
        const name = entity.dxf.name;
        if (this.conflictPolicy === ConflictPolicy.KEEP) {
            if (table.hasEntry(name)) {
                const existingEntry = table.get(name);
                this.replaceHandleMapping(entity.dxf.handle, existingEntry.dxf.handle);
                entity.destroy();
                return;
            }
        }
        else if (this.conflictPolicy === ConflictPolicy.XREF_PREFIX) {
            // always rename
            entity.dxf.name = getUniqueTableName(name, this.xrefPrefix, table);
        }
        else if (this.conflictPolicy === ConflictPolicy.NUM_PREFIX) {
            if (table.hasEntry(name)) {
                entity.dxf.name = getUniqueTableName(name, "", table);
            }
        }
        table.addEntry(entity);
    }
    addCollectionEntry(collection, entry, systemEntries) {
        const name = entry.dxf.name;
        if (systemEntries.has(name.toUpperCase())) {
            const special = collection.objectDict.get(name);
            if (special) {
                this.replaceHandleMapping(entry.dxf.handle, special.dxf.handle);
                entry.destroy();
                return;
            }
        }
        if (this.conflictPolicy === ConflictPolicy.KEEP) {
            const existingEntry = collection.get(name);
            if (existingEntry) {
                this.replaceHandleMapping(entry.dxf.handle, existingEntry.dxf.handle);
                entry.destroy();
                return;
            }
        }
        else if (this.conflictPolicy === ConflictPolicy.XREF_PREFIX) {
            // always rename
            entry.dxf.name = getUniqueTableName(name, this.xrefPrefix, collection);
        }
        else if (this.conflictPolicy === ConflictPolicy.NUM_PREFIX) {
            if (collection.hasEntry(name)) {
                entry.dxf.name = getUniqueTableName(name, "", collection);
            }
        }
        collection.objectDict.add(entry.dxf.name, entry);
        // a resource collection is hard owner
        entry.dxf.owner = collection.handle;
    }
    addVisualstyleEntry(visualstyle) {
        const visualstyleDict = this.registry.targetDoc.rootdict.getRequiredDict("ACAD_VISUALSTYLE");
        const name = visualstyle.dxf.description;
        const existingEntry = visualstyleDict.get(name);
        if (existingEntry) {
            // keep existing
            this.replaceHandleMapping(visualstyle.dxf.handle, existingEntry.dxf.handle);
            visualstyle.destroy();
        }
        else {
            // add new entry; rename policy is not supported
            visualstyleDict.takeOwnership(name, visualstyle);
        }
    }
    createEmptyPaperspaceLayout(layout) {
        const tdoc = this.registry.targetDoc;
        // The layout content will not be copied automatically!
        // create new empty block layout:
        const blockName = tdoc.layouts.uniquePaperspaceName();
        const blockLayout = tdoc.blocks.new(blockName);
        // link block layout and layout entity:
        layout.dxf.block_record_handle = blockLayout.blockRecordHandle;
        blockLayout.blockRecord.dxf.layout = layout.dxf.handle;
        const paperspace = new Paperspace(layout, tdoc);
        tdoc.layouts.appendLayout(paperspace);
    }
    /** Add copied DXF objects to the OBJECTS section of the target document. */
    addObjectCopies(copies) {
        const objects = this.registry.targetDoc.objects;
        for (const [, obj] of copies) {
            if (obj && obj.isAlive) {
                objects.addObject(obj);
            }
        }
    }
    copySettings() {
        this.copyRasterVars();
        this.copyWipeoutVars();
    }
    copyRasterVars() {
        const sdoc = this.registry.sourceDoc;
        const tdoc = this.registry.targetDoc;
        if (!sdoc.rootdict.has("ACAD_IMAGE_VARS") || // not required
            tdoc.rootdict.has("ACAD_IMAGE_VARS") // do not replace existing values
        ) {
            return;
        }
        const [frame, quality, units] = sdoc.objects.getRasterVariables();
        tdoc.objects.setRasterVariables(frame, quality, units);
    }
    copyWipeoutVars() {
        const sdoc = this.registry.sourceDoc;
        const tdoc = this.registry.targetDoc;
        if (!sdoc.rootdict.has("ACAD_WIPEOUT_VARS") || // not required
            tdoc.rootdict.has("ACAD_WIPEOUT_VARS") // do not replace existing values
        ) {
            return;
        }
        tdoc.objects.setWipeoutVariables(sdoc.objects.getWipeoutFrameSetting());
    }
    finalize() {
        // remove replaced entities:
        this.registry.targetDoc.entitydb.purge();
        for (const msg of this.debugMessages) {
            logger.info(msg);
        }
    }
}
function getXrefName(doc) {
    if (doc.filename) {
        // PORT: pathlib.Path(filename).stem — basename without the last suffix.
        const base = doc.filename.split(/[/\\]/).pop() ?? "";
        const dot = base.lastIndexOf(".");
        return dot > 0 ? base.slice(0, dot) : base;
    }
    return "";
}
export function isAnonymousBlockName(name) {
    return name.length > 1 && name.startsWith("*");
}
function getUniqueTableName(name, xref, table) {
    let index = 0;
    while (true) {
        const newName = `${xref}$${index}$${name}`;
        if (!table.hasEntry(newName)) {
            return newName;
        }
        index += 1;
    }
}
function getUniqueDictKey(key, xref, dictionary) {
    let index = 0;
    while (true) {
        const newKey = `${xref}$${index}$${key}`;
        if (!dictionary.has(newKey)) {
            return newKey;
        }
        index += 1;
    }
}
// ---------------------------------------------------------------------------
// CopyMachine — copies registered source entities into the target document
// ---------------------------------------------------------------------------
class CopyMachine {
    targetDoc;
    copies = new Map();
    classes = [];
    objects = new Map();
    copyErrors = new Set();
    copyStrategy;
    // mapping from the source entity handle to the handle of the copied entity
    handleMapping = new Map();
    constructor(tdoc) {
        this.targetDoc = tdoc;
        this.copyStrategy = new CopyStrategy(makeCopySettings({ setSourceOfCopy: false }));
    }
    copyBlocks(blocks) {
        for (const [handle, block] of blocks) {
            this.copies.set(handle, this.copyBlock(block));
        }
    }
    copyBlock(block) {
        const copies = new Map();
        const tdoc = this.targetDoc;
        const handleMapping = this.handleMapping;
        for (const [handle, entity] of block) {
            if (entity instanceof DXFClass) {
                this.copyDxfClass(entity);
                continue;
            }
            const clone = this.copyEntity(entity);
            if (clone == null) {
                continue;
            }
            factory.bind(clone, tdoc);
            handleMapping.set(handle, clone.dxf.handle);
            // Get handle mapping for in-object copies: DICTIONARY
            const maybeMapper = entity;
            if (typeof maybeMapper.getHandleMapping === "function") {
                for (const [k, v] of maybeMapper.getHandleMapping(clone)) {
                    this.handleMapping.set(k, v);
                }
            }
            if (is_dxf_object(clone)) {
                this.objects.set(handle, clone);
            }
            else {
                copies.set(handle, clone);
            }
        }
        return copies;
    }
    copyEntity(entity) {
        try {
            return entity.copy(this.copyStrategy);
        }
        catch (err) {
            if (!(err instanceof const_.DXFError))
                throw err;
            this.copyErrors.add(entity.dxf.handle);
        }
        return null;
    }
    copyDxfClass(cls) {
        this.classes.push(cls.copy(this.copyStrategy));
    }
}
