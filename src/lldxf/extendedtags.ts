// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/extendedtags.py — the `ExtendedTags` container. See
// CONVENTIONS.md.

import { DXFStructureError, DXFValueError, DXFKeyError } from "./const.js";
import { Tags } from "./tags.js";
import {
  DXFTag,
  NONE_TAG,
  tuplesToTags,
  isAppDataMarker,
  isEmbeddedObjectMarker,
  APP_DATA_MARKER,
  SUBCLASS_MARKER,
  XDATA_MARKER,
  EMBEDDED_OBJ_MARKER,
  EMBEDDED_OBJ_STR,
  type TagTuple,
} from "./types.js";
import { internalTagCompiler } from "./tagger.js";

// PORT: upstream uses `logging.getLogger("ezdxf")` and `logger.debug(...)`. No
// ported test observes debug output, so debug messages are routed to
// `console.debug` only when this module-level flag is enabled (default off).
let DEBUG_LOGGING = false;

/** PORT: toggle debug logging for {@link ExtendedTags} (see DEBUG_LOGGING). */
export function setExtendedTagsDebugLogging(enabled: boolean): void {
  DEBUG_LOGGING = enabled;
}

// PORT: sentinel used to emulate Python's `StopIteration` raised by `next()`.
const STOP_ITERATION = Symbol("StopIteration");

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
export class ExtendedTags {
  // code == 102, keys are "{<arbitrary name>", values are Tags()
  appdata: Tags[];
  // code == 100, keys are "subclass-name", values are Tags()
  subclasses: Tags[];
  // code >= 1000, keys are "APPID", values are Tags()
  xdata: Tags[];
  // Store embedded objects as list, but embedded objects are rare, so storing an
  // empty list for every DXF entity is waste of memory. Support for multiple
  // embedded objects is maybe future proof, but for now only one embedded object
  // per entity is used.
  embeddedObjects: Tags[] | null;

  /**
   * @param tags iterable of type DXFTag()
   * @param legacy flag for DXF R12 tags
   */
  constructor(tags: Iterable<DXFTag> | string | null = null, legacy = false) {
    if (typeof tags === "string") {
      throw new DXFValueError(
        "use ExtendedTags.fromText() to create tags from a string.",
      );
    }

    this.appdata = [];
    this.subclasses = [];
    this.xdata = [];
    this.embeddedObjects = null;

    if (tags !== null) {
      this._setup(tags[Symbol.iterator]());
      if (legacy) {
        this.legacyRepair();
      }
    }
  }

  /** Legacy (DXF R12) tags handling and repair. */
  legacyRepair(): void {
    this.flattenSubclasses();
    // ... and we can do some checks:
    // DXF R12 does not support (102, '{APPID') ... structures
    if (this.appdata.length) {
      // Just a debug message, do not delete appdata, this would corrupt the
      // data structure.
      this.debug("Found application defined entity data in DXF R12.");
    }

    // That is really unlikely, but...
    if (this.embeddedObjects !== null) {
      // Removing embedded objects from DXF R12 does not corrupt the data
      // structure:
      this.embeddedObjects = null;
      this.debug("Found embedded object in DXF R12.");
    }
  }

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
  flattenSubclasses(): void {
    if (this.subclasses.length < 2) {
      return;
    }
    const noclass = this.noclass;
    for (const subclass of this.subclasses.slice(1)) {
      // Exclude first tag (100, subclass marker):
      for (const tag of subclass.slice(1)) noclass.push(tag);
    }
    this.subclasses = [noclass];
    this.debug("Removed subclass marker from entity for DXF R12.");
  }

  debug(msg: string): void {
    const message = msg + ` <${this.entityName()}>`;
    if (DEBUG_LOGGING) {
      // eslint-disable-next-line no-console
      console.debug(message);
    }
  }

  entityName(): string {
    let handle: string;
    try {
      handle = `(#${this.getHandle()})`;
    } catch (e) {
      if (e instanceof DXFValueError) {
        handle = "";
      } else {
        throw e;
      }
    }
    return this.dxftype() + handle;
  }

