//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/tokenizer.py
//
// PORT: Python `bytes` are `Uint8Array` here. `Command.args` is a sequence of
// byte strings (`Uint8Array[]`); the number parsers in `interpreter.ts`
// ASCII-decode them exactly like Python `float(bytes)` / `int(bytes)`.
import { pyRound } from "../../python.js";
/** A single HPGL/2 command: two-letter `name` plus raw byte-string `args`. */
export class Command {
    name;
    args;
    constructor(name, args) {
        this.name = name;
        this.args = args;
    }
    // NamedTuple destructuring `for name, args in commands` -> iterable of [name, args]
    *[Symbol.iterator]() {
        yield this.name;
        yield this.args;
    }
}
export const ESCAPE = 27;
export const SEMICOLON = ";".charCodeAt(0);
export const PERCENT = "%".charCodeAt(0);
export const MINUS = "-".charCodeAt(0);
export const QUOTE_CHAR = '"'.charCodeAt(0);
export const CHAR_A = "A".charCodeAt(0);
export const CHAR_B = "B".charCodeAt(0);
export const CHAR_Z = "Z".charCodeAt(0);
export const DEFAULT_TEXT_TERMINATOR = 3;
// Enter HPGL/2 mode commands
// b"%-0B",  # ??? not documented (assumption)
// b"%-1B",  # ??? not documented (really exist)
// b"%-2B",  # ??? not documented (assumption)
// b"%-3B",  # ??? not documented (assumption)
// b"%0B",  # documented in the HPGL2 reference by HP
// b"%1B",  # documented
// b"%2B",  # documented
// b"%3B",  # documented
export function getEnterHpgl2ModeCommandLength(s, i) {
    // Python catches IndexError; TS out-of-range indexing yields `undefined`,
    // and the numeric comparisons below are then false, matching that behavior.
    if (s[i] !== ESCAPE) {
        return 0;
    }
    if (s[i + 1] !== PERCENT) {
        return 0;
    }
    let length = 4;
    if (s[i + 2] === MINUS) {
        i += 1;
        length = 5;
    }
    // 0, 1, 2 or 3 + "B"
    const c = s[i + 2];
    if (c !== undefined && 47 < c && c < 52 && s[i + 3] === CHAR_B) {
        return length;
    }
    return 0;
}
const KNOWN_START_SEQUENCES = [
    "BPIN",
    "BP;IN",
    "INPS",
    "IN;PS",
    "INDF",
    "IN;DF",
].map(asciiBytes);
export function hasKnownStartSequence(b) {
    for (const startSequence of KNOWN_START_SEQUENCES) {
        if (bytesStartsWith(b, startSequence)) {
            return true;
        }
    }
    return false;
}
export function findHpgl2EntryPoint(s, start) {
    // PORT: The pinned upstream tokenizer.py has a regression here — it does
    // `s.index(b"%", start)` (search for PERCENT), which makes `get_enter…`
    // (correctly) fail every time because that index points at "%", not the ESC.
    // The COMPILED bytecode shipped alongside it (tokenizer.cpython-313.pyc) and
    // the upstream test suite both search for the 2-byte sequence b"\x1b%"
    // (ESC + PERCENT), so `index` lands on the ESC and `getEnterHpgl2ModeCommandLength`
    // succeeds. We port the authoritative compiled behavior.
    while (true) {
        const index = bytesIndexOfSeq2(s, ESCAPE, PERCENT, start);
        if (index === -1) {
            return s.length;
        }
        const length = getEnterHpgl2ModeCommandLength(s, index);
        if (length) {
            return index + length;
        }
        start += 2;
    }
}
/**
 * Low level plot file parser, extracts the HPGL/2 from the byte stream `s`.
 *
 * .. Important::
 *
 *     This parser expects the "Enter HPGL/2 mode" escape sequence to recognize
 *     HPGL/2 commands. The sequence looks like this: ``[ESC]%1B``, multiple
 *     variants of this sequence are supported.
 */
