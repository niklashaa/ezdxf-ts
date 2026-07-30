// Copyright (c) 2011-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/objects.py — the OBJECTS section: entity space of DXF
// objects, root dictionary bootstrap, the object-management table setup, and the
// dictionary/xrecord/placeholder creator API. See CONVENTIONS.md and
// docs/PLAN_DOCUMENT.md (wave W5).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `doc` is the not-yet-complete `Drawing` (phase 4 W6); typed structurally
//   (`ObjectsSectionDoc`) with just `entitydb` + `dxfversion` + `isLoading`. The
//   `_Sanitizer` collections (`materials`/`mline_styles`/…) are only reached by
//   the deferred `reorg`, so they are not part of the structural type.
// * The creator methods `addDictionary` / `addDictionaryWithDefault` /
//   `addDictionaryVar` / `addXrecord` / `addPlaceholder` take an OPTIONS OBJECT
//   ({ owner, hardOwned, value, … }) instead of upstream's positional arguments.
//   This matches the already-ported `Dictionary` doc contract (dictionary.ts
//   `DictionaryDoc`) and the xdict un-stub, so the whole cluster stays
//   consistent; behavior is identical.
// * `_Sanitizer` (owner-handle restore, orphan removal, known-dictionary
//   validation, required-structure recreation) is ported (phase 6, with the real
//   `Auditor`); `reorg` runs it and the `audit` path is fully exercised by
//   tests/document/408 and the whole-document `Auditor.run`.
// * The IMAGEDEF / UNDERLAY / GEODATA / RASTER / WIPEOUT helpers reference
//   entities not ported yet (phase 5) and throw a PORT error.
import { Dictionary } from "../entities/dictionary.js";
import * as factory from "../entities/factory.js";
import { is_dxf_object } from "../entities/dxfobj.js";
import { DXFEntity } from "../entities/dxfentity.js";
import { DXFStructureError, DXFTypeError, DXFValueError, RASTER_UNITS, REVERSE_RASTER_UNITS, } from "../lldxf/const.js";
import { isHandle } from "../lldxf/validator.js";
import { EntitySpace } from "../entitydb.js";
import { EntityQuery } from "../query.js";
import { UnderlayKeyGenerator } from "../tools/handle.js";
import { AuditError, Auditor } from "../audit.js";
export const _OBJECT_TABLE_NAMES = [
    "ACAD_COLOR",
    "ACAD_GROUP",
    "ACAD_LAYOUT",
    "ACAD_MATERIAL",
    "ACAD_MLEADERSTYLE",
    "ACAD_MLINESTYLE",
    "ACAD_PLOTSETTINGS",
    "ACAD_PLOTSTYLENAME",
    "ACAD_SCALELIST",
    "ACAD_TABLESTYLE",
    "ACAD_VISUALSTYLE",
];
export const KNOWN_DICT_CONTENT = {
    ACAD_COLOR: "DBCOLOR",
    ACAD_GROUP: "GROUP",
    ACAD_IMAGE_DICT: "IMAGEDEF",
    ACAD_DETAILVIEWSTYLE: "ACDBDETAILVIEWSTYLE",
    ACAD_LAYOUT: "LAYOUT",
    ACAD_MATERIAL: "MATERIAL",
    ACAD_MLEADERSTYLE: "MLEADERSTYLE",
    ACAD_MLINESTYLE: "MLINESTYLE",
    ACAD_PLOTSETTINGS: "PLOTSETTINGS",
    ACAD_RENDER_ACTIVE_SETTINGS: "MENTALRAYRENDERSETTINGS",
    ACAD_SCALELIST: "SCALE",
    ACAD_SECTIONVIEWSTYLE: "ACDBSECTIONVIEWSTYLE",
    ACAD_TABLESTYLE: "TABLESTYLE",
    ACAD_PDFDEFINITIONS: "PDFDEFINITION",
    ACAD_DWFDEFINITIONS: "DWFDEFINITION",
    ACAD_DGNDEFINITIONS: "DGNDEFINITION",
    ACAD_VISUALSTYLE: "VISUALSTYLE",
    AcDbVariableDictionary: "DICTIONARYVAR",
};
// PORT: `logging.getLogger("ezdxf")` — no-ops like the other ported modules.
const logger = {
    debug(_msg) { },
    info(_msg) { },
};
export class ObjectsSection {
    doc;
    underlayKeyGenerator;
    _entity_space;
    constructor(doc, entities) {
        this.doc = doc;
        this.underlayKeyGenerator = new UnderlayKeyGenerator();
        this._entity_space = new EntitySpace();
        if (entities != null) {
            this._build(entities[Symbol.iterator]());
        }
    }
    /** Returns drawing entity database. (internal API) */
    get entitydb() {
        return this.doc.entitydb;
    }
    /** Returns entity space. (internal API) */
    getEntitySpace() {
        return this._entity_space;
    }
    nextUnderlayKey(checkfunc = () => true) {
        for (;;) {
            const key = this.underlayKeyGenerator.next();
            if (checkfunc(key)) {
                return key;
            }
        }
    }
    _build(entities) {
        const sectionHead = entities.next().value;
        if (sectionHead.dxftype() !== "SECTION" ||
            !sectionHead.baseClass[1].isEqual([2, "OBJECTS"])) {
            throw new DXFStructureError("Critical structure error in the OBJECTS section.");
        }
        for (;;) {
            const next = entities.next();
            if (next.done) {
                break;
            }
            // No check for valid entities here:
            // Use the audit or the recover module to fix invalid DXF files!
            this._entity_space.add(next.value);
        }
    }
    /** Export DXF entity by `tagwriter`. (internal API) */
    exportDxf(tagwriter) {
        tagwriter.writeStr("  0\nSECTION\n  2\nOBJECTS\n");
        this._entity_space.exportDxf(tagwriter);
        tagwriter.writeTag2(0, "ENDSEC");
    }
    /**
     * Create new DXF object, add it to the entity database and to the entity
     * space. (internal API)
     */
    newEntity(_type, dxfattribs) {
        const dxfEntity = factory.createDbEntry(_type, dxfattribs, this.doc);
        this._entity_space.add(dxfEntity);
        return dxfEntity;
    }
    /** Remove `entity` from entity space and destroy object. (internal API) */
    deleteEntity(entity) {
        this._entity_space.remove(entity);
        this.entitydb.deleteEntity(entity);
    }
    /** Delete all DXF objects. (internal API) */
    deleteAllEntities() {
        const db = this.entitydb;
        for (const entity of this._entity_space) {
            db.deleteEntity(entity);
        }
        this._entity_space.clear();
    }
    /**
     * Create a root dictionary. Has to be the first object in the objects
     * section. (internal API)
     */
    setupRootdict() {
        if (this.length) {
            throw new DXFStructureError("Can not create root dictionary in none empty objects section.");
        }
        logger.debug("Creating ROOT dictionary.");
        // root directory has no owner
        return this.addDictionary({ owner: "0", hardOwned: false });
    }
    /** Setup required management tables. (internal API) */
    setupObjectManagementTables(rootdict) {
        const setupPlotStyleNameTable = () => {
            const plotStyleNameDict = this.addDictionaryWithDefault({
                owner: rootdict.dxf.handle,
                hardOwned: false,
            });
            const placeholder = this.addPlaceholder({
                owner: plotStyleNameDict.dxf.handle,
            });
            plotStyleNameDict.setDefault(placeholder);
            plotStyleNameDict.setItem("Normal", placeholder);
            rootdict.setItem("ACAD_PLOTSTYLENAME", plotStyleNameDict);
        };
        const restoreTableHandle = (tableName, handle) => {
            // The original object table does not exist, but the handle is maybe used
            // by some DXF entities. Try to restore the original table handle.
            const newTable = rootdict.get(tableName);
            if (newTable instanceof Dictionary &&
                this.doc.entitydb.resetHandle(newTable, handle)) {
                logger.debug(`reset handle of table ${tableName} to #${handle}`);
            }
        };
        // check required object tables:
        for (const name of _OBJECT_TABLE_NAMES) {
            // Dictionary: existing table object
            // str: handle of not existing table object
            // null/undefined: no entry in the rootdict for "name"
            const table = rootdict.get(name);
            if (table instanceof Dictionary) {
                continue; // skip existing tables
            }
            logger.info(`creating ${name} dictionary`);
            if (name === "ACAD_PLOTSTYLENAME") {
                setupPlotStyleNameTable();
            }
            else {
                rootdict.addNewDict(name, false);
            }
            if (typeof table === "string" && isHandle(table)) {
                restoreTableHandle(name, table);
            }
        }
    }
    /** Add `entity` to OBJECTS section. (internal API) */
    addObject(entity) {
        if (is_dxf_object(entity)) {
            this._entity_space.add(entity);
        }
        else {
            throw new DXFTypeError(`invalid DXF type ${entity.dxftype()} for OBJECTS section`);
        }
    }
    /** Add DXF object with reactor. (internal API) */
    addDxfObjectWithReactor(dxftype, dxfattribs) {
        const dxfobject = this.newEntity(dxftype, dxfattribs);
        dxfobject.setReactors([dxfattribs["owner"]]);
        return dxfobject;
    }
    purge() {
        this._entity_space.purge();
    }
    // start of public interface
    /**
     * Returns the root DICTIONARY, or as AutoCAD calls it: the named DICTIONARY.
     */
    get rootdict() {
        if (this.length) {
            return this._entity_space.at(0);
        }
        return this.setupRootdict();
    }
    /** PORT: `__len__` — the count of all DXF objects in the OBJECTS section. */
    get length() {
        return this._entity_space.length;
    }
    /** PORT: `__iter__` — iterator of all DXF objects in the OBJECTS section. */
    *[Symbol.iterator]() {
        yield* this._entity_space;
    }
    /**
     * PORT: `__getitem__` — get entity at `index` (negative indices supported).
     * Upstream also accepts slices; slicing is deferred (no ported test needs it).
     */
    at(index) {
        return this._entity_space.at(index);
    }
    /**
     * PORT: `__contains__` — returns `true` if `entity` (a `DXFObject` or a handle
     * hex string) is stored in the OBJECTS section.
     */
    has(entity) {
        let target;
        if (typeof entity === "string") {
            target = this.entitydb.get(entity);
            if (target === undefined) {
                return false;
            }
        }
        else {
            target = entity;
        }
        for (const e of this._entity_space) {
            if (e === target) {
                return true;
            }
        }
        return false;
    }
    /** Get all DXF objects matching the entity query string. */
    query(query = "*") {
        return new EntityQuery(this[Symbol.iterator](), query);
    }
    /** Audit and repair OBJECTS section. */
    audit(auditor) {
        if (this.doc !== auditor.doc) {
            throw new Error("Auditor for different DXF document.");
        }
        for (const entity of this._entity_space) {
            if (!is_dxf_object(entity)) {
                auditor.fixedError(AuditError.REMOVED_INVALID_DXF_OBJECT, `Removed invalid DXF entity ${String(entity)} from OBJECTS section.`);
                auditor.trash(entity);
            }
        }
        this.reorg(auditor);
        this._entity_space.audit(auditor);
    }
    /**
     * Add new `Dictionary` object.
     *
     * PORT: options object instead of positional `(owner, hard_owned)`.
     */
    addDictionary(opts = {}) {
        const owner = opts.owner ?? "0";
        const hardOwned = opts.hardOwned ?? true;
        const entity = this.newEntity("DICTIONARY", {
            owner,
            hard_owned: hardOwned,
        });
        return entity;
    }
    /**
     * Add new `DictionaryWithDefault` object.
     *
     * PORT: options object instead of positional `(owner, default, hard_owned)`.
     */
    addDictionaryWithDefault(opts = {}) {
        const owner = opts.owner ?? "0";
        const def = opts.default ?? "0";
        const hardOwned = opts.hardOwned ?? true;
        const entity = this.newEntity("ACDBDICTIONARYWDFLT", {
            owner,
            default: def,
            hard_owned: hardOwned,
        });
        return entity;
    }
    /**
     * Add a new `DictionaryVar` object.
     *
     * PORT: options object instead of positional `(owner, value)`.
     */
    addDictionaryVar(opts = {}) {
        const owner = opts.owner ?? "0";
        const value = opts.value ?? "";
        return this.newEntity("DICTIONARYVAR", { owner, value });
    }
    /**
     * Add a new `XRecord` object.
     *
     * PORT: options object instead of positional `(owner)`.
     */
    addXrecord(opts = {}) {
        const owner = opts.owner ?? "0";
        return this.newEntity("XRECORD", { owner });
    }
    /**
     * Add a new `Placeholder` object.
     *
     * PORT: options object instead of positional `(owner)`.
     */
    addPlaceholder(opts = {}) {
        const owner = opts.owner ?? "0";
        return this.newEntity("ACDBPLACEHOLDER", { owner });
    }
    // end of public interface
    /**
     * Set raster variables.
     *
     * @param frame 0 = do not show image frame; 1 = show image frame
     * @param quality 0 = draft; 1 = high
     * @param units units for inserting images (see {@link RASTER_UNITS})
     */
    setRasterVariables(frame = 0, quality = 1, units = "m") {
        const units_ = RASTER_UNITS[units] ?? 0;
        if (!this.rootdict.has("ACAD_IMAGE_VARS")) {
            const rasterVars = this.addDxfObjectWithReactor("RASTERVARIABLES", {
                owner: this.rootdict.dxf.handle,
                frame,
                quality,
                units: units_,
            });
            this.rootdict.setItem("ACAD_IMAGE_VARS", rasterVars);
        }
        else {
            const rasterVars = this.rootdict.at("ACAD_IMAGE_VARS");
            rasterVars.dxf.frame = frame;
            rasterVars.dxf.quality = quality;
            rasterVars.dxf.units = units_;
        }
    }
    getRasterVariables() {
        if (!this.rootdict.has("ACAD_IMAGE_VARS")) {
            return [0, 1, "none"];
        }
        const rasterVars = this.rootdict.at("ACAD_IMAGE_VARS");
        return [
            rasterVars.dxf.frame,
            rasterVars.dxf.quality,
            REVERSE_RASTER_UNITS[rasterVars.dxf.units] ?? "none",
        ];
    }
    /**
     * Set wipeout variables.
     *
     * @param frame 0 = do not show image frame; 1 = show image frame
     */
    setWipeoutVariables(frame = 0) {
        if (!this.rootdict.has("ACAD_WIPEOUT_VARS")) {
            const wipeoutVars = this.addDxfObjectWithReactor("WIPEOUTVARIABLES", {
                owner: this.rootdict.dxf.handle,
                frame: Math.trunc(frame),
            });
            this.rootdict.setItem("ACAD_WIPEOUT_VARS", wipeoutVars);
        }
        else {
            const wipeoutVars = this.rootdict.at("ACAD_WIPEOUT_VARS");
            wipeoutVars.dxf.frame = Math.trunc(frame);
        }
    }
    getWipeoutFrameSetting() {
        if (!this.rootdict.has("ACAD_WIPEOUT_VARS")) {
            return 0;
        }
        const wipeoutVars = this.rootdict.at("ACAD_WIPEOUT_VARS");
        return wipeoutVars.dxf.frame;
    }
    /**
     * Add an {@link ImageDef} entity to the drawing (OBJECTS section).
     *
     * @param filename image file name (absolute path works best for AutoCAD)
     * @param sizeInPixel image size in pixel as (x, y) tuple
     * @param name image name for internal use, undefined for using filename
     */
    addImageDef(filename, sizeInPixel, name) {
        if (name === undefined) {
            name = filename;
        }
        const imageDict = this.rootdict.getRequiredDict("ACAD_IMAGE_DICT");
        const imageDef = this.addDxfObjectWithReactor("IMAGEDEF", {
            owner: imageDict.dxf.handle,
            filename,
            image_size: sizeInPixel,
        });
        imageDict.setItem(name, imageDef);
        return imageDef;
    }
    /** Add required IMAGEDEF_REACTOR object for IMAGEDEF object. (internal API) */
    addImageDefReactor(imageHandle) {
        const imageDefReactor = this.newEntity("IMAGEDEF_REACTOR", {
            owner: imageHandle,
            image_handle: imageHandle,
        });
        return imageDefReactor;
    }
    /**
     * Add an {@link UnderlayDefinition} entity to the drawing (OBJECTS section).
     * `filename` is the underlay file name as relative or absolute path and `fmt`
     * as string (pdf, dwf, dgn). The underlay definition is required to create an
     * underlay reference.
     *
     * @param filename underlay file name
     * @param fmt file format as string 'pdf' | 'dwf' | 'dgn'
     * @param name pdf format = page number to display; dgn format = 'default'; dwf = ????
     */
    addUnderlayDef(filename, fmt = "pdf", name) {
        fmt = fmt.toUpperCase();
        let underlayDictName;
        let underlayDefEntity;
        if (fmt === "PDF" || fmt === "DWF" || fmt === "DGN") {
            underlayDictName = `ACAD_${fmt}DEFINITIONS`;
            underlayDefEntity = `${fmt}DEFINITION`;
        }
        else {
            throw new DXFValueError(`Unsupported file format: '${fmt}'`);
        }
        if (name === undefined) {
            if (fmt === "PDF") {
                name = "1"; // Display first page by default
            }
            else if (fmt === "DGN") {
                name = "default";
            }
            else {
                name = "Model"; // Display model space for DWF ???
            }
        }
        const underlayDict = this.rootdict.getRequiredDict(underlayDictName);
        const underlayDef = this.newEntity(underlayDefEntity, {
            owner: underlayDict.dxf.handle,
            filename,
            name,
        });
        // auto-generated underlay key
        const key = this.nextUnderlayKey((k) => !underlayDict.has(k));
        underlayDict.setItem(key, underlayDef);
        return underlayDef;
    }
    /**
     * Creates a new GeoData entity — it resides in the OBJECTS section and is
     * linked to a layout by an extension dictionary in its BLOCK_RECORD.
     * Requires DXF R2010+.
     */
    addGeodata(owner = "0", dxfattribs) {
        return this.addDxfObjectWithReactor("GEODATA", {
            ...(dxfattribs ?? {}),
            owner,
        });
    }
    /** Validate and recreate the integrity of the OBJECTS section. */
    reorg(auditor) {
        if (auditor == null) {
            if (this.doc == null) {
                throw new Error("valid document required");
            }
            auditor = new Auditor(this.doc);
        }
        const sanitizer = new _Sanitizer(auditor, this);
        sanitizer.execute();
        return auditor;
    }
}
/**
 * PORT of `_Sanitizer` — validate and recreate the integrity of the OBJECTS
 * section: restore dictionary-entry owner handles, drop invalid entries from
 * the known object-management dictionaries, remove orphaned dictionaries, and
 * recreate the required object-management structures.
 */
