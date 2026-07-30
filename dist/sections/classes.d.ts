import { DXFClass } from "../entities/dxfclass.js";
import { DXFEntity } from "../entities/dxfentity.js";
import type { EntityDB } from "../entitydb.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
/** PORT: structural stand-in for `Drawing` (phase-4 W6). */
export interface ClassesDocument {
    entitydb: EntityDB;
    dxfversion: string;
}
export declare const CLASS_DEFINITIONS: Record<string, [
    string,
    string,
    number,
    number,
    number
]>;
/**
 * PORT: composes the `(name, cpp_class_name)` tuple registry key into a single
 * string (Python keys the OrderedDict by the tuple directly).
 */
export declare function classKey(name: string, cppClassName: string): string;
export declare class ClassesSection {
    classes: Map<string, DXFClass>;
    doc: ClassesDocument | null;
    constructor(doc?: ClassesDocument | null, entities?: Iterable<DXFEntity> | null);
    [Symbol.iterator](): IterableIterator<DXFClass>;
    load(entities: Iterator<DXFEntity>): void;
    register(classes?: DXFClass | Iterable<DXFClass> | null): void;
    /** Register a known class by `name`. */
    addClass(name: string): void;
    /**
     * Returns the first class matching `name`.
     *
     * @throws {DXFKeyError} no class matches `name`
     */
    get(name: string): DXFClass;
    /** Add all required CLASS definitions for the specified DXF version. */
    addRequiredClasses(dxfversion: string): void;
    /** Export DXF tags. (internal API) */
    exportDxf(tagwriter: AbstractTagWriter): void;
    /**
     * Update CLASS instance counter for all registered classes, requires
     * DXF R2004+.
     */
    updateInstanceCounters(): void;
}