  /** PORT: `__copy__` / `clone` — a shallow copy cloning each Tags list. */
  clone(): ExtendedTags {
    const copy = (tagLists: Tags[]): Tags[] => tagLists.map((tags) => tags.clone());
    const clone = new ExtendedTags();
    clone.appdata = copy(this.appdata);
    clone.subclasses = copy(this.subclasses);
    clone.xdata = copy(this.xdata);
    if (this.embeddedObjects !== null) {
      clone.embeddedObjects = copy(this.embeddedObjects);
    }
    return clone;
  }

  /** PORT: `__getitem__` — returns the tag at `index` of the first subclass. */
  at(index: number): DXFTag {
    return this.noclass.at(index)!;
  }

  /** Short cut to access first subclass. */
  get noclass(): Tags {
    return this.subclasses[0]!;
  }

  /** Returns handle as hex string. */
  getHandle(): string {
    return this.noclass.getHandle();
  }

  /** Returns DXF type as string like "LINE". */
  dxftype(): string {
    return this.noclass[0]!.value as string;
  }

  /** Replace the existing entity handle by a new value. */
  replaceHandle(handle: string): void {
    this.noclass.replaceHandle(handle);
  }

  private _setup(iterator: Iterator<DXFTag>): void {
    const self = this;

    // PORT: emulates Python `next(tags)` — throws STOP_ITERATION when exhausted.
    function nextTag(): DXFTag {
      const result = iterator.next();
      if (result.done) throw STOP_ITERATION;
      return result.value;
    }

    function isEndOfClass(tag: DXFTag): boolean {
      // fast path
      if (
        tag.code !== SUBCLASS_MARKER &&
        tag.code !== EMBEDDED_OBJ_MARKER &&
        tag.code !== XDATA_MARKER
      ) {
        return false;
      } else {
        // really an embedded object
        if (tag.code === EMBEDDED_OBJ_MARKER && tag.value !== EMBEDDED_OBJ_STR) {
          return false;
        } else {
          return true;
        }
      }
    }

    function collectBaseClass(): DXFTag {
      // The base class contains AppData, but not XDATA and ends with
      // SUBCLASS_MARKER, XDATA_MARKER or EMBEDDED_OBJ_MARKER.
      //
      // All subclasses begin with (100, subclass name) EXCEPT DIMASSOC has a
      // subclass starting with: (1, AcDbOsnapPointRef). This special subclass is
      // ignored by ezdxf, content is included in the preceding subclass:
      // (100, AcDbDimAssoc). TEXT contains 2x the (100, AcDbText).
      //
      // Therefore it is not possible to use an (ordered) dict with the subclass
      // name as key, but usual use case is access by numerical index.
      const data = new Tags();
      try {
        for (;;) {
          const tag = nextTag();
          if (isAppDataMarker(tag)) {
            const appDataPos = self.appdata.length;
            data.push(new DXFTag(tag.code, appDataPos));
            collectAppData(tag);
          } else if (isEndOfClass(tag)) {
            self.subclasses.push(data);
            return tag;
          } else {
            data.push(tag);
          }
        }
      } catch (e) {
        if (e !== STOP_ITERATION) throw e;
      }
      self.subclasses.push(data);
      return NONE_TAG;
    }

    function collectSubclass(starttag: DXFTag): DXFTag {
      // A subclass does NOT contain AppData or XDATA, and ends with
      // SUBCLASS_MARKER, XDATA_MARKER or EMBEDDED_OBJ_MARKER.
      //
      // All subclasses begin with (100, subclass name); for exceptions and rant
      // see collectBaseClass().
      const data = new Tags([starttag]);
      try {
        for (;;) {
          const tag = nextTag();
          // removed app data collection in subclasses
          if (isEndOfClass(tag)) {
            self.subclasses.push(data);
            return tag;
          } else {
            data.push(tag);
          }
        }
      } catch (e) {
        if (e !== STOP_ITERATION) throw e;
      }
      self.subclasses.push(data);
      return NONE_TAG;
    }

    function collectAppData(starttag: DXFTag): void {
      // AppData can't contain XDATA or subclasses. AppData can only appear in the
      // first unnamed subclass.
      const data = new Tags([starttag]);
      // Alternative closing tag 'APPID}':
      const closingStrings = ["}", (starttag.value as string).slice(1) + "}"];
      for (;;) {
        let tag: DXFTag;
        try {
          tag = nextTag();
        } catch (e) {
          if (e !== STOP_ITERATION) throw e;
          throw new DXFStructureError(
            "Missing closing (102, '}') tag in appdata structure.",
          );
        }
        data.push(tag);
        if (
          tag.code === APP_DATA_MARKER &&
          closingStrings.includes(tag.value as string)
        ) {
          break;
          // Other (102, ) tags are treated as usual DXF tags.
        }
      }
      self.appdata.push(data);
    }

    function collectXData(starttag: DXFTag): DXFTag {
      // XDATA is always at the end of the entity even if an embedded object is
      // present and can not contain AppData or subclasses.
      const data = new Tags([starttag]);
      try {
        for (;;) {
          const tag = nextTag();
          if (tag.code === XDATA_MARKER) {
            self.xdata.push(data);
            return tag;
          } else {
            data.push(tag);
          }
        }
      } catch (e) {
        if (e !== STOP_ITERATION) throw e;
      }
      self.xdata.push(data);
      return NONE_TAG;
    }

    function collectEmbeddedObject(starttag: DXFTag): DXFTag {
      // Since AutoCAD 2018, DXF entities can contain embedded objects starting
      // with a (101, 'Embedded Object') tag.
      //
      // All embedded object data is collected in a simple Tags() object, no
      // subclass app data or XDATA processing is done. ezdxf does not use or
      // modify the embedded object data, the data is just stored and written out
      // as it is.
      //
      // Support for multiple embedded objects is maybe future proof, but for now
      // only one embedded object per entity is used.
      if (self.embeddedObjects === null) {
        self.embeddedObjects = [];
      }
      const data = new Tags([starttag]);
      try {
        for (;;) {
          const tag = nextTag();
          if (isEmbeddedObjectMarker(tag) || tag.code === XDATA_MARKER) {
            // Another embedded object found: maybe in the future DXF entities
            // can contain more than one embedded object.
            self.embeddedObjects.push(data);
            return tag;
          } else {
            data.push(tag);
          }
        }
      } catch (e) {
        if (e !== STOP_ITERATION) throw e;
      }
      self.embeddedObjects.push(data);
      return NONE_TAG;
    }

    // Preceding tags without a subclass
    let tag = collectBaseClass();
    while (tag.code === SUBCLASS_MARKER) {
      tag = collectSubclass(tag);
    }

    while (isEmbeddedObjectMarker(tag)) {
      tag = collectEmbeddedObject(tag);
    }

    // XDATA appear after an embedded object
    while (tag.code === XDATA_MARKER) {
      tag = collectXData(tag);
    }

    if (tag !== NONE_TAG) {
      throw new DXFStructureError(
        `Unexpected tag '${tag.toString()}' at end of entity.`,
      );
    }
  }

