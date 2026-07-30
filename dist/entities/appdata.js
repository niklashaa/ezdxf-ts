// Copyright (c) 2019-2023 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/appdata.py — the `AppData` and `Reactors` containers.
// See CONVENTIONS.md.
import { dxftag, uniformAppid, APP_DATA_MARKER } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
import { DXFKeyError, DXFStructureError, ACAD_REACTORS, REACTOR_HANDLE_CODE, } from "../lldxf/const.js";
export class AppData {
    data = new Map();
    /** PORT: `__contains__` — `true` if application-defined data exist for `appid`. */
    has(appid) {
        return this.data.has(uniformAppid(appid));
    }
    /** PORT: `__len__` — the count of AppData. */
    get length() {
        return this.data.size;
    }
    tags() {
        return this.data.values();
    }
    /**
     * Get application-defined data for `appid` as a `Tags` container.
     * The first tag is always `(102, "{APPID")`.
     * The last tag is always `(102, "}")`.
     */
    get(appid) {
        const tags = this.data.get(uniformAppid(appid));
        if (tags === undefined) {
            throw new DXFKeyError(appid);
        }
        return tags;
    }
    /**
     * Store raw application-defined data tags.
     * The first tag has to be `(102, "{APPID")`.
     * The last tag has to be `(102, "}")`.
     */
    set(tags) {
        if (tags.length) {
            const appid = tags[0].value;
            this.data.set(appid, tags);
        }
    }
    /**
     * Add application-defined tags for `appid`.
     * Adds first tag `(102, "{APPID")` if not exist.
     * Adds last tag `(102, "}")` if not exist.
     */
    add(appid, data) {
        const tags = new Tags();
        for (const [code, value] of data) {
            tags.push(dxftag(code, value));
        }
        const id = uniformAppid(appid);
        if (!tags[0].isEqual([APP_DATA_MARKER, id])) {
            tags.unshift(dxftag(APP_DATA_MARKER, id));
        }
        if (!tags[tags.length - 1].isEqual([APP_DATA_MARKER, "}"])) {
            tags.push(dxftag(APP_DATA_MARKER, "}"));
        }
        this.set(tags);
    }
    /**
     * Delete application-defined data for `appid` without raising an error if
     * `appid` doesn't exist.
     */
    discard(appid) {
        this.data.delete(uniformAppid(appid));
    }
    exportDxf(tagwriter) {
        for (const data of this.data.values()) {
            tagwriter.writeTags(data);
        }
    }
}
/**
 * Handle storage for related reactors.
 *
 * Reactors are other objects related to the object that contains this
 * `Reactors()` instance.
 */
export class Reactors {
    reactors;
    constructor(handles) {
        this.reactors = new Set(handles ?? []);
    }
    /** PORT: `__len__` — count of registered handles. */
    get length() {
        return this.reactors.size;
    }
    /** PORT: `__contains__` — `true` if `handle` is registered. */
    has(handle) {
        return this.reactors.has(handle);
    }
    /** PORT: `__iter__` — iterates all registered handles (sorted). */
    *[Symbol.iterator]() {
        yield* this.get();
    }
    /** Returns a copy. */
    copy() {
        return new Reactors(this.reactors);
    }
    /**
     * Create a `Reactors()` instance from tags.
     *
     * Expected DXF structure:
     * `[(102, '{ACAD_REACTORS'), (330, handle), ..., (102, '}')]`
     */
    static fromTags(tags) {
        if (tags == null) {
            return new Reactors(null);
        }
        if (tags.length < 2) {
            // no reactors are valid
            throw new DXFStructureError("ACAD_REACTORS error");
        }
        return new Reactors(tags.slice(1, -1).map((handle) => handle.value));
    }
    /**
     * Returns all registered handles as a sorted list.
     *
     * PORT: upstream sorts by `int(x, base=16)`. JS `parseInt(x, 16)` loses
     * precision beyond 2^53, but DXF handles fit comfortably below that.
     */
    get() {
        return [...this.reactors].sort((a, b) => parseInt(a, 16) - parseInt(b, 16));
    }
    /** Reset all handles. */
    set(handles) {
        this.reactors = new Set(handles ?? []);
    }
    /** Add a single `handle`. */
    add(handle) {
        this.reactors.add(handle);
    }
    /** Discard a single `handle`. */
    discard(handle) {
        this.reactors.delete(handle);
    }
    exportDxf(tagwriter) {
        tagwriter.writeTag2(APP_DATA_MARKER, ACAD_REACTORS);
        for (const handle of this.get()) {
            tagwriter.writeTag2(REACTOR_HANDLE_CODE, handle);
        }
        tagwriter.writeTag2(APP_DATA_MARKER, "}");
    }
}
