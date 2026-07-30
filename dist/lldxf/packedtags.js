// Copyright (c) 2018-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/packedtags.py — packed tag containers. See CONVENTIONS.md.
//
// PORT storage choices (JS has a single `number` type and no numpy):
//   - TagList.values    : Python `list`            → `unknown[]`
//   - TagArray.values    : Python `array.array`     → `number[]` (the array's
//     `DTYPE` typecode is kept as a class marker for parity, but every value is
//     stored as a JS `number`; the int/float distinction has no runtime effect).
//   - VertexArray.values : numpy `ndarray (n, k)`   → `number[][]` (a list of
//     point rows). This maps cleanly onto Matrix44.transformArrayInplace, which
//     already operates on `number[][]`.
import { Index, Slice } from "../tools/indexing.js";
/** Store data in a standard list. */
export class TagList {
    values;
    constructor(data) {
        this.values = data ? [...data] : [];
    }
    /** Returns a deep copy. */
    clone() {
        const ctor = this.constructor;
        return new ctor(this.values);
    }
    /** Setup list from iterable tags, collecting values with group code `code`. */
    static fromTags(tags, code) {
        const ctor = this;
        const values = [];
        for (const tag of tags)
            if (tag.code === code)
                values.push(tag.value);
        return new ctor(values);
    }
    /** Delete all data values. */
    clear() {
        this.values.length = 0;
    }
}
/**
 * Store data in a numeric array. The array type is defined by the class marker
 * `DTYPE` (see PORT note at the top of this module).
 */
export class TagArray extends TagList {
    // Defines the data type of the array (array.array typecode upstream).
    static DTYPE = "i";
    constructor(data) {
        super();
        this.values = data ? Array.from(data, Number) : [];
    }
    /** Replace data by `values`. */
    setValues(values) {
        this.values.length = 0;
        for (const v of values)
            this.values.push(Number(v));
    }
}
/**
 * Store vertices as a list of point rows. Vertex size is defined by the class
 * variable `VERTEX_SIZE`.
 */
export class VertexArray {
    static VERTEX_SIZE = 3;
    values;
    constructor(data) {
        const size = this.VERTEX_SIZE;
        if (data) {
            const values = Array.from(data, (row) => Array.from(row, Number));
            for (const row of values) {
                if (row.length !== size) {
                    // PORT: numpy TypeError on invalid ndarray shape.
                    throw new TypeError(`invalid data shape, expected (n, ${size}), got (n, ${row.length})`);
                }
            }
            this.values = values;
        }
        else {
            this.values = [];
        }
    }
    /** PORT: reads the (possibly overridden) static `VERTEX_SIZE`. */
    get VERTEX_SIZE() {
        return this.constructor.VERTEX_SIZE;
    }
    /** Count of vertices (`__len__`). */
    get length() {
        return this.values.length;
    }
    /** Get vertex at `index` (`__getitem__` for an integer index). */
    at(index) {
        return this.values[this._index(index)];
    }
    /** Set vertex `point` at `index` (`__setitem__`). */
    setItem(index, point) {
        this._setPoint(this._index(index), point);
    }
    /** Delete vertex at `index`, or all vertices selected by a slice. */
    delItem(index) {
        if (index instanceof Slice) {
            this._delPoints(this._slicing(index));
        }
        else {
            this._delPoints([this._index(index)]);
        }
    }
    toString() {
        return String(this.values);
    }
    /** Returns iterable of vertices (`__iter__`). */
    *[Symbol.iterator]() {
        yield* this.values;
    }
    /** Insert `point` in front of vertex at index `pos`. */
    insert(pos, point) {
        const size = this.VERTEX_SIZE;
        if (point.length !== size) {
            throw new Error(`point requires exact ${size} components.`);
        }
        const values = this.values;
        if (values.length === 0) {
            this.extend([point]);
        }
        const insPoint = Array.from(point, Number);
        // PORT: mirrors upstream's concatenation using the captured `values`
        // reference; in the empty case the preceding extend() is overwritten here.
        this.values = [...values.slice(0, pos), insPoint, ...values.slice(pos)];
    }
    /** Returns a deep copy. */
    clone() {
        const ctor = this.constructor;
        return new ctor(this.values);
    }
    /** Setup point array from iterable tags with group code `code`. */
    static fromTags(tags, code = 10) {
        const ctor = this;
        const vertices = [];
        for (const tag of tags) {
            if (tag.code === code)
                vertices.push(tag.value);
        }
        return new ctor(vertices);
    }
    _index(item) {
        return new Index(this).index(item, RangeError);
    }
    _slicing(index) {
        return new Index(this).slicing(index);
    }
    _setPoint(index, point) {
        const size = this.VERTEX_SIZE;
        if (point.length !== size) {
            throw new Error(`point requires exact ${size} components.`);
        }
        this.values[index] = Array.from(point, Number);
    }
    _delPoints(indices) {
        const delFlags = new Set(indices);
        this.values = this.values.filter((_v, i) => !delFlags.has(i));
    }
    exportDxf(tagwriter, code = 10) {
        for (const vertex of this.values) {
            tagwriter.writeTag2(code, vertex[0]);
            tagwriter.writeTag2(code + 10, vertex[1]);
            if (vertex.length > 2) {
                tagwriter.writeTag2(code + 20, vertex[2]);
            }
        }
    }
    /** Append `point`. */
    append(point) {
        if (point.length !== this.VERTEX_SIZE) {
            throw new Error(`point requires exact ${this.VERTEX_SIZE} components.`);
        }
        this.extend([point]);
    }
    /** Extend array by `points`. */
    extend(points) {
        const vertices = Array.from(points, (row) => Array.from(row, Number));
        for (const row of vertices) {
            if (row.length !== this.VERTEX_SIZE) {
                throw new Error(`points require exact ${this.VERTEX_SIZE} components.`);
            }
        }
        if (this.values.length === 0) {
            this.values = vertices;
        }
        else {
            this.values = [...this.values, ...vertices];
        }
    }
    /** Delete all vertices. */
    clear() {
        this.values = [];
    }
    /** Replace all vertices by `points`. */
    set(points) {
        const vertices = Array.from(points, (row) => Array.from(row, Number));
        for (const row of vertices) {
            if (row.length !== this.VERTEX_SIZE) {
                throw new Error(`points require exact ${this.VERTEX_SIZE} components.`);
            }
        }
        this.values = vertices;
    }
    /** Transform vertices inplace by transformation matrix `m`. */
    transform(m) {
        if (this.VERTEX_SIZE === 2 || this.VERTEX_SIZE === 3) {
            m.transformArrayInplace(this.values, this.VERTEX_SIZE);
        }
    }
}
