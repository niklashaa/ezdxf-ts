import { Tags } from "./tags.js";
import { DXFTag, type TagTuple } from "./types.js";
/** PORT: toggle debug logging for {@link ExtendedTags} (see DEBUG_LOGGING). */
export declare function setExtendedTagsDebugLogging(enabled: boolean): void;
/** PORT: `tuples_to_tags` accepts an iterable of (code, value) tuples. */
type IterableTags = Iterable<DXFTag | TagTuple>;
/**
 * Manages DXF tags located in sub structures:
 *
 *   - Subclasses
 *   - AppData
 *   - Extended Data (XDATA)
 *   - Embedded objects
 */
export declare class ExtendedTags {
    appdata: Tags[];
    subclasses: Tags[];
    xdata: Tags[];
    embeddedObjects: Tags[] | null;
    /**
     * @param tags iterable of type DXFTag()
     * @param legacy flag for DXF R12 tags
     */
    constructor(tags?: Iterable<DXFTag> | string | null, legacy?: boolean);
    /** Legacy (DXF R12) tags handling and repair. */
    legacyRepair(): void;
    /**
     * Flatten subclasses in legacy mode (DXF R12).
     *
     * There exists DXF R12 with subclass markers, technical incorrect but works if
     * the reader ignore subclass marker tags, unfortunately ezdxf tries to use
     * this subclass markers and therefore R12 parsing by ezdxf does not work
     * without removing these subclass markers.
     *
     * This method removes all subclass markers and flattens all subclasses into
     * ExtendedTags.noclass.
     */
    flattenSubclasses(): void;
    debug(msg: string): void;
    entityName(): string;
    /** PORT: `__copy__` / `clone` — a shallow copy cloning each Tags list. */
    clone(): ExtendedTags;
    /** PORT: `__getitem__` — returns the tag at `index` of the first subclass. */
    at(index: number): DXFTag;
    /** Short cut to access first subclass. */
    get noclass(): Tags;
    /** Returns handle as hex string. */
    getHandle(): string;
    /** Returns DXF type as string like "LINE". */
    dxftype(): string;
    /** Replace the existing entity handle by a new value. */
    replaceHandle(handle: string): void;
    private _setup;
    /** PORT: `__iter__` — yields all tags, expanding app data placeholders. */
    [Symbol.iterator](): IterableIterator<DXFTag>;
    /**
     * Get subclass `name`.
     *
     * @param name subclass name as string like "AcDbEntity"
     * @param pos start searching at subclass `pos`.
     */
    getSubclass(name: string, pos?: number): Tags;
    hasSubclass(name: string): boolean;
    /** `true` if has XDATA for `appid`. */
    hasXdata(appid: string): boolean;
    /** Returns XDATA for `appid` as {@link Tags}. */
    getXdata(appid: string): Tags;
    /** Set `tags` as XDATA for `appid`. */
    setXdata(appid: string, tags: IterableTags): void;
    /**
     * Append a new XDATA block.
     *
     * Assumes that no XDATA block with the same `appid` already exist.
     */
    newXdata(appid: string, tags?: IterableTags | null): Tags;
    /** `true` if has application defined data for `appid`. */
    hasAppData(appid: string): boolean;
    /**
     * Returns application defined data for `appid` as {@link Tags} including marker
     * tags.
     */
    getAppData(appid: string): Tags;
    /**
     * Returns application defined data for `appid` as {@link Tags} without first
     * and last marker tag.
     */
    getAppDataContent(appid: string): Tags;
    /** Set application defined data for `appid` for already exiting data. */
    setAppDataContent(appid: string, tags: IterableTags): void;
    /**
     * Append a new application defined data to subclass `subclassName`.
     *
     * Assumes that no app data block with the same `appid` already exist.
     */
    newAppData(appid: string, tags?: IterableTags | null, subclassName?: string | null): Tags;
    /** Create {@link ExtendedTags} from DXF text. */
    static fromText(text: string, legacy?: boolean): ExtendedTags;
}
export {};
