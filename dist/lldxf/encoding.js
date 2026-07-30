// Copyright (c) 2016-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/encoding.py — DXF backslash-unicode / MIF codec helpers
// and the "dxfreplace" error-handler used when encoding strings to legacy DXF
// byte streams. See CONVENTIONS.md.
//
// PORT: Python bytes -> Uint8Array. CPython implements the encoder as a codec
// error-handler (`dxf_backslash_replace`) registered under the name
// "dxfreplace" and invoked by `str.encode(encoding, errors="dxfreplace")`.
// JavaScript has no equivalent codec/error-handler machinery, so the whole
// encode path is reimplemented here: `encode()` iterates code points and applies
// the same replacement logic inline. Only the encodings the ported tests need
// are supported for ENCODING ("utf8"/"utf-8" and "ascii"); any other target
// throws (see `normalizeEncoding`) because JS TextEncoder can only emit UTF-8.
// PORT: non-global so `.test()` is stateless; upstream uses re.search / re.split.
export const BACKSLASH_UNICODE = /(\\U\+[A-Fa-f0-9]{4})/;
export const MIF_ENCODED = /(\\M\+[1-5][A-Fa-f0-9]{4})/;
// --- encode -----------------------------------------------------------------
/** Shortcut to use the correct error handler. */
export function encode(s, encoding = "utf8") {
    const enc = normalizeEncoding(encoding);
    const out = [];
    let i = 0;
    while (i < s.length) {
        const cp = s.codePointAt(i);
        const width = cp > 0xffff ? 2 : 1;
        if (canEncode(cp, enc)) {
            pushEncoded(out, cp, enc);
            i += width;
        }
        else {
            // Collect the maximal run of consecutive unencodable code points, matching
            // how CPython's codecs report one error range per run to the handler.
            const runCps = [];
            while (i < s.length) {
                const c = s.codePointAt(i);
                if (canEncode(c, enc))
                    break;
                runCps.push(c);
                i += c > 0xffff ? 2 : 1;
            }
            // PORT: `dxf_backslash_replace` returns a replacement *string* that CPython
            // re-encodes with the same codec; every such replacement is pure ASCII, so
            // we emit its bytes directly. The surrogate-escape branch returns raw bytes.
            for (const b of dxfBackslashReplace(runCps))
                out.push(b);
        }
    }
    return new Uint8Array(out);
}
function normalizeEncoding(encoding) {
    const e = encoding.toLowerCase().replace(/[-_]/g, "");
    if (e === "utf8")
        return "utf8";
    if (e === "ascii" || e === "usascii")
        return "ascii";
    // PORT: encoding to legacy codepages (cp1252, ...) is not supported by JS's
    // TextEncoder; only the encodings exercised by the ported tests are handled.
    throw new Error(`encode: unsupported target encoding "${encoding}" ` +
        `(only "utf8"/"utf-8" and "ascii" are supported in this port)`);
}
function canEncode(cp, enc) {
    if (enc === "ascii")
        return cp <= 0x7f;
    // utf8: everything encodable except lone surrogates.
    return cp < 0xd800 || cp > 0xdfff;
}
function pushEncoded(out, cp, enc) {
    if (enc === "ascii") {
        out.push(cp);
        return;
    }
    // UTF-8 encode a single (non-surrogate) code point.
    if (cp <= 0x7f) {
        out.push(cp);
    }
    else if (cp <= 0x7ff) {
        out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    }
    else if (cp <= 0xffff) {
        out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
    else {
        out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    }
}
/**
 * PORT: inlined form of CPython's `dxf_backslash_replace` error-handler. Given a
 * run of unencodable code points, returns the replacement bytes. String branches
 * produce ASCII text like `\x1f` / `\U+xxxx`; if any code point is a
 * surrogate-escape (U+DC80..U+DCFF) the whole run is delegated to the
 * surrogateescape handler (matching upstream's `return surrogate_escape(exc)`).
 */
function dxfBackslashReplace(cps) {
    const bytes = [];
    for (const x of cps) {
        if (x <= 0xff) {
            appendAscii(bytes, "\\x" + hex(x, 2));
        }
        else if (x >= 0xdc80 && x <= 0xdcff) {
            // Delegate surrogate handling to the surrogateescape handler.
            return surrogateEscapeEncode(cps);
        }
        else if (x <= 0xffff) {
            appendAscii(bytes, "\\U+" + hex(x, 4));
        }
        else {
            appendAscii(bytes, "\\U+" + hex(x, 8));
        }
    }
    return bytes;
}
/** PORT: CPython's "surrogateescape" encode error-handler over a code-point run. */
function surrogateEscapeEncode(cps) {
    const bytes = [];
    for (const x of cps) {
        if (x >= 0xdc80 && x <= 0xdcff) {
            bytes.push(x - 0xdc00);
        }
        else {
            // Matches CPython raising UnicodeEncodeError for a non-escapable char.
            throw new Error(`surrogateescape: can't encode code point U+${hex(x, 4).toUpperCase()}`);
        }
    }
    return bytes;
}
function appendAscii(bytes, s) {
    for (let i = 0; i < s.length; i++)
        bytes.push(s.charCodeAt(i));
}
function hex(x, width) {
    return x.toString(16).padStart(width, "0");
}
// --- DXF \U+xxxx unicode -----------------------------------------------------
/** Returns ``true`` if string `s` contains ``\\U+xxxx`` encoded characters. */
export function hasDxfUnicode(s) {
    return BACKSLASH_UNICODE.test(s);
}
/** Decode ``\\U+xxxx`` encoded characters. */
export function decodeDxfUnicode(s) {
    return s
        .split(BACKSLASH_UNICODE)
        .map((part) => decodePart(part))
        .join("");
}
function decodePart(s) {
    if (s.startsWith("\\U+")) {
        return String.fromCodePoint(parseInt(s.slice(3), 16));
    }
    return s;
}
// --- MIF \M+cxxxx encoding ---------------------------------------------------
/** Returns ``true`` if string `s` contains MIF encoded (``\\M+cxxxx``) characters. */
export function hasMifEncoding(s) {
    return MIF_ENCODED.test(s);
}
/** Decode MIF encoded characters ``\\M+cxxxx``. */
export function decodeMifToUnicode(s) {
    return s
        .split(MIF_ENCODED)
        .map((part) => decodeMifPart(part))
        .join("");
}
// See https://docs.intellicad.org/files/oda/2021_11/oda_drawings_docs/frames.html?frmname=topic&frmfile=FontHandling.html
export const MIF_CODE_PAGE = {
    "1": "cp932", // Japanese (Shift-JIS)
    "2": "cp950", // Traditional Chinese (Big 5)
    "3": "cp949", // Wansung (KS C-5601-1987)
    "4": "cp1391", // Johab (KS C-5601-1992)
    "5": "cp936", // Simplified Chinese (GB 2312-80)
};
// PORT: map the MIF codepage names to TextDecoder labels. cp1391 (Johab) has no
// TextDecoder equivalent; like CPython's `except Exception: pass` fallback, a
// failed lookup leaves the input part unchanged.
const MIF_TO_TEXTDECODER = {
    cp932: "shift_jis",
    cp950: "big5",
    cp949: "euc-kr",
    cp936: "gbk",
};
function decodeMifPart(s) {
    if (s.startsWith("\\M+")) {
        try {
            const codePage = MIF_CODE_PAGE[s[3]];
            const label = codePage ? MIF_TO_TEXTDECODER[codePage] : undefined;
            if (!label)
                throw new Error(`unsupported MIF codepage: ${codePage}`);
            const byteData = unhexlify(s.slice(4));
            return new TextDecoder(label, { fatal: true }).decode(byteData);
        }
        catch {
            // fall through
        }
    }
    return s;
}
function unhexlify(hexStr) {
    if (hexStr.length % 2 !== 0)
        throw new Error("Odd-length string");
    const out = new Uint8Array(hexStr.length / 2);
    for (let i = 0; i < out.length; i++) {
        const byte = parseInt(hexStr.substr(i * 2, 2), 16);
        if (Number.isNaN(byte))
            throw new Error("Non-hexadecimal digit found");
        out[i] = byte;
    }
    return out;
}
