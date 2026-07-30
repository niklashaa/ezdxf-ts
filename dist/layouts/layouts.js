// Copyright (c) 2011-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/layouts/layouts.py — the `Layouts` manager. See CONVENTIONS.md
// and docs/PLAN_DOCUMENT.md (wave W6).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `_layouts` (name-keyed) is a `Map<string, Layout>`; `_dxf_layouts` is the
//   `ACAD_LAYOUT` Dictionary from the root dictionary.
// * `audit` references two AuditError codes (108 / 109) that are not yet in the
//   ported audit.ts enum (only the codes exercised by earlier waves were
//   added). They are referenced by value here to avoid editing audit.ts; add
//   them to the enum when audit.ts is completed.
import { DXFKeyError, DXFValueError, DXFStructureError, MODEL_SPACE_R2000, PAPER_SPACE_R2000, TMP_PAPER_SPACE_NAME, } from "../lldxf/const.js";
import { isValidTableName } from "../lldxf/validator.js";
import { Modelspace, Paperspace } from "./layout.js";
import { BlockRecord } from "../entities/index.js";
// PORT: `logging.getLogger("ezdxf")` — no-op stub like the other ported modules.
const logger = {
    debug(_msg) { },
};
// PORT: AuditError codes not yet present in the ported audit.ts enum.
const ORPHANED_LAYOUT_ENTITY = 108;
const ORPHANED_PAPER_SPACE_BLOCK_RECORD_ENTITY = 109;
/**
 * AutoCAD uses case-insensitive layout names, but stores the name
 * case-sensitive.
 */
