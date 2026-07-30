// Copyright (c) 2019-2026 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dxfentity.py — `DXFEntity`, the super class of all DXF
// entities, plus `DXFTagStorage` (the fallback class for unknown entity types)
// and the `base_class` DefSubclass. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Class statics vs instance access — Python reads class attributes
//   (DXFTYPE / DXFATTRIBS / DEFAULT_ATTRIBS / MIN_DXF_VERSION_FOR_EXPORT)
//   through instances transparently. TypeScript does not, so these are `static`
//   members (the source of truth read by the factory and the namespace) *and*
//   the base class exposes instance getters `DXFTYPE` / `DXFATTRIBS` that
//   delegate to `this.constructor`. Entity subclasses (line, circle, ...) only
//   need to declare the four statics — the getters are inherited. This is the
//   registration/static shape all entity-wave classes copy.
// * `is_alive` — Python uses `del self.dxf` as the destroyed marker. Here `dxf`
//   is backed by a private `_dxf` slot; `destroy()` clears it and `isAlive`
//   checks it (see NOTES_PHASE3.md).
// * uuid — Python `uuid.uuid4()` → `crypto.randomUUID()`, created lazily.
// * Dynamic attributes (`_source_of_copy` / `_uuid` / `_source_block_reference`)
//   → optional private fields; `undefined` means "attribute does not exist".
// * `__repr__` embeds the CPython class path (`<class 'ezdxf...'>`) and is not
//   reproducible; only `__str__` (`toString`) is ported.
// ============================================================================
import { options } from "../options.js";
import { DXF12, DXF2000, STRUCTURE_MARKER, OWNER_CODE, ACAD_REACTORS, ACAD_XDICTIONARY, DXFValueError, DXFKeyError, } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
import { ExtendedTags } from "../lldxf/extendedtags.js";
import { DXFAttr, DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { setFlagState } from "../tools/utils.js";
import * as factory from "./factory.js";
import { AppData, Reactors } from "./appdata.js";
import { DXFNamespace, SubclassProcessor, GRAPHIC_ATTRIBUTES_TO_RECOVER, } from "./dxfns.js";
import { XData } from "./xdata.js";
import { ExtensionDict } from "./xdict.js";
import { default_copy, CopyNotSupported } from "./copy.js";
import { ProxyGraphic } from "../proxygraphic.js";
// PORT: Python `logging.getLogger("ezdxf")` — no ported test observes log output
// (default level WARNING); modelled as no-ops, matching the other ported modules.
const logger = {
    debug(_msg) { },
};
// The base class DXF attribute definition: handle (group code 5) and owner
// (soft-pointer, group code 330). See upstream for the R12 caveats.
export const base_class = new DefSubclass(null, {
    handle: new DXFAttr(5),
    owner: new DXFAttr(330),
});
/**
 * Common super class for all DXF entities.
 */
export class DXFEntity {
    static DXFTYPE = "DXFENTITY";
    static DXFATTRIBS = new DXFAttributes(base_class);
    // Default DXF attributes are really *set* at instantiation, unlike DXF
    // attribute default values (returned on access without a stored value).
    static DEFAULT_ATTRIBS = {};
    static MIN_DXF_VERSION_FOR_EXPORT = DXF12;
    // PORT: instance-level view of the class statics (see PORT NOTES).
    get DXFTYPE() {
        return this.constructor.DXFTYPE;
    }
    get DXFATTRIBS() {
        return this.constructor.DXFATTRIBS;
    }
    // Public attributes for package users:
    doc = null;
    // `dxf` is backed by `_dxf`; clearing `_dxf` in destroy() marks the entity
    // as no longer alive (Python `del self.dxf`).
    _dxf = undefined;
    // Non-public attributes — extended data is created only if needed:
    appdata = undefined;
    reactors = undefined;
    extensionDict = undefined;
    xdata = undefined;
    proxyGraphic = undefined;
    // Dynamic attributes, created only on request (undefined == does not exist):
    _sourceOfCopy;
    _uuid;
    _sourceBlockReference;
    /** Default constructor. (internal API) */
    constructor() {
        this._dxf = new DXFNamespace(undefined, this);
    }
    get dxf() {
        return this._dxf;
    }
    set dxf(namespace) {
        this._dxf = namespace;
    }
    /**
     * Returns a UUID, which allows distinguishing even virtual entities without a
     * handle. Dynamic attribute: created lazily at the first request.
     */
    get uuid() {
        if (this._uuid === undefined) {
            this._uuid = crypto.randomUUID();
        }
        return this._uuid;
    }
    /**
     * Constructor for building new entities from scratch by ezdxf.
     *
     * PORT: upstream `new(handle, owner, dxfattribs, doc)` → a single options
     * object (`Line.new({ dxfattribs })`); `this` is the concrete subclass so
     * `new this()` builds the right type. (internal API)
     */
    static new(options = {}) {
        const { handle = null, owner = null, dxfattribs = null, doc = null } = options;
        const entity = new this();
        entity.doc = doc;
        entity.dxf.handle = handle;
        entity.dxf.owner = owner;
        const attribs = { ...this.DEFAULT_ATTRIBS };
        Object.assign(attribs, dxfattribs ?? {});
        entity.updateDxfAttribs(attribs);
        // Only this method triggers the postNewHook()
        entity.postNewHook();
        return entity;
    }
    /** Post-processing and integrity validation after entity creation. */
    postNewHook() { }
    /** Post-processing after binding entity to a DXF Document. */
    postBindHook() { }
    /** Constructor to generate entities loaded from an external source. */
    static load(tags, doc = null) {
        // This method does not trigger the postNewHook()
        const entity = new this();
        entity.doc = doc;
        const dxfversion = doc ? doc.dxfversion : undefined;
        entity.loadTags(tags, dxfversion);
        return entity;
    }
    /** Generic tag loading interface, 1st loading stage. (internal API) */
    loadTags(tags, dxfversion) {
        if (tags) {
            if (tags.appdata.length) {
                this.setupAppData(tags.appdata);
            }
            if (tags.xdata.length) {
                try {
                    // the common case - fast path
                    this.xdata = new XData(tags.xdata);
                }
                catch (e) {
                    if (e instanceof DXFValueError) {
                        // contains invalid group codes
                        this.xdata = XData.safeInit(tags.xdata);
                        logger.debug(`removed invalid XDATA from ${tags.entityName()}`);
                    }
                    else {
                        throw e;
                    }
                }
            }
            const processor = new SubclassProcessor(tags, dxfversion);
            this.dxf = this.loadDxfAttribs(processor);
        }
    }
    /** Load DXF attributes into the DXF namespace. */
    loadDxfAttribs(processor) {
        return new DXFNamespace(processor, this);
    }
    /**
     * The 2nd loading stage; converts resource handles into DXFEntity objects.
     */
    postLoadHook(doc) {
        if (this.extensionDict !== undefined) {
            this.extensionDict.loadResources(doc);
        }
        return null;
    }
    /** Load constructor from text for testing. (internal API) */
    static fromText(text, doc = null) {
        return this.load(ExtendedTags.fromText(text), doc);
    }
    /** Copy constructor for type casting e.g. Polyface and Polymesh. */
    static shallowCopy(other) {
        const entity = new this();
        entity.doc = other.doc;
        entity.dxf = other.dxf;
        entity.extensionDict = other.extensionDict;
        entity.reactors = other.reactors;
        entity.appdata = other.appdata;
        entity.xdata = other.xdata;
        entity.proxyGraphic = other.proxyGraphic;
        entity.dxf.rewire(entity);
        // Do not set copy state, this is not a real copy!
        return entity;
    }
    /**
     * Internal entity copy for usage in the same document or as virtual entity.
     * Returns a copy of `self` but without handle, owner and reactors.
     * (internal API)
     */
    copy(copyStrategy = default_copy) {
        return copyStrategy.copy(this);
    }
    /** Copy entity data (vertices, attribs) to the copy; 2nd copy stage. */
    copyData(_entity, _copyStrategy = default_copy) { }
    /** Set immediate source entity of a copy. (Internal API) */
    setSourceOfCopy(source) {
        if (source instanceof DXFEntity && !source.isAlive) {
            source = null;
        }
        // dynamic attribute: exists only in copies
        this._sourceOfCopy = source ?? null;
    }
    /** Delete source of copy reference. (Internal API) */
    delSourceOfCopy() {
        if (this._sourceOfCopy !== undefined) {
            this._sourceOfCopy = undefined;
        }
    }
    /** Is `true` if the entity is a copy. */
    get isCopy() {
        return this.sourceOfCopy !== null;
    }
    /** The immediate source entity if this entity is a copy else `null`. */
    get sourceOfCopy() {
        const source = this._sourceOfCopy;
        if (source instanceof DXFEntity && !source.isAlive) {
            return null;
        }
        return source ?? null;
    }
    /** The origin source entity (first non-virtual source) if a copy else `null`. */
    get originOfCopy() {
        let source = this.sourceOfCopy;
        while (source instanceof DXFEntity && source.isAlive && source.isVirtual) {
            source = source.sourceOfCopy;
        }
        return source;
    }
    /** Set DXF attributes from an object like `{ layer: "test", color: 4 }`. */
    updateDxfAttribs(dxfattribs) {
        for (const [key, value] of Object.entries(dxfattribs)) {
            this.dxf.set(key, value);
        }
    }
    /** Setup data structures from APP data. (internal API) */
    setupAppData(appdata) {
        for (const data of appdata) {
            const appid = data[0].value;
            if (appid === ACAD_REACTORS) {
                this.reactors = Reactors.fromTags(data);
            }
            else if (appid === ACAD_XDICTIONARY) {
                this.extensionDict = ExtensionDict.from_tags(data);
            }
            else {
                this.setAppData(appid, data);
            }
        }
    }
    /** Update entity handle. (internal API) */
    updateHandle(handle) {
        this.dxf.handle = handle;
        if (this.extensionDict) {
            this.extensionDict.updateOwner(handle);
        }
    }
    /** Is `false` if entity has been deleted. */
    get isAlive() {
        return this._dxf !== undefined;
    }
    /** Is `true` if entity is a virtual entity. */
    get isVirtual() {
        return this.doc === null || this.dxf.handle === null;
    }
    /** Is `true` if entity is bound to a DXF document. */
    get isBound() {
        if (this.isAlive && !this.isVirtual) {
            return factory.isBound(this, this.doc);
        }
        return false;
    }
    /** Is `true` if this virtual entity was created by a block reference. */
    get hasSourceBlockReference() {
        return this._sourceBlockReference !== undefined;
    }
    /** The source block reference (INSERT) which created this virtual entity. */
    get sourceBlockReference() {
        const blockref = this._sourceBlockReference;
        if (blockref != null && blockref.isAlive) {
            return blockref;
        }
        return null;
    }
    /** Set the immediate source block reference. (Internal API) */
    setSourceBlockReference(blockref) {
        if (!this.isVirtual) {
            throw new Error("instance has to be a virtual entity");
        }
        if (this.hasSourceBlockReference) {
            return;
        }
        this._sourceBlockReference = blockref;
    }
    /** Delete source block reference. (Internal API) */
    delSourceBlockReference() {
        if (this._sourceBlockReference !== undefined) {
            this._sourceBlockReference = undefined;
        }
    }
    /** Get DXF attribute `key`, returns `default` if key doesn't exist. */
    getDxfAttrib(key, def = null) {
        return this.dxf.get(key, def);
    }
    /** Set new `value` for DXF attribute `key`. */
    setDxfAttrib(key, value) {
        this.dxf.set(key, value);
    }
    /** Delete DXF attribute `key`, no error if supported but not present. */
    delDxfAttrib(key) {
        this.dxf.discard(key);
    }
    /** Returns `true` if DXF attribute `key` really exists. */
    hasDxfAttrib(key) {
        return this.dxf.hasattr(key);
    }
    /** PORT: alias `dxf_attrib_exists`. */
    dxfAttribExists(key) {
        return this.hasDxfAttrib(key);
    }
    /** Returns `true` if DXF attrib `key` is supported by this entity. */
    isSupportedDxfAttrib(key) {
        if (this.DXFATTRIBS.has(key)) {
            if (this.doc) {
                return this.doc.dxfversion >= this.DXFATTRIBS.get(key).dxfversion;
            }
            return true;
        }
        return false;
    }
    /** Get DXF type as string, like `LINE` for the line entity. */
    dxftype() {
        return this.DXFTYPE;
    }
    /** Returns a simple string representation. */
    toString() {
        return `${this.dxftype()}(#${this.dxf.handle})`;
    }
    /**
     * Returns an object with all existing DXF attributes and their values,
     * excluding all DXF attributes listed in `drop`.
     */
    dxfattribs(drop) {
        const allAttribs = this.dxf.allExistingDxfAttribs();
        if (drop && drop.size) {
            const result = {};
            for (const [k, v] of Object.entries(allAttribs)) {
                if (!drop.has(k)) {
                    result[k] = v;
                }
            }
            return result;
        }
        return allAttribs;
    }
    /** Set binary coded `flag` of DXF attribute `name`. */
    setFlagState(flag, state = true, name = "flags") {
        const flags = this.dxf.get(name, 0);
        this.dxf.set(name, setFlagState(flags, flag, state));
    }
    /** Returns `true` if any `flag` of DXF attribute is 1 (on), else `false`. */
    getFlagState(flag, name = "flags") {
        return Boolean(this.dxf.get(name, 0) & flag);
    }
    /** Remove all dependencies from the current document. (internal API) */
    removeDependencies(_other) {
        if (this.isAlive) {
            this.dxf.owner = null;
            this.dxf.handle = null;
            this.reactors = undefined;
            this.extensionDict = undefined;
            this.appdata = undefined;
            this.xdata = undefined;
            this.delSourceOfCopy();
            this.delSourceBlockReference();
        }
    }
    /** Delete all data and references. (internal API) */
    destroy() {
        if (!this.isAlive) {
            return;
        }
        if (this.extensionDict !== undefined) {
            this.extensionDict.destroy();
            this.extensionDict = undefined;
        }
        this.appdata = undefined;
        this.reactors = undefined;
        this.xdata = undefined;
        this.doc = null;
        this._dxf = undefined; // check mark for isAlive
        // Remove dynamic attributes referencing other entities:
        this.delSourceOfCopy();
        this.delSourceBlockReference();
    }
    /** Delete entity but not the referenced content! DANGER — do not use. */
    silentKill() {
        if (!this.isAlive) {
            return;
        }
        this.extensionDict = undefined;
        this.appdata = undefined;
        this.reactors = undefined;
        this.xdata = undefined;
        this.doc = null;
        this._dxf = undefined; // check mark for isAlive
    }
    /** Internal messaging system. (internal API) */
    notify(_messageType, _data) { }
    /** Pre-requirement check and pre-processing for export. (internal API) */
    preprocessExport(_tagwriter) {
        return true;
    }
    /** Export DXF entity by `tagwriter`. (internal API) */
    exportDxf(tagwriter) {
        if (tagwriter.dxfversion < this.constructor.MIN_DXF_VERSION_FOR_EXPORT) {
            return;
        }
        if (!this.preprocessExport(tagwriter)) {
            return;
        }
        // write handle, AppData, Reactors, ExtensionDict, owner
        this.exportBaseClass(tagwriter);
        // this is the entity specific part
        this.exportEntity(tagwriter);
        // write xdata at the end of the entity
        this.exportXData(tagwriter);
    }
    /** Export base class DXF attributes and structures. (internal API) */
    exportBaseClass(tagwriter) {
        const dxftype = this.DXFTYPE;
        const handleCode = dxftype === "DIMSTYLE" ? 105 : 5;
        // 1. tag: (0, DXFTYPE)
        tagwriter.writeTag2(STRUCTURE_MARKER, dxftype);
        if (tagwriter.dxfversion >= DXF2000) {
            tagwriter.writeTag2(handleCode, this.dxf.handle);
            if (this.appdata) {
                this.appdata.exportDxf(tagwriter);
            }
            if (this.hasExtensionDict) {
                this.extensionDict.exportDxf(tagwriter);
            }
            if (this.reactors) {
                this.reactors.exportDxf(tagwriter);
            }
            tagwriter.writeTag2(OWNER_CODE, this.dxf.get("owner", "0"));
        }
        else {
            // DXF R12
            if (tagwriter.writeHandles) {
                tagwriter.writeTag2(handleCode, this.dxf.handle);
                // do not write owner handle - not supported by DXF R12
            }
        }
    }
    /** Export DXF entity specific data by `tagwriter`. (internal API) */
    exportEntity(_tagwriter) {
        // base class export is done by the parent class; xdata/embedded objects too.
    }
    /** Export DXF XDATA by `tagwriter`. (internal API) */
    exportXData(tagwriter) {
        if (this.xdata) {
            this.xdata.exportDxf(tagwriter);
        }
    }
    /** Validity check. (internal API) */
    audit(_auditor) {
        // Important: do not check owner handle! -> DXFGraphic(), DXFObject()
    }
    /** Returns `true` if entity has an attached ExtensionDict instance. */
    get hasExtensionDict() {
        const xdict = this.extensionDict;
        // Don't use None check: an empty extension dict is falsy but present.
        if (xdict !== undefined && xdict.isAlive) {
            return xdict.dictionary.isAlive;
        }
        return false;
    }
    /** Returns the existing ExtensionDict instance. */
    getExtensionDict() {
        if (this.hasExtensionDict) {
            return this.extensionDict;
        }
        throw new Error("Entity has no extension dictionary.");
    }
    /** Create a new ExtensionDict instance. */
    newExtensionDict() {
        if (this.doc == null) {
            throw new Error("assert self.doc is not None");
        }
        const xdict = ExtensionDict.new(this.dxf.handle, this.doc);
        this.extensionDict = xdict;
        return xdict;
    }
    /** Delete ExtensionDict instance. */
    discardExtensionDict() {
        if (this.extensionDict instanceof ExtensionDict) {
            this.extensionDict.destroy();
        }
        this.extensionDict = undefined;
    }
    /** Delete ExtensionDict instance when empty. */
    discardEmptyExtensionDict() {
        if (this.extensionDict instanceof ExtensionDict && this.extensionDict.length === 0) {
            this.discardExtensionDict();
        }
    }
    /** Returns `true` if application defined data for `appid` exist. */
    hasAppData(appid) {
        return this.appdata ? this.appdata.has(appid) : false;
    }
    /** Returns application defined data for `appid`. */
    getAppData(appid) {
        if (this.appdata) {
            const data = this.appdata.get(appid);
            return new Tags(data.slice(1, data.length - 1));
        }
        throw new DXFValueError(appid);
    }
    /** Set application defined data for `appid` as iterable of tags. */
    setAppData(appid, tags) {
        if (this.appdata === undefined) {
            this.appdata = new AppData();
        }
        this.appdata.add(appid, toCodeValuePairs(tags));
    }
    /** Discard application defined data for `appid`, no error if absent. */
    discardAppData(appid) {
        if (this.appdata) {
            this.appdata.discard(appid);
        }
    }
    /** Returns `true` if extended data for `appid` exist. */
    hasXdata(appid) {
        return this.xdata ? this.xdata.has(appid) : false;
    }
    /** Returns extended data for `appid`. */
    getXdata(appid) {
        if (this.xdata) {
            const data = this.xdata.get(appid);
            return new Tags(data.slice(1));
        }
        throw new DXFValueError(appid);
    }
    /** Set extended data for `appid` as iterable of tags. */
    setXdata(appid, tags) {
        if (this.xdata === undefined) {
            this.xdata = new XData();
        }
        this.xdata.add(appid, tags);
    }
    /** Discard extended data for `appid`, no error if absent. */
    discardXdata(appid) {
        if (this.xdata) {
            this.xdata.discard(appid);
        }
    }
    /** Returns `true` if a tag list `name` for extended data `appid` exist. */
    hasXdataList(appid, name) {
        if (this.hasXdata(appid)) {
            return this.xdata.hasXlist(appid, name);
        }
        return false;
    }
    /** Returns tag list `name` for extended data `appid`. */
    getXdataList(appid, name) {
        if (this.xdata) {
            return new Tags(this.xdata.getXlist(appid, name));
        }
        throw new DXFValueError(appid);
    }
    /** Set tag list `name` for extended data `appid` as iterable of tags. */
    setXdataList(appid, name, tags) {
        if (this.xdata === undefined) {
            this.xdata = new XData();
        }
        this.xdata.setXlist(appid, name, tags);
    }
    /** Discard tag list `name` for extended data `appid`, no error if absent. */
    discardXdataList(appid, name) {
        if (this.xdata) {
            this.xdata.discardXlist(appid, name);
        }
    }
    /** Replaces tag list `name` for existing extended data `appid` by `tags`. */
    replaceXdataList(appid, name, tags) {
        if (this.xdata == null) {
            throw new Error("assert self.xdata is not None");
        }
        this.xdata.replaceXlist(appid, name, tags);
    }
    /** Returns `true` if entity has reactors. */
    hasReactors() {
        return Boolean(this.reactors && this.reactors.length);
    }
    /** Returns associated reactors as list of handles. */
    getReactors() {
        return this.reactors ? this.reactors.get() : [];
    }
    /** Set reactors as list of handles. */
    setReactors(handles) {
        if (this.reactors === undefined) {
            this.reactors = new Reactors();
        }
        this.reactors.set(handles);
    }
    /** Append `handle` to reactors. */
    appendReactorHandle(handle) {
        if (this.reactors === undefined) {
            this.reactors = new Reactors();
        }
        this.reactors.add(handle);
    }
    /** Discard `handle` from reactors, no error if absent. */
    discardReactorHandle(handle) {
        if (this.reactors) {
            this.reactors.discard(handle);
        }
    }
    /** Register required resources to the resource registry. */
    registerResources(registry) {
        if (this.xdata) {
            for (const name of this.xdata.data.keys()) {
                registry.addAppid(name);
            }
        }
        if (this.appdata) {
            // add hard owned entities
            for (const tags of this.appdata.tags()) {
                for (const tag of tags.getHardOwnerHandles()) {
                    registry.addHandle(tag.value);
                }
            }
        }
    }
    /** Translate resources from self to the copied entity. */
    mapResources(clone, mapping) {
        if (clone.xdata) {
            for (const tags of clone.xdata.data.values()) {
                for (let index = 0; index < tags.length; index++) {
                    const tag = tags[index];
                    if (tag.code === 1005) {
                        // map soft-pointer handles
                        tags[index] = new DXFTag(tag.code, mapping.getHandle(tag.value));
                    }
                    else if (tag.code === 1003) {
                        // map layer name
                        tags[index] = new DXFTag(tag.code, mapping.getLayer(tag.value));
                    }
                }
            }
        }
        if (clone.appdata) {
            for (const tags of clone.appdata.tags()) {
                mapping.mapPointers(tags, clone.dxf.handle);
            }
        }
        if (clone.extensionDict) {
            if (this.extensionDict == null) {
                throw new Error("assert self.extension_dict is not None");
            }
            this.extensionDict.dictionary.mapResources(clone.extensionDict.dictionary, mapping);
        }
        // reactors are not copied automatically, clone.reactors is always None:
        if (this.reactors) {
            const mappedHandles = [...this.reactors.reactors]
                .map((h) => mapping.getHandle(h))
                .filter((h) => h !== "0");
            if (mappedHandles.length) {
                clone.setReactors(mappedHandles);
            }
        }
    }
}
// PORT: `set_app_data`/`set_xdata` accept DXFTag or (code, value) tuples; the
// AppData/XData add() helpers want (code, value) pairs.
function* toCodeValuePairs(tags) {
    for (const t of tags) {
        if (t instanceof DXFTag) {
            yield [t.code, t.value];
        }
        else {
            yield t;
        }
    }
}
/**
 * Just store all the tags as they are. (internal class)
 *
 * The fallback entity class for unknown DXF types. Registered as the factory's
 * default class at the bottom of this module (mirrors `@set_default_class`).
 */
export class DXFTagStorage extends DXFEntity {
    xtags;
    embeddedObjects;
    // PORT: interim bridge — upstream never loads POLYLINE/INSERT as tag
    // storage because every LINKED_ENTITIES type is implemented there. Until
    // Insert/Polyline are ported (phase 5), the entity_linker attaches their
    // sub-entities (VERTEX/ATTRIB/SEQEND) here so real files load and export
    // verbatim. Remove/re-evaluate once phase 5 lands.
    linkedEntities = [];
    // PORT: DXFTYPE is overridden per instance by store_tags (Python assigns
    // `self.DXFTYPE`); back it with a slot and keep the class-static delegation
    // as the default.
    _dxftypeOverride;
    constructor() {
        super();
        this.xtags = new ExtendedTags();
        this.embeddedObjects = null;
    }
    get DXFTYPE() {
        return this._dxftypeOverride ?? this.constructor.DXFTYPE;
    }
    set DXFTYPE(value) {
        this._dxftypeOverride = value;
    }
    copy(_copyStrategy = default_copy) {
        throw new CopyNotSupported(`Copying of tag storage ${this.dxftype()} not supported.`);
    }
    transform(_m) {
        throw new Error("cannot transform DXF tag storage");
    }
    get baseClass() {
        return this.xtags.subclasses[0];
    }
    /**
     * Returns `true` if the entity has a graphical representation and can reside
     * in a model/paper space or block layout.
     */
    get isGraphicEntity() {
        return this.xtags.hasSubclass("AcDbEntity");
    }
    /**
     * Returns the graphical properties (layer, color, linetype, ...) stored in
     * the `AcDbEntity` subclass as a `dxfattribs` object, or empty if not a
     * graphical entity.
     *
     * PORT: upstream lazily imports `dxfgfx.acdb_entity_group_codes` inside this
     * method. Porting that as a top-level `import { acdb_entity_group_codes }
     * from "./dxfgfx.js"` here would create a circular *initialization* cycle:
     * `dxfgfx` does `class DXFGraphic extends DXFEntity`, so it needs this module
     * fully initialized at its own load time. If this module were entered first,
     * its top-level `import` would run dxfgfx's class body before `DXFEntity` is
     * declared (TDZ ReferenceError). So the stand-in is kept deliberately:
     * `GRAPHIC_ATTRIBUTES_TO_RECOVER` (from dxfns) is the identical
     * graphic-attribute group-code→name set as `groupCodeMapping(acdb_entity)`
     * (all 15 AcDbEntity codes, unique → same `{code: name}` map), so behavior
     * matches upstream exactly.
     */
    graphicProperties() {
        const attribs = {};
        let tags;
        try {
            tags = this.xtags.getSubclass("AcDbEntity");
        }
        catch (e) {
            if (e instanceof DXFKeyError) {
                return attribs;
            }
            throw e;
        }
        for (const tag of tags) {
            const name = GRAPHIC_ATTRIBUTES_TO_RECOVER.get(tag.code);
            if (typeof name === "string") {
                attribs[name] = tag.value;
            }
        }
        return attribs;
    }
    static load(tags, doc = null) {
        const entity = this.new({ doc });
        const dxfversion = doc ? doc.dxfversion : undefined;
        entity.loadTags(tags, dxfversion);
        entity.storeTags(tags);
        entity.storeEmbeddedObjects(tags);
        if (options.loadProxyGraphics) {
            entity.loadProxyGraphic();
        }
        return entity;
    }
    loadProxyGraphic() {
        let tags;
        try {
            tags = this.xtags.getSubclass("AcDbEntity");
        }
        catch (e) {
            if (e instanceof DXFKeyError) {
                return;
            }
            throw e;
        }
        const binaryData = tags.findAll(310).map((tag) => tag.value);
        if (binaryData.length) {
            this.proxyGraphic = concatBytes(binaryData);
        }
    }
    storeTags(tags) {
        // store DXFTYPE, overrides the class member
        // 1. tag of 1. subclass is the structure tag (0, DXFTYPE)
        this.xtags = tags;
        this.DXFTYPE = this.baseClass[0].value;
        try {
            const acdbEntity = tags.getSubclass("AcDbEntity");
            this.dxf.unprotectedSet("paperspace", acdbEntity.getFirstValue(67, 0));
        }
        catch (e) {
            if (e instanceof DXFKeyError) {
                // just fake it
                this.dxf.unprotectedSet("paperspace", 0);
            }
            else {
                throw e;
            }
        }
    }
    storeEmbeddedObjects(tags) {
        this.embeddedObjects = tags.embeddedObjects;
    }
    /** PORT: interim bridge for the entity_linker, see `linkedEntities`. */
    linkEntity(entity) {
        this.linkedEntities.push(entity);
    }
    /** PORT: interim bridge for the entity_linker, see `linkedEntities`. */
    linkSeqend(seqend) {
        this.linkedEntities.push(seqend);
    }
    /**
     * PORT: first raw tag value for `code` across the stored subclasses —
     * lets the entity_linker read INSERT's attribs_follow flag (66) without a
     * DXF attribute definition.
     */
    getFirstTagValue(code, defaultValue = null) {
        for (const subclass of this.xtags.subclasses) {
            for (const tag of subclass) {
                if (tag.code === code)
                    return tag.value;
            }
        }
        return defaultValue;
    }
    exportEntity(tagwriter) {
        // Write subclass tags as they are.
        for (const subclass of this.xtags.subclasses.slice(1)) {
            tagwriter.writeTags(subclass);
        }
        if (this.embeddedObjects) {
            for (const tags of this.embeddedObjects) {
                tagwriter.writeTags(tags);
            }
        }
    }
    exportDxf(tagwriter) {
        super.exportDxf(tagwriter);
        // PORT: interim bridge — mirrors upstream LinkedEntities.export_dxf
        // (main entity, then sub-entities incl. trailing SEQEND) for linked
        // structures stored verbatim; see `linkedEntities`.
        for (const linked of this.linkedEntities) {
            if (linked.isAlive)
                linked.exportDxf(tagwriter);
        }
    }
    destroy() {
        if (!this.isAlive) {
            return;
        }
        for (const linked of this.linkedEntities) {
            if (linked.isAlive)
                linked.destroy();
        }
        this.linkedEntities.length = 0;
        this.xtags = undefined;
        super.destroy();
    }
    /** Implements the SupportsVirtualEntities protocol. */
    *virtualEntities() {
        if (this.proxyGraphic) {
            for (const e of new ProxyGraphic(this.proxyGraphic, this.doc).virtualEntities()) {
                e.setSourceOfCopy(this);
                yield e;
            }
        }
    }
}
// PORT: `b"".join(binary_data)` — concatenate the 310 binary chunks.
function concatBytes(chunks) {
    let size = 0;
    for (const c of chunks)
        size += c.length;
    const out = new Uint8Array(size);
    let offset = 0;
    for (const c of chunks) {
        out.set(c, offset);
        offset += c.length;
    }
    return out;
}
// PORT: `@factory.set_default_class` — register DXFTagStorage as the fallback.
factory.setDefaultClass(DXFTagStorage);
export { SubclassProcessor };
