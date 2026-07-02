// Purpose: compiler for line type definitions
// Copyright (c) 2018-2021, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/tools/complex_ltype.py — tokenizer/parser/compiler for complex
// line type definitions. See CONVENTIONS.md.
//
// Auszug acadlt.lin
//
// *RAND,Rand __ __ . __ __ . __ __ . __ __ . __ __ .
// A,.5,-.25,.5,-.25,0,-.25
// *GRENZE1,Grenze rund ----0-----0----0-----0----0-----0--
// A,.25,-.1,[CIRC1,ltypeshp.shx,x=-.1,s=.1],-.1,1
// *HEISSWASSERLEITUNG,Heißwasserleitung ---- HW ---- HW ---- HW ----
// A,.5,-.2,["HW",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.2

import { DXFValueError, DXFTableEntryError } from "../lldxf/const.js";
import { DXFTag } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";

// PORT: `Token = Union[str, float, list]`. The list form is a "sublist" whose
// elements are strings and floats (plus an int shape index for SHAPE parts).
type SubToken = string | number;
export type Token = string | number | SubToken[];

// PORT: `pyFloat`/`pyInt` — Python's `float()`/`int()` string conversions,
// replicated locally (the versions in tagger.ts / types.ts are not exported).
function pyFloat(s: string): number {
  const t = s.trim();
  if (t === "") {
    throw new DXFValueError(`could not convert string to float: '${s}'`);
  }
  if (/^[+-]?(inf|infinity)$/i.test(t)) {
    return t.startsWith("-") ? -Infinity : Infinity;
  }
  if (/^[+-]?nan$/i.test(t)) return NaN;
  const n = Number(t.replace(/_/g, ""));
  if (Number.isNaN(n)) {
    throw new DXFValueError(`could not convert string to float: '${s}'`);
  }
  return n;
}

function pyInt(s: string): number {
  const t = s.trim();
  if (!/^[+-]?[0-9](_?[0-9])*$/.test(t)) {
    throw new DXFValueError(`invalid literal for int() with base 10: '${s}'`);
  }
  return parseInt(t.replace(/_/g, ""), 10);
}

/**
 * PORT: minimal structural view of the (not-yet-ported, phase 4) `Drawing`
 * document and its `styles` table, capturing only what `complexLtypeTags`
 * needs. Replace with the real `Drawing` type once tables land.
 */
interface StyleEntry {
  dxf: { handle: string };
}
interface StylesTable {
  getShx(font: string): StyleEntry;
  get(font: string): StyleEntry;
  // PORT: property form (not a method) so `new` is a plain member name and not
  // parsed as a TS construct signature.
  new: (font: string) => StyleEntry;
}
export interface DrawingLike {
  styles: StylesTable;
}

/**
 * Compiles line type definitions like 'A,.5,-.25,.5,-.25,0,-.25' or
 * 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25' into DXFTags().
 *
 * PORT: upstream annotates the return type as `Sequence[DXFTag]`, but the list
 * actually mixes `DXFTag` (dash lengths, code 49) with `ComplexLineTypePart`
 * objects (for the `[...]` sublists), reflected here in the element type.
 */
export function linCompiler(
  definition: string,
): Array<DXFTag | ComplexLineTypePart> {
  // 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25'
  // ['A', .5, -.2, ['TEXT', 'GAS', 'STANDARD', 's', .1, 'u', 0.0, 'x', -.1, 'y', -.05], -.25]
  const tags: Array<DXFTag | ComplexLineTypePart> = [];
  for (const token of linParser(definition)) {
    if (token === "A") {
      continue;
    } else if (typeof token === "number") {
      // Dash, dot or space length (one entry per element)
      tags.push(new DXFTag(49, token));
    } else if (Array.isArray(token)) {
      tags.push(compileComplexDefinition(token));
    }
  }
  return tags;
}

export class ComplexLineTypePart {
  type: string;
  value: string | number;
  font: string;
  tags: Tags;

  constructor(type_: string, value: string | number, font = "STANDARD") {
    this.type = type_;
    this.value = value;
    this.font = font;
    this.tags = new Tags();
  }

