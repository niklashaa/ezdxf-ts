import { Matrix44 } from "../math/index.js";
import { Slice } from "../tools/indexing.js";
import { DXFTag } from "./types.js";
interface AbstractTagWriter {
    writeTag2(code: number, value: unknown): void;
}
/** Store data in a standard list. */
export declare class TagList {
    values: unknown[];
    constructor(data?: Iterable<unknown>);
    /** Returns a deep copy. */
    clone(): this;
    /** Setup list from iterable tags, collecting values with group code `code`. */
    static fromTags(tags: Iterable<DXFTag>, code: number): TagList;
    /** Delete all data values. */
    clear(): void;
}
/**
 * Store data in a numeric array. The array type is defined by the class marker
 * `DTYPE` (see PORT note at the top of this module).
 */
export declare class TagArray extends TagList {
    static DTYPE: string;
    values: number[];
    constructor(data?: Iterable<number>);
    /** Replace data by `values`. */
    setValues(values: Iterable<number>): void;
}
/**
 * Store vertices as a list of point rows. Vertex size is defined by the class
 * variable `VERTEX_SIZE`.
 */
export declare class VertexArray {
    static VERTEX_SIZE: number;
    values: number[][];
    constructor(data?: Iterable<readonly number[]>);
    /** PORT: reads the (possibly overridden) static `VERTEX_SIZE`. */
    get VERTEX_SIZE(): number;
    /** Count of vertices (`__len__`). */
    get length(): number;
    /** Get vertex at `index` (`__getitem__` for an integer index). */
    at(index: number): number[];
    /** Set vertex `point` at `index` (`__setitem__`). */
    setItem(index: number, point: readonly number[]): void;
    /** Delete vertex at `index`, or all vertices selected by a slice. */
    delItem(index: number | Slice): void;
    toString(): string;
    /** Returns iterable of vertices (`__iter__`). */
    [Symbol.iterator](): IterableIterator<number[]>;
    /** Insert `point` in front of vertex at index `pos`. */
    insert(pos: number, point: readonly number[]): void;
    /** Returns a deep copy. */
    clone(): VertexArray;
    /** Setup point array from iterable tags with group code `code`. */
    static fromTags(tags: Iterable<DXFTag>, code?: number): VertexArray;
    private _index;
    private _slicing;
    private _setPoint;
    private _delPoints;
    exportDxf(tagwriter: AbstractTagWriter, code?: number): void;
    /** Append `point`. */
    append(point: readonly number[]): void;
    /** Extend array by `points`. */
    extend(points: Iterable<readonly number[]>): void;
    /** Delete all vertices. */
    clear(): void;
    /** Replace all vertices by `points`. */
    set(points: Iterable<readonly number[]>): void;
    /** Transform vertices inplace by transformation matrix `m`. */
    transform(m: Matrix44): void;
}
export {};