export function hpgl2Commands(s) {
    let textTerminator = DEFAULT_TEXT_TERMINATOR;
    const length = s.length;
    function findTerminator(i) {
        while (i < length) {
            const c = s[i];
            if (c === QUOTE_CHAR) {
                i = findMark(i + 1, QUOTE_CHAR);
            }
            else if ((CHAR_A <= c && c <= CHAR_Z) || c === SEMICOLON || c === ESCAPE) {
                break;
            }
            i += 1;
        }
        return i;
    }
    function findMark(i, mark) {
        while (i < length && s[i] !== mark) {
            i += 1;
        }
        return i + 1;
    }
    function appendCommand(b) {
        if (b[0] === CHAR_D && b[1] === CHAR_T) {
            // b[:2] == b"DT"
            if (b.length > 2) {
                textTerminator = b[2];
            }
            else {
                textTerminator = DEFAULT_TEXT_TERMINATOR;
            }
        }
        else {
            commands.push(makeCommand(b));
        }
    }
    const commands = [];
    let index;
    if (hasKnownStartSequence(s)) {
        index = 0;
    }
    else {
        index = findHpgl2EntryPoint(s, 0);
    }
    while (index < length) {
        const char = s[index];
        const start = index;
        if (char === ESCAPE) {
            // HPGL/2 does not use escape sequences, whatever this sequence is,
            // HPGL/2 mode was left. Find next entry point into HPGL/2 mode:
            index = findHpgl2EntryPoint(s, index);
            continue;
        }
        if (char <= 32) {
            // skip all white space and control chars between commands
            index += 1;
            continue;
        }
        const indexPlus2 = index + 2;
        if (indexPlus2 >= length) {
            appendCommand(s.subarray(index));
            break;
        }
        const command = s.subarray(start, indexPlus2);
        if (bytesEquals2(command, CHAR_P, CHAR_E)) {
            // b"PE"
            index = findMark(indexPlus2, SEMICOLON);
            index -= 1; // exclude terminator ";" from command args
        }
        else if (bytesEquals2(command, CHAR_L, CHAR_B)) {
            // b"LB"
            index = findMark(indexPlus2, textTerminator);
            // include special terminator in command args,
            // otherwise the parser is confused
        }
        else {
            index = findTerminator(indexPlus2);
        }
        appendCommand(s.subarray(start, index));
        if (index < length && s[index] === SEMICOLON) {
            index += 1;
        }
    }
    return commands;
}
const CHAR_D = "D".charCodeAt(0);
const CHAR_T = "T".charCodeAt(0);
const CHAR_P = "P".charCodeAt(0);
const CHAR_E = "E".charCodeAt(0);
const CHAR_L = "L".charCodeAt(0);
const COMMA = ",".charCodeAt(0);
export function makeCommand(cmd) {
    if (cmd.length === 0) {
        return new Command("NOOP", []);
    }
    const name = decodeAscii(cmd.subarray(0, 2));
    let args;
    if (name === "PE") {
        args = [cmd.subarray(2).filter((c) => c > 32)];
    }
    else {
        args = bytesSplit(cmd.subarray(2), COMMA);
    }
    return new Command(name, args);
}
export function fractionalBits(decimalPlaces) {
    return pyRound(decimalPlaces * 3.33);
}
export function peEncode(value, fracBits = 0, base = 64) {
    let x;
    if (fracBits) {
        value *= 1 << fracBits;
        x = pyRound(value);
    }
    else {
        x = pyRound(value);
    }
    if (x >= 0) {
        x *= 2;
    }
    else {
        x = Math.abs(x) * 2 + 1;
    }
    const chars = [];
    while (x >= base) {
        const r = x % base;
        x = Math.floor(x / base);
        chars.push(63 + r);
    }
    if (base === 64) {
        chars.push(191 + x);
    }
    else {
        chars.push(95 + x);
    }
    return Uint8Array.from(chars);
}
export function peDecode(s, fracBits = 0, base = 64, start = 0) {
    let factors = [];
    function decode() {
        factors.reverse();
        let x = 0;
        for (const f of factors) {
            x = x * base + f;
        }
        factors = [];
        if (x & 1) {
            x = -(x - 1);
        }
        x = x >> 1;
        return x;
    }
    const n = 1 << fracBits;
    const terminator = base === 64 ? 191 : 95;
    const values = [];
    for (let index = start; index < s.length; index++) {
        const value = s[index];
        if (value < 63) {
            return [values, index];
        }
        if (value >= terminator) {
            factors.push(value - terminator);
            const x = decode();
            if (fracBits) {
                values.push(x / n);
            }
            else {
                values.push(x);
            }
        }
        else {
            factors.push(value - 63);
        }
    }
    return [values, s.length];
}
// --- byte helpers -----------------------------------------------------------
function asciiBytes(s) {
    const out = new Uint8Array(s.length);
    for (let i = 0; i < s.length; i++) {
        out[i] = s.charCodeAt(i);
    }
    return out;
}
function decodeAscii(b) {
    let s = "";
    for (const c of b) {
        s += String.fromCharCode(c);
    }
    return s;
}
function bytesStartsWith(b, prefix) {
    if (b.length < prefix.length) {
        return false;
    }
    for (let i = 0; i < prefix.length; i++) {
        if (b[i] !== prefix[i]) {
            return false;
        }
    }
    return true;
}
/** Index of the first `[c0, c1]` 2-byte sequence at/after `start`, else -1. */
function bytesIndexOfSeq2(s, c0, c1, start) {
    for (let i = start; i < s.length - 1; i++) {
        if (s[i] === c0 && s[i + 1] === c1) {
            return i;
        }
    }
    return -1;
}
function bytesEquals2(b, c0, c1) {
    return b.length === 2 && b[0] === c0 && b[1] === c1;
}
function bytesSplit(b, sep) {
    const parts = [];
    let start = 0;
    for (let i = 0; i < b.length; i++) {
        if (b[i] === sep) {
            parts.push(b.subarray(start, i));
            start = i + 1;
        }
    }
    parts.push(b.subarray(start));
    return parts;
}
