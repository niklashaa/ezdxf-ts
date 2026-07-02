// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/header.py — the HEADER section. See CONVENTIONS.md.

import {
  DXF12,
  LATEST_DXF_VERSION,
  DXFStructureError,
  DXFValueError,
  DXFKeyError,
} from "../lldxf/const.js";
import { Tags, groupTags } from "../lldxf/tags.js";
import { DXFTag, strtag, type TagTuple } from "../lldxf/types.js";
import { headerValidator } from "../lldxf/validator.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import {
  HEADER_VAR_MAP,
  versionSpecificGroupCode,
} from "./headervars.js";

// PORT: logging.getLogger("ezdxf"). The `info` messages are not observed by the
// test suite; modelled as a no-op logger.
const logger = {
  info(_msg: string): void {},
};

const MIN_HEADER_TEXT = `  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1009
  9
$DWGCODEPAGE
  3
ANSI_1252
  9
$HANDSEED
  5
FF
`;

// Additional variables may be stored as DICTIONARYVAR in the OBJECTS
// section in the DICTIONARY "AcDbVariableDictionary" of the root dict.
// - CANNOSCALE
// - CENTEREXE
// - CENTERLTYPEFILE
// - CETRANSPARENCY
// - CMLEADERSTYLE
// - CTABLESTYLE
// - CVIEWDETAILSTYLE
// - CVIEWSECTIONSTYLE
// - LAYEREVAL
// - LAYERNOTIFY
// - LIGHTINGUNITS
// - MSLTSCALE

/**
 * The CustomVars class stores custom properties in the DXF header as
 * $CUSTOMPROPERTYTAG and $CUSTOMPROPERTY values. Custom properties require DXF
 * R2004 or later, `ezdxf` can create custom properties for older DXF versions
 * as well, but AutoCAD will not show that properties.
 */
export class CustomVars {
  readonly properties: Array<[string, string]> = [];

  /** Count of custom properties. */
  get length(): number {
    return this.properties.length;
  }

  /** Iterate over all custom properties as `(tag, value)` tuples. */
  *[Symbol.iterator](): IterableIterator<readonly [string, string]> {
    yield* this.properties;
  }

  /** Remove all custom properties. */
  clear(): void {
    this.properties.length = 0;
  }

  /** Add custom property as `(tag, value)` tuple. */
  append(tag: string, value: string): void {
    // custom properties always stored as strings
    this.properties.push([tag, String(value)]);
  }

  /** Returns the value of the first custom property `tag`. */
  get(tag: string, defaultValue: string | null = null): string | null {
    for (const [key, value] of this.properties) {
      if (key === tag) {
        return value;
      }
    }
    return defaultValue;
  }

  /** Returns `true` if custom property `tag` exists. */
  hasTag(tag: string): boolean {
    return this.get(tag) !== null;
  }

  /**
   * Removes the first occurrence of custom property `tag`, removes all
   * occurrences if `all` is `true`.
   *
   * @throws DXFValueError if `tag` does not exist.
   */
  remove(tag: string, all = false): void {
    let foundTag = false;
    // PORT: upstream mutates `self.properties` while iterating it; iterate a
    // snapshot to get the same observable result for the tested (all=false)
    // path and a sane result for all=true.
    for (const item of [...this.properties]) {
      if (item[0] === tag) {
        const idx = this.properties.indexOf(item);
        if (idx !== -1) this.properties.splice(idx, 1);
        foundTag = true;
        if (!all) {
          return;
        }
      }
    }
    if (!foundTag) {
      throw new DXFValueError(`Tag '${tag}' does not exist`);
    }
  }

  /**
   * Replaces the value of the first custom property `tag` by a new `value`.
   *
   * @throws DXFValueError if `tag` does not exist.
   */
  replace(tag: string, value: string): void {
    const properties = this.properties;
    for (let index = 0; index < properties.length; index++) {
      const name = properties[index]![0];
      if (name === tag) {
        properties[index] = [name, value];
        return;
      }
    }
    throw new DXFValueError(`Tag '${tag}' does not exist`);
  }

  /** Exports custom properties as DXF tags. (internal API) */
  write(tagwriter: AbstractTagWriter): void {
    for (const [tag, value] of this.properties) {
      const s = `  9\n$CUSTOMPROPERTYTAG\n  1\n${tag}\n  9\n$CUSTOMPROPERTY\n  1\n${value}\n`;
      tagwriter.writeStr(s);
    }
  }
}

/** PORT: upstream module-level `default_vars()` returns an OrderedDict. */
function defaultVars(): Map<string, HeaderVar> {
  const vars = new Map<string, HeaderVar>();
  for (const vardef of HEADER_VAR_MAP.values()) {
    vars.set(vardef.name, new HeaderVar(new DXFTag(vardef.code, vardef.default)));
  }
  return vars;
}

export class HeaderSection {
  static readonly MIN_HEADER_TAGS = Tags.fromText(MIN_HEADER_TEXT);
  static readonly name = "HEADER";

