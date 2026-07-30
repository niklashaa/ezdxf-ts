// Copyright (c) 2019-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/layer.py — the DXF LAYER entity plus the shared
// `acdb_symbol_table_record` DefSubclass (imported by every other table-entry
// module) and the VIEWPORT layer-override machinery (LayerOverrides). See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-A).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `acdb_symbol_table_record` — the empty "AcDbSymbolTableRecord" DefSubclass
//   is hoisted here (as upstream) and re-exported by ltype/textstyle/... so
//   there is a single shared instance.
// * `color`/`rgb` — Python `@property` on the class (distinct from the DXF
//   attribute `dxf.color`/`dxf.true_color`); ported as class getters/setters.
//   `rgb`'s getter returns an `RGB` (from colors.int2rgb) and its setter accepts
//   `RGB | readonly number[]` (TS permits divergent get/set types).
// * doc-coupled methods (`rename`, `set_required_attributes`, `get_vp_overrides`
//   and the LayerOverrides load/store helpers, `audit`, `register_resources`,
//   `map_resources`) reference tables/entitydb/xref/Viewport that land in later
//   phases. They are ported faithfully but typed structurally against the `doc`
//   (see `LayerDoc`), guarded by `doc` presence, and are not exercised by the
//   phase-3 tests. The Viewport-coupled bits (`is_layer_frozen_in_vp`,
//   `rename_frozen_layer`) are stubbed with "phase 5" PORT notes.
// ============================================================================
import { isValidLayerName, isValidTableName, isValidLineweight, fixLineweight, isIntegerBool, isValidRgb, } from "../lldxf/validator.js";
import { DXF12, SUBCLASS_MARKER, DXF2000, DXF2007, DXF2004, INVALID_NAME_CHARACTERS, DXFValueError, LINEWEIGHT_BYBLOCK, LINEWEIGHT_BYLAYER, LINEWEIGHT_DEFAULT, OVR_ALPHA_KEY, OVR_COLOR_KEY, OVR_LTYPE_KEY, OVR_LW_KEY, OVR_ALPHA_CODE, OVR_COLOR_CODE, OVR_LTYPE_CODE, OVR_LW_CODE, OVR_VP_HANDLE_CODE, OVR_APP_ALPHA, OVR_APP_COLOR, OVR_APP_LTYPE, OVR_APP_LW, } from "../lldxf/const.js";
import { DXFAttr, DXFAttributes, DefSubclass, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { int2rgb, rgb2int, transparency2float, float2transparency, decodeRawColor, encodeRawColor, COLOR_TYPE_ACI, COLOR_TYPE_RGB, } from "../colors.js";
import { AuditError } from "../audit.js";
import { DXFTag } from "../lldxf/types.js";
import { base_class, DXFEntity } from "./dxfentity.js";
import * as factory from "./factory.js";
// PORT: `logging.getLogger("ezdxf")` — no ported test observes log output;
// modelled as no-ops like the other ported modules.
const logger = {
    debug(_msg) { },
};
export function isValidLayerColorIndex(aci) {
    // BYBLOCK or BYLAYER is not valid a layer color!
    return -256 < aci && aci < 256 && aci !== 0;
}
export function fixLayerColor(aci) {
    return isValidLayerColorIndex(aci) ? aci : 7;
}
export function isValidLayerLineweight(lw) {
    if (isValidLineweight(lw)) {
        if (lw !== LINEWEIGHT_BYLAYER && lw !== LINEWEIGHT_BYBLOCK) {
            return true;
        }
    }
    return false;
}
export function fixLayerLineweight(lw) {
    if (lw === LINEWEIGHT_BYLAYER || lw === LINEWEIGHT_BYBLOCK) {
        return LINEWEIGHT_DEFAULT;
    }
    else {
        return fixLineweight(lw);
    }
}
// The empty base DefSubclass shared by ALL table-entry records — exported here
// (as upstream) and imported by ltype/textstyle/dimstyle/appid/...
export const acdb_symbol_table_record = new DefSubclass("AcDbSymbolTableRecord", {});
export const acdb_layer_table_record = new DefSubclass("AcDbLayerTableRecord", {
    // Layer name as string
    name: new DXFAttr(2, { validator: isValidLayerName }),
    flags: new DXFAttr(70, { default: 0 }),
    // ACI color index, color < 0 indicates layer status: off
    color: new DXFAttr(62, {
        default: 7,
        validator: isValidLayerColorIndex,
        fixer: fixLayerColor,
    }),
    // True color as 24 bit int value: 0x00RRGGBB
    true_color: new DXFAttr(420, { dxfversion: DXF2004, optional: true }),
    // Linetype name as string
    linetype: new DXFAttr(6, {
        default: "Continuous",
        validator: isValidTableName,
    }),
    // 0 = don't plot layer; 1 = plot layer
    plot: new DXFAttr(290, {
        default: 1,
        dxfversion: DXF2000,
        optional: true,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // Default lineweight 1/100 mm, min 0 = 0.0mm, max 211 = 2.11mm
    lineweight: new DXFAttr(370, {
        default: LINEWEIGHT_DEFAULT,
        dxfversion: DXF2000,
        validator: isValidLayerLineweight,
        fixer: fixLayerLineweight,
    }),
    // Handle to PlotStyleName, group code 390 is required by AutoCAD
    plotstyle_handle: new DXFAttr(390, { dxfversion: DXF2000 }),
    // Handle to Material object
    material_handle: new DXFAttr(347, { dxfversion: DXF2007 }),
    // Handle to ???
    unknown1: new DXFAttr(348, { dxfversion: DXF2007, optional: true }),
});
// PORT: all group codes in acdb_layer_table_record are unique, so the mapping
// never contains string[] arrays — cast to the flat map the loader expects.
const acdb_layer_table_record_group_codes = groupCodeMapping(acdb_layer_table_record);
const AcAecLayerStandard = "AcAecLayerStandard";
const AcCmTransparency = "AcCmTransparency";
/** DXF LAYER entity */
export class Layer extends DXFEntity {
    static DXFTYPE = "LAYER";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_symbol_table_record, acdb_layer_table_record);
    static DEFAULT_ATTRIBS = { name: "0" };
    static FROZEN = 0b00000001;
    static THAW = 0b11111110;
    static LOCK = 0b00000100;
    static UNLOCK = 0b11111011;
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.simpleDxfattribsLoader(dxf, acdb_layer_table_record_group_codes);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        if (tagwriter.dxfversion > DXF12) {
            tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
            tagwriter.writeTag2(SUBCLASS_MARKER, acdb_layer_table_record.name);
        }
        this.dxf.exportDxfAttribs(tagwriter, [
            "name",
            "flags",
            "color",
            "true_color",
            "linetype",
            "plot",
            "lineweight",
            "plotstyle_handle",
            "material_handle",
            "unknown1",
        ]);
    }
    setRequiredAttributes() {
        if (this.doc == null) {
            throw new Error("valid DXF document required");
        }
        const doc = this.doc;
        if (!this.dxf.hasattr("material_handle")) {
            const global_ = doc.materials.get("Global");
            const handle = global_ instanceof DXFEntity ? global_.dxf.handle : global_;
            this.dxf.set("material_handle", handle);
        }
        if (!this.dxf.hasattr("plotstyle_handle")) {
            const normal = doc.plotstyles.get("Normal");
            const handle = normal instanceof DXFEntity ? normal.dxf.handle : normal;
            this.dxf.set("plotstyle_handle", handle);
        }
    }
    /** Returns `true` if layer is frozen. */
    isFrozen() {
        return (this.dxf.get("flags") & Layer.FROZEN) > 0;
    }
    /** Freeze layer. */
    freeze() {
        this.dxf.set("flags", this.dxf.get("flags") | Layer.FROZEN);
    }
    /** Thaw layer. */
    thaw() {
        this.dxf.set("flags", this.dxf.get("flags") & Layer.THAW);
    }
    /** Returns `true` if layer is locked. */
    isLocked() {
        return (this.dxf.get("flags") & Layer.LOCK) > 0;
    }
    /** Lock layer, entities on this layer are not editable in CAD applications. */
    lock() {
        this.dxf.set("flags", this.dxf.get("flags") | Layer.LOCK);
    }
    /** Unlock layer, entities on this layer are editable in CAD applications. */
    unlock() {
        this.dxf.set("flags", this.dxf.get("flags") & Layer.UNLOCK);
    }
    /** Returns `true` if layer is off. */
    isOff() {
        return this.dxf.get("color") < 0;
    }
    /** Returns `true` if layer is on. */
    isOn() {
        return !this.isOff();
    }
    /** Switch layer `on` (visible). */
    on() {
        this.dxf.set("color", Math.abs(this.dxf.get("color")));
    }
    /** Switch layer `off` (invisible). */
    off() {
        this.dxf.set("color", -Math.abs(this.dxf.get("color")));
    }
    /**
     * Get layer color, safe method for getting the layer color, because
     * `dxf.color` is negative for layer status `off`.
     */
    getColor() {
        return Math.abs(this.dxf.get("color"));
    }
    /**
     * Set layer color, safe method for setting the layer color, because
     * `dxf.color` is negative for layer status `off`.
     */
    setColor(color) {
        color = this.isOn() ? Math.abs(color) : -Math.abs(color);
        this.dxf.set("color", color);
    }
    /**
     * Returns RGB true color as `RGB` or `null` if attribute `dxf.true_color` is
     * not set.
     */
    get rgb() {
        if (this.dxf.hasattr("true_color")) {
            return int2rgb(this.dxf.get("true_color"));
        }
        else {
            return null;
        }
    }
    /** Set RGB true color as (r, g, b)-tuple e.g. (12, 34, 56). */
    set rgb(rgb) {
        this.dxf.set("true_color", rgb2int(rgb));
    }
    /**
     * Get layer color, safe method for getting the layer color, because
     * `dxf.color` is negative for layer status `off`.
     */
    get color() {
        return this.getColor();
    }
    /**
     * Set layer color, safe method for setting the layer color, because
     * `dxf.color` is negative for layer status `off`.
     */
    set color(value) {
        this.setColor(value);
    }
    get description() {
        let xdata;
        try {
            xdata = this.getXdata(AcAecLayerStandard);
        }
        catch (e) {
            if (e instanceof DXFValueError) {
                return "";
            }
            throw e;
        }
        if (xdata.length > 1) {
            // this is the usual case in BricsCAD
            return xdata[1].value;
        }
        else {
            return "";
        }
    }
    set description(value) {
        // create AppID table entry if not present
        const doc = this.doc;
        if (doc && !doc.appids.contains(AcAecLayerStandard)) {
            doc.appids.new(AcAecLayerStandard);
        }
        this.discardXdata(AcAecLayerStandard);
        this.setXdata(AcAecLayerStandard, [
            [1000, ""],
            [1000, value],
        ]);
    }
    get transparency() {
        let xdata;
        try {
            xdata = this.getXdata(AcCmTransparency);
        }
        catch (e) {
            if (e instanceof DXFValueError) {
                return 0.0;
            }
            throw e;
        }
        const t = xdata[0].value;
        if (t & 0x2000000) {
            // is this a real transparency value?
            // Transparency BYBLOCK (0x01000000) make no sense for a layer!?
            return transparency2float(t);
        }
        return 0.0;
    }
    set transparency(value) {
        // create AppID table entry if not present
        const doc = this.doc;
        if (doc && !doc.appids.contains(AcCmTransparency)) {
            doc.appids.new(AcCmTransparency);
        }
        if (0 <= value && value <= 1) {
            this.discardXdata(AcCmTransparency);
            this.setXdata(AcCmTransparency, [[1071, float2transparency(value)]]);
        }
        else {
            // ValueError -> native Error
            throw new Error("Value out of range [0, 1].");
        }
    }
    /**
     * Rename layer and all known (documented) references to this layer.
     *
     * @throws Error if `name` contains invalid characters, if layer `name`
     *   already exists, or when renaming layers "0"/"DEFPOINTS".
     */
    rename(name) {
        if (!isValidLayerName(name)) {
            throw new Error(`Name contains invalid characters: ${INVALID_NAME_CHARACTERS}.`);
        }
        if (this.doc == null) {
            throw new Error("valid DXF document is required");
        }
        const doc = this.doc;
        const layers = doc.layers;
        const currentName = this.dxf.get("name");
        if (["0", "defpoints"].includes(currentName.toLowerCase())) {
            throw new Error(`Can not rename layer "${currentName}".`);
        }
        if (layers.hasEntry(name)) {
            throw new Error(`Layer "${name}" already exist.`);
        }
        const old = this.dxf.get("name");
        this.dxf.set("name", name);
        layers.replace(old, this);
        this.renameLayerReferences(old, name);
    }
    renameLayerReferences(oldName, newName) {
        if (this.doc == null) {
            throw new Error("valid DXF document is required");
        }
        const doc = this.doc;
        const key = doc.layers.key.bind(doc.layers);
        const oldKey = key(oldName);
        for (const e of doc.entitydb.values()) {
            if (e.dxf.hasattr("layer") && key(e.dxf.get("layer")) === oldKey) {
                e.dxf.set("layer", newName);
            }
            const entityType = e.dxftype();
            if (entityType === "VIEWPORT") {
                e.renameFrozenLayer(oldName, newName);
            }
            else if (entityType === "LAYER_FILTER") {
                // todo: if LAYER_FILTER implemented, add support for renaming layers
                logger.debug(`renaming layer "${oldName}" - document contains LAYER_FILTER`);
            }
            else if (entityType === "LAYER_INDEX") {
                // todo: if LAYER_INDEX implemented, add support for renaming layers
                logger.debug(`renaming layer "${oldName}" - document contains LAYER_INDEX`);
            }
        }
    }
    /** Returns the `LayerOverrides` object for this layer. */
    getVpOverrides() {
        return new LayerOverrides(this);
    }
    registerResources(registry) {
        if (this.doc == null) {
            throw new Error("LAYER entity must be assigned to a document");
        }
        super.registerResources(registry);
        // PORT: upstream reads `dxf.linetype`, which resolves the DXF default
        // ("Continuous") when unset — use `getDefault`, not `get` (null would break
        // the registry).
        registry.addLinetype(this.dxf.getDefault("linetype"));
        registry.addHandle(this.dxf.get("material_handle"));
        // current plot style will be replaced by default plot style "Normal"
    }
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        this.dxf.set("linetype", mapping.getLinetype(this.dxf.getDefault("linetype")));
        mapping.mapExistingHandle(this, clone, "material_handle", { optional: true });
        // remove handles pointing to the source document:
        clone.dxf.discard("plotstyle_handle"); // replaced by plot style "Normal"
        clone.dxf.discard("unknown1");
        // create required handles to resources in the target document
        clone.setRequiredAttributes();
        // todo: map layer overrides
        // remove layer overrides
        clone.discardExtensionDict();
    }
    audit(auditor) {
        super.audit(auditor);
        const linetype = this.dxf.linetype;
        if (auditor.doc.linetypes.hasEntry(linetype)) {
            return;
        }
        this.dxf.linetype = "Continuous";
        auditor.fixedError(AuditError.UNDEFINED_LINETYPE, `Replaced undefined linetype ${linetype} in layer '${this.dxf.name}' by CONTINUOUS`, this, linetype);
    }
}
/**
 * The layer attribute values overridden in a single VIEWPORT (ported as a plain
 * data holder — upstream is a `@dataclass`).
 */
