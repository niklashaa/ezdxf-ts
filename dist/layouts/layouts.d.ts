import { Layout, Modelspace, Paperspace } from "./layout.js";
import type { DXFEntity } from "../entities/index.js";
import type { DrawingLike } from "../graphicsfactory.js";
import type { Auditor } from "../audit.js";
/**
 * AutoCAD uses case-insensitive layout names, but stores the name
 * case-sensitive.
 */
export declare function key(name: string): string;
export declare const MODEL: string;
export declare class Layouts {
    doc: DrawingLike;
    private _layouts;
    private _dxf_layouts;
    /** Default constructor. (internal API) */
    constructor(doc: DrawingLike);
    /** Constructor from scratch. (internal API) */
    static setup(doc: DrawingLike): Layouts;
    /**
     * PORT: `__len__`. Returns count of existing layouts, including the modelspace
     * layout.
     */
    get length(): number;
    /** PORT: `__contains__`. Returns `true` if layout `name` exists. */
    has(name: string): boolean;
    /**
     * PORT: `__iter__`. Returns iterable of all layouts, including the modelspace
     * layout.
     */
    [Symbol.iterator](): IterableIterator<Layout>;
    private _addLayout;
    private _discard;
    /** Append an existing (copied) paperspace layout as last layout tab. */
    appendLayout(layout: Layout): void;
    /** Modelspace setup. (internal API) */
    setupModelspace(): void;
    /** First layout setup. (internal API) */
    setupPaperspace(): void;
    private _newSpecial;
    /** Returns a unique paperspace name. (internal API) */
    uniquePaperspaceName(): string;
    /** Returns a new `Paperspace` layout. */
    new(name: string, dxfattribs?: Record<string, unknown>): Paperspace;
    /** Constructor if loading from file. (internal API) */
    static load(doc: DrawingLike): Layouts;
    /** Restore layout from block if DXFLayout does not exist. (internal API) */
    restore(name: string, blockRecordName: string, taborder: number): void;
    private _newFromBlockLayout;
    /** Setup layout manager from root dictionary. (internal API) */
    setupFromRootdict(): void;
    /** Returns the `Modelspace` layout. */
    modelspace(): Modelspace;
    /**
     * Returns a list of all layout names, all names in original case-sensitive
     * form.
     */
    names(): string[];
    /**
     * Returns `Layout` by `name`, case-insensitive "Model" == "MODEL".
     */
    get(name: string | null): Layout;
    /** Rename a layout from `oldName` to `newName`. */
    rename(oldName: string, newName: string): void;
    /**
     * Returns all layout names in tab order as shown in CAD applications.
     */
    namesInTaborder(): string[];
    /** Returns the owner layout for a DXF `entity`. */
    getLayoutForEntity(entity: DXFEntity): Layout;
    /** Returns a layout by its `layoutKey`. (internal API) */
    getLayoutByKey(layoutKey: string): Layout;
    /** Returns layout key for the active paperspace layout. (internal API) */
    getActiveLayoutKey(): string;
    /** Set layout `name` as active paperspace layout. */
    setActiveLayout(name: string): void;
    /** Delete layout `name` and destroy all entities in that layout. */
    delete(name: string): void;
    /** Returns the active paperspace layout. */
    activeLayout(): Paperspace;
    audit(auditor: Auditor): void;
}
