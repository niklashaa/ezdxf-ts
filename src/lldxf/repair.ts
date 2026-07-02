// Copyright (c) 2016-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/repair.py — low-level tag stream repair filters. See
// CONVENTIONS.md.

import {
  DXFTag,
  POINT_CODES,
  NONE_TAG,
  VALID_XDATA_GROUP_CODES,
} from "./types.js";

// PORT: logging.getLogger("ezdxf"). The repair filters emit info/warning log
// records that are not observed by the test suite; modelled as a no-op logger.
const logger = {
  info(_msg: string): void {},
  warning(_msg: string): void {},
};

/**
 * PORT: upstream tags support tuple indexing (`tag[0]`, `tag[1]`). These filters
 * are used both with `DXFTag` objects and with raw `(code, value)` tuples (see
 * the upstream tests), so access goes through these helpers.
 */
type TagLike = DXFTag | readonly [number, unknown];

function tagCode(tag: TagLike): number {
  return tag instanceof DXFTag ? tag.code : tag[0];
}

function tagValue(tag: TagLike): unknown {
  return tag instanceof DXFTag ? tag.value : tag[1];
}

/**
 * Reorder coordinates of legacy DXF Entities, for now only LINE.
 *
 * Input Raw tag filter.
 */
export function* tagReorderLayer(
  tagger: Iterable<DXFTag>,
): IterableIterator<DXFTag> {
  let collector: DXFTag[] | null = null;
  for (let tag of tagger) {
    if (tag.code === 0) {
      if (collector !== null) {
        // stop collecting if inside a supported entity
        const entity = _s(collector[0]!.value);
        yield* COORDINATE_FIXING_TOOLBOX[entity]!(collector);
        collector = null;
      }

      if (Object.hasOwn(COORDINATE_FIXING_TOOLBOX, _s(tag.value))) {
        collector = [tag];
        // do not yield collected tag yet
        tag = NONE_TAG;
      }
    } else {
      // tag.code != 0
      if (collector !== null) {
        collector.push(tag);
        // do not yield collected tag yet
        tag = NONE_TAG;
      }
    }
    if (tag !== NONE_TAG) {
      yield tag;
    }
  }
}

// invalid point codes if not part of a point started with 1010, 1011, 1012, 1013
export const INVALID_Y_CODES: ReadonlySet<number> = new Set(
  [...POINT_CODES].map((code) => code + 10),
);
const _invalidZCodes = new Set([...POINT_CODES].map((code) => code + 20));
// A single group code 38 is an elevation tag (e.g. LWPOLYLINE)
// Is (18, 28, 38?) is a valid point code?
_invalidZCodes.delete(38);
export const INVALID_Z_CODES: ReadonlySet<number> = _invalidZCodes;
export const INVALID_CODES: ReadonlySet<number> = new Set([
  ...INVALID_Y_CODES,
  ...INVALID_Z_CODES,
]);
export const X_CODES: ReadonlySet<number> = POINT_CODES;

/**
 * Filter invalid and misplaced point group codes.
 *
 * - removes x-axis without following y-axis
 * - removes y- and z-axis without leading x-axis
 */
export function* filterInvalidPointCodes(
  tagger: Iterable<TagLike>,
): IterableIterator<TagLike> {
  let handleTag: TagLike | null = null;

  function entity(): string {
    if (handleTag) {
      return `in entity #${_s(tagValue(handleTag))}`;
    }
    return "";
  }

  let expectedCode = -1;
  let zCode = 0;
  const point: TagLike[] = [];
  for (const tag of tagger) {
    const code = tagCode(tag);
    if (code === 5) {
      // ignore DIMSTYLE entity
      handleTag = tag;
    }
    if (point.length && code !== expectedCode) {
      // at least x, y axis is required else ignore point
      if (point.length > 1) {
        yield* point;
      } else {
        logger.info(`remove misplaced x-axis tag: ${_str(point[0]!)}` + entity());
      }
      point.length = 0;
    }

    if (X_CODES.has(code)) {
      expectedCode = code + 10;
      zCode = code + 20;
      point.push(tag);
    } else if (code === expectedCode) {
      point.push(tag);
      expectedCode += 10;
      if (expectedCode > zCode) {
        expectedCode = -1;
      }
    } else {
      // ignore point group codes without leading x-axis
      if (!INVALID_CODES.has(code)) {
        yield tag;
      } else {
        const axis = INVALID_Y_CODES.has(code) ? "y-axis" : "z-axis";
        logger.info(`remove misplaced ${axis} tag: ${_str(tag)}` + entity());
      }
    }
  }

  if (point.length === 1) {
    logger.info(`remove misplaced x-axis tag: ${_str(point[0]!)}` + entity());
  } else if (point.length > 1) {
    yield* point;
  }
}

