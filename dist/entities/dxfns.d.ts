import { DXFAttributes } from "../lldxf/attributes.js";
import { DXFTag } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
import { ExtendedTags } from "../lldxf/extendedtags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const SETTER_EVENTS: Readonly<Record<string, string>>;
export declare const EXCLUDE_FROM_UPDATE: ReadonlySet<string>;
/**
 * Structural interface for the entity a {@link DXFNamespace} is bound to.
 *
 * PORT: `dxfentity.ts` (a later wave) does not exist yet; this is the minimal
 * surface `dxfns.py` touches on `self._entity`. The real `DXFEntity` class must
 * satisfy it — `DXFTYPE` / `DXFATTRIBS` must be readable at instance level
 * (Python reads the class attributes via normal instance lookup), and the
 * optional `on*Change` hooks are the SETTER_EVENTS handlers.
 */
export interface NamespaceEntity {
    /** DXF entity type, e.g. "LINE". */
    DXFTYPE: string;
    /** DXF attribute definitions. */
    DXFATTRIBS: DXFAttributes;
    /** Returns the DXF entity type. */
    dxftype(): string;
    onLayerChange?(value: unknown): void;
    onLinetypeChange?(value: unknown): void;
    onStyleChange?(value: unknown): void;
    onDimstyleChange?(value: unknown): void;
}
/**
 * Manages all named DXF attributes of an entity (`entity.dxf`).
 *
 * The namespace can only contain immutable objects: string, int, float, bool,
 * Vec3. Because of the immutability, copy and deepcopy are the same.
 *
 * (internal class)
 */
export declare class DXFNamespace {
    [key: string]: any;
    constructor(processor?: SubclassProcessor, entity?: NamespaceEntity);
    /** PORT: `copy(entity)` — clones the raw store, then rewires to `entity`. */
    copy(entity: NamespaceEntity): DXFNamespace;
    /**
     * PORT: Python `__deepcopy__` — the namespace holds only immutable values, so
     * deepcopy is the same as `copy(self._entity)`. Exposed as a method because
     * JavaScript has no deepcopy operator.
     */
    deepcopy(): DXFNamespace;
    /** Reset handle and owner to null. */
    resetHandles(): void;
    /**
     * Rewire DXF namespace with parent entity. Raw writes bypass the set trap.
     *
     * @param entity new associated entity
     * @param handle new handle or null
     * @param owner new entity owner handle or null
     */
    rewire(entity?: NamespaceEntity | null, handle?: string | null, owner?: string | null): void;
    /**
     * Returns value of DXF attribute `key` or the given `default` value (not the
     * DXF default value for unset attributes).
     *
     * @throws {DXFAttributeError} attribute `key` is not supported
     */
    get(key: string, def?: unknown): unknown;
    /** Returns the DXF default value for the unset DXF attribute `key`. */
    getDefault(key: string): unknown;
    /**
     * Set DXF attribute `key` to `value`.
     *
     * @throws {DXFAttributeError} attribute `key` is not supported
     */
    set(key: string, value: unknown): void;
    /**
     * Set DXF attribute `key` to `value` without any validity checks. Used for
     * fast attribute setting without validity checks at loading time.
     *
     * (internal API)
     */
    unprotectedSet(key: string, value: unknown): void;
    /** Returns all existing DXF attributes, except the DXFEntity back-link. */
    allExistingDxfAttribs(): Record<string, unknown>;
    /**
     * Update DXF namespace attributes from a plain object.
     *
     * PORT: the entity back-link `_entity` is always excluded; `handle`/`owner`
     * are excluded by default. Python caught `(AttributeError, ValueError)`; here
     * that is a {@link DXFAttributeError}, a {@link DXFValueError} or a native
     * value-conversion `Error` from `castValue` (see {@link isAttributeOrValueError}).
     */
    update(dxfattribs: Record<string, unknown>, { exclude, ignoreErrors, }?: {
        exclude?: Set<string>;
        ignoreErrors?: boolean;
    }): void;
    /** Delete DXF attribute `key` silently without any exception. */
    discard(key: string): void;
    /**
     * Returns true if DXF attribute `key` is supported else false. Does not check
     * whether the attribute really exists, nor whether the document's DXF version
     * supports it.
     */
    isSupported(key: string): boolean;
    /** Returns true if attribute `key` really exists else false. */
    hasattr(key: string): boolean;
    /** Returns the DXF entity type. */
    get dxftype(): string;
    /** Returns the DXF attribute definition. */
    get dxfattribs(): DXFAttributes;
    /** Returns the default value as defined in the DXF standard. */
    dxfDefaultValue(key: string): unknown;
    /**
     * Exports DXF attribute(s) by `tagwriter`. Non-optional attributes are forced;
     * optional tags are only written if different to the default value. The DXF
     * version check is always on.
     *
     * @param attribs a DXF attribute name or an iterable of names
     */
    exportDxfAttribs(tagwriter: AbstractTagWriter, attribs: string | Iterable<string>): void;
    private exportDxfAttributeOptional;
    /**
     * Exports DXF attribute `name` by `tagwriter` if it exists and is not None;
     * the optional flag is ignored. No default value is written if the attribute
     * doesn't exist — do not use for required attributes (e.g. layer)!
     */
    exportDxfAttributeIfExists(tagwriter: AbstractTagWriter, name: string): void;
}
export declare const BASE_CLASS_CODES: ReadonlySet<number>;
/**
 * Helper class for loading tags into entities. (internal class)
 */
