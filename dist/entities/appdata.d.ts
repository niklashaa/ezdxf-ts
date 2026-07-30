import { DXFTag } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
export interface WriteTagsTarget {
    writeTags(tags: Iterable<DXFTag>): void;
}
export interface WriteTag2Target {
    writeTag2(code: number, value: unknown): void;
}
export declare class AppData {
    data: Map<string, Tags>;
    /** PORT: `__contains__` — `true` if application-defined data exist for `appid`. */
    has(appid: string): boolean;
    /** PORT: `__len__` — the count of AppData. */
    get length(): number;
    tags(): Iterable<Tags>;
    /**
     * Get application-defined data for `appid` as a `Tags` container.
     * The first tag is always `(102, "{APPID")`.
     * The last tag is always `(102, "}")`.
     */
    get(appid: string): Tags;
    /**
     * Store raw application-defined data tags.
     * The first tag has to be `(102, "{APPID")`.
     * The last tag has to be `(102, "}")`.
     */
    set(tags: Tags): void;
    /**
     * Add application-defined tags for `appid`.
     * Adds first tag `(102, "{APPID")` if not exist.
     * Adds last tag `(102, "}")` if not exist.
     */
    add(appid: string, data: Iterable<readonly [number, unknown]>): void;
    /**
     * Delete application-defined data for `appid` without raising an error if
     * `appid` doesn't exist.
     */
    discard(appid: string): void;
    exportDxf(tagwriter: WriteTagsTarget): void;
}
/**
 * Handle storage for related reactors.
 *
 * Reactors are other objects related to the object that contains this
 * `Reactors()` instance.
 */
export declare class Reactors {
    reactors: Set<string>;
    constructor(handles?: Iterable<string> | null);
    /** PORT: `__len__` — count of registered handles. */
    get length(): number;
    /** PORT: `__contains__` — `true` if `handle` is registered. */
    has(handle: string): boolean;
    /** PORT: `__iter__` — iterates all registered handles (sorted). */
    [Symbol.iterator](): IterableIterator<string>;
    /** Returns a copy. */
    copy(): Reactors;
    /**
     * Create a `Reactors()` instance from tags.
     *
     * Expected DXF structure:
     * `[(102, '{ACAD_REACTORS'), (330, handle), ..., (102, '}')]`
     */
    static fromTags(tags?: Tags | null): Reactors;
    /**
     * Returns all registered handles as a sorted list.
     *
     * PORT: upstream sorts by `int(x, base=16)`. JS `parseInt(x, 16)` loses
     * precision beyond 2^53, but DXF handles fit comfortably below that.
     */
    get(): string[];
    /** Reset all handles. */
    set(handles?: Iterable<string> | null): void;
    /** Add a single `handle`. */
    add(handle: string): void;
    /** Discard a single `handle`. */
    discard(handle: string): void;
    exportDxf(tagwriter: WriteTag2Target): void;
}
