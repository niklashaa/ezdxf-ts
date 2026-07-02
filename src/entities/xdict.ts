// Copyright (c) 2019-2023 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/xdict.py — ExtensionDict container. See CONVENTIONS.md.
//
// PORT: the creator/loader methods that need the OBJECTS section and a
// Dictionary implementation (new/add_dictionary/add_xrecord/add_dictionary_var/
// add_placeholder/link_dxf_object/load_resources/destroy/copy) are stubbed to
// throw until phase 4. The container surface (from_tags/handle/dictionary
// access/is_alive/has_valid_dictionary/export_dxf/update_owner) is fully ported.

import { Tags } from "../lldxf/tags.js";
import {
  DXFStructureError,
  ACAD_XDICTIONARY,
  XDICT_HANDLE_CODE,
  APP_DATA_MARKER,
} from "../lldxf/const.js";
import { default_copy, type CopyStrategy } from "./copy.js";

// PORT: `Dictionary`/`DXFEntity`/`DXFObject`/`Drawing`/`AbstractTagWriter` are
// not ported yet. `Dictionary` is typed structurally with just the surface the
// container methods touch; `doc`/`objects`/entity-creating members are elided
// (phase 4). Handle access goes through `dxf.handle`.
export interface XDictDictionary {
  readonly dxf: { handle: string; owner: string };
  is_alive: boolean;
  destroy(): void;
  get(key: string, def?: unknown): unknown;
  discard(key: string): void;
  keys(): unknown;
  items(): unknown;
  at(key: string): unknown;
  setItem(key: string, value: unknown): void;
  delItem(key: string): void;
  has(key: string): boolean;
  readonly length: number;
  linkDxfObject(name: string, obj: unknown): void;
}

// PORT: minimal `Drawing` surface used by `load_resources` (entitydb resolve);
// the OBJECTS-section creators still need `doc.objects`, which lands in phase 4.
interface XDictDoc {
  entitydb: { get(handle: string): XDictDictionary | undefined };
}

export interface XDictTagWriter {
  writeTag2(code: number, value: unknown): void;
}

/**
 * Stores extended data of entities in app data 'ACAD_XDICTIONARY', app data
 * contains just one entry to a hard-owned DICTIONARY object, which is not
 * shared with other entities; each entity copy has its own extension dictionary
 * and the extension dictionary is destroyed when the owner entity is deleted
 * from the database.
 */
export class ExtensionDict {
  // 1st loading stage: xdict as string -> handle to dict
  // 2nd loading stage: xdict as DXF Dictionary
  private _xdict: string | XDictDictionary | undefined;

  constructor(xdict: string | XDictDictionary) {
    this._xdict = xdict;
  }

  /** Returns the underlying Dictionary object. */
  get dictionary(): XDictDictionary {
    const xdict = this._xdict;
    if (xdict === undefined) {
      throw new Error("destroyed extension dictionary");
    }
    if (typeof xdict === "string") {
      throw new Error(`dictionary handle #${xdict} not resolved`);
    }
    return xdict;
  }

  /** Returns the handle of the underlying Dictionary object. */
  get handle(): string {
    return this.dictionary.dxf.handle;
  }

  /** PORT: Python `x[key]`. */
  at(key: string): unknown {
    return this.dictionary.at(key);
  }

  /** PORT: Python `x[key] = value`. */
  setItem(key: string, value: unknown): void {
    this.dictionary.setItem(key, value);
  }

  /** PORT: Python `del x[key]` — destroys referenced entity. */
  delItem(key: string): void {
    this.dictionary.delItem(key);
  }

  /** PORT: Python `key in x`. */
  has(key: string): boolean {
    return this.dictionary.has(key);
  }

  /** PORT: Python `__len__` — count of extension dictionary entries. */
  get length(): number {
    return this.dictionary.length;
  }

  keys(): unknown {
    return this.dictionary.keys();
  }

  items(): unknown {
    return this.dictionary.items();
  }

  get(key: string, def: unknown = undefined): unknown {
    return this.dictionary.get(key, def);
  }

  discard(key: string): void {
    this.dictionary.discard(key);
  }

  static from_tags(tags: Tags): ExtensionDict {
    // Expected DXF structure:
    // [(102, '{ACAD_XDICTIONARY', (360, handle), (102, '}')]
    if (tags.length !== 3 || tags[1]!.code !== XDICT_HANDLE_CODE) {
      throw new DXFStructureError("ACAD_XDICTIONARY error.");
    }
    return new ExtensionDict(tags[1]!.value as string);
  }

