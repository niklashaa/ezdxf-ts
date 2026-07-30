import { Vec3, Matrix44 } from "../math/index.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
import { VertexArray } from "../lldxf/packedtags.js";
import { Slice } from "../tools/indexing.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DXFNamespace } from "./dxfns.js";
import { type CopyStrategy } from "./copy.js";
import type { EntityQuery } from "../query.js";
export { LWPolyline, FORMAT_CODES };
/** A point tuple `(x, y, start_width, end_width, bulge)`. */
export type LWPointType = readonly [number, number, number, number, number];
declare const FORMAT_CODES: ReadonlySet<string>;
export declare const acdb_lwpolyline: DefSubclass;
/** DXF LWPOLYLINE entity. */
declare class LWPolyline extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    lwpoints: LWPolylinePoints;
    constructor();
    /** Copy lwpoints. */
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    /**
     * Adds subclass processing for AcDbPolyline, requires previous base class
     * and AcDbEntity processing by parent class.
     */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadVertices(tags: Tags): Tags;
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /**
     * Get/set closed state of polyline. A closed polyline has a connection
     * segment from the last vertex to the first vertex.
     */
    get closed(): boolean;
    set closed(status: boolean);
    /**
     * Get closed state of LWPOLYLINE. Compatibility interface to `Polyline`.
     */
    get isClosed(): boolean;
    /** Set closed state of LWPOLYLINE. Compatibility interface to `Polyline`. */
    close(state?: boolean): void;
    /** Returns `true` if LWPOLYLINE has an arc segment. */
    get hasArc(): boolean;
    /**
     * Returns `true` if LWPOLYLINE has any segment with width attributes or the
     * DXF attribute const_width is not 0.
     */
    get hasWidth(): boolean;
    /** Returns count of polyline points. */
    get length(): number;
    /**
     * PORT: Python `__len__`. Kept as a callable because the `count` callback
     * DXFAttr's getter is the string "__len__".
     */
    __len__(): number;
    /** Returns iterable of tuples (x, y, start_width, end_width, bulge). */
    [Symbol.iterator](): IterableIterator<LWPointType>;
    /**
     * Returns point at position `index` as (x, y, start_width, end_width, bulge)
     * tuple. start_width, end_width and bulge is 0 if not present. Point format is
     * fixed as "xyseb". All coordinates in OCS.
     */
    at(index: number): LWPointType;
    /**
     * Set point at position `index` as (x, y, [start_width, [end_width, [bulge]]])
     * tuple. If start_width or end_width is 0 or left off the default width value
     * is used. If the bulge value is left off, bulge is 0 by default (straight
     * line). Point format is fixed as "xyseb". All coordinates in OCS.
     */
    setItem(index: number, value: readonly number[]): void;
    /** Delete point at position `index`, supports extended slicing. */
    delItem(index: number | Slice): void;
    /**
     * Returns iterable of all polyline points as (x, y) tuples in OCS
     * (`dxf.elevation` is the z-axis value).
     */
    vertices(): IterableIterator<readonly [number, number]>;
    /** Returns iterable of all polyline points as Vec3(x, y, z) in WCS. */
    verticesInWcs(): IterableIterator<Vec3>;
    /** Returns iterable of all polyline points as Vec3(x, y, z) in OCS. */
    verticesInOcs(): IterableIterator<Vec3>;
    /**
     * Append `point` to polyline, `format` specifies a user defined point format.
     * All coordinates in OCS.
     */
    append(point: readonly number[], format?: string): void;
    /**
     * Insert new point in front of position `pos`, `format` specifies a user
     * defined point format. All coordinates in OCS.
     */
    insert(pos: number, point: readonly number[], format?: string): void;
    /**
     * Append new `points` to polyline, `format` specifies a user defined point
     * format. All coordinates in OCS.
     */
    appendPoints(points: Iterable<readonly number[]>, format?: string): void;
    /**
     * PORT: Python `@contextmanager points(format)`. Runs `callback` with a plain
     * list of points (per the format string), then writes the (possibly mutated)
     * list back via {@link setPoints}. All coordinates in OCS.
     */
    points(callback: (points: number[][]) => void, format?: string): void;
    /**
     * Returns all points as list of tuples, `format` specifies a user defined
     * point format. All points in OCS (`dxf.elevation` is the z-axis value).
     */
    getPoints(format?: string): number[][];
    /** Remove all points and append new `points`. All coordinates in OCS. */
    setPoints(points: Iterable<readonly number[]>, format?: string): void;
    /** Remove all points. */
    clear(): void;
    /**
     * Transform the LWPOLYLINE entity by transformation matrix `m` inplace.
     *
     * A non-uniform scaling is not supported if the entity contains circular arc
     * segments (bulges).
     *
     * @throws {NonUniformScalingError} for non-uniform scaling of entity
     *   containing circular arc segments (bulges)
     */
    transform(m: Matrix44): this;
    /**
     * Yields the graphical representation of LWPOLYLINE as virtual DXF primitives
     * (LINE or ARC).
     */
    virtualEntities(): IterableIterator<DXFGraphic>;
    /**
     * Explode the LWPOLYLINE entity as DXF primitives (LINE or ARC) into the
     * target layout, if the target layout is undefined, the target layout is the
     * layout of the source entity. This method destroys the source entity.
     */
    explode(targetLayout?: unknown): EntityQuery;
}
export declare class LWPolylinePoints extends VertexArray {
    static VERTEX_SIZE: number;
    static VERTEX_CODE: number;
    static START_WIDTH_CODE: number;
    static END_WIDTH_CODE: number;
    static BULGE_CODE: number;
    /** Setup point array from tags. */
    static fromTags(tags: Iterable<DXFTag>): [LWPolylinePoints, Tags];
    append(point: readonly number[], format?: string): void;
    dxftags(): IterableIterator<DXFTag>;
}
/**
 * Reformat point components.
 *
 * Format codes:
 *   - `x` = x-coordinate
 *   - `y` = y-coordinate
 *   - `s` = start width
 *   - `e` = end width
 *   - `b` = bulge value
 *   - `v` = (x, y) as tuple
 */
export declare function formatPoint(point: readonly number[], format?: string): number[];
/**
 * Gather point components from input data.
 *
 * Format codes:
 *   - `x` = x-coordinate
 *   - `y` = y-coordinate
 *   - `s` = start width
 *   - `e` = end width
 *   - `b` = bulge value
 *   - `v` = (x, y [,z]) tuple (z-axis is ignored)
 *
 * Returns `[x, y, start_width, end_width, bulge]`.
 */
export declare function compileArray(data: readonly (number | readonly number[])[], format?: string): number[];
