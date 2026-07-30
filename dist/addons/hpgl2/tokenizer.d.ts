/** A single HPGL/2 command: two-letter `name` plus raw byte-string `args`. */
export declare class Command {
    readonly name: string;
    readonly args: readonly Uint8Array[];
    constructor(name: string, args: readonly Uint8Array[]);
    [Symbol.iterator](): IterableIterator<string | readonly Uint8Array[]>;
}
export declare const ESCAPE = 27;
export declare const SEMICOLON: number;
export declare const PERCENT: number;
export declare const MINUS: number;
export declare const QUOTE_CHAR: number;
export declare const CHAR_A: number;
export declare const CHAR_B: number;
export declare const CHAR_Z: number;
export declare const DEFAULT_TEXT_TERMINATOR = 3;
export declare function getEnterHpgl2ModeCommandLength(s: Uint8Array, i: number): number;
export declare function hasKnownStartSequence(b: Uint8Array): boolean;
export declare function findHpgl2EntryPoint(s: Uint8Array, start: number): number;
/**
 * Low level plot file parser, extracts the HPGL/2 from the byte stream `s`.
 *
 * .. Important::
 *
 *     This parser expects the "Enter HPGL/2 mode" escape sequence to recognize
 *     HPGL/2 commands. The sequence looks like this: ``[ESC]%1B``, multiple
 *     variants of this sequence are supported.
 */
export declare function hpgl2Commands(s: Uint8Array): Command[];
export declare function makeCommand(cmd: Uint8Array): Command;
export declare function fractionalBits(decimalPlaces: number): number;
export declare function peEncode(value: number, fracBits?: number, base?: number): Uint8Array;
export declare function peDecode(s: Uint8Array, fracBits?: number, base?: number, start?: number): [number[], number];
