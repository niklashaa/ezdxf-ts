/**
 * PORT: Python has a built-in `slice` object with `.indices(length)`. TS has no
 * equivalent, so this small class replicates CPython's slice semantics for the
 * subset used here: `None` components (represented as `null`) and the
 * `slice.indices(length)` algorithm (PySlice_GetIndicesEx).
 */
export declare class Slice {
    readonly start: number | null;
    readonly stop: number | null;
    readonly step: number | null;
    constructor(start?: number | null, stop?: number | null, step?: number | null);
    /** Replicates CPython `slice.indices(length)` → `[start, stop, step]`. */
    indices(length: number): [number, number, number];
}
export declare class Index {
    length: number;
    constructor(item: number | {
        length: number;
    });
    index(item: number, error?: new (msg: string) => Error): number;
    slicing(...args: [Slice] | [number] | [number, number?, number?]): number[];
}