export class OverrideAttributes {
    aci;
    rgb;
    transparency;
    linetype;
    lineweight;
    constructor(aci, rgb, transparency, linetype, lineweight) {
        this.aci = aci;
        this.rgb = rgb;
        this.transparency = transparency;
        this.linetype = linetype;
        this.lineweight = lineweight;
    }
}
/**
 * Stores the layer attributes overridden in VIEWPORT entities, where each
 * VIEWPORT can have individual layer attribute overrides (ACI color, true
 * color, linetype, lineweight, transparency).
 */
export class LayerOverrides {
    _layer;
    _overrides;
    constructor(layer) {
        if (layer.doc == null) {
            throw new Error("valid DXF document required");
        }
        this._layer = layer;
        this._overrides = loadLayerOverrides(layer);
    }
    /**
     * Returns `true` if attribute overrides exist for the given VIEWPORT handle.
     * Returns `true` if `any` attribute overrides exist if the given handle is
     * `undefined`.
     */
    hasOverrides(vpHandle) {
        if (vpHandle === undefined) {
            return this._overrides.size > 0;
        }
        return this._overrides.has(vpHandle);
    }
    /**
     * Write VIEWPORT overrides back into the Layer entity. Without a commit() all
     * changes are lost!
     */
    commit() {
        storeLayerOverrides(this._layer, this._overrides);
    }
    acquireOverrides(vpHandle) {
        let ovr = this._overrides.get(vpHandle);
        if (ovr === undefined) {
            ovr = defaultOvrSettings(this._layer);
            this._overrides.set(vpHandle, ovr);
        }
        return ovr;
    }
    getOverrides(vpHandle) {
        const ovr = this._overrides.get(vpHandle);
        if (ovr === undefined) {
            return defaultOvrSettings(this._layer);
        }
        return ovr;
    }
    /** Override the ACI color. @throws Error on invalid color value. */
    setColor(vpHandle, value) {
        // BYBLOCK or BYLAYER is not valid a layer color
        if (!isValidLayerColorIndex(value)) {
            throw new Error(`invalid ACI value: ${value}`);
        }
        this.acquireOverrides(vpHandle).aci = value;
    }
    /** Returns the ACI override or the original layer value if none exists. */
    getColor(vpHandle) {
        return this.getOverrides(vpHandle).aci;
    }
    /**
     * Set the RGB override as (red, green, blue) tuple or `null` to remove the
     * true color setting. @throws Error on invalid RGB value.
     */
    setRgb(vpHandle, value) {
        if (value !== null && !isValidRgb(value)) {
            throw new Error(`invalid RGB value: ${value}`);
        }
        this.acquireOverrides(vpHandle).rgb = value;
    }
    /**
     * Returns the RGB override or the original layer value if none exists.
     * Returns `null` if no true color value is set.
     */
    getRgb(vpHandle) {
        return this.getOverrides(vpHandle).rgb;
    }
    /**
     * Set the transparency override. 0.0 is opaque and 1.0 is fully transparent.
     * @throws Error on invalid transparency value.
     */
    setTransparency(vpHandle, value) {
        if (!(0.0 <= value && value <= 1.0)) {
            throw new Error(`invalid transparency: ${value}, has to be in the range [0, 1]`);
        }
        this.acquireOverrides(vpHandle).transparency = value;
    }
    /**
     * Returns the transparency override or the original layer value if none
     * exists. Returns 0.0 for opaque and 1.0 for fully transparent.
     */
    getTransparency(vpHandle) {
        return this.getOverrides(vpHandle).transparency;
    }
    /** Set the linetype override. @throws Error without a LTYPE table entry. */
    setLinetype(vpHandle, value) {
        const doc = this._layer.doc;
        if (!doc.linetypes.contains(value)) {
            throw new Error(`invalid linetype: ${value}, a linetype table entry is required`);
        }
        this.acquireOverrides(vpHandle).linetype = value;
    }
    /** Returns the linetype override or the original layer value if none exists. */
    getLinetype(vpHandle) {
        return this.getOverrides(vpHandle).linetype;
    }
    /** Returns the lineweight override or the original layer value if none exists. */
    getLineweight(vpHandle) {
        return this.getOverrides(vpHandle).lineweight;
    }
    /** Set the lineweight override. @throws Error on invalid lineweight value. */
    setLineweight(vpHandle, value) {
        if (!isValidLayerLineweight(value)) {
            throw new Error(`invalid lineweight: ${value}, a linetype table entry is required`);
        }
        this.acquireOverrides(vpHandle).lineweight = value;
    }
    /**
     * Discard all attribute overrides for the given VIEWPORT handle or for all
     * VIEWPORT entities if the handle is `undefined`.
     */
    discard(vpHandle) {
        if (vpHandle === undefined) {
            this._overrides.clear();
            return;
        }
        this._overrides.delete(vpHandle);
    }
}
/** Returns the default settings of the layer. */
export function defaultOvrSettings(layer) {
    return new OverrideAttributes(layer.color, layer.rgb, layer.transparency, layer.dxf.get("linetype"), layer.dxf.get("lineweight"));
}
/**
 * Returns `true` if layer is frozen in the VIEWPORT defined by the vp_handle.
 */
