//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/tools/debug.py — helpers to render integer bit-masks as aligned
// strings for debugging. See CONVENTIONS.md.

/**
 * Groups the characters of `s` into blocks of `n`, separated by `sep`, counting
 * from the right (least significant end for bit strings).
 */
export function groupChars(s: string, n = 4, sep = "-"): string {
  const chars: string[] = [];
  const reversed = Array.from(s).reverse();
  reversed.forEach((char, index) => {
    if (index % n === 0) {
      chars.push(sep);
    }
    chars.push(char);
  });
  if (chars.length) {
    chars.reverse();
    chars.pop();
    return chars.join("");
  }
  return "";
}

/**
 * Returns the three aligned strings (bit-index tens, bit-index ones, and the
 * binary value) used to visualise the bits of `value`. Supported bases: 10, 16.
 */
export function bitmaskStrings(value: number, base = 10, sep = "-"): string[] {
  let top: string;
  let bottom: string;
  if (base === 10) {
    top = "3322-2222-2222-1111-1111-1100-0000-0000";
    bottom = "1098-7654-3210-9876-5432-1098-7654-3210";
  } else if (base === 16) {
    top = "1111-1111-1111-1111-0000-0000-0000-0000";
    bottom = "FEDC-BA98-7654-3210-FEDC-BA98-7654-3210";
  } else {
    // PORT: Python raises `ValueError`; outside DXF context → native Error.
    throw new Error(`invalid base ${base}, valid bases: 10, 16`);
  }
  top = top.replaceAll("-", sep);
  bottom = bottom.replaceAll("-", sep);
  const l0 = top.length;
  // PORT: Python `bin(value)[2:]` — the binary digits without the "0b" prefix.
  const binStr = groupChars(value.toString(2), 4, sep);
  const l1 = binStr.length;
  return [top.slice(l0 - l1), bottom.slice(l0 - l1), binStr];
}

/**
 * PORT: upstream `print_bitmask` writes to stdout. This returns the rendered
 * lines instead, so callers can print or assert on them without capturing
 * stdout.
 */
export function bitmaskReport(value: number, base = 10, sep = "-"): string[] {
  const lines = bitmaskStrings(value, base, sep);
  const dividerLine = "=".repeat(Math.max(...lines.map((l) => l.length)) + 4);
  return [
    dividerLine,
    "x0 :" + lines[0],
    "0x :" + lines[1],
    dividerLine,
    "bin:" + lines[2],
  ];
}

/** Prints the bit-mask visualisation of `value` to the console. */
export function printBitmask(
  value: number,
  { base = 10, sep = "-" }: { base?: number; sep?: string } = {},
): void {
  console.log(bitmaskReport(value, base, sep).join("\n"));
}
