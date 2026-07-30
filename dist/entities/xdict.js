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
import { DXFStructureError, ACAD_XDICTIONARY, XDICT_HANDLE_CODE, APP_DATA_MARKER, } from "../lldxf/const.js";
import { default_copy } from "./copy.js";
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
    _xdict;
    constructor(xdict) {
        this._xdict = xdict;
    }
    /** Returns the underlying Dictionary object. */
    get dictionary() {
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
    get handle() {
        return this.dictionary.dxf.handle;
    }
    /** PORT: Python `x[key]`. */
    at(key) {
        return this.dictionary.at(key);
    }
    /** PORT: Python `x[key] = value`. */
    setItem(key, value) {
        this.dictionary.setItem(key, value);
    }
    /** PORT: Python `del x[key]` — destroys referenced entity. */
    delItem(key) {
        this.dictionary.delItem(key);
    }
    /** PORT: Python `key in x`. */
    has(key) {
        return this.dictionary.has(key);
    }
    /** PORT: Python `__len__` — count of extension dictionary entries. */
    get length() {
        return this.dictionary.length;
    }
    keys() {
        return this.dictionary.keys();
    }
    items() {
        return this.dictionary.items();
    }
    get(key, def = undefined) {
        return this.dictionary.get(key, def);
    }
    discard(key) {
        this.dictionary.discard(key);
    }
    static from_tags(tags) {
        // Expected DXF structure:
        // [(102, '{ACAD_XDICTIONARY', (360, handle), (102, '}')]
        if (tags.length !== 3 || tags[1].code !== XDICT_HANDLE_CODE) {
            throw new DXFStructureError("ACAD_XDICTIONARY error.");
        }
        return new ExtensionDict(tags[1].value);
    }
    /** Returns `true` if the underlying Dictionary object is not deleted. */
    get isAlive() {
        // Can not check if _xdict (as handle or Dictionary) really exists:
        return this._xdict !== undefined;
    }
    /** Returns `true` if the underlying Dictionary really exists and is valid. */
    get hasValidDictionary() {
        const xdict = this._xdict;
        if (xdict === undefined || typeof xdict === "string") {
            return false;
        }
        return xdict.isAlive;
    }
    /** Update owner tag of underlying Dictionary object. Internal API. */
    updateOwner(handle) {
        if (!this.isAlive) {
            throw new Error("destroyed extension dictionary");
        }
        this.dictionary.dxf.owner = handle;
    }
    exportDxf(tagwriter) {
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
    copy(copyStrategy = default_copy) {
        const newXdict = copyStrategy.copy(this.dictionary);
        return new ExtensionDict(newXdict);
    }
    /**
     * 2nd loading stage: resolve the stored handle string into the DICTIONARY
     * object via the entity database.
     *
     * PORT: un-stubbed in W3-C; only needs `doc.entitydb`, not the OBJECTS section.
     */
    loadResources(doc) {
        const handle = this._xdict;
        if (typeof handle !== "string") {
            throw new Error("assert isinstance(handle, str)");
        }
        this._xdict = doc.entitydb.get(handle);
    }
    /**
     * Destroy the underlying `Dictionary` object.
     *
     * PORT: un-stubbed in W3-C; delegates to the ported `Dictionary.destroy`.
     */
    destroy() {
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
    linkDxfObject(name, obj) {
        this.dictionary.linkDxfObject(name, obj);
    }
    // --- OBJECTS-section creators, un-stubbed in W5 ----------------------------
    //
    // PORT: `doc.objects` is the ObjectsSection (sections/objects.ts). Its creator
    // methods take an options object ({ owner, hardOwned, value }) instead of
    // upstream's positional args — see the ObjectsSection PORT note. The section is
    // typed structurally here (`XDictObjects`) so xdict.ts stays free of a document
    // import.
    /** Create the extension dictionary of `ownerHandle` as a hard-owned dict. */
    static new(ownerHandle, doc) {
        const xdict = doc.objects.addDictionary({
            owner: ownerHandle,
            // All data in the extension dictionary belongs only to the owner
            hardOwned: true,
        });
        return new ExtensionDict(xdict);
    }
    /** Create a new `Dictionary` object as extension dictionary entry `name`. */
    addDictionary(name, hardOwned = true) {
        const dictionary = this.dictionary;
        const doc = dictionary.doc;
        if (doc == null) {
            throw new Error("valid DXF document required");
        }
        const newDict = doc.objects.addDictionary({
            owner: dictionary.dxf.handle,
            hardOwned,
        });
        dictionary.setItem(name, newDict);
        return newDict;
    }
    /** Create a new `XRecord` object as extension dictionary entry `name`. */
    addXrecord(name) {
        const dictionary = this.dictionary;
        const doc = dictionary.doc;
        if (doc == null) {
            throw new Error("valid DXF document required");
        }
        const xrecord = doc.objects.addXrecord({ owner: dictionary.dxf.handle });
        dictionary.setItem(name, xrecord);
        return xrecord;
    }
    /** Create a new `DictionaryVar` object as extension dictionary entry `name`. */
    addDictionaryVar(name, value) {
        const dictionary = this.dictionary;
        const doc = dictionary.doc;
        if (doc == null) {
            throw new Error("valid DXF document required");
        }
        const dictVar = doc.objects.addDictionaryVar({
            owner: dictionary.dxf.handle,
            value,
        });
        dictionary.setItem(name, dictVar);
        return dictVar;
    }
    /** Create a new `Placeholder` object as extension dictionary entry `name`. */
    addPlaceholder(name) {
        const dictionary = this.dictionary;
        const doc = dictionary.doc;
        if (doc == null) {
            throw new Error("valid DXF document required");
        }
        const placeholder = doc.objects.addPlaceholder({ owner: dictionary.dxf.handle });
        dictionary.setItem(name, placeholder);
        return placeholder;
    }
}
