// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/acad_xrec_roundtrip.py — `RoundtripXRecord`, a helper
// class for ACAD roundtrip data stored in an XRECORD in sections separated by
// (102, "ACAD_SECTION_NAME") tags. See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `RoundtripXRecord` is a plain helper (not a DXF entity), so it is NOT
//   registered with the factory.
// * Python slice assignment `xrecord_tags[start + 1 : end] = tags` and slice
//   deletion `del xrecord_tags[start:end]` map onto `Array.prototype.splice`
//   (Tags extends Array). Slice reads `tags[a:b]` map onto `new Tags(slice)`.
import { XRecord } from "./dxfobj.js";
import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
const SECTION_MARKER_CODE = 102;
const NOT_FOUND = -1;
/**
 * Helper class for ACAD Roundtrip Data.
 *
 * The data is stored in an XRECORD, in sections separated by tags
 * `(102, "ACAD_SECTION_NAME")`.
 */
export class RoundtripXRecord {
    xrecord;
    constructor(xrecord) {
        this.xrecord = xrecord ?? new XRecord();
    }
    /** Returns `true` if an entry section for `key` is present. */
    hasSection(key) {
        for (const { code, value } of this.xrecord.tags) {
            if (code === SECTION_MARKER_CODE && value === key) {
                return true;
            }
        }
        return false;
    }
    /**
     * Set content of section `key` to `tags`. Replaces the content of an existing
     * section.
     */
    setSection(key, tags) {
        const xrecordTags = this.xrecord.tags;
        const [start, end] = findSection(xrecordTags, key);
        if (start === NOT_FOUND) {
            xrecordTags.push(new DXFTag(SECTION_MARKER_CODE, key));
            for (const tag of tags)
                xrecordTags.push(tag);
        }
        else {
            xrecordTags.splice(start + 1, end - (start + 1), ...tags);
        }
    }
    /** Returns the content of section `key`. */
    getSection(key) {
        const xrecordTags = this.xrecord.tags;
        const [start, end] = findSection(xrecordTags, key);
        if (start !== NOT_FOUND) {
            return new Tags(xrecordTags.slice(start + 1, end));
        }
        return new Tags();
    }
    /** Removes section `key`, section `key` doesn't have to exist. */
    discard(key) {
        const xrecordTags = this.xrecord.tags;
        const [start, end] = findSection(xrecordTags, key);
        if (start !== NOT_FOUND) {
            xrecordTags.splice(start, end - start);
        }
    }
}
/**
 * Returns the start- and end index of section `key`.
 *
 * Returns `[-1, -1]` if the section does not exist.
 */
export function findSection(tags, key) {
    let start = NOT_FOUND;
    for (let index = 0; index < tags.length; index++) {
        const tag = tags[index];
        if (tag.code !== 102) {
            continue;
        }
        if (tag.value === key) {
            start = index;
        }
        else if (start !== NOT_FOUND) {
            return [start, index];
        }
    }
    if (start !== NOT_FOUND) {
        return [start, tags.length];
    }
    return [NOT_FOUND, NOT_FOUND];
}