  complexLtypeTags(doc: DrawingLike | null): DXFTag[] {
    const getFontHandle = (): string => {
      let font: StyleEntry;
      if (this.type === "SHAPE") {
        // Create new shx or returns existing entry:
        font = doc!.styles.getShx(this.font);
      } else {
        try {
          // Case insensitive search for text style:
          font = doc!.styles.get(this.font);
        } catch (e) {
          if (e instanceof DXFTableEntryError) {
            font = doc!.styles.new(this.font);
          } else {
            throw e;
          }
        }
      }
      return font.dxf.handle;
    };

    // Note: AutoCAD/BricsCAD do NOT report an error or even crash, if the
    // text style handle is invalid!
    let handle: string;
    if (doc !== null) {
      handle = getFontHandle();
    } else {
      handle = "0";
    }
    const tags: DXFTag[] = [];
    if (this.type === "TEXT") {
      tags.push(new DXFTag(74, 2));
      tags.push(new DXFTag(75, 0));
    } else {
      // SHAPE
      tags.push(new DXFTag(74, 4));
      tags.push(new DXFTag(75, this.value));
    }
    tags.push(new DXFTag(340, handle));
    for (const tag of this.tags) tags.push(tag);
    if (this.type === "TEXT") {
      tags.push(new DXFTag(9, this.value));
    }
    return tags;
  }
}

export const CMD_CODES: Record<string, number> = {
  s: 46, // scaling factor
  r: 50, // rotation angle, r == u
  u: 50, // rotation angle
  x: 44, // shift x units = parallel to line direction
  y: 45, // shift y units = normal to line direction
};

export function compileComplexDefinition(
  tokens: SubToken[],
): ComplexLineTypePart {
  const part = new ComplexLineTypePart(
    tokens[0] as string,
    tokens[1] as string | number,
    tokens[2] as string,
  );
  const commands = tokens.slice(3).reverse();
  const params: Record<number, DXFTag> = {};
  while (commands.length) {
    const cmd = commands.pop() as string;
    const value = commands.pop();
    const code = CMD_CODES[cmd] ?? 0;
    params[code] = new DXFTag(code, value);
  }

  for (const code of [46, 50, 44, 45]) {
    const tag = params[code] ?? new DXFTag(code, 0.0);
    part.tags.push(tag);
  }
  return part;
}

export function linParser(definition: string): Token[] {
  const bag: Token[] = [];
  let sublist: SubToken[] | null = null;
  let first = true;
  for (const token of linTokenizer(definition)) {
    if (token === "A" && first) {
      bag.push(token);
      first = false;
      continue;
    }

    try {
      const value = pyFloat(token); // only outside of TEXT or SHAPE definition
      bag.push(value);
      continue;
    } catch (e) {
      if (!(e instanceof DXFValueError)) throw e;
      // fall through (Python: except ValueError: pass)
    }

    if (token.startsWith("[")) {
      if (sublist !== null) {
        throw new DXFValueError(`Complex line type error. ${definition}`);
      }
      sublist = [];
      if (token.startsWith('["')) {
        sublist.push("TEXT");
        // text without surrounding '["' and '"'
        sublist.push(token.slice(2, -1));
      } else {
        sublist.push("SHAPE");
        try {
          sublist.push(pyInt(token.slice(1))); // shape index! required
        } catch (e) {
          if (e instanceof DXFValueError) {
            throw new DXFValueError(
              "Complex line type with shapes requires shape index not shape name!",
            );
          }
          throw e;
        }
      }
    } else {
      const _token = rstrip(token, "]");
      const subtokens = _token.split("=");
      if (subtokens.length === 2) {
        sublist!.push(subtokens[0]!.toLowerCase());
        sublist!.push(pyFloat(subtokens[1]!));
      } else {
        sublist!.push(_token);
      }
    }
    if (token.endsWith("]")) {
      if (sublist === null) {
        throw new DXFValueError(`Complex line type error. ${definition}`);
      }
      bag.push(sublist);
      sublist = null;
    }
  }
  return bag;
}

// PORT: Python `str.rstrip(chars)` strips a set of trailing characters.
function rstrip(s: string, chars: string): string {
  let end = s.length;
  while (end > 0 && chars.includes(s[end - 1]!)) end--;
  return s.slice(0, end);
}

export function* linTokenizer(definition: string): IterableIterator<string> {
  let token = "";
  let escape = false;
  for (const char of definition) {
    if (char === "," && !escape) {
      yield token.trim();
      token = "";
      continue;
    }
    token += char;
    if (char === '"') {
      escape = !escape;
    }
  }
  if (escape) {
    throw new DXFValueError(`Line type parsing error: '${definition}'`);
  }
  if (token) {
    yield token.trim();
  }
}