  // PORT: upstream OrderedDict; a JS Map preserves insertion order.
  hdrvars: Map<string, HeaderVar> = new Map();
  customVars: CustomVars = new CustomVars();

  /**
   * Constructor to generate header variables loaded from DXF files (untrusted
   * environment).
   *
   * @param tags DXF tags as Tags() or ExtendedTags()
   * (internal API)
   */
  static load(tags?: Iterable<DXFTag>): HeaderSection {
    if (tags === undefined) {
      // create default header — files without a header have the default
      // version: R12
      return HeaderSection.new(DXF12);
    }
    const section = new HeaderSection();
    section.loadTags(tags);
    return section;
  }

  static new(dxfversion: string = LATEST_DXF_VERSION): HeaderSection {
    const section = new HeaderSection();
    section.hdrvars = defaultVars();
    section.set("$ACADVER", dxfversion);
    return section;
  }

  /**
   * Constructor to generate header variables loaded from DXF files (untrusted
   * environment).
   */
  loadTags(tags: Iterable<DXFTag>): void {
    // PORT: `iter(tags) or iter(MIN_HEADER_TAGS)` — a Python iterator is always
    // truthy, so the fallback is dead code; the input iterator is used as-is.
    const _tags = tags[Symbol.iterator]();
    const sectionTag = _tags.next().value as DXFTag;
    const nameTag = _tags.next().value as DXFTag;

    if (
      !(sectionTag instanceof DXFTag && sectionTag.isEqual([0, "SECTION"])) ||
      !(nameTag instanceof DXFTag && nameTag.isEqual([2, "HEADER"]))
    ) {
      throw new DXFStructureError(
        "Critical structure error in HEADER section.",
      );
    }

    const groups = groupTags(
      headerValidator(iterFrom(_tags)),
      9,
    );
    const customPropertyStack: unknown[] = []; // collect $CUSTOMPROPERTY/TAG
    for (const group of groups) {
      const name = group[0]!.value as string;
      const value = group[1]!;
      if (name === "$CUSTOMPROPERTYTAG" || name === "$CUSTOMPROPERTY") {
        customPropertyStack.push(value.value);
      } else {
        this.hdrvars.set(name, new HeaderVar(value));
      }
    }

    customPropertyStack.reverse();
    while (customPropertyStack.length) {
      const tag = customPropertyStack.pop();
      if (customPropertyStack.length === 0) break; // internal IndexError
      const value = customPropertyStack.pop();
      this.customVars.append(String(tag), String(value));
    }
  }

  /** Load constructor from text for testing */
  static fromText(text: string): HeaderSection {
    return HeaderSection.load(Tags.fromText(text));
  }

  private headervarFactory(key: string, value: unknown): DXFTag {
    const vardef = HEADER_VAR_MAP.get(key);
    if (vardef !== undefined) {
      return vardef.factory(value) as DXFTag;
    }
    throw new DXFKeyError(`Invalid header variable ${key}.`);
  }

  /** Returns count of header variables. */
  get length(): number {
    return this.hdrvars.size;
  }

  /** Returns `true` if header variable `key` exists. */
  contains(key: string): boolean {
    return this.hdrvars.has(key);
  }

  /** Returns an iterable of all header variable names. */
  varnames(): IterableIterator<string> {
    return this.hdrvars.keys();
  }

  /** Exports header section as DXF tags. (internal API) */
  exportDxf(tagwriter: AbstractTagWriter): void {
    const dxfversion: string = tagwriter.dxfversion;
    const writeHandles = tagwriter.writeHandles;

    const _write = (name: string, value: HeaderVar): void => {
      if (value.value === null || value.value === undefined) {
        logger.info(`did not write header var ${name}, value is None.`);
        return;
      }
      tagwriter.writeTag2(9, name);
      const groupCode = versionSpecificGroupCode(name, dxfversion);
      // fix invalid group codes
      if (groupCode !== value.code) {
        value = new HeaderVar([groupCode, value.value]);
      }
      tagwriter.writeStr(value.toString());
    };

    tagwriter.writeStr("  0\nSECTION\n  2\nHEADER\n");
    const save = this.get("$ACADVER");
    this.set("$ACADVER", dxfversion);
    for (const [name, value] of headerVarsByPriority(this.hdrvars, dxfversion)) {
      if (!writeHandles && name === "$HANDSEED") {
        continue; // skip $HANDSEED
      }
      _write(name, value);
      if (name === "$LASTSAVEDBY") {
        // ugly hack, but necessary for AutoCAD
        this.customVars.write(tagwriter);
      }
    }
    this.set("$ACADVER", save);
    tagwriter.writeStr("  0\nENDSEC\n");
  }

  /**
   * Returns value of header variable `key` if exist, else the `default` value.
   */
  get(key: string, defaultValue: unknown = null): unknown {
    if (this.hdrvars.has(key)) {
      return this.getItem(key);
    }
    return defaultValue;
  }

