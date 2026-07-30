import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import { Vec3, OCS, Matrix44, type UVec } from "../math/index.js";
import { type Auditor } from "../audit.js";
import { DXFEntity, SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { DXFGraphic } from "./dxfgfx.js";
import { ObjectCollection, type ObjectCollectionDoc } from "./objectcollection.js";
import { type CopyStrategy } from "./copy.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { DXFNamespace } from "./dxfns.js";
import type { DrawingLike } from "./factory.js";
import type { EntityQuery } from "../query.js";
export declare function filterCloseVertices(vertices: Iterable<Vec3>, absTol?: number): IterableIterator<Vec3>;
export declare const acdb_mline: DefSubclass;
export declare const acdb_mline_group_codes: Map<number, string | string[]>;
export declare class MLineVertex {
    location: Vec3;
    line_direction: Vec3;
    miter_direction: Vec3;
    line_params: number[][];
    fill_params: number[][];
    copy(): MLineVertex;
    static load(tags: Tags): MLineVertex;
    exportDxf(tagwriter: AbstractTagWriter): void;
    static new(start: UVec, lineDirection: UVec, miterDirection: UVec, lineParams?: Iterable<readonly number[]> | null, fillParams?: Iterable<readonly number[]> | null): MLineVertex;
    /** Transform MLineVertex by transformation matrix `m` inplace. */
    transform(m: Matrix44): MLineVertex;
}
interface MLineRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
}
interface MLineResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getReferenceOfCopy(handle: string | null | undefined): DXFEntity | null;
}
/** DXF MLINE entity */
export declare class MLine extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    static readonly TOP = 0;
    static readonly ZERO = 1;
    static readonly BOTTOM = 2;
    static readonly HAS_VERTICES = 1;
    static readonly CLOSED = 2;
    static readonly SUPPRESS_START_CAPS = 4;
    static readonly SUPPRESS_END_CAPS = 8;
    readonly TOP = 0;
    readonly ZERO = 1;
    readonly BOTTOM = 2;
    readonly HAS_VERTICES = 1;
    readonly CLOSED = 2;
    readonly SUPPRESS_START_CAPS = 4;
    readonly SUPPRESS_END_CAPS = 8;
    vertices: MLineVertex[];
    /** PORT: `__len__` — count of MLINE vertices; also the `count` callback. */
    __len__(): number;
    /** Count of MLINE vertices. */
    get length(): number;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadVertices(tags: Tags): void;
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportVertices(tagwriter: AbstractTagWriter): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: MLineRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: MLineResourceMapperLike): void;
    /**
     * Returns `true` if MLINE is closed. Compatibility interface to
     * {@link Polyline}.
     */
    get isClosed(): boolean;
    /**
     * Get/set closed state of MLINE and update geometry accordingly.
     * Compatibility interface to {@link Polyline}.
     */
    close(state?: boolean): void;
    /** Get start caps state; `true` if start caps are enabled. */
    get startCaps(): boolean;
    set startCaps(value: boolean);
    /** Get end caps state; `true` if end caps are enabled. */
    get endCaps(): boolean;
    set endCaps(value: boolean);
    /** Set the scale factor and update geometry accordingly. */
    setScaleFactor(value: number): void;
    /** Set MLINE justification and update geometry accordingly. */
    setJustification(value: number): void;
    /** Get associated MLINESTYLE. */
    get style(): MLineStyle | null;
    /**
     * Set MLINESTYLE by name and update geometry accordingly. The MLINESTYLE
     * definition must exist.
     */
    setStyle(name: string): void;
    /**
     * Returns the start location of the reference line. Callback function for
     * `dxf.start_location`.
     */
    startLocation(): Vec3;
    /** Returns the vertices of the reference line. */
    getLocations(): Vec3[];
    /**
     * Append multiple vertices to the reference line.
     *
     * It is possible to work with 3D vertices, but all vertices have to be in the
     * same plane and the normal vector of this plane is stored as extrusion
     * vector in the MLINE entity.
     */
    extend(vertices: Iterable<UVec>): void;
    /** Regenerate the MLINE geometry based on current settings. */
    updateGeometry(): void;
    /**
     * Regenerate the MLINE geometry for new reference line defined by `vertices`.
     */
    generateGeometry(vertices: Vec3[]): void;
    private _updateParametrization;
    /** Remove all MLINE vertices. */
    clear(): void;
    /** Remove all dependencies from current document. (internal API) */
    removeDependencies(other?: DrawingLike | null): void;
    /** Transform MLINE entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Implements the SupportsVirtualEntities protocol. This protocol is for
     * consistent internal usage and does not replace `virtualEntities()`.
     */
    virtualEntities(): IterableIterator<DXFGraphic>;
    /**
     * Explode the MLINE entity as LINE, ARC and HATCH entities into target
     * layout. Destroys the source entity.
     */
    explode(targetLayout?: unknown): EntityQuery;
    /** Validity check. */
    audit(auditor: Auditor): void;
    ocs(): OCS;
}
export declare const acdb_mline_style: DefSubclass;
export declare const acdb_mline_style_group_codes: Map<number, string | string[]>;
/** PORT: Python `namedtuple("MLineStyleElement", "offset color linetype")`. */
export declare class MLineStyleElement {
    readonly offset: number;
    readonly color: number;
    readonly linetype: string;
    constructor(offset: number, color: number, linetype: string);
}
export declare class MLineStyleElements {
    elements: MLineStyleElement[];
    constructor(tags?: Tags);
    copy(): MLineStyleElements;
    /** PORT: `__len__`. */
    get length(): number;
    /** PORT: `__getitem__`. */
    at(item: number): MLineStyleElement;
    /** PORT: `__iter__`. */
    [Symbol.iterator](): IterableIterator<MLineStyleElement>;
    exportDxf(tagwriter: AbstractTagWriter): void;
    /**
     * Append a new line element.
     *
     * @param offset normal offset from the reference line
     * @param color ACI value
     * @param linetype linetype name
     */
    append(offset: number, color?: number, linetype?: string): void;
    static parseTags(tags: Tags): IterableIterator<{
        offset: number;
        color?: number;
        linetype?: string;
    }>;
    orderedIndices(): number[];
}
/** DXF MLINESTYLE object */
export declare class MLineStyle extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static readonly FILL = 1;
    static readonly MITER = 2;
    static readonly START_SQUARE = 16;
    static readonly START_INNER_ARC = 32;
    static readonly START_ROUND = 64;
    static readonly END_SQUARE = 256;
    static readonly END_INNER_ARC = 512;
    static readonly END_ROUND = 1024;
    readonly FILL = 1;
    readonly MITER = 2;
    readonly START_SQUARE = 16;
    readonly START_INNER_ARC = 32;
    readonly START_ROUND = 64;
    readonly END_SQUARE = 256;
    readonly END_INNER_ARC = 512;
    readonly END_ROUND = 1024;
    elements: MLineStyleElements;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /**
     * Update all MLINE entities using this MLINESTYLE. Required if elements were
     * added/removed or an element offset changed.
     */
    updateAll(): void;
    orderedIndices(): number[];
    audit(auditor: Auditor): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: MLineRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: MLineResourceMapperLike): void;
}
export declare class MLineStyleCollection extends ObjectCollection<MLineStyle> {
    constructor(doc: ObjectCollectionDoc);
    createRequiredEntries(): void;
}
export {};
