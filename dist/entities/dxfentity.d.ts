import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
import { ExtendedTags } from "../lldxf/extendedtags.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Matrix44 } from "../math/index.js";
import type { DrawingLike } from "./factory.js";
import { AppData, Reactors } from "./appdata.js";
import { DXFNamespace, SubclassProcessor, type NamespaceEntity } from "./dxfns.js";
import { XData } from "./xdata.js";
import { ExtensionDict } from "./xdict.js";
import { type CopyStrategy } from "./copy.js";
export declare const base_class: DefSubclass;
/** Options for the {@link DXFEntity.new} constructor. */
export interface NewOptions {
    handle?: string | null;
    owner?: string | null;
    dxfattribs?: Record<string, unknown> | null;
    doc?: DrawingLike | null;
}
/**
 * Common super class for all DXF entities.
 */
export declare class DXFEntity implements NamespaceEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static DEFAULT_ATTRIBS: Record<string, unknown>;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    get DXFTYPE(): string;
    get DXFATTRIBS(): DXFAttributes;
    doc: DrawingLike | null;
    private _dxf;
    appdata: AppData | undefined;
    reactors: Reactors | undefined;
    extensionDict: ExtensionDict | undefined;
    xdata: XData | undefined;
    proxyGraphic: Uint8Array | undefined;
    private _sourceOfCopy?;
    private _uuid?;
    private _sourceBlockReference?;
    /** Default constructor. (internal API) */
    constructor();
    get dxf(): DXFNamespace;
    set dxf(namespace: DXFNamespace);
    /**
     * Returns a UUID, which allows distinguishing even virtual entities without a
     * handle. Dynamic attribute: created lazily at the first request.
     */
    get uuid(): string;
    /**
     * Constructor for building new entities from scratch by ezdxf.
     *
     * PORT: upstream `new(handle, owner, dxfattribs, doc)` → a single options
     * object (`Line.new({ dxfattribs })`); `this` is the concrete subclass so
     * `new this()` builds the right type. (internal API)
     */
    static new(this: typeof DXFEntity, options?: NewOptions): DXFEntity;
    /** Post-processing and integrity validation after entity creation. */
    postNewHook(): void;
    /** Post-processing after binding entity to a DXF Document. */
    postBindHook(): void;
    /** Constructor to generate entities loaded from an external source. */
    static load(this: typeof DXFEntity, tags: ExtendedTags, doc?: DrawingLike | null): DXFEntity;
    /** Generic tag loading interface, 1st loading stage. (internal API) */
    loadTags(tags: ExtendedTags, dxfversion?: string): void;
    /** Load DXF attributes into the DXF namespace. */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /**
     * The 2nd loading stage; converts resource handles into DXFEntity objects.
     */
    postLoadHook(doc: DrawingLike): (() => void) | null;
    /** Load constructor from text for testing. (internal API) */
    static fromText(this: typeof DXFEntity, text: string, doc?: DrawingLike | null): DXFEntity;
    /** Copy constructor for type casting e.g. Polyface and Polymesh. */
    static shallowCopy(this: typeof DXFEntity, other: DXFEntity): DXFEntity;
    /**
     * Internal entity copy for usage in the same document or as virtual entity.
     * Returns a copy of `self` but without handle, owner and reactors.
     * (internal API)
     */
    copy(copyStrategy?: CopyStrategy): this;
    /** Copy entity data (vertices, attribs) to the copy; 2nd copy stage. */
    copyData(_entity: this, _copyStrategy?: CopyStrategy): void;
    /** Set immediate source entity of a copy. (Internal API) */
    setSourceOfCopy(source: DXFEntity | null | undefined): void;
    /** Delete source of copy reference. (Internal API) */
    delSourceOfCopy(): void;
    /** Is `true` if the entity is a copy. */
    get isCopy(): boolean;
    /** The immediate source entity if this entity is a copy else `null`. */
    get sourceOfCopy(): DXFEntity | null;
    /** The origin source entity (first non-virtual source) if a copy else `null`. */
    get originOfCopy(): DXFEntity | null;
    /** Set DXF attributes from an object like `{ layer: "test", color: 4 }`. */
    updateDxfAttribs(dxfattribs: Record<string, unknown>): void;
    /** Setup data structures from APP data. (internal API) */
    setupAppData(appdata: Tags[]): void;
    /** Update entity handle. (internal API) */
    updateHandle(handle: string): void;
    /** Is `false` if entity has been deleted. */
    get isAlive(): boolean;
    /** Is `true` if entity is a virtual entity. */
    get isVirtual(): boolean;
    /** Is `true` if entity is bound to a DXF document. */
    get isBound(): boolean;
    /** Is `true` if this virtual entity was created by a block reference. */
    get hasSourceBlockReference(): boolean;
    /** The source block reference (INSERT) which created this virtual entity. */
    get sourceBlockReference(): DXFEntity | null;
    /** Set the immediate source block reference. (Internal API) */
    setSourceBlockReference(blockref: DXFEntity): void;
    /** Delete source block reference. (Internal API) */
    delSourceBlockReference(): void;
    /** Get DXF attribute `key`, returns `default` if key doesn't exist. */
    getDxfAttrib(key: string, def?: unknown): unknown;
    /** Set new `value` for DXF attribute `key`. */
    setDxfAttrib(key: string, value: unknown): void;
    /** Delete DXF attribute `key`, no error if supported but not present. */
    delDxfAttrib(key: string): void;
    /** Returns `true` if DXF attribute `key` really exists. */
    hasDxfAttrib(key: string): boolean;
    /** PORT: alias `dxf_attrib_exists`. */
    dxfAttribExists(key: string): boolean;
    /** Returns `true` if DXF attrib `key` is supported by this entity. */
    isSupportedDxfAttrib(key: string): boolean;
    /** Get DXF type as string, like `LINE` for the line entity. */
    dxftype(): string;
    /** Returns a simple string representation. */
    toString(): string;
    /**
     * Returns an object with all existing DXF attributes and their values,
     * excluding all DXF attributes listed in `drop`.
     */
    dxfattribs(drop?: Set<string>): Record<string, unknown>;
    /** Set binary coded `flag` of DXF attribute `name`. */
    setFlagState(flag: number, state?: boolean, name?: string): void;
    /** Returns `true` if any `flag` of DXF attribute is 1 (on), else `false`. */
    getFlagState(flag: number, name?: string): boolean;
    /** Remove all dependencies from the current document. (internal API) */
    removeDependencies(_other?: DrawingLike | null): void;
    /** Delete all data and references. (internal API) */
    destroy(): void;
    /** Delete entity but not the referenced content! DANGER — do not use. */
    silentKill(): void;
    /** Internal messaging system. (internal API) */
    notify(_messageType: number, _data?: unknown): void;
    /** Pre-requirement check and pre-processing for export. (internal API) */
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
    /** Export DXF entity by `tagwriter`. (internal API) */
    exportDxf(tagwriter: AbstractTagWriter): void;
    /** Export base class DXF attributes and structures. (internal API) */
    exportBaseClass(tagwriter: AbstractTagWriter): void;
    /** Export DXF entity specific data by `tagwriter`. (internal API) */
    exportEntity(_tagwriter: AbstractTagWriter): void;
    /** Export DXF XDATA by `tagwriter`. (internal API) */
    exportXData(tagwriter: AbstractTagWriter): void;
    /** Validity check. (internal API) */
    audit(_auditor: unknown): void;
    /** Returns `true` if entity has an attached ExtensionDict instance. */
    get hasExtensionDict(): boolean;
    /** Returns the existing ExtensionDict instance. */
    getExtensionDict(): ExtensionDict;
    /** Create a new ExtensionDict instance. */
    newExtensionDict(): ExtensionDict;
    /** Delete ExtensionDict instance. */
    discardExtensionDict(): void;
    /** Delete ExtensionDict instance when empty. */
    discardEmptyExtensionDict(): void;
    /** Returns `true` if application defined data for `appid` exist. */
    hasAppData(appid: string): boolean;
    /** Returns application defined data for `appid`. */
    getAppData(appid: string): Tags;
    /** Set application defined data for `appid` as iterable of tags. */
    setAppData(appid: string, tags: Iterable<DXFTag | readonly [number, unknown]>): void;
    /** Discard application defined data for `appid`, no error if absent. */
    discardAppData(appid: string): void;
    /** Returns `true` if extended data for `appid` exist. */
    hasXdata(appid: string): boolean;
    /** Returns extended data for `appid`. */
    getXdata(appid: string): Tags;
    /** Set extended data for `appid` as iterable of tags. */
    setXdata(appid: string, tags: Iterable<DXFTag | readonly [number, unknown]>): void;
    /** Discard extended data for `appid`, no error if absent. */
    discardXdata(appid: string): void;
    /** Returns `true` if a tag list `name` for extended data `appid` exist. */
    hasXdataList(appid: string, name: string): boolean;
    /** Returns tag list `name` for extended data `appid`. */
    getXdataList(appid: string, name: string): Tags;
    /** Set tag list `name` for extended data `appid` as iterable of tags. */
    setXdataList(appid: string, name: string, tags: Iterable<DXFTag | readonly [number, unknown]>): void;
    /** Discard tag list `name` for extended data `appid`, no error if absent. */
    discardXdataList(appid: string, name: string): void;
    /** Replaces tag list `name` for existing extended data `appid` by `tags`. */
    replaceXdataList(appid: string, name: string, tags: Iterable<DXFTag | readonly [number, unknown]>): void;
    /** Returns `true` if entity has reactors. */
    hasReactors(): boolean;
    /** Returns associated reactors as list of handles. */
    getReactors(): string[];
    /** Set reactors as list of handles. */
    setReactors(handles: Iterable<string>): void;
    /** Append `handle` to reactors. */
    appendReactorHandle(handle: string): void;
    /** Discard `handle` from reactors, no error if absent. */
    discardReactorHandle(handle: string): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: RegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: ResourceMapperLike): void;
}
interface RegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string): void;
}
interface ResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    mapPointers(tags: Tags, newOwnerHandle: string): void;
}
/**
 * Just store all the tags as they are. (internal class)
 *
 * The fallback entity class for unknown DXF types. Registered as the factory's
 * default class at the bottom of this module (mirrors `@set_default_class`).
 */
