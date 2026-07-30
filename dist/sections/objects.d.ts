import { Dictionary, type DictionaryWithDefault, DictionaryVar } from "../entities/dictionary.js";
import { DXFObject, XRecord, Placeholder } from "../entities/dxfobj.js";
import type { ImageDef, ImageDefReactor } from "../entities/image.js";
import type { UnderlayDefinition } from "../entities/underlay.js";
import { EntitySpace, type EntityDB } from "../entitydb.js";
import { EntityQuery } from "../query.js";
import { UnderlayKeyGenerator } from "../tools/handle.js";
import { Auditor } from "../audit.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export interface ObjectsSectionDoc {
    entitydb: EntityDB;
    dxfversion: string;
    isLoading: boolean;
}
export declare const _OBJECT_TABLE_NAMES: readonly string[];
export declare const KNOWN_DICT_CONTENT: Record<string, string>;
export declare class ObjectsSection {
    doc: ObjectsSectionDoc;
    underlayKeyGenerator: UnderlayKeyGenerator;
    private _entity_space;
    constructor(doc: ObjectsSectionDoc, entities?: Iterable<DXFObject> | null);
    /** Returns drawing entity database. (internal API) */
    get entitydb(): EntityDB;
    /** Returns entity space. (internal API) */
    getEntitySpace(): EntitySpace;
    nextUnderlayKey(checkfunc?: (k: string) => boolean): string;
    private _build;
    /** Export DXF entity by `tagwriter`. (internal API) */
    exportDxf(tagwriter: AbstractTagWriter): void;
    /**
     * Create new DXF object, add it to the entity database and to the entity
     * space. (internal API)
     */
    newEntity(_type: string, dxfattribs: Record<string, unknown>): DXFObject;
    /** Remove `entity` from entity space and destroy object. (internal API) */
    deleteEntity(entity: DXFObject): void;
    /** Delete all DXF objects. (internal API) */
    deleteAllEntities(): void;
    /**
     * Create a root dictionary. Has to be the first object in the objects
     * section. (internal API)
     */
    setupRootdict(): Dictionary;
    /** Setup required management tables. (internal API) */
    setupObjectManagementTables(rootdict: Dictionary): void;
    /** Add `entity` to OBJECTS section. (internal API) */
    addObject(entity: DXFObject): void;
    /** Add DXF object with reactor. (internal API) */
    addDxfObjectWithReactor(dxftype: string, dxfattribs: Record<string, unknown>): DXFObject;
    purge(): void;
    /**
     * Returns the root DICTIONARY, or as AutoCAD calls it: the named DICTIONARY.
     */
    get rootdict(): Dictionary;
    /** PORT: `__len__` — the count of all DXF objects in the OBJECTS section. */
    get length(): number;
    /** PORT: `__iter__` — iterator of all DXF objects in the OBJECTS section. */
    [Symbol.iterator](): IterableIterator<DXFObject>;
    /**
     * PORT: `__getitem__` — get entity at `index` (negative indices supported).
     * Upstream also accepts slices; slicing is deferred (no ported test needs it).
     */
    at(index: number): DXFObject;
    /**
     * PORT: `__contains__` — returns `true` if `entity` (a `DXFObject` or a handle
     * hex string) is stored in the OBJECTS section.
     */
    has(entity: DXFObject | string): boolean;
    /** Get all DXF objects matching the entity query string. */
    query(query?: string): EntityQuery;
    /** Audit and repair OBJECTS section. */
    audit(auditor: Auditor): void;
    /**
     * Add new `Dictionary` object.
     *
     * PORT: options object instead of positional `(owner, hard_owned)`.
     */
    addDictionary(opts?: {
        owner?: string;
        hardOwned?: boolean;
    }): Dictionary;
    /**
     * Add new `DictionaryWithDefault` object.
     *
     * PORT: options object instead of positional `(owner, default, hard_owned)`.
     */
    addDictionaryWithDefault(opts?: {
        owner?: string;
        default?: string;
        hardOwned?: boolean;
    }): DictionaryWithDefault;
    /**
     * Add a new `DictionaryVar` object.
     *
     * PORT: options object instead of positional `(owner, value)`.
     */
    addDictionaryVar(opts?: {
        owner?: string;
        value?: string;
    }): DictionaryVar;
    /**
     * Add a new `XRecord` object.
     *
     * PORT: options object instead of positional `(owner)`.
     */
    addXrecord(opts?: {
        owner?: string;
    }): XRecord;
    /**
     * Add a new `Placeholder` object.
     *
     * PORT: options object instead of positional `(owner)`.
     */
    addPlaceholder(opts?: {
        owner?: string;
    }): Placeholder;
    /**
     * Set raster variables.
     *
     * @param frame 0 = do not show image frame; 1 = show image frame
     * @param quality 0 = draft; 1 = high
     * @param units units for inserting images (see {@link RASTER_UNITS})
     */
    setRasterVariables(frame?: number, quality?: number, units?: string): void;
    getRasterVariables(): [number, number, string];
    /**
     * Set wipeout variables.
     *
     * @param frame 0 = do not show image frame; 1 = show image frame
     */
    setWipeoutVariables(frame?: number): void;
    getWipeoutFrameSetting(): number;
    /**
     * Add an {@link ImageDef} entity to the drawing (OBJECTS section).
     *
     * @param filename image file name (absolute path works best for AutoCAD)
     * @param sizeInPixel image size in pixel as (x, y) tuple
     * @param name image name for internal use, undefined for using filename
     */
    addImageDef(filename: string, sizeInPixel: readonly [number, number], name?: string): ImageDef;
    /** Add required IMAGEDEF_REACTOR object for IMAGEDEF object. (internal API) */
    addImageDefReactor(imageHandle: string): ImageDefReactor;
    /**
     * Add an {@link UnderlayDefinition} entity to the drawing (OBJECTS section).
     * `filename` is the underlay file name as relative or absolute path and `fmt`
     * as string (pdf, dwf, dgn). The underlay definition is required to create an
     * underlay reference.
     *
     * @param filename underlay file name
     * @param fmt file format as string 'pdf' | 'dwf' | 'dgn'
     * @param name pdf format = page number to display; dgn format = 'default'; dwf = ????
     */
    addUnderlayDef(filename: string, fmt?: string, name?: string): UnderlayDefinition;
    /**
     * Creates a new GeoData entity — it resides in the OBJECTS section and is
     * linked to a layout by an extension dictionary in its BLOCK_RECORD.
     * Requires DXF R2010+.
     */
    addGeodata(owner?: string, dxfattribs?: Record<string, unknown>): DXFObject;
    /** Validate and recreate the integrity of the OBJECTS section. */
    reorg(auditor?: Auditor): Auditor;
}