export function fixCoordinateOrder(
  tags: readonly DXFTag[],
  codes: readonly number[] = [10, 11],
): readonly DXFTag[] {
  function* extendCodes(): IterableIterator<number> {
    for (const code of codes) {
      yield code; // x tag
      yield code + 10; // y tag
      yield code + 20; // z tag
    }
  }

  function* getCoords(code: number): IterableIterator<DXFTag> {
    // if x or y coordinate is missing, it is a DXFStructureError but here is
    // not the location to validate the DXF structure
    if (coordinates.has(code)) yield coordinates.get(code)!;
    if (coordinates.has(code + 10)) yield coordinates.get(code + 10)!;
    if (coordinates.has(code + 20)) yield coordinates.get(code + 20)!;
  }

  const coordinateCodes = new Set(extendCodes());
  const coordinates = new Map<number, DXFTag>();
  const remainingTags: DXFTag[] = [];
  let insertPos: number | null = null;
  for (const tag of tags) {
    // separate tags
    if (coordinateCodes.has(tag.code)) {
      coordinates.set(tag.code, tag);
      if (insertPos === null) {
        insertPos = (tags as DXFTag[]).indexOf(tag);
      }
    } else {
      remainingTags.push(tag);
    }
  }

  if (coordinates.size === 0) {
    // no coordinates found, this is probably a DXFStructureError, but here is
    // not the location to validate the DXF structure, just do nothing.
    return tags;
  }

  const orderedCoords: DXFTag[] = [];
  for (const code of codes) {
    orderedCoords.push(...getCoords(code));
  }
  remainingTags.splice(insertPos!, 0, ...orderedCoords);
  return remainingTags;
}

export const COORDINATE_FIXING_TOOLBOX: Record<
  string,
  (tags: readonly DXFTag[]) => readonly DXFTag[]
> = {
  LINE: (tags) => fixCoordinateOrder(tags, [10, 11]),
};

export function* filterInvalidXdataGroupCodes(
  tags: Iterable<DXFTag>,
): IterableIterator<DXFTag> {
  for (const tag of tags) {
    if (VALID_XDATA_GROUP_CODES.has(tag.code)) yield tag;
  }
}

export function* filterInvalidHandles(
  tags: Iterable<DXFTag>,
): IterableIterator<DXFTag> {
  let line = -1;
  let handleCode = 5;
  let structureTag = "";
  for (const tag of tags) {
    line += 2;
    if (tag.code === 0) {
      structureTag = tag.value as string;
      if (_s(tag.value) === "DIMSTYLE") {
        handleCode = 105;
      } else {
        handleCode = 5;
      }
    } else if (tag.code === handleCode) {
      if (!isHexInt(tag.value)) {
        logger.warning(
          `skipped invalid handle "${_s(tag.value)}" in ` +
            `DXF entity "${_s(structureTag)}" near line ${line}`,
        );
        continue;
      }
    }
    yield tag;
  }
}

/** PORT: Python `int(value, 16)` success test. */
function isHexInt(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const t = value.trim();
  return /^[+-]?(0x|0X)?[0-9a-fA-F](_?[0-9a-fA-F])*$/.test(t);
}

// PORT: `_s(b)` decodes bytes as ascii (ignoring errors); TS tag values are
// already strings, so a Uint8Array is decoded and anything else passed through.
function _s(b: unknown): string {
  if (b instanceof Uint8Array) {
    let out = "";
    for (const byte of b) if (byte < 128) out += String.fromCharCode(byte);
    return out;
  }
  return b as string;
}

/** PORT: Python `str(tag)` for log messages — mirrors DXFTag/tuple repr. */
function _str(tag: TagLike): string {
  if (tag instanceof DXFTag) return tag.toString();
  return `(${tag[0]}, ${typeof tag[1] === "string" ? `'${tag[1]}'` : String(tag[1])})`;
}
