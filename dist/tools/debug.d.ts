/**
 * Groups the characters of `s` into blocks of `n`, separated by `sep`, counting
 * from the right (least significant end for bit strings).
 */
export declare function groupChars(s: string, n?: number, sep?: string): string;
/**
 * Returns the three aligned strings (bit-index tens, bit-index ones, and the
 * binary value) used to visualise the bits of `value`. Supported bases: 10, 16.
 */
export declare function bitmaskStrings(value: number, base?: number, sep?: string): string[];
/**
 * PORT: upstream `print_bitmask` writes to stdout. This returns the rendered
 * lines instead, so callers can print or assert on them without capturing
 * stdout.
 */
export declare function bitmaskReport(value: number, base?: number, sep?: string): string[];
/** Prints the bit-mask visualisation of `value` to the console. */
export declare function printBitmask(value: number, { base, sep }?: {
    base?: number;
    sep?: string;
}): void;