  /** PORT: `__iter__` — yields all tags, expanding app data placeholders. */
  *[Symbol.iterator](): IterableIterator<DXFTag> {
    for (const subclass of this.subclasses) {
      for (const tag of subclass) {
        if (tag.code === APP_DATA_MARKER && typeof tag.value === "number") {
          yield* this.appdata[tag.value]!;
        } else {
          yield tag;
        }
      }
    }
    for (const xdata of this.xdata) {
      yield* xdata;
    }
    if (this.embeddedObjects !== null) {
      for (const obj of this.embeddedObjects) {
        yield* obj;
      }
    }
  }

  /**
   * Get subclass `name`.
   *
   * @param name subclass name as string like "AcDbEntity"
   * @param pos start searching at subclass `pos`.
   */
  getSubclass(name: string, pos = 0): Tags {
    for (let index = 0; index < this.subclasses.length; index++) {
      const subclass = this.subclasses[index]!;
      const first = subclass[0];
      // subclass[0]: ignore empty subclasses (Python catches IndexError)
      if (first === undefined) continue;
      if (index >= pos && first.value === name) {
        return subclass;
      }
    }
    throw new DXFKeyError(`Subclass "${name}" does not exist.`);
  }

  hasSubclass(name: string): boolean {
    for (const subclass of this.subclasses) {
      const first = subclass[0];
      // ignore empty subclasses (Python catches IndexError)
      if (first === undefined) continue;
      if (first.value === name) {
        return true;
      }
    }
    return false;
  }

