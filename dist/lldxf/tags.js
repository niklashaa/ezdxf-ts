// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/tags.py — the `Tags` container (a flat list of DXFTag)
// plus module-level helpers. See CONVENTIONS.md.
//
// Unlike the statement in the DXF Reference "Do not write programs that rely on
// the order given here", tag order is sometimes essential and some group codes
// may appear multiple times in one entity.
import { DXFStructureError, DXFValueError, STRUCTURE_MARKER, } from "./const.js";
import { DXFTag, EMBEDDED_OBJ_MARKER, EMBEDDED_OBJ_STR, dxftag, isSoftPointer, isHardPointer, isSoftOwner, isHardOwner, isTranslatablePointer, } from "./types.js";
import { internalTagCompiler } from "./tagger.js";
// Re-export so callers can `import { internalTagCompiler } from ".../tags.js"`
// exactly like upstream (`from ezdxf.lldxf.tags import internal_tag_compiler`).
export { internalTagCompiler };
export const COMMENT_CODE = 999;
/**
 * Collection of {@link DXFTag} as a flat list. Low level tag container, only
 * required for advanced stuff.
 *
 * PORT: upstream subclasses Python's built-in `list`; here we extend
 * `Array<DXFTag>` so ported tests can use `tags[i]`, `tags.length`,
 * `tags.push`, `tags.pop` etc. natively. Two consequences are handled:
 *  - `Symbol.species` is pinned to `Array` so native methods (map/filter/slice/
 *    splice) return plain arrays and never re-enter this iterable constructor
 *    with a numeric length argument.
 *  - upstream's `Tags.filter(codes)` method would clash with the incompatible
 *    signature of `Array.prototype.filter`; it is ported as {@link Tags.filterTags}.
 */
