// created: 23.04.2018
// Copyright (c) 2018 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/tools/indexing.py — the `Index` helper used by packed tag
// containers to resolve integer and slice indices. See CONVENTIONS.md.
/**
 * PORT: Python has a built-in `slice` object with `.indices(length)`. TS has no
 * equivalent, so this small class replicates CPython's slice semantics for the
 * subset used here: `None` components (represented as `null`) and the
 * `slice.indices(length)` algorithm (PySlice_GetIndicesEx).
 */
export class Slice {
    start;
    stop;
    step;
    constructor(start = null, stop = null, step = null) {
        this.start = start;
        this.stop = stop;
        this.step = step;
    }
    /** Replicates CPython `slice.indices(length)` → `[start, stop, step]`. */
    indices(length) {
        let step = this.step ?? 1;
        if (step === 0) {
            throw new Error("slice step cannot be zero");
        }
        step = Math.trunc(step);
        const stepIsNegative = step < 0;
        const lower = stepIsNegative ? -1 : 0;
        const upper = stepIsNegative ? length - 1 : length;
        let start;
        if (this.start === null) {
            start = stepIsNegative ? upper : lower;
        }
        else {
            start = Math.trunc(this.start);
            if (start < 0) {
                start += length;
                if (start < lower)
                    start = lower;
            }
            else if (start > upper) {
                start = upper;
            }
        }
        let stop;
        if (this.stop === null) {
            stop = stepIsNegative ? lower : upper;
        }
        else {
            stop = Math.trunc(this.stop);
            if (stop < 0) {
                stop += length;
                if (stop < lower)
                    stop = lower;
            }
            else if (stop > upper) {
                stop = upper;
            }
        }
        return [start, stop, step];
    }
}
/** PORT: Python `range(start, stop, step)` materialised as a number[]. */
function range(start, stop, step) {
    const out = [];
    if (step > 0) {
        for (let i = start; i < stop; i += step)
            out.push(i);
    }
    else if (step < 0) {
        for (let i = start; i > stop; i += step)
            out.push(i);
    }
    return out;
}
export class Index {
    length;
    // PORT: Python `try: len(item) except TypeError: int(item)`. A number is
    // treated as the length; anything with a numeric `length` uses that.
    constructor(item) {
        if (typeof item === "number") {
            this.length = Math.trunc(item);
        }
        else {
            this.length = item.length;
        }
    }
    index(item, error) {
        let result;
        if (item < 0) {
            result = this.length + Math.trunc(item);
        }
        else {
            result = Math.trunc(item);
        }
        if (error && !(0 <= result && result < this.length)) {
            throw new error("index out of range");
        }
        return result;
    }
    // PORT: Python `slicing(*args)` builds `slice(*args)`. A single numeric arg is
    // the *stop* (`slice(stop)`), two args are `(start, stop)`, three are
    // `(start, stop, step)`; a `Slice` is passed through unchanged.
    slicing(...args) {
        let s;
        if (args[0] instanceof Slice) {
            s = args[0];
        }
        else if (args.length === 1) {
            s = new Slice(null, args[0], null);
        }
        else {
            const [start, stop, step] = args;
            s = new Slice(start, stop ?? null, step ?? null);
        }
        const [start, end, st] = s.indices(this.length);
        return range(start, end, st);
    }
}