  /** `true` if has XDATA for `appid`. */
  hasXdata(appid: string): boolean {
    return this.xdata.some((xdata) => xdata[0]!.value === appid);
  }

  /** Returns XDATA for `appid` as {@link Tags}. */
  getXdata(appid: string): Tags {
    for (const xdata of this.xdata) {
      if (xdata[0]!.value === appid) {
        return xdata;
      }
    }
    throw new DXFValueError(`No extended data for APPID "${appid}".`);
  }

  /** Set `tags` as XDATA for `appid`. */
  setXdata(appid: string, tags: IterableTags): void {
    const xdata = this.getXdata(appid);
    // PORT: `xdata[1:] = tuples_to_tags(tags)` — replace from index 1 to end.
    xdata.splice(1, xdata.length - 1, ...tuplesToTags(tags));
  }

  /**
   * Append a new XDATA block.
   *
   * Assumes that no XDATA block with the same `appid` already exist.
   */
  newXdata(appid: string, tags: IterableTags | null = null): Tags {
    const xtags = new Tags([new DXFTag(XDATA_MARKER, appid)]);
    if (tags !== null) {
      for (const t of tuplesToTags(tags)) xtags.push(t);
    }
    this.xdata.push(xtags);
    return xtags;
  }

  /** `true` if has application defined data for `appid`. */
  hasAppData(appid: string): boolean {
    return this.appdata.some((appdata) => appdata[0]!.value === appid);
  }

  /**
   * Returns application defined data for `appid` as {@link Tags} including marker
   * tags.
   */
  getAppData(appid: string): Tags {
    for (const appdata of this.appdata) {
      if (appdata[0]!.value === appid) {
        return appdata;
      }
    }
    throw new DXFValueError(
      `Application defined group "${appid}" does not exist.`,
    );
  }

  /**
   * Returns application defined data for `appid` as {@link Tags} without first
   * and last marker tag.
   */
  getAppDataContent(appid: string): Tags {
    return new Tags(this.getAppData(appid).slice(1, -1));
  }

  /** Set application defined data for `appid` for already exiting data. */
  setAppDataContent(appid: string, tags: IterableTags): void {
    const appData = this.getAppData(appid);
    // PORT: `app_data[1:-1] = tuples_to_tags(tags)` — replace indices 1..len-2.
    appData.splice(1, appData.length - 2, ...tuplesToTags(tags));
  }

  /**
   * Append a new application defined data to subclass `subclassName`.
   *
   * Assumes that no app data block with the same `appid` already exist.
   */
  newAppData(
    appid: string,
    tags: IterableTags | null = null,
    subclassName: string | null = null,
  ): Tags {
    if (!appid.startsWith("{")) {
      throw new DXFValueError("Appid has to start with '{'.");
    }

    const appTags = new Tags([
      new DXFTag(APP_DATA_MARKER, appid),
      new DXFTag(APP_DATA_MARKER, "}"),
    ]);
    if (tags !== null) {
      // PORT: `app_tags[1:1] = tuples_to_tags(tags)` — insert at index 1.
      appTags.splice(1, 0, ...tuplesToTags(tags));
    }

    let subclass: Tags;
    if (subclassName === null) {
      subclass = this.noclass;
    } else {
      // raises DXFKeyError, if not exist
      subclass = this.getSubclass(subclassName, 1);
    }
    const appDataPos = this.appdata.length;
    subclass.push(new DXFTag(APP_DATA_MARKER, appDataPos));
    this.appdata.push(appTags);
    return appTags;
  }

  /** Create {@link ExtendedTags} from DXF text. */
  static fromText(text: string, legacy = false): ExtendedTags {
    return new ExtendedTags(internalTagCompiler(text), legacy);
  }
}