export class Tags extends Array {
    static get [Symbol.species]() {
        return Array;
    }
    constructor(iterable) {
        super();
        if (iterable) {
            for (const tag of iterable)
                this.push(tag);
        }
    }
    /** Constructor from DXF string. */
    static fromText(text) {
        return new Tags(internalTagCompiler(text));
    }
    static fromTuples(tags) {
        const result = new Tags();
        for (const [code, value] of tags) {
            result.push(new DXFTag(code, value));
        }
        return result;
    }
    /** PORT: `__copy__` / `clone` — a shallow copy cloning each tag. */
    clone() {
        const result = new Tags();
        for (const tag of this)
            result.push(tag.clone());
        return result;
    }
    /** Replace the entire contents in place — models Python `self[:] = items`. */
    replaceAll(items) {
        this.length = 0;
        for (const t of items)
            this.push(t);
    }
    /** Iterate and collect tags matching `pred` into a plain array. */
    select(pred) {
        const out = [];
        for (const tag of this)
            if (pred(tag))
                out.push(tag);
        return out;
    }
    /**
     * Get DXF handle. Raises {@link DXFValueError} if handle does not exist.
     *
     * @returns handle as plain hex string like `'FF00'`
     */
    getHandle() {
        // fast path for most common cases: self[1]
        if (this.length < 2) {
            throw new DXFValueError("No handle found.");
        }
        const first = this[1];
        if (first.code === 5 || first.code === 105) {
            return first.value;
        }
        for (const tag of this) {
            if (tag.code === 5 || tag.code === 105) {
                return tag.value;
            }
        }
        throw new DXFValueError("No handle found.");
    }
    /** Replace existing handle. */
    replaceHandle(newHandle) {
        for (let index = 0; index < this.length; index++) {
            const tag = this[index];
            if (tag.code === 5 || tag.code === 105) {
                this[index] = new DXFTag(tag.code, newHandle);
                return;
            }
        }
    }
    /** Returns DXF type of entity, e.g. `'LINE'`. */
    dxftype() {
        return this[0].value;
    }
    /** Returns `true` if a DXFTag with given group `code` is present. */
    hasTag(code) {
        return this.some((tag) => tag.code === code);
    }
    /**
     * Returns value of first DXFTag with given group code or `def` if
     * `def !== DXFValueError`, else raises {@link DXFValueError}.
     *
     * PORT: upstream's sentinel default IS the `DXFValueError` class itself.
     */
    getFirstValue(code, def = DXFValueError) {
        for (const tag of this) {
            if (tag.code === code)
                return tag.value;
        }
        if (def === DXFValueError) {
            throw new DXFValueError(String(code));
        }
        return def;
    }
    /**
     * Returns first DXFTag with given group code or `def` if
     * `def !== DXFValueError`, else raises {@link DXFValueError}.
     */
    getFirstTag(code, def = DXFValueError) {
        for (const tag of this) {
            if (tag.code === code)
                return tag;
        }
        if (def === DXFValueError) {
            throw new DXFValueError(String(code));
        }
        return def;
    }
    /** Returns a Tags list of all DXFTag with given group code. */
    findAll(code) {
        return new Tags(this.select((tag) => tag.code === code));
    }
    /** Return index of first DXFTag with given group code. */
    tagIndex(code, start = 0, end) {
        const e = end ?? this.length;
        let index = start;
        while (index < e) {
            if (this[index].code === code) {
                return index;
            }
            index += 1;
        }
        throw new DXFValueError(String(code));
    }
    /**
     * Update first existing tag with same group code as `tag`, raises
     * {@link DXFValueError} if tag does not exist.
     */
    update(tag) {
        const index = this.tagIndex(tag.code);
        this[index] = tag;
    }
    /** Update first existing tag with group code `tag.code` or append tag. */
    setFirst(tag) {
        try {
            this.update(tag);
        }
        catch (e) {
            if (e instanceof DXFValueError) {
                this.push(tag);
            }
            else {
                throw e;
            }
        }
    }
    /** Remove all tags in place with group codes specified in `codes`. */
    removeTags(codes) {
        const set = new Set(codes);
        this.replaceAll(this.select((tag) => !set.has(tag.code)));
    }
    /** Pop tags with group codes specified in `codes`. */
    *popTags(codes) {
        const remaining = [];
        const set = new Set(codes);
        for (const tag of this) {
            if (set.has(tag.code)) {
                yield tag;
            }
            else {
                remaining.push(tag);
            }
        }
        this.replaceAll(remaining);
    }
    /** Remove all tags in place except those with group codes in `codes`. */
    removeTagsExcept(codes) {
        const set = new Set(codes);
        this.replaceAll(this.select((tag) => set.has(tag.code)));
    }
    /**
     * Iterate and filter tags by group `codes` (yields tags whose code is NOT in
     * `codes`).
     *
     * PORT: named `filter` upstream; renamed to avoid clashing with the
     * incompatible `Array.prototype.filter` signature.
     */
    *filterTags(codes) {
        const set = new Set(codes);
        for (const tag of this) {
            if (!set.has(tag.code))
                yield tag;
        }
    }
    /**
     * Collect all consecutive tags with group code in `codes`, `start` and `end`
     * delimit the search range. A tag code not in codes ends the process.
     */
    collectConsecutiveTags(codes, start = 0, end) {
        const set = new Set(codes);
        let index = Math.trunc(start);
        const e = end ?? this.length;
        const bag = new Tags();
        while (index < e) {
            const tag = this[index];
            if (set.has(tag.code)) {
                bag.push(tag);
                index += 1;
            }
            else {
                break;
            }
        }
        return bag;
    }
    hasEmbeddedObjects() {
        for (const tag of this) {
            if (tag.code === EMBEDDED_OBJ_MARKER && tag.value === EMBEDDED_OBJ_STR) {
                return true;
            }
        }
        return false;
    }
    /** Constructor from `tags`, strips all tags with group codes in `codes`. */
    static strip(tags, codes) {
        const set = new Set(codes);
        const result = new Tags();
        for (const tag of tags) {
            if (!set.has(tag.code))
                result.push(tag);
        }
        return result;
    }
    /** Returns all soft-pointer handles in group code range 330-339. */
    getSoftPointers() {
        return new Tags(this.select(isSoftPointer));
    }
    /**
     * Returns all hard-pointer handles in group code range 340-349, 390-399 and
     * 480-481. Hard pointers protect an object from being purged.
     */
    getHardPointers() {
        return new Tags(this.select(isHardPointer));
    }
    /** Returns all soft-owner handles in group code range 350-359. */
    getSoftOwnerHandles() {
        return new Tags(this.select(isSoftOwner));
    }
    /** Returns all hard-owner handles in group code range 360-369. */
    getHardOwnerHandles() {
        return new Tags(this.select(isHardOwner));
    }
    /**
     * Returns `true` if any pointer handle has to be translated during INSERT and
     * XREF operations.
     */
    hasTranslatablePointers() {
        return this.some((tag) => isTranslatablePointer(tag));
    }
    /**
     * Returns all pointer handles which should be translated during INSERT and
     * XREF operations.
     */
    getTranslatablePointers() {
        return new Tags(this.select(isTranslatablePointer));
    }
}
export function text2tags(text) {
    return Tags.fromText(text);
}
/**
 * Group of tags starts with a SplitTag and ends before the next SplitTag. A
 * SplitTag is a tag with code == splitcode, like (0, 'SECTION') for
 * splitcode == 0.
 */
