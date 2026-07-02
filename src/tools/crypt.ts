// Port of upstream/src/ezdxf/tools/crypt.py
// Purpose: decode/encode DXF proprietary data (SAT format "encryption")
// Copyright (c) 2014-2018, Manfred Moitzi
// License: MIT License

const _decodeTable = new Map<number, string>([
  [0x20, " "],
  [0x40, "_"],
  [0x5f, "@"],
]);
for (let c = 0x41; c < 0x5f; c++) {
  _decodeTable.set(c, String.fromCharCode(0x41 + (0x5e - c))); // 0x5E -> 'A', 0x5D -> 'B', ...
}

/** Decode the Standard ACIS Text (SAT) format "encrypted" by AutoCAD. */
export function* decode(textLines: Iterable<string>): IterableIterator<string> {
  for (const line of textLines) {
    yield _decode(line);
  }
}

function _decode(text: string): string {
  const dectab = _decodeTable;
  const s: string[] = [];
  let skip = false;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (skip) {
      skip = false;
      continue;
    }
    if (dectab.has(c)) {
      s.push(dectab.get(c)!);
      skip = c === 0x5e; // skip space after 'A'
    } else {
      s.push(String.fromCharCode(c ^ 0x5f));
    }
  }
  return s.join("");
}

const _encodeTable = new Map<string, string>([
  [" ", " "], // 0x20
  ["_", "@"], // 0x40
  ["@", "_"], // 0x5F
]);
for (let c = 0x41; c < 0x5f; c++) {
  _encodeTable.set(String.fromCharCode(c), String.fromCharCode(0x5e - (c - 0x41))); // 0x5E -> 'A', 'B' -> 0x5D, ...
}

/** Encode the Standard ACIS Text (SAT) format by AutoCAD "encryption" algorithm. */
export function* encode(textLines: Iterable<string>): IterableIterator<string> {
  for (const line of textLines) {
    yield _encode(line);
  }
}

function _encode(text: string): string {
  const enctab = _encodeTable;
  const s: string[] = [];
  for (const c of text) {
    if (enctab.has(c)) {
      s.push(enctab.get(c)!);
      if (c === "A") {
        s.push(" "); // append a space for an 'A' -> cryptography
      }
    } else {
      s.push(String.fromCharCode(c.charCodeAt(0) ^ 0x5f));
    }
  }
  return s.join("");
}
