import { XRecord } from "./dxfobj.js";
import { Tags } from "../lldxf/tags.js";
/**
 * Helper class for ACAD Roundtrip Data.
 *
 * The data is stored in an XRECORD, in sections separated by tags
 * `(102, "ACAD_SECTION_NAME")`.
 */
export declare class RoundtripXRecord {
    xrecord: XRecord;
    constructor(xrecord?: XRecord);
    /** Returns `true` if an entry section for `key` is present. */
    hasSection(key: string): boolean;
    /**
     * Set content of section `key` to `tags`. Replaces the content of an existing
     * section.
     */
    setSection(key: string, tags: Tags): void;
    /** Returns the content of section `key`. */
    getSection(key: string): Tags;
    /** Removes section `key`, section `key` doesn't have to exist. */
    discard(key: string): void;
}
/**
 * Returns the start- and end index of section `key`.
 *
 * Returns `[-1, -1]` if the section does not exist.
 */
export declare function findSection(tags: Tags, key: string): [number, number];
