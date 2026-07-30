import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
export declare enum OpCode {
    replace = 1,
    delete = 2,
    insert = 3,
    equal = 4
}
export type Operation = readonly [OpCode, number, number, number, number];
/** PORT: `round(d, ndigits)` uses banker's rounding, hence `pyRound`. */
export declare function roundTags(tags: Tags, ndigits: number): IterableIterator<DXFTag>;
export declare function diffTags(a: Tags, b: Tags, ndigits?: number): IterableIterator<Operation>;
/**
 * PORT: upstream `print_diff` writes to stdout. This returns the rendered lines
 * so callers can print or assert on them.
 */
export declare function diffReport(a: Tags, b: Tags, operations: Iterable<Operation>): string[];
/** Prints the tag diff of `a` and `b` to the console. */
export declare function printDiff(a: Tags, b: Tags, operations: Iterable<Operation>): void;