export declare class SubclassProcessor {
    subclasses: Tags[];
    embeddedObjects: Tags[];
    dxfversion: string | undefined;
    r12: boolean;
    name: string;
    handle: string;
    constructor(tags: ExtendedTags, dxfversion?: string);
    get baseClass(): Tags;
    logUnprocessedTags(unprocessedTags: Iterable<DXFTag>, subclass?: string, handle?: string | null): void;
    findSubclass(name: string): Tags | undefined;
    subclassByIndex(index: number): Tags | undefined;
    detectImplementationVersion(subclassIndex: number, groupCode: number, def: number): number;
    /**
     * Load DXF attributes into the DXF namespace and return the unprocessed tags
     * without the leading subclass marker (100, AcDb...). Bypasses the DXF
     * attribute validity checks.
     *
     * @param dxf entity DXF namespace
     * @param groupCodeMapping group code → DXF attribute name mapping; callback
     *   attributes are marked with a leading "*"
     * @param subclass subclass by index, by name or as Tags()
     */
    fastLoadDxfattribs(dxf: DXFNamespace, groupCodeMapping: ReadonlyMap<number, string | string[]>, subclass: number | string | Tags, { recover, log }?: {
        recover?: boolean;
        log?: boolean;
    }): Tags;
    /**
     * It is valid to mix up the base class with the AcDbEntity class. This method
     * appends all non-base-class group codes to the AcDbEntity class.
     */
    appendBaseClassToAcdbEntity(): void;
    /**
     * Load DXF attributes from all subclasses into the DXF namespace.
     *
     * Cannot handle the same group code in different subclasses, does not remove
     * processed tags or log unprocessed tags and bypasses the DXF attribute
     * validity checks. Works only for simple entities with unique group codes in
     * all subclasses. The recover mode for graphical attributes is automatically
     * included.
     *
     * @param dxf entity DXF namespace
     * @param groupCodeMapping group code → name mapping for all DXF attributes
     *   from all subclasses; callback attributes are marked with a leading "*"
     */
    simpleDxfattribsLoader(dxf: DXFNamespace, groupCodeMapping: ReadonlyMap<number, string>): void;
}
export declare const GRAPHIC_ATTRIBUTES_TO_RECOVER: ReadonlyMap<number, string>;
export declare function recoverGraphicAttributes(tags: Tags, dxf: DXFNamespace): Tags;