  /** Returns `true` if the underlying Dictionary object is not deleted. */
  get isAlive(): boolean {
    // Can not check if _xdict (as handle or Dictionary) really exists:
    return this._xdict !== undefined;
  }

  /** Returns `true` if the underlying Dictionary really exists and is valid. */
  get hasValidDictionary(): boolean {
    const xdict = this._xdict;
    if (xdict === undefined || typeof xdict === "string") {
      return false;
    }
    return xdict.is_alive;
  }

  /** Update owner tag of underlying Dictionary object. Internal API. */
  updateOwner(handle: string): void {
    if (!this.isAlive) {
      throw new Error("destroyed extension dictionary");
    }
    this.dictionary.dxf.owner = handle;
  }

  exportDxf(tagwriter: XDictTagWriter): void {
    const xdict = this._xdict;
    if (xdict === undefined) {
      throw new Error("assert self._xdict is not None");
    }
    const handle = typeof xdict === "string" ? xdict : xdict.dxf.handle;
    tagwriter.writeTag2(APP_DATA_MARKER, ACAD_XDICTIONARY);
    tagwriter.writeTag2(XDICT_HANDLE_CODE, handle);
    tagwriter.writeTag2(APP_DATA_MARKER, "}");
  }

  // --- Dictionary-API members (un-stubbed now that Dictionary exists) --------

  /**
   * Deep copy of the extension dictionary — all entries are virtual entities.
   *
   * PORT: un-stubbed in W3-C; `CopyStrategy.copy` and `Dictionary` exist and
   * this path never touches the OBJECTS section.
   */
  copy(copyStrategy: CopyStrategy = default_copy): ExtensionDict {
    const newXdict = copyStrategy.copy(
      this.dictionary as unknown as Parameters<CopyStrategy["copy"]>[0],
    );
    return new ExtensionDict(newXdict as unknown as XDictDictionary);
  }

  /**
   * 2nd loading stage: resolve the stored handle string into the DICTIONARY
   * object via the entity database.
   *
   * PORT: un-stubbed in W3-C; only needs `doc.entitydb`, not the OBJECTS section.
   */
  loadResources(doc: unknown): void {
    const handle = this._xdict;
    if (typeof handle !== "string") {
      throw new Error("assert isinstance(handle, str)");
    }
    this._xdict = (doc as XDictDoc).entitydb.get(handle);
  }

  /**
   * Destroy the underlying `Dictionary` object.
   *
   * PORT: un-stubbed in W3-C; delegates to the ported `Dictionary.destroy`.
   */
  destroy(): void {
    if (this.hasValidDictionary) {
      this.dictionary.destroy();
    }
    this._xdict = undefined;
  }

  /**
   * Link `obj` to the extension dictionary as entry `name`.
   *
   * PORT: un-stubbed in W3-C; delegates to `Dictionary.link_dxf_object`, which
   * only reassigns ownership and never touches the OBJECTS section.
   *
   * @throws {DXFTypeError} `obj` has invalid DXF type
   */
  linkDxfObject(name: string, obj: unknown): void {
    this.dictionary.linkDxfObject(name, obj);
  }

  // --- OBJECTS-section creators, still stubbed until phase 4 W5 --------------

  // PORT: needs Drawing.objects.add_dictionary — phase 4 W5.
  static new(_ownerHandle: string, _doc: unknown): ExtensionDict {
    throw new Error("PORT: needs objects section, phase 4 W5");
  }

  // PORT: needs Drawing.objects.add_dictionary — phase 4 W5.
  addDictionary(_name: string, _hardOwned = true): unknown {
    throw new Error("PORT: needs objects section, phase 4 W5");
  }

  // PORT: needs Drawing.objects.add_xrecord — phase 4 W5.
  addXrecord(_name: string): unknown {
    throw new Error("PORT: needs objects section, phase 4 W5");
  }

  // PORT: needs Drawing.objects.add_dictionary_var — phase 4 W5.
  addDictionaryVar(_name: string, _value: string): unknown {
    throw new Error("PORT: needs objects section, phase 4 W5");
  }

  // PORT: needs Drawing.objects.add_placeholder — phase 4 W5.
  addPlaceholder(_name: string): unknown {
    throw new Error("PORT: needs objects section, phase 4 W5");
  }
}