export function key(name) {
    return name.toUpperCase();
}
export const MODEL = key("Model");
export class Layouts {
    doc;
    // Store layout names in normalized form: key(name)
    _layouts = new Map();
    // key: layout name as original case-sensitive string; value: DXFLayout()
    _dxf_layouts;
    /** Default constructor. (internal API) */
    constructor(doc) {
        this.doc = doc;
        this._dxf_layouts = doc.rootdict.at("ACAD_LAYOUT");
    }
    /** Constructor from scratch. (internal API) */
    static setup(doc) {
        const layouts = new Layouts(doc);
        layouts.setupModelspace();
        layouts.setupPaperspace();
        return layouts;
    }
    /**
     * PORT: `__len__`. Returns count of existing layouts, including the modelspace
     * layout.
     */
    get length() {
        return this._layouts.size;
    }
    /** PORT: `__contains__`. Returns `true` if layout `name` exists. */
    has(name) {
        return this._layouts.has(key(name));
    }
    /**
     * PORT: `__iter__`. Returns iterable of all layouts, including the modelspace
     * layout.
     */
    *[Symbol.iterator]() {
        yield* this._layouts.values();
    }
    _addLayout(name, layout) {
        const dxfLayout = layout.dxfLayout;
        dxfLayout.dxf.name = name;
        dxfLayout.dxf.owner = this._dxf_layouts.dxf.handle;
        this._layouts.set(key(name), layout);
        this._dxf_layouts.setItem(name, dxfLayout);
    }
    _discard(layout) {
        const name = layout.name;
        this._dxf_layouts.discard(name);
        this._layouts.delete(key(name));
    }
    /** Append an existing (copied) paperspace layout as last layout tab. */
    appendLayout(layout) {
        let index = 1;
        const baseLayoutName = layout.dxf.name;
        let layoutName = baseLayoutName;
        while (this.has(layoutName)) {
            index += 1;
            layoutName = `${baseLayoutName} (${index})`;
        }
        layout.dxf.taborder = this._layouts.size + 1;
        this._addLayout(layoutName, layout);
    }
    /** Modelspace setup. (internal API) */
    setupModelspace() {
        this._newSpecial(Modelspace, "Model", MODEL_SPACE_R2000, { taborder: 0 });
    }
    /** First layout setup. (internal API) */
    setupPaperspace() {
        this._newSpecial(Paperspace, "Layout1", PAPER_SPACE_R2000, { taborder: 1 });
    }
    _newSpecial(cls, name, blockName, dxfattribs) {
        if (this._layouts.has(name)) {
            throw new DXFValueError(`Layout "${name}" already exists`);
        }
        dxfattribs["owner"] = this._dxf_layouts.dxf.handle;
        const layout = cls.new(name, blockName, this.doc, dxfattribs);
        this._addLayout(name, layout);
        return layout;
    }
    /** Returns a unique paperspace name. (internal API) */
    uniquePaperspaceName() {
        const blocks = this.doc.blocks;
        let count = 0;
        while (blocks.has(`*Paper_Space${count}`)) {
            count += 1;
        }
        return `*Paper_Space${count}`;
    }
    /** Returns a new `Paperspace` layout. */
    new(name, dxfattribs) {
        if (!isValidTableName(name)) {
            throw new DXFValueError("Layout name contains invalid characters.");
        }
        if (this.has(name)) {
            throw new DXFValueError(`Layout "${name}" already exist.`);
        }
        const attribs = { ...(dxfattribs ?? {}) }; // copy attribs
        attribs["owner"] = this._dxf_layouts.dxf.handle;
        if (!("taborder" in attribs)) {
            attribs["taborder"] = this._layouts.size + 1;
        }
        const blockName = this.uniquePaperspaceName();
        const layout = Paperspace.new(name, blockName, this.doc, attribs);
        // Default extents are ok!
        // Reset limits to (0, 0) and (paper width, paper height)
        layout.resetLimits();
        this._addLayout(name, layout);
        return layout;
    }
    /** Constructor if loading from file. (internal API) */
    static load(doc) {
        const layouts = new Layouts(doc);
        layouts.setupFromRootdict();
        // DXF R12: block/block_record for *Model_Space and *Paper_Space already
        // exist:
        if (layouts.length < 2) {
            // restore missing DXF Layouts
            layouts.restore("Model", MODEL_SPACE_R2000, 0);
            layouts.restore("Layout1", PAPER_SPACE_R2000, 1);
        }
        return layouts;
    }
    /** Restore layout from block if DXFLayout does not exist. (internal API) */
    restore(name, blockRecordName, taborder) {
        if (this.has(name)) {
            return;
        }
        const blockLayout = this.doc.blocks.get(blockRecordName);
        this._newFromBlockLayout(name, blockLayout, taborder);
    }
    _newFromBlockLayout(name, blockLayout, taborder) {
        const dxfattribs = {
            owner: this._dxf_layouts.dxf.handle,
            name,
            block_record_handle: blockLayout.blockRecordHandle,
            taborder,
        };
        const dxfLayout = this.doc.objects.newEntity("LAYOUT", dxfattribs);
        let layout;
        if (key(name) === MODEL) {
            layout = Modelspace.load(dxfLayout, this.doc);
        }
        else {
            layout = Paperspace.load(dxfLayout, this.doc);
        }
        this._addLayout(name, layout);
        return layout;
    }
    /** Setup layout manager from root dictionary. (internal API) */
    setupFromRootdict() {
        for (const [name, dxfLayout] of this._dxf_layouts.items()) {
            if (typeof dxfLayout === "string") {
                logger.debug(`ignore missing LAYOUT(#${dxfLayout}) entity '${name}'`);
                continue;
            }
            let layout;
            if (key(name) === MODEL) {
                layout = new Modelspace(dxfLayout, this.doc);
            }
            else {
                layout = new Paperspace(dxfLayout, this.doc);
            }
            // assert name == layout.dxf.name
            this._layouts.set(key(name), layout);
        }
    }
    /** Returns the `Modelspace` layout. */
    modelspace() {
        return this.get("Model");
    }
    /**
     * Returns a list of all layout names, all names in original case-sensitive
     * form.
     */
    names() {
        return [...this._layouts.values()].map((layout) => layout.name);
    }
    /**
     * Returns `Layout` by `name`, case-insensitive "Model" == "MODEL".
     */
    get(name) {
        const resolved = name || this.namesInTaborder()[1]; // first paperspace layout
        const layout = this._layouts.get(key(resolved));
        if (layout === undefined) {
            throw new DXFKeyError(resolved);
        }
        return layout;
    }
    /** Rename a layout from `oldName` to `newName`. */
    rename(oldName, newName) {
        if (key(oldName) === MODEL) {
            throw new DXFValueError("Can not rename model space.");
        }
        if (this.has(newName)) {
            throw new DXFValueError(`Layout "${newName}" already exist.`);
        }
        if (!this.has(oldName)) {
            throw new DXFValueError(`Layout "${oldName}" does not exist.`);
        }
        const layout = this.get(oldName);
        this._discard(layout);
        this._addLayout(newName, layout);
    }
    /**
     * Returns all layout names in tab order as shown in CAD applications.
     */
    namesInTaborder() {
        const names = [...this._layouts.values()].map((layout) => [layout.dxf.taborder, layout.name]);
        names.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : a[1] < b[1] ? -1 : a[1] > b[1] ? 1 : 0));
        return names.map(([, name]) => name);
    }
    /** Returns the owner layout for a DXF `entity`. */
    getLayoutForEntity(entity) {
        const owner = entity.dxf.owner;
        if (owner == null) {
            throw new DXFKeyError("No associated layout, owner is None.");
        }
        return this.getLayoutByKey(entity.dxf.owner);
    }
    /** Returns a layout by its `layoutKey`. (internal API) */
    getLayoutByKey(layoutKey) {
        const errorMsg = `Layout with key "${layoutKey}" does not exist.`;
        let blockRecord;
        try {
            blockRecord = this.doc.entitydb.getItem(layoutKey);
        }
        catch {
            throw new DXFKeyError(errorMsg);
        }
        if (!(blockRecord instanceof BlockRecord)) {
            // VERTEX, ATTRIB, SEQEND are owned by the parent entity
            throw new DXFKeyError(errorMsg);
        }
        let dxfLayout;
        try {
            dxfLayout = this.doc.entitydb.getItem(blockRecord.dxf.layout);
        }
        catch {
            throw new DXFKeyError(errorMsg);
        }
        return this.get(dxfLayout.dxf.name);
    }
    /** Returns layout key for the active paperspace layout. (internal API) */
    getActiveLayoutKey() {
        const activeLayoutBlockRecord = this.doc.block_records.get(PAPER_SPACE_R2000);
        return activeLayoutBlockRecord.dxf.handle;
    }
    /** Set layout `name` as active paperspace layout. */
    setActiveLayout(name) {
        if (key(name) === MODEL) {
            // reserved layout name
            throw new DXFValueError("Can not set model space as active layout");
        }
        // raises KeyError if layout 'name' does not exist
        const newActiveLayout = this.get(name);
        const oldActiveLayoutKey = this.getActiveLayoutKey();
        if (oldActiveLayoutKey === newActiveLayout.layoutKey) {
            return; // layout 'name' is already the active layout
        }
        const blocks = this.doc.blocks;
        const newActivePaperSpaceName = newActiveLayout.blockRecordName;
        blocks.renameBlock(PAPER_SPACE_R2000, TMP_PAPER_SPACE_NAME);
        blocks.renameBlock(newActivePaperSpaceName, PAPER_SPACE_R2000);
        blocks.renameBlock(TMP_PAPER_SPACE_NAME, newActivePaperSpaceName);
    }
    /** Delete layout `name` and destroy all entities in that layout. */
    delete(name) {
        if (key(name) === MODEL) {
            throw new DXFValueError("Can not delete modelspace layout.");
        }
        const layout = this.get(name);
        if (this.length < 3) {
            throw new DXFValueError("Can not delete last paperspace layout.");
        }
        if (layout.layoutKey === this.getActiveLayoutKey()) {
            // Layout `name` is the active layout:
            for (const layoutName of this._layouts.keys()) {
                // Set any other paperspace layout as active layout
                if (layoutName !== key(name) && layoutName !== MODEL) {
                    this.setActiveLayout(layoutName);
                    break;
                }
            }
        }
        this._discard(layout);
        layout.destroy();
    }
    /** Returns the active paperspace layout. */
    activeLayout() {
        for (const layout of this) {
            if (layout.isActivePaperspace) {
                return layout;
            }
        }
        throw new DXFStructureError("No active paperspace layout found.");
    }
    audit(auditor) {
        const doc = auditor.doc;
        // Find/remove orphaned LAYOUT objects:
        for (const layout of doc.objects) {
            if (layout.dxftype() !== "LAYOUT") {
                continue;
            }
            const name = layout.dxf.get("name");
            if (name === undefined || !this.has(name)) {
                auditor.fixedError(ORPHANED_LAYOUT_ENTITY, `Removed orphaned ${String(layout)} "${name}"`);
                doc.objects.deleteEntity(layout);
            }
        }
        // Find/remove orphaned paperspace BLOCK_RECORDS named: *Paper_Space...
        const pspBrHandles = new Set();
        for (const br of doc.block_records) {
            if (br.dxf.name.toLowerCase().startsWith("*paper_space")) {
                pspBrHandles.add(br.dxf.handle);
            }
        }
        const pspLayoutBrHandles = new Set();
        for (const layout of this._layouts.values()) {
            if (key(layout.name) !== MODEL) {
                pspLayoutBrHandles.add(layout.dxf.block_record_handle);
            }
        }
        const mismatch = [...pspBrHandles].filter((h) => !pspLayoutBrHandles.has(h));
        if (mismatch.length) {
            for (const handle of mismatch) {
                const br = doc.entitydb.get(handle);
                const name = br?.dxf.get("name");
                auditor.fixedError(ORPHANED_PAPER_SPACE_BLOCK_RECORD_ENTITY, `Removed orphaned layout ${String(br)} "${name}"`);
                if (name !== undefined && doc.blocks.has(name)) {
                    doc.blocks.deleteBlock(name, { safe: false });
                }
                else if (name !== undefined) {
                    doc.block_records.remove(name);
                }
            }
        }
        // Does not check the LAYOUT content this is done in the BlockSection,
        // because the content of layouts is stored as blocks.
    }
}