class _Sanitizer {
    objects;
    auditor;
    rootdict;
    removedEntity = true;
    constructor(auditor, objects) {
        this.objects = objects;
        this.auditor = auditor;
        this.rootdict = objects.rootdict;
    }
    *dictionaries() {
        for (const d of this.objects) {
            if (d instanceof Dictionary) {
                yield d;
            }
        }
    }
    execute(maxLoops = 100) {
        this.restoreOwnerHandlesOfDictionaryEntries();
        this.validateKnownDictionaries();
        let loops = 0;
        this.removedEntity = true;
        while (this.removedEntity && loops < maxLoops) {
            loops += 1;
            this.removedEntity = false;
            this.removeOrphanedDictionaries();
            // Run audit on all entities of the OBJECTS section to take the removed
            // dictionaries into account.
            this.auditObjects();
        }
        this.createRequiredStructures();
    }
    restoreOwnerHandlesOfDictionaryEntries() {
        const entitydb = this.auditor.entitydb;
        for (const dictionary of this.dictionaries()) {
            const purge = []; // list of keys to discard
            const dictHandle = dictionary.dxf.handle;
            const reclaimEntity = (entity) => {
                entity.dxf.owner = dictHandle;
                this.auditor.fixedError(AuditError.INVALID_OWNER_HANDLE, `Fixed invalid owner handle of ${String(entity)}.`);
            };
            const purgeKey = (key) => {
                purge.push(key);
                this.auditor.fixedError(AuditError.INVALID_OWNER_HANDLE, `Removed invalid key ${key} in ${String(dictionary)}.`);
            };
            for (const [key, entity] of dictionary.items()) {
                if (typeof entity === "string" || entity == null) {
                    // handle is not resolved -> entity does not exist
                    purgeKey(key);
                    continue;
                }
                const ownerHandle = entity.dxf.get("owner");
                if (ownerHandle === dictHandle) {
                    continue;
                }
                const parentDict = entitydb.get(ownerHandle);
                if (parentDict instanceof Dictionary &&
                    parentDict.findKey(entity)) {
                    // entity belongs to parentDict, discard key
                    purgeKey(key);
                }
                else {
                    reclaimEntity(entity);
                }
            }
            for (const key of purge) {
                dictionary.discard(key);
            }
        }
    }
    removeOrphanedDictionaries() {
        const entitydb = this.auditor.entitydb;
        const rootdict = this.rootdict;
        const killDictionary = (dictionary) => {
            entitydb.discard(dictionary);
            dictionary.silentKill();
        };
        for (const dictionary of this.dictionaries()) {
            if (dictionary === rootdict) {
                continue;
            }
            const owner = entitydb.get(dictionary.dxf.get("owner"));
            if (owner == null) {
                // owner does not exist: a DICTIONARY without an owner has no purpose and
                // the owner can not be determined, except by searching all dictionaries
                // for an entry that references this DICTIONARY, which is done in
                // restoreOwnerHandlesOfDictionaryEntries().
                killDictionary(dictionary);
                continue;
            }
            if (!(owner instanceof Dictionary)) {
                continue;
            }
            const key = owner.findKey(dictionary);
            if (!key) {
                // owner dictionary has no entry for this dict
                killDictionary(dictionary);
            }
        }
    }
    validateKnownDictionaries() {
        const auditor = this.auditor;
        for (const [dictName, expectedType] of Object.entries(KNOWN_DICT_CONTENT)) {
            const objectDict = this.rootdict.get(dictName);
            if (!(objectDict instanceof Dictionary)) {
                continue;
            }
            const purgeKeys = [];
            for (const [key, entry] of objectDict.items()) {
                if (entry instanceof DXFEntity &&
                    entry.dxftype() !== expectedType) {
                    auditor.fixedError(AuditError.REMOVED_INVALID_DXF_OBJECT, `Removed invalid type ${String(entry)} from ` +
                        `${String(objectDict)}<${dictName}>, expected type ${expectedType}`);
                    purgeKeys.push(key);
                    auditor.trash(entry);
                }
            }
            for (const key of purgeKeys) {
                objectDict.discard(key);
            }
        }
    }
    createRequiredStructures() {
        this.objects.setupObjectManagementTables(this.rootdict);
        const doc = this.objects.doc;
        // update ObjectCollections:
        doc.materials.updateObjectDict();
        doc.materials.createRequiredEntries?.();
        doc.mline_styles.updateObjectDict();
        doc.mline_styles.createRequiredEntries?.();
        doc.mleader_styles.updateObjectDict();
        doc.mleader_styles.createRequiredEntries?.();
        doc.groups.updateObjectDict();
    }
    cleanupEntitydb() {
        this.auditor.emptyTrashcan();
        this.auditor.entitydb.purge();
    }
    auditObjects() {
        this.cleanupEntitydb();
        const auditor = this.auditor;
        const currentDbSize = auditor.entitydb.length;
        for (const entity of this.objects) {
            if (!entity.dxf.hasattr("owner")) {
                // checkOwnerExist() ignores entities without owner handle
                auditor.fixedError(AuditError.INVALID_OWNER_HANDLE, `Deleted ${String(entity)} entity without owner handle.`);
                auditor.trash(entity);
                continue;
            }
            auditor.checkOwnerExist(entity);
            entity.audit(auditor);
        }
        auditor.emptyTrashcan();
        if (currentDbSize !== auditor.entitydb.length) {
            this.removedEntity = true;
        }
    }
}