export function isLayerFrozenInVp(layer, vpHandle) {
    const doc = layer.doc;
    const vp = doc.entitydb.get(vpHandle);
    if (vp != null) {
        return vp.frozenLayers.includes(layer.dxf.get("name"));
    }
    return false;
}
/** Load all VIEWPORT overrides from the layer extension dictionary. */
export function loadLayerOverrides(layer) {
    const overrides = new Map();
    const getOvr = (vpHandle) => {
        let ovr = overrides.get(vpHandle);
        if (ovr === undefined) {
            ovr = defaultOvrSettings(layer);
            overrides.set(vpHandle, ovr);
        }
        return ovr;
    };
    const setAlpha = (vpHandle, value) => {
        getOvr(vpHandle).transparency = transparency2float(value);
    };
    const setColor = (vpHandle, value) => {
        const ovr = getOvr(vpHandle);
        const [type_, data] = decodeRawColor(value);
        if (type_ === COLOR_TYPE_ACI) {
            ovr.aci = data;
        }
        else if (type_ === COLOR_TYPE_RGB) {
            ovr.rgb = data;
        }
    };
    const setLtype = (vpHandle, ltHandle) => {
        const ltype = entitydb.get(ltHandle);
        if (ltype != null) {
            getOvr(vpHandle).linetype = ltype.dxf.get("name");
        }
    };
    const setLw = (vpHandle, value) => {
        getOvr(vpHandle).lineweight = value;
    };
    const setXdictState = () => {
        const xdict = layer.getExtensionDict();
        const entries = [
            [OVR_ALPHA_KEY, OVR_ALPHA_CODE, setAlpha],
            [OVR_COLOR_KEY, OVR_COLOR_CODE, setColor],
            [OVR_LTYPE_KEY, OVR_LTYPE_CODE, setLtype],
            [OVR_LW_KEY, OVR_LW_CODE, setLw],
        ];
        for (const [key, code, setter] of entries) {
            const xrec = xdict.get(key);
            if (xrec != null) {
                for (const [vpHandle, value] of loadOvrValues(xrec, code)) {
                    setter(vpHandle, value);
                }
            }
        }
    };
    if (layer.doc == null) {
        throw new Error("valid DXF document required");
    }
    const doc = layer.doc;
    const entitydb = doc.entitydb;
    if (!layer.hasExtensionDict) {
        return overrides;
    }
    setXdictState();
    return overrides;
}
function loadOvrValues(xrec, groupCode) {
    const tags = xrec.tags;
    const handles = [...tags.findAll(OVR_VP_HANDLE_CODE)].map((t) => t.value);
    const values = [...tags.findAll(groupCode)].map((t) => t.value);
    const result = [];
    const n = Math.min(handles.length, values.length);
    for (let i = 0; i < n; i++) {
        result.push([handles[i], values[i]]);
    }
    return result;
}
/**
 * Store all VIEWPORT overrides in the layer extension dictionary. Replaces all
 * existing overrides!
 */