export function* groupTags(tags, splitcode = STRUCTURE_MARKER) {
    // first do nothing, skip tags in front of the first split tag
    let group = null;
    for (const tag of tags) {
        if (tag.code === splitcode) {
            if (group !== null) {
                yield group;
            }
            group = new Tags([tag]);
        }
        else if (group !== null) {
            group.push(tag);
        }
    }
    if (group !== null) {
        yield group;
    }
}
export function textToMultiTags(text, code = 303, size = 255, lineEnding = "^J") {
    const t = text.split("\n").join(lineEnding);
    const tags = new Tags();
    let start = 0;
    let end = size;
    while (start < t.length) {
        tags.push(new DXFTag(code, t.slice(start, end)));
        start = end;
        end += size;
    }
    return tags;
}
export function multiTagsToText(tags, lineEnding = "^J") {
    return tags
        .map((tag) => String(tag.value))
        .join("")
        .split(lineEnding)
        .join("\n");
}
// PORT: upstream stores raw `(code, value)` tuples in these XDATA helpers, which
// violates the `Array<DXFTag>` element type. The casts below preserve the
// upstream behavior (a `Tags` list that mixes DXFTag objects and 2-tuples).
const OPEN_LIST = [1002, "{"];
const CLOSE_LIST = [1002, "}"];
export function xdataList(name, xdataTags) {
    const tags = new Tags();
    if (name) {
        tags.push([1000, name]);
    }
    tags.push(OPEN_LIST);
    for (const t of xdataTags)
        tags.push(t);
    tags.push(CLOSE_LIST);
    return tags;
}
export function removeNamedListFromXdata(name, tags) {
    const [start, end] = getStartAndEndOfNamedListInXdata(name, tags);
    tags.splice(start, end - start);
    return tags;
}
export function getNamedListFromXdata(name, tags) {
    const [start, end] = getStartAndEndOfNamedListInXdata(name, tags);
    return new Tags(tags.slice(start, end));
}
export class NotFoundException extends Error {
}
/** PORT: equality between a stored tag (DXFTag or raw tuple) and a tuple. */
function eqTagTuple(tag, tuple) {
    if (tag instanceof DXFTag) {
        return tag.isEqual(tuple);
    }
    return tag[0] === tuple[0] && tag[1] === tuple[1];
}
export function getStartAndEndOfNamedListInXdata(name, tags) {
    let start = null;
    let end = null;
    let level = 0;
    for (let index = 0; index < tags.length; index++) {
        const tag = tags[index];
        if (start === null && eqTagTuple(tag, [1000, name])) {
            const nextTag = tags[index + 1];
            if (eqTagTuple(nextTag, OPEN_LIST)) {
                start = index;
                continue;
            }
        }
        if (start !== null) {
            if (eqTagTuple(tag, OPEN_LIST)) {
                level += 1;
            }
            else if (eqTagTuple(tag, CLOSE_LIST)) {
                level -= 1;
            }
            if (level === 0) {
                end = index;
                break;
            }
        }
    }
    if (start === null) {
        throw new NotFoundException();
    }
    if (end === null) {
        throw new DXFStructureError('Invalid XDATA structure: missing  (1002, "}").');
    }
    return [start, end + 1];
}
/**
 * Find encoded XDATA tags, surrounded by group code 1000 tags name_BEGIN and
 * name_END (e.g. MTEXT column specification).
 *
 * @throws NotFoundException tag group not found
 * @throws DXFStructureError missing begin- or end tag
 */
export function findBeginAndEndOfEncodedXdataTags(name, tags) {
    const beginName = name + "_BEGIN";
    const endName = name + "_END";
    let start = null;
    let end = null;
    for (let index = 0; index < tags.length; index++) {
        const tag = tags[index];
        const code = tag.code;
        const value = tag.value;
        if (code === 1000) {
            if (value === beginName) {
                start = index;
            }
            else if (value === endName) {
                end = index + 1;
                break;
            }
        }
    }
    if (start === null) {
        if (end !== null) {
            // end tag without begin tag!
            throw new DXFStructureError(`Invalid XDATA structure: missing begin tag (1000, ${beginName}).`);
        }
        throw new NotFoundException();
    }
    if (end === null) {
        throw new DXFStructureError(`Invalid XDATA structure: missing end tag (1000, ${endName}).`);
    }
    return [start, end];
}
/** Convert binary data to DXF tags. */
export function binaryDataToDxfTags(data, lengthGroupCode = 160, valueGroupCode = 310, valueSize = 127) {
    const tags = new Tags();
    const length = data.length;
    tags.push(dxftag(lengthGroupCode, length));
    let index = 0;
    while (index < length) {
        const chunk = data.slice(index, index + valueSize);
        tags.push(dxftag(valueGroupCode, chunk));
        index += valueSize;
    }
    return tags;
}