  /**
   * PORT: `__getitem__` — get header variable `key` by index operator like
   * `drawing.header['$ACADVER']`.
   */
  getItem(key: string): unknown {
    const hv = this.hdrvars.get(key);
    if (hv === undefined) {
      throw new DXFKeyError(String(key));
    }
    return hv.value;
  }

  /**
   * PORT: `__setitem__` — set header variable `key` to `value` by index
   * operator like `drawing.header['$ANGDIR'] = 1`.
   */
  set(key: string, value: unknown): void {
    let tags: DXFTag;
    try {
      tags = this.headervarFactory(key, value);
    } catch (err) {
      // PORT: upstream catches (IndexError, ValueError) → DXFValueError; the
      // Point factories raise RangeError (IndexError) and the casters raise on
      // bad input. DXFKeyError (unknown var) propagates unchanged.
      if (err instanceof DXFKeyError) throw err;
      if (err instanceof RangeError || err instanceof Error) {
        throw new DXFValueError(String(value));
      }
      throw err;
    }
    this.hdrvars.set(key, new HeaderVar(tags));
  }

  /**
   * PORT: `__delitem__` — delete header variable `key` by index operator like
   * `del drawing.header['$ANGDIR']`.
   */
  delete(key: string): void {
    if (!this.hdrvars.has(key)) {
      throw new DXFKeyError(String(key));
    }
    this.hdrvars.delete(key);
  }

  /** Reset the current UCS settings to the WCS. */
  resetWcs(): void {
    this.set("$UCSBASE", "");
    this.set("$UCSNAME", "");
    this.set("$UCSORG", [0, 0, 0]);
    this.set("$UCSXDIR", [1, 0, 0]);
    this.set("$UCSYDIR", [0, 1, 0]);
    this.set("$UCSORTHOREF", "");
    this.set("$UCSORTHOVIEW", 0);
    this.set("$UCSORGTOP", [0, 0, 0]);
    this.set("$UCSORGBOTTOM", [0, 0, 0]);
    this.set("$UCSORGLEFT", [0, 0, 0]);
    this.set("$UCSORGRIGHT", [0, 0, 0]);
    this.set("$UCSORGFRONT", [0, 0, 0]);
    this.set("$UCSORGBACK", [0, 0, 0]);
  }
}

/** PORT: wraps a bare iterator as an Iterable for groupTags/headerValidator. */
function iterFrom(it: Iterator<DXFTag>): Iterable<DXFTag> {
  return {
    [Symbol.iterator](): Iterator<DXFTag> {
      return it;
    },
  };
}

export function* headerVarsByPriority(
  headerVars: Map<string, HeaderVar>,
  dxfversion: string,
): IterableIterator<readonly [string, HeaderVar]> {
  const order: Array<[number, readonly [string, HeaderVar]]> = [];
  for (const [name, value] of headerVars) {
    const vardef = HEADER_VAR_MAP.get(name);
    if (vardef === undefined) {
      logger.info(
        `Header variable ${name} ignored, dxfversion=${dxfversion}.`,
      );
      continue;
    }
    if (vardef.mindxf <= dxfversion && dxfversion <= vardef.maxdxf) {
      order.push([vardef.priority, [name, value]]);
    }
  }
  // PORT: `order.sort()` sorts by the leading (unique) priority integer.
  order.sort((a, b) => a[0] - b[0]);
  for (const [, tag] of order) {
    yield tag;
  }
}

export class HeaderVar {
  readonly tag: DXFTag | TagTuple;

  constructor(tag: DXFTag | TagTuple) {
    this.tag = tag;
  }

  get code(): number {
    return (this.tag instanceof DXFTag ? this.tag.code : this.tag[0]) as number;
  }

  get value(): unknown {
    return this.tag instanceof DXFTag ? this.tag.value : this.tag[1];
  }

  get ispoint(): boolean {
    return this.code === 10;
  }

  toString(): string {
    if (this.ispoint) {
      let code = this.code;
      const value = this.value as Iterable<number>;
      // PORT: upstream renders each coordinate with Python `"%s" % coord`, which
      // depends on the coord's type. Coordinates carried by a DXFTag/DXFVertex
      // originate from `array("d")`/float defaults and render as floats
      // ("0.0"); coordinates passed as a raw (code, tuple) — only from direct
      // construction / tests — keep their integer look ("1"). JS numbers erase
      // the int/float distinction, so the backing type drives the choice.
      const floatContext = this.tag instanceof DXFTag;
      const s: string[] = [];
      for (const coord of value) {
        s.push(strtag([code, floatContext ? floatStr(coord) : coord]));
        code += 10;
      }
      return s.join("");
    }
    return strtag(this.tag);
  }
}

/** PORT: Python `str(float)` — an integral float keeps a trailing ".0". */
function floatStr(x: number): string {
  if (Number.isFinite(x) && Number.isInteger(x) && Math.abs(x) < 1e16) {
    return `${x}.0`;
  }
  return String(x);
}