export function storeLayerOverrides(layer, overrides) {
    const getXdict = () => {
        if (layer.hasExtensionDict) {
            return layer.getExtensionDict();
        }
        else {
            return layer.newExtensionDict();
        }
    };
    const setXdictTags = (key, tags) => {
        const xdict = getXdict();
        let xrec = xdict.get(key);
        // PORT: upstream checks `isinstance(xrec, XRecord)`; the concrete XRecord
        // type is not imported here to avoid coupling — a non-null non-XRECORD entry
        // is logged and replaced upstream. Structural check kept minimal.
        if (xrec != null && !("reset" in xrec)) {
            logger.debug(`Found entity as override storage in ${String(layer)} but expected XRECORD`);
            xrec = null;
        }
        if (xrec == null) {
            xrec = xdict.addXrecord(key);
            xrec.dxf.set("cloning", 1);
        }
        xrec.reset(tags);
    };
    const delXdictTags = (key) => {
        if (!layer.hasExtensionDict) {
            return;
        }
        const xdict = layer.getExtensionDict();
        const xrec = xdict.get(key);
        if (xrec != null) {
            xrec.destroy();
            xdict.discard(key);
        }
    };
    const makeTags = (data, name, code) => {
        const tags = [];
        for (const [value, vpHandle] of data) {
            tags.push(new DXFTag(102, name), new DXFTag(OVR_VP_HANDLE_CODE, vpHandle), new DXFTag(code, value), new DXFTag(102, "}"));
        }
        return tags;
    };
    const collectAlphas = () => {
        const out = [];
        for (const [vpHandle, ovr] of vpExist) {
            if (ovr.transparency !== def.transparency) {
                out.push([float2transparency(ovr.transparency), vpHandle]);
            }
        }
        return out;
    };
    const collectColors = () => {
        const out = [];
        for (const [vpHandle, ovr] of vpExist) {
            if (ovr.aci !== def.aci || !rgbEquals(ovr.rgb, def.rgb)) {
                const rawColor = ovr.rgb === null ? encodeRawColor(ovr.aci) : encodeRawColor(ovr.rgb);
                out.push([rawColor, vpHandle]);
            }
        }
        return out;
    };
    const collectLinetypes = () => {
        const out = [];
        for (const [vpHandle, ovr] of vpExist) {
            if (ovr.linetype !== def.linetype) {
                const ltype = doc.linetypes.get(ovr.linetype);
                if (ltype != null) {
                    out.push([ltype.dxf.handle, vpHandle]);
                }
            }
        }
        return out;
    };
    const collectLineweights = () => {
        const out = [];
        for (const [vpHandle, ovr] of vpExist) {
            if (ovr.lineweight !== def.lineweight) {
                out.push([ovr.lineweight, vpHandle]);
            }
        }
        return out;
    };
    if (layer.doc == null) {
        throw new Error("valid DXF document required");
    }
    const doc = layer.doc;
    const entitydb = doc.entitydb;
    const vpExist = new Map();
    for (const [vpHandle, ovr] of overrides) {
        const e = entitydb.get(vpHandle);
        if (e != null && e.isAlive) {
            vpExist.set(vpHandle, ovr);
        }
    }
    const def = defaultOvrSettings(layer);
    const alphas = collectAlphas();
    if (alphas.length) {
        setXdictTags(OVR_ALPHA_KEY, makeTags(alphas, OVR_APP_ALPHA, OVR_ALPHA_CODE));
    }
    else {
        delXdictTags(OVR_ALPHA_KEY);
    }
    const colors = collectColors();
    if (colors.length) {
        setXdictTags(OVR_COLOR_KEY, makeTags(colors, OVR_APP_COLOR, OVR_COLOR_CODE));
    }
    else {
        delXdictTags(OVR_COLOR_KEY);
    }
    const linetypes = collectLinetypes();
    if (linetypes.length) {
        setXdictTags(OVR_LTYPE_KEY, makeTags(linetypes, OVR_APP_LTYPE, OVR_LTYPE_CODE));
    }
    else {
        delXdictTags(OVR_LTYPE_KEY);
    }
    const lineweights = collectLineweights();
    if (lineweights.length) {
        setXdictTags(OVR_LW_KEY, makeTags(lineweights, OVR_APP_LW, OVR_LW_CODE));
    }
    else {
        delXdictTags(OVR_LW_KEY);
    }
}
// PORT: Python compares `RGB` tuples with `==`; RGB here is a class, so compare
// componentwise (both null counts as equal).
function rgbEquals(a, b) {
    if (a === null || b === null) {
        return a === b;
    }
    return a.r === b.r && a.g === b.g && a.b === b.b;
}
factory.registerEntity(Layer);