export declare class DXFTagStorage extends DXFEntity {
    xtags: ExtendedTags;
    embeddedObjects: Tags[] | null;
    readonly linkedEntities: DXFEntity[];
    private _dxftypeOverride?;
    constructor();
    get DXFTYPE(): string;
    set DXFTYPE(value: string);
    copy(_copyStrategy?: CopyStrategy): this;
    transform(_m: Matrix44): this;
    get baseClass(): Tags;
    /**
     * Returns `true` if the entity has a graphical representation and can reside
     * in a model/paper space or block layout.
     */
    get isGraphicEntity(): boolean;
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
    graphicProperties(): Record<string, unknown>;
    static load(this: typeof DXFEntity, tags: ExtendedTags, doc?: DrawingLike | null): DXFTagStorage;
    loadProxyGraphic(): void;
    storeTags(tags: ExtendedTags): void;
    storeEmbeddedObjects(tags: ExtendedTags): void;
    /** PORT: interim bridge for the entity_linker, see `linkedEntities`. */
    linkEntity(entity: DXFEntity): void;
    /** PORT: interim bridge for the entity_linker, see `linkedEntities`. */
    linkSeqend(seqend: DXFEntity): void;
    /**
     * PORT: first raw tag value for `code` across the stored subclasses —
     * lets the entity_linker read INSERT's attribs_follow flag (66) without a
     * DXF attribute definition.
     */
    getFirstTagValue(code: number, defaultValue?: unknown): unknown;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportDxf(tagwriter: AbstractTagWriter): void;
    destroy(): void;
    /** Implements the SupportsVirtualEntities protocol. */
    virtualEntities(): IterableIterator<DXFEntity>;
}
export { SubclassProcessor };
