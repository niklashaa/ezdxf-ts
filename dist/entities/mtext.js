// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/mtext.py — the DXF MTEXT entity, plus the column
// machinery (`MTextColumns`, `ColumnType`) and the module-level loaders/helpers.
// See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Virtual `text` attribute — `acdb_mtext.text` is a callback DXFAttr (group
//   code VIRTUAL_TAG) whose getter/setter are the method-name strings
//   "_getText"/"_setText" (kept verbatim so the DXFAttr string reference matches
//   a real MText method, exactly like lwpolyline's "__len__"). The content is
//   really stored in the plain `text` field; the DXF namespace routes
//   `entity.dxf.text` through the callback (so `dxf.hasattr("text")` is always
//   false, matching upstream).
// * Column storage R2018 vs XDATA — for DXF R2018 the column definition is an
//   *embedded object* (`load_columns_from_embedded_object`); for older versions
//   (R2000–R2013) it is stored in the ACAD section of XDATA
//   (`load_columns_from_xdata`) and the columns are separate linked MTEXT
//   entities. Both paths are ported faithfully; on export the version decides
//   between `export_embedded_object` (R2018) and `set_column_xdata` +
//   linked-entity export (older).
// * Linked MTEXT columns reuse the same EntityDB/collection sub-entity hooks as
//   POLYLINE/INSERT: `addSubEntitiesToEntitydb` / `processSubEntities` (the
//   entitydb already dispatches to these by duck-typing).
// * `plain_text`/`all_columns_plain_text` reuse tools/text.ts
//   (`fastPlainMtext` / `plainMtext`).
// ============================================================================
import { SUBCLASS_MARKER, DXF2000, DXF2018, DXFStructureError, MTEXT_TEXT_FRAME, MTEXT_BG_CANVAS_COLOR, MTEXT_BG_COLOR, } from "../lldxf/const.js";
import { DXFAttr, DXFAttributes, DefSubclass, XType, RETURN_DEFAULT, groupCodeMapping, VIRTUAL_TAG, } from "../lldxf/attributes.js";
import { DXFTag, dxftag } from "../lldxf/types.js";
import { Tags, findBeginAndEndOfEncodedXdataTags, NotFoundException, } from "../lldxf/tags.js";
import * as validator from "../lldxf/validator.js";
import { Vec3, OCS, UCS, NULLVEC, Z_AXIS, X_AXIS, transformExtrusion, } from "../math/index.js";
import { pyRound } from "../python.js";
import { isClose } from "../python.js";
import { rgb2int } from "../colors.js";
import { splitMtextString, escapeDxfLineEndings, fastPlainMtext, plainMtext, scaleMtextInlineCommands, } from "../tools/text.js";
import * as factory from "./factory.js";
import { base_class } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import { XData } from "./xdata.js";
import { default_copy } from "./copy.js";
// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like other ports.
const logger = {
    debug(_msg) { },
    error(_msg) { },
};
const BG_FILL_MASK = 1 + 2 + 16;
export const acdb_mtext = new DefSubclass("AcDbMText", {
    // virtual text attribute, the actual content is stored in
    // multiple tags (1, 3, 3, ...)
    text: new DXFAttr(VIRTUAL_TAG, {
        xtype: XType.callback,
        getter: "_getText",
        setter: "_setText",
    }),
    insert: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
    // Nominal (initial) text height
    char_height: new DXFAttr(40, {
        default: 2.5,
        validator: validator.isGreaterZero,
        fixer: RETURN_DEFAULT,
    }),
    // Reference column width
    width: new DXFAttr(41, { optional: true }),
    // Found in BricsCAD export:
    defined_height: new DXFAttr(46, { dxfversion: "AC1021" }),
    // Attachment point: enum const.MTextEntityAlignment
    // 1 = Top left ... 9 = Bottom right
    attachment_point: new DXFAttr(71, {
        default: 1,
        validator: validator.isInIntegerRange(1, 10),
        fixer: RETURN_DEFAULT,
    }),
    // Flow direction: enum MTextFlowDirection
    // 1 = Left to right, 3 = Top to bottom, 5 = By style
    flow_direction: new DXFAttr(72, {
        default: 1,
        optional: true,
        validator: validator.isOneOf(new Set([1, 3, 5])),
        fixer: RETURN_DEFAULT,
    }),
    // Content text:
    // group code 1: text
    // group code 3: additional text (optional)
    // Text style name:
    style: new DXFAttr(7, {
        default: "Standard",
        optional: true,
        validator: validator.isValidTableName, // do not fix!
    }),
    extrusion: new DXFAttr(210, {
        xtype: XType.point3d,
        default: Z_AXIS,
        optional: true,
        validator: validator.isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
    // x-axis direction vector (in WCS)
    // If rotation and text_direction are present, text_direction wins
    text_direction: new DXFAttr(11, {
        xtype: XType.point3d,
        default: X_AXIS,
        optional: true,
        validator: validator.isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
    // Horizontal width of the characters that make up the mtext entity.
    // (read-only, ignored if supplied)
    rect_width: new DXFAttr(42, { optional: true }),
    // Vertical height of the mtext entity (read-only, ignored if supplied)
    rect_height: new DXFAttr(43, { optional: true }),
    // Text rotation in degrees - Error in DXF reference, which claims radians
    rotation: new DXFAttr(50, { default: 0, optional: true }),
    // Line spacing style (optional): enum const.MTextLineSpacing
    // 1 = At least (taller characters will override)
    // 2 = Exact (taller characters will not override)
    line_spacing_style: new DXFAttr(73, {
        default: 1,
        optional: true,
        validator: validator.isOneOf(new Set([1, 2])),
        fixer: RETURN_DEFAULT,
    }),
    // Line spacing factor (optional): 0.25 to 4.00
    line_spacing_factor: new DXFAttr(44, {
        default: 1,
        optional: true,
        validator: validator.isInFloatRange(0.25, 4.0),
        fixer: validator.fitIntoFloatRange(0.25, 4.0),
    }),
    // Determines how much border there is around the text.
    // (45) + (90) + (63) all three required, if one of them is used
    box_fill_scale: new DXFAttr(45, { dxfversion: "AC1021" }),
    // background fill type flags: enum const.MTextBackgroundColor
    // 0 = off, 1 = color, 2 = drawing window color, 3 = use background color,
    // 16 = text frame ODA specification 20.4.46
    bg_fill: new DXFAttr(90, {
        dxfversion: "AC1021",
        validator: validator.isValidBitmask(BG_FILL_MASK),
        fixer: validator.fixBitmask(BG_FILL_MASK),
    }),
    // background fill color as ACI, required even true color is used
    bg_fill_color: new DXFAttr(63, {
        dxfversion: "AC1021",
        validator: validator.isValidAciColor,
    }),
    // 420-429? : background fill color as true color value, (63) also required
    bg_fill_true_color: new DXFAttr(421, { dxfversion: "AC1021" }),
    // 430-439? : background fill color as color name, (63) also required
    bg_fill_color_name: new DXFAttr(431, { dxfversion: "AC1021" }),
    // background fill color transparency - not used by AutoCAD/BricsCAD
    bg_fill_transparency: new DXFAttr(441, { dxfversion: "AC1021" }),
});
export const acdb_mtext_group_codes = groupCodeMapping(acdb_mtext);
// -----------------------------------------------------------------------
// For more information go to docs/source/dxfinternals/entities/mtext.rst
// -----------------------------------------------------------------------
// MTEXT column support:
// MTEXT columns have the same appearance and handling for all DXF versions
// as a single MTEXT entity like in DXF R2018.
export var ColumnType;
(function (ColumnType) {
    ColumnType[ColumnType["NONE"] = 0] = "NONE";
    ColumnType[ColumnType["STATIC"] = 1] = "STATIC";
    ColumnType[ColumnType["DYNAMIC"] = 2] = "DYNAMIC";
})(ColumnType || (ColumnType = {}));
/**
 * The column count is not stored explicit in the columns definition for
 * DXF versions R2018+.
 *
 * If column_type is DYNAMIC and auto_height is True the column count is defined
 * by the content. The exact calculation of the column count requires an
 * accurate rendering of the MTEXT content like AutoCAD does!
 *
 * If the column count is not defined, ezdxf tries to calculate the column count
 * from total_width, width and gutter_width, if these attributes are set
 * properly.
 */
export class MTextColumns {
    column_type = ColumnType.STATIC;
    // The embedded object in R2018 does not store the column count for column
    // type DYNAMIC and auto_height is True!
    // For DXF < R2018 the column count may not match the count of linked MTEXT
    // entities!
    count = 1;
    auto_height = false;
    reversed_column_flow = false;
    defined_height = 0.0;
    width = 0.0;
    gutter_width = 0.0;
    total_width = 0.0;
    total_height = 0.0;
    // Storage for handles of linked MTEXT entities at loading stage:
    linked_handles = null;
    // Storage for linked MTEXT entities for DXF versions < R2018:
    linked_columns = [];
    // R2018+: heights of all columns if auto_height is False
    heights = [];
    deepCopy() {
        const columns = this.shallowCopy();
        columns.linked_columns = this.linked_columns.map((mtext) => mtext.copy());
        return columns;
    }
    shallowCopy() {
        const columns = new MTextColumns();
        columns.count = this.count;
        columns.column_type = this.column_type;
        columns.auto_height = this.auto_height;
        columns.reversed_column_flow = this.reversed_column_flow;
        columns.defined_height = this.defined_height;
        columns.width = this.width;
        columns.gutter_width = this.gutter_width;
        columns.total_width = this.total_width;
        columns.total_height = this.total_height;
        columns.linked_columns = [...this.linked_columns];
        columns.heights = [...this.heights];
        return columns;
    }
    static newStaticColumns(count, width, gutterWidth, height) {
        const columns = new MTextColumns();
        columns.column_type = ColumnType.STATIC;
        columns.count = Math.trunc(count);
        columns.width = width;
        columns.gutter_width = gutterWidth;
        columns.defined_height = height;
        columns.updateTotalWidth();
        columns.updateTotalHeight();
        return columns;
    }
    static newDynamicAutoHeightColumns(count, width, gutterWidth, height) {
        const columns = new MTextColumns();
        columns.column_type = ColumnType.DYNAMIC;
        columns.auto_height = true;
        columns.count = Math.trunc(count);
        columns.width = width;
        columns.gutter_width = gutterWidth;
        columns.defined_height = height;
        columns.updateTotalWidth();
        columns.updateTotalHeight();
        return columns;
    }
    static newDynamicManualHeightColumns(width, gutterWidth, heights) {
        const columns = new MTextColumns();
        columns.column_type = ColumnType.DYNAMIC;
        columns.auto_height = false;
        columns.width = width;
        columns.gutter_width = gutterWidth;
        columns.defined_height = 0.0;
        columns.heights = [...heights];
        columns.count = columns.heights.length;
        columns.updateTotalWidth();
        columns.updateTotalHeight();
        return columns;
    }
    updateTotalWidth() {
        const count = this.count;
        if (count > 0) {
            this.total_width = count * this.width + (count - 1) * this.gutter_width;
        }
        else {
            this.total_width = 0.0;
        }
    }
    updateTotalHeight() {
        if (this.hasDynamicManualHeight) {
            this.total_height = Math.max(...this.heights);
        }
        else {
            this.total_height = this.defined_height;
        }
    }
    get hasDynamicAutoHeight() {
        return this.column_type === ColumnType.DYNAMIC && this.auto_height;
    }
    get hasDynamicManualHeight() {
        return this.column_type === ColumnType.DYNAMIC && !this.auto_height;
    }
    linkColumns(doc) {
        // DXF R2018+ has no linked MTEXT entities.
        if (doc.dxfversion >= DXF2018 || !this.linked_handles) {
            return;
        }
        const db = doc.entitydb;
        if (db == null) {
            throw new Error("entity database not initialized");
        }
        const linkedColumns = [];
        for (const handle of this.linked_handles) {
            const mtext = db.get(handle);
            if (mtext) {
                linkedColumns.push(mtext);
            }
            else {
                logger.debug(`Linked MTEXT column #${handle} does not exist.`);
            }
        }
        this.linked_handles = null;
        this.linked_columns = linkedColumns;
    }
    transform(m, hscale = 1, vscale = 1) {
        this.width *= hscale;
        this.gutter_width *= hscale;
        this.total_width *= hscale;
        this.total_height *= vscale;
        this.defined_height *= vscale;
        this.heights = this.heights.map((h) => h * vscale);
        for (const mtext of this.linked_columns) {
            mtext.transform(m);
        }
    }
    acadMtextColumnInfoXdata() {
        const tags = new Tags([
            new DXFTag(1000, "ACAD_MTEXT_COLUMN_INFO_BEGIN"),
            new DXFTag(1070, 75),
            new DXFTag(1070, this.column_type),
            new DXFTag(1070, 79),
            new DXFTag(1070, Number(this.auto_height)),
            new DXFTag(1070, 76),
            new DXFTag(1070, this.count),
            new DXFTag(1070, 78),
            new DXFTag(1070, Number(this.reversed_column_flow)),
            new DXFTag(1070, 48),
            new DXFTag(1040, this.width),
            new DXFTag(1070, 49),
            new DXFTag(1040, this.gutter_width),
        ]);
        if (this.hasDynamicManualHeight) {
            tags.push(new DXFTag(1070, 50), new DXFTag(1070, this.heights.length));
            for (const height of this.heights) {
                tags.push(new DXFTag(1040, height));
            }
        }
        tags.push(new DXFTag(1000, "ACAD_MTEXT_COLUMN_INFO_END"));
        return tags;
    }
    acadMtextColumnsXdata() {
        const tags = new Tags([
            new DXFTag(1000, "ACAD_MTEXT_COLUMNS_BEGIN"),
            new DXFTag(1070, 47),
            new DXFTag(1070, this.count), // incl. main MTEXT
        ]);
        // writes only (count - 1) handles!
        for (const handle of this.mtextHandles()) {
            tags.push(new DXFTag(1005, handle));
        }
        tags.push(new DXFTag(1000, "ACAD_MTEXT_COLUMNS_END"));
        return tags;
    }
    /** Returns a list of all linked MTEXT handles. */
    mtextHandles() {
        if (this.linked_handles) {
            return this.linked_handles;
        }
        const handles = [];
        for (const column of this.linked_columns) {
            if (column.isAlive) {
                const handle = column.dxf.handle;
                if (handle === null) {
                    throw new DXFStructureError("Linked MTEXT column has no handle.");
                }
                handles.push(handle);
            }
            else {
                throw new DXFStructureError("Linked MTEXT column deleted!");
            }
        }
        return handles;
    }
    acadMtextDefinedHeightXdata() {
        return new Tags([
            new DXFTag(1000, "ACAD_MTEXT_DEFINED_HEIGHT_BEGIN"),
            new DXFTag(1070, 46),
            new DXFTag(1040, this.defined_height),
            new DXFTag(1000, "ACAD_MTEXT_DEFINED_HEIGHT_END"),
        ]);
    }
}
export function loadColumnsFromEmbeddedObject(dxf, embeddedObj) {
    const columns = new MTextColumns();
    const insert = dxf.get("insert"); // mandatory attribute, but what if ...
    const textDirection = dxf.get("text_direction"); // optional attribute
    const referenceColumnWidth = dxf.get("width"); // optional attribute
    for (const tag of embeddedObj) {
        const code = tag.code;
        const value = tag.value;
        // Update duplicated attributes if MTEXT attributes are not set:
        if (code === 10 && textDirection === null) {
            dxf.text_direction = new Vec3(value);
            // rotation is not needed anymore:
            dxf.discard("rotation");
        }
        else if (code === 11 && insert === null) {
            dxf.insert = new Vec3(value);
        }
        else if (code === 40 && referenceColumnWidth === null) {
            dxf.width = value;
        }
        else if (code === 41) {
            // Column height if auto height is True.
            columns.defined_height = value;
            // Keep in sync with DXF attribute:
            dxf.defined_height = value;
        }
        else if (code === 42) {
            columns.total_width = value;
        }
        else if (code === 43) {
            columns.total_height = value;
        }
        else if (code === 44) {
            // All columns have the same width.
            columns.width = value;
        }
        else if (code === 45) {
            // All columns have the same gutter width = space between columns.
            columns.gutter_width = value;
        }
        else if (code === 71) {
            columns.column_type = value;
        }
        else if (code === 72) {
            // column height count
            // The column height count can be 0 in some cases (dynamic & auto height)
            // in DXF version R2018+.
            columns.count = value;
        }
        else if (code === 73) {
            columns.auto_height = Boolean(value);
        }
        else if (code === 74) {
            columns.reversed_column_flow = Boolean(value);
        }
        else if (code === 46) {
            // column heights - the last column height is 0; takes the rest?
            columns.heights.push(value);
        }
    }
    // The column count is not defined explicit:
    if (columns.count === 0) {
        if (columns.heights.length) {
            // very unlikely
            columns.count = columns.heights.length;
        }
        else if (columns.total_width > 0) {
            // calculate column count from total_width
            const g = columns.gutter_width;
            const wg = Math.abs(columns.width + g);
            if (wg > 1e-6) {
                columns.count = pyRound((columns.total_width + g) / wg);
            }
        }
    }
    return columns;
}
export function loadMtextColumnInfo(tags) {
    let start;
    let end;
    try {
        // has column info?
        [start, end] = findBeginAndEndOfEncodedXdataTags("ACAD_MTEXT_COLUMN_INFO", tags);
    }
    catch (e) {
        if (e instanceof NotFoundException) {
            return null;
        }
        throw e;
    }
    const columns = new MTextColumns();
    let heightCount = 0;
    let groupCode = null;
    for (let i = start + 1; i < end; i++) {
        const code = tags[i].code;
        const value = tags[i].value;
        if (heightCount) {
            if (code === 1040) {
                columns.heights.push(value);
                heightCount -= 1;
                continue;
            }
            else {
                // error
                logger.error("missing column heights in MTEXT entity");
                heightCount = 0;
            }
        }
        if (groupCode === null) {
            groupCode = value;
            continue;
        }
        if (groupCode === 75) {
            columns.column_type = value;
        }
        else if (groupCode === 79) {
            columns.auto_height = Boolean(value);
        }
        else if (groupCode === 76) {
            // column count, may not match the count of linked MTEXT entities!
            columns.count = Math.trunc(value);
        }
        else if (groupCode === 78) {
            columns.reversed_column_flow = Boolean(value);
        }
        else if (groupCode === 48) {
            columns.width = value;
        }
        else if (groupCode === 49) {
            columns.gutter_width = value;
        }
        else if (groupCode === 50) {
            heightCount = Math.trunc(value);
        }
        groupCode = null;
    }
    return columns;
}
export function loadMtextLinkedColumnHandles(tags) {
    const handles = [];
    let start;
    let end;
    try {
        [start, end] = findBeginAndEndOfEncodedXdataTags("ACAD_MTEXT_COLUMNS", tags);
    }
    catch (e) {
        if (e instanceof NotFoundException) {
            return handles;
        }
        throw e;
    }
    for (let i = start; i < end; i++) {
        if (tags[i].code === 1005) {
            handles.push(tags[i].value);
        }
    }
    return handles;
}
export function loadMtextDefinedHeight(tags) {
    // The defined height stored in the linked MTEXT entities, is not required:
    //
    // If all columns have the same height (static & dynamic auto height), the
    // "defined_height" is stored in the main MTEXT, but the linked MTEXT entities
    // also have a "ACAD_MTEXT_DEFINED_HEIGHT" group in the ACAD section of XDATA.
    //
    // If the columns have different heights (dynamic manual height), these height
    // values are only stored in the main MTEXT. The linked MTEXT entities do not
    // have an ACAD section at all.
    let height = 0.0;
    let start;
    let end;
    try {
        [start, end] = findBeginAndEndOfEncodedXdataTags("ACAD_MTEXT_DEFINED_HEIGHT", tags);
    }
    catch (e) {
        if (e instanceof NotFoundException) {
            return height;
        }
        throw e;
    }
    for (let i = start; i < end; i++) {
        if (tags[i].code === 1040) {
            height = tags[i].value;
        }
    }
    return height;
}
export function loadColumnsFromXdata(dxf, xdata) {
    // The ACAD section in XDATA of the main MTEXT entity stores all column
    // related information:
    let acad;
    if (xdata.has("ACAD")) {
        acad = xdata.get("ACAD");
    }
    else {
        return null;
    }
    const name = `MTEXT(#${dxf.get("handle")})`;
    let columns;
    try {
        columns = loadMtextColumnInfo(acad);
    }
    catch (e) {
        if (e instanceof DXFStructureError) {
            logger.error(`Invalid ACAD_MTEXT_COLUMN_INFO in ${name}`);
            return null;
        }
        throw e;
    }
    if (columns === null) {
        // no columns defined
        return null;
    }
    try {
        columns.linked_handles = loadMtextLinkedColumnHandles(acad);
    }
    catch (e) {
        if (e instanceof DXFStructureError) {
            logger.error(`Invalid ACAD_MTEXT_COLUMNS in ${name}`);
        }
        else {
            throw e;
        }
    }
    columns.updateTotalWidth();
    if (columns.heights.length) {
        // dynamic columns, manual heights
        // This is correct even if the last column is the tallest, which height is
        // not known. The height of last column is always stored as 0.
        columns.total_height = Math.max(...columns.heights);
    }
    else {
        // all columns have the same "defined" height
        try {
            columns.defined_height = loadMtextDefinedHeight(acad);
        }
        catch (e) {
            if (e instanceof DXFStructureError) {
                logger.error(`Invalid ACAD_MTEXT_DEFINED_HEIGHT in ${name}`);
            }
            else {
                throw e;
            }
        }
        columns.total_height = columns.defined_height;
    }
    return columns;
}
export function extractMtextTextFrameHandles(xdata) {
    // Stores information about the text frame until DXF R2018.
    // Newer CAD applications do not need that information nor the separated
    // LWPOLYLINE as text frame entity.
    const handles = [];
    let acad;
    if (xdata.has("ACAD")) {
        acad = xdata.get("ACAD");
    }
    else {
        return handles;
    }
    let start;
    let end;
    try {
        [start, end] = findBeginAndEndOfEncodedXdataTags("ACAD_MTEXT_TEXT_BORDERS", acad);
    }
    catch (e) {
        if (e instanceof NotFoundException) {
            return handles;
        }
        throw e;
    }
    for (let i = start; i < end; i++) {
        // multiple handles to a LWPOLYLINE entity could be present:
        if (acad[i].code === 1005) {
            handles.push(acad[i].value);
        }
    }
    // remove MTEXT_TEXT_BORDERS data
    acad.splice(start, end - start);
    if (acad.length < 2) {
        xdata.discard("ACAD");
    }
    return handles;
}
/** DXF MTEXT entity */
export class MText extends DXFGraphic {
    static DXFTYPE = "MTEXT";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_mtext);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    text = "";
    // Linked MText columns do not have a MTextColumns() object!
    _columns = null;
    /**
     * Getter for virtual Mtext.dxf.text attribute.
     *
     * The MText content is stored in multiple tags (1, 3, 3, ...) and cannot be
     * supported as a simple DXF tag. The virtual MText.dxf.text attribute adds
     * compatibility to other text based entities: TEXT, ATTRIB, ATTDEF
     */
    _getText() {
        return this.text;
    }
    /** Setter for virtual Mtext.dxf.text attribute. */
    _setText(value) {
        this.text = String(value);
    }
    /** Returns a copy of the column configuration. */
    get columns() {
        // The column configuration is deliberately not editable.
        return this._columns ? this._columns.shallowCopy() : null;
    }
    get hasColumns() {
        return this._columns !== null;
    }
    copyData(entity, _copyStrategy = default_copy) {
        entity.text = this.text;
        if (this.hasColumns) {
            // copies also the linked MTEXT column entities!
            entity._columns = this._columns.deepCopy();
        }
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            let tags = processor.subclassByIndex(2);
            if (tags) {
                tags = new Tags(this.loadMtextContent(tags));
                processor.fastLoadDxfattribs(dxf, acdb_mtext_group_codes, tags, {
                    recover: true,
                });
                if (processor.embeddedObjects.length) {
                    const obj = processor.embeddedObjects[0];
                    this._columns = loadColumnsFromEmbeddedObject(dxf, obj);
                }
                else if (this.xdata) {
                    this._columns = loadColumnsFromXdata(dxf, this.xdata);
                }
            }
            else {
                throw new DXFStructureError(`missing 'AcDbMText' subclass in MTEXT(#${dxf.handle})`);
            }
        }
        return dxf;
    }
    postLoadHook(doc) {
        const destroyTextFrameEntity = () => {
            const entitydb = doc.entitydb;
            if (entitydb) {
                for (const handle of extractMtextTextFrameHandles(this.xdata)) {
                    const textFrame = entitydb.get(handle);
                    if (textFrame) {
                        textFrame.destroy();
                    }
                }
            }
        };
        const unlinkMtextColumnsFromLayout = () => {
            // Unlinked MTEXT entities from layout entity space.
            const layout = this.getLayout();
            if (layout !== null) {
                for (const mtext of this._columns.linked_columns) {
                    layout.unlinkEntity(mtext);
                }
            }
            else {
                for (const mtext of this._columns.linked_columns) {
                    mtext.dxf.owner = null;
                }
            }
        };
        super.postLoadHook(doc);
        if (this.xdata) {
            destroyTextFrameEntity();
        }
        if (this.hasColumns) {
            // Link columns, one MTEXT entity for each column, to the main MTEXT
            // entity (DXF version <R2018).
            this._columns.linkColumns(doc);
            return unlinkMtextColumnsFromLayout;
        }
        return null;
    }
    /**
     * Pre requirement check and pre-processing for export.
     *
     * Returns False if MTEXT should not be exported at all. (internal API)
     */
    preprocessExport(tagwriter) {
        const columns = this._columns;
        if (columns && tagwriter.dxfversion < DXF2018) {
            if (columns.count !== columns.linked_columns.length + 1) {
                logger.debug(`${this}: column count does not match linked columns`);
                // just log for debugging, because AutoCAD accept this!
            }
            if (!columns.linked_columns.every((column) => column.isAlive)) {
                logger.debug(`${this}: contains destroyed linked columns`);
                return false;
            }
            this.syncCommonAttribsOfLinkedColumns();
        }
        return true;
    }
    exportDxf(tagwriter) {
        super.exportDxf(tagwriter);
        // Linked MTEXT entities are not stored in the layout entity space!
        if (this.hasColumns && tagwriter.dxfversion < DXF2018) {
            this.exportLinkedEntities(tagwriter);
        }
    }
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_mtext.name);
        this.dxf.exportDxfAttribs(tagwriter, [
            "insert",
            "char_height",
            "width",
            "defined_height",
            "attachment_point",
            "flow_direction",
        ]);
        exportMtextContent(this.text, tagwriter);
        this.dxf.exportDxfAttribs(tagwriter, [
            "style",
            "extrusion",
            "text_direction",
            "rect_width",
            "rect_height",
            "rotation",
            "line_spacing_style",
            "line_spacing_factor",
            "box_fill_scale",
            "bg_fill",
            "bg_fill_color",
            "bg_fill_true_color",
            "bg_fill_color_name",
            "bg_fill_transparency",
        ]);
        const columns = this._columns;
        if (columns === null || columns.column_type === ColumnType.NONE) {
            return;
        }
        if (tagwriter.dxfversion >= DXF2018) {
            this.exportEmbeddedObject(tagwriter);
        }
        else {
            this.setColumnXdata();
            this.setLinkedColumnsXdata();
        }
    }
    *loadMtextContent(tags) {
        let tail = "";
        const parts = [];
        for (const tag of tags) {
            if (tag.code === 1) {
                tail = tag.value;
            }
            else if (tag.code === 3) {
                parts.push(tag.value);
            }
            else {
                yield tag;
            }
        }
        parts.push(tail);
        this.text = escapeDxfLineEndings(parts.join(""));
    }
    exportEmbeddedObject(tagwriter) {
        const dxf = this.dxf;
        const cols = this._columns;
        tagwriter.writeTag2(101, "Embedded Object");
        tagwriter.writeTag2(70, 1); // unknown meaning
        tagwriter.writeTag(dxftag(10, dxf.text_direction));
        tagwriter.writeTag(dxftag(11, dxf.insert));
        tagwriter.writeTag2(40, dxf.width); // repeated reference column width
        tagwriter.writeTag2(41, cols.defined_height);
        tagwriter.writeTag2(42, cols.total_width);
        tagwriter.writeTag2(43, cols.total_height);
        tagwriter.writeTag2(71, cols.column_type);
        let count;
        if (cols.hasDynamicAutoHeight) {
            count = 0;
        }
        else {
            count = cols.count;
        }
        tagwriter.writeTag2(72, count);
        tagwriter.writeTag2(44, cols.width);
        tagwriter.writeTag2(45, cols.gutter_width);
        tagwriter.writeTag2(73, Number(cols.auto_height));
        tagwriter.writeTag2(74, Number(cols.reversed_column_flow));
        for (const height of cols.heights) {
            tagwriter.writeTag2(46, height);
        }
    }
    exportLinkedEntities(tagwriter) {
        for (const mtext of this._columns.linked_columns) {
            if (mtext.dxf.handle === null) {
                throw new DXFStructureError("Linked MTEXT column has no handle.");
            }
            // Export linked columns as separated DXF entities:
            mtext.exportDxf(tagwriter);
        }
    }
    syncCommonAttribsOfLinkedColumns() {
        const commonAttribs = this.dxfattribs(new Set(["handle", "insert", "rect_width", "rect_height"]));
        for (const mtext of this._columns.linked_columns) {
            mtext.updateDxfAttribs(commonAttribs);
        }
    }
    setColumnXdata() {
        if (this.xdata === undefined) {
            this.xdata = new XData();
        }
        const cols = this._columns;
        const acad = cols.acadMtextColumnInfoXdata();
        for (const tag of cols.acadMtextColumnsXdata()) {
            acad.push(tag);
        }
        if (!cols.hasDynamicManualHeight) {
            for (const tag of cols.acadMtextDefinedHeightXdata()) {
                acad.push(tag);
            }
        }
        const xdata = this.xdata;
        // Replace existing column data and therefore also removes
        // ACAD_MTEXT_TEXT_BORDERS information!
        xdata.discard("ACAD");
        xdata.add("ACAD", acad);
    }
    setLinkedColumnsXdata() {
        const cols = this._columns;
        for (const column of cols.linked_columns) {
            column.discardXdata("ACAD");
        }
        if (!cols.hasDynamicManualHeight) {
            const tags = cols.acadMtextDefinedHeightXdata();
            for (const column of cols.linked_columns) {
                column.setXdata("ACAD", tags);
            }
        }
    }
    /** Returns the text rotation in degrees. */
    getRotation() {
        let rotation;
        if (this.dxf.hasattr("text_direction")) {
            const vector = this.dxf.text_direction;
            const radians = Math.atan2(vector.y, vector.x); // ignores z-axis
            rotation = (radians * 180) / Math.PI;
        }
        else {
            rotation = this.dxf.get("rotation", 0);
        }
        return rotation;
    }
    /**
     * Sets the attribute `rotation` to `angle` (in degrees) and deletes
     * `dxf.text_direction` if present.
     */
    setRotation(angle) {
        // text_direction has higher priority than rotation, therefore delete it
        this.dxf.discard("text_direction");
        this.dxf.rotation = angle;
        return this; // fluent interface
    }
    /**
     * Sets the attributes `dxf.insert`, `dxf.rotation` and
     * `dxf.attachment_point`, `null` for `rotation` or `attachment_point`
     * preserves the existing value.
     */
    setLocation(insert, rotation = null, attachmentPoint = null) {
        this.dxf.insert = new Vec3(insert);
        if (rotation !== null) {
            this.setRotation(rotation);
        }
        if (attachmentPoint !== null) {
            this.dxf.attachment_point = attachmentPoint;
        }
        return this; // fluent interface
    }
    /**
     * Sets the background color as ACI value, as name string or as (r, g, b)
     * tuple.
     *
     * Use the special color name `canvas`, to set the background color to the
     * canvas background color. Remove the background filling by setting argument
     * `color` to `null`.
     */
    setBgColor(color, scale = 1.5, textFrame = false) {
        if (scale >= 1 && scale <= 5) {
            this.dxf.box_fill_scale = scale;
        }
        else {
            throw new Error("argument scale has to be in range from 1 to 5.");
        }
        const textFrameFlag = textFrame ? MTEXT_TEXT_FRAME : 0;
        if (color === null) {
            this.dxf.discard("bg_fill");
            this.dxf.discard("box_fill_scale");
            this.dxf.discard("bg_fill_color");
            this.dxf.discard("bg_fill_true_color");
            this.dxf.discard("bg_fill_color_name");
            if (textFrameFlag) {
                // special case, text frame only with scaling factor = 1.5
                this.dxf.bg_fill = 16;
            }
        }
        else if (color === "canvas") {
            // special case for use background color
            this.dxf.bg_fill = MTEXT_BG_CANVAS_COLOR | textFrameFlag;
            this.dxf.bg_fill_color = 0; // required but ignored
        }
        else {
            this.dxf.bg_fill = MTEXT_BG_COLOR | textFrameFlag;
            if (typeof color === "number") {
                this.dxf.bg_fill_color = color;
            }
            else if (typeof color === "string") {
                this.dxf.bg_fill_color = 0; // required but ignored
                this.dxf.bg_fill_color_name = color;
            }
            else {
                // (r, g, b) tuple or RGB
                this.dxf.bg_fill_color = 0; // required but ignored
                this.dxf.bg_fill_true_color = rgb2int(color);
            }
        }
        return this; // fluent interface
    }
    /** Append `text` to existing content (`text` attribute). PORT: `__iadd__`. */
    append(text) {
        this.text += text;
        return this;
    }
    /**
     * Returns the horizontal text direction as `Vec3` object, even if only the
     * text rotation is defined.
     */
    getTextDirection() {
        const dxf = this.dxf;
        // "text_direction" has higher priority than "rotation"
        if (dxf.hasattr("text_direction")) {
            return dxf.text_direction;
        }
        if (dxf.hasattr("rotation")) {
            // MTEXT is not an OCS entity, but I don't know how else to convert a
            // rotation angle for an entity just defined by an extrusion vector. It's
            // correct for the most common case: extrusion=(0, 0, 1)
            return new OCS(dxf.extrusion).toWcs(Vec3.fromDegAngle(dxf.rotation));
        }
        return X_AXIS;
    }
    /** Convert text rotation into text direction and discard text rotation. */
    convertRotationToTextDirection() {
        const dxf = this.dxf;
        if (dxf.hasattr("rotation")) {
            if (!dxf.hasattr("text_direction")) {
                dxf.text_direction = this.getTextDirection();
            }
            dxf.discard("rotation");
        }
    }
    /**
     * Returns the UCS of the MText entity, defined by the insert location
     * (origin), the text direction or rotation (x-axis) and the extrusion vector
     * (z-axis).
     */
    ucs() {
        const dxf = this.dxf;
        return new UCS(dxf.insert, this.getTextDirection(), null, dxf.extrusion);
    }
    /** Transform the MTEXT entity by transformation matrix `m` inplace. */
    transform(m) {
        const dxf = this.dxf;
        const oldExtrusion = new Vec3(dxf.extrusion);
        const [newExtrusion] = transformExtrusion(oldExtrusion, m);
        this.convertRotationToTextDirection();
        const oldTextDirection = new Vec3(dxf.text_direction);
        const newTextDirection = m.transformDirection(oldTextDirection);
        const oldVerticalDirection = oldExtrusion.cross(oldTextDirection);
        const oldCharHeight = Number(dxf.char_height);
        const oldCharHeightVec = oldVerticalDirection.normalize(oldCharHeight);
        const newCharHeightVec = m.transformDirection(oldCharHeightVec);
        const oblique = newTextDirection.angleBetween(newCharHeightVec);
        const newCharHeight = newCharHeightVec.magnitude * Math.sin(oblique);
        dxf.char_height = newCharHeight;
        if (!isClose(oldCharHeight, newCharHeight) &&
            Math.abs(oldCharHeight) > 1e-12) {
            const factor = newCharHeight / oldCharHeight;
            // Column content is transformed by the sub-entities itself!
            this.text = scaleMtextInlineCommands(this.text, factor);
        }
        if (dxf.hasattr("width")) {
            const widthVec = oldTextDirection.normalize(dxf.width);
            dxf.width = m.transformDirection(widthVec).magnitude;
        }
        dxf.insert = m.transform(dxf.insert);
        dxf.text_direction = newTextDirection;
        dxf.extrusion = newExtrusion;
        if (this.hasColumns) {
            const hscale = m.transformDirection(oldTextDirection.normalize()).magnitude;
            const vscale = m.transformDirection(oldVerticalDirection.normalize()).magnitude;
            this._columns.transform(m, hscale, vscale);
        }
        this.postTransform(m);
        return this;
    }
    plainText(split = false, fast = true) {
        if (fast) {
            return fastPlainMtext(this.text, split);
        }
        else {
            return plainMtext(this.text, split);
        }
    }
    allColumnsPlainText(split = false) {
        const mergedContent = () => {
            const content = [fastPlainMtext(this.text, false)];
            if (this.hasColumns) {
                for (const c of this._columns.linked_columns) {
                    content.push(c.plainText(false));
                }
            }
            return content.join("");
        };
        const splitContent = () => {
            const content = fastPlainMtext(this.text, true);
            if (this.hasColumns) {
                if (content.length && content[content.length - 1] === "") {
                    content.pop();
                }
                for (const c of this._columns.linked_columns) {
                    for (const part of c.plainText(true)) {
                        content.push(part);
                    }
                    if (content.length && content[content.length - 1] === "") {
                        content.pop();
                    }
                }
            }
            return content;
        };
        if (split) {
            return splitContent();
        }
        else {
            return mergedContent();
        }
    }
    /**
     * Returns the text content of all columns as a single string including the
     * inline formatting codes.
     */
    allColumnsRawContent() {
        const content = [this.text];
        if (this.hasColumns) {
            for (const column of this._columns.linked_columns) {
                content.push(column.text);
            }
        }
        return content.join("");
    }
    /** Validity check. */
    audit(auditor) {
        if (!this.isAlive) {
            return;
        }
        if (this.dxf.owner !== null) {
            // Kills linked columns, because owner (None) does not exist!
            super.audit(auditor);
        }
        else {
            // linked columns: owner is None
            // TODO: special audit for linked columns
        }
        auditor.checkTextStyle(this);
        // TODO: audit column structure
    }
    destroy() {
        if (!this.isAlive) {
            return;
        }
        if (this.hasColumns) {
            for (const column of this._columns.linked_columns) {
                column.destroy();
            }
        }
        this._columns = null;
        super.destroy();
    }
    // Linked MTEXT columns are not the same structure as
    // POLYLINE & INSERT with sub-entities and SEQEND :(
    /**
     * Add linked columns (MTEXT) entities to entity database `db`, called from
     * EntityDB. (internal API)
     */
    addSubEntitiesToEntitydb(db) {
        if (this.isAlive && this._columns) {
            const doc = this.doc;
            for (const column of this._columns.linked_columns) {
                if (column.isAlive && column.isVirtual) {
                    column.doc = doc;
                    db.add(column);
                }
            }
        }
    }
    /** Call `func` for linked columns. (internal API) */
    processSubEntities(func) {
        if (this.isAlive && this._columns) {
            for (const entity of this._columns.linked_columns) {
                if (entity.isAlive) {
                    func(entity);
                }
            }
        }
    }
    setupColumns(columns, linked = false) {
        if (columns.column_type === ColumnType.NONE) {
            throw new Error("assert columns.column_type != ColumnType.NONE");
        }
        if (!(columns.count > 0)) {
            throw new Error("one or more columns required");
        }
        if (!(columns.width > 0)) {
            throw new Error("column width has to be > 0");
        }
        if (!(columns.gutter_width >= 0)) {
            throw new Error("gutter width has to be >= 0");
        }
        if (this.hasColumns) {
            throw new DXFStructureError("Column setup already exist.");
        }
        this._columns = columns;
        this.dxf.width = columns.width;
        this.dxf.defined_height = columns.defined_height;
        if (columns.total_height < 1e-6) {
            columns.total_height = columns.defined_height;
        }
        if (columns.total_width < 1e-6) {
            columns.updateTotalWidth();
        }
        if (linked) {
            this._createLinkedColumns();
        }
    }
    /** Create linked MTEXT columns for DXF versions before R2018. */
    _createLinkedColumns() {
        // creates virtual MTEXT entities
        const dxf = this.dxf;
        const attribs = this.dxfattribs(new Set(["handle", "owner"]));
        const doc = this.doc;
        const cols = this._columns;
        let insert = new Vec3(dxf.get("insert", new Vec3()));
        const defaultDirection = Vec3.fromDegAngle(dxf.get("rotation", 0));
        const textDirection = new Vec3(dxf.get("text_direction", defaultDirection));
        const offset = textDirection.normalize(cols.width + cols.gutter_width);
        const linkedColumns = cols.linked_columns;
        for (let i = 0; i < cols.count - 1; i++) {
            insert = insert.add(offset);
            const column = MText.new({ dxfattribs: attribs, doc });
            column.dxf.insert = insert;
            linkedColumns.push(column);
        }
    }
    removeDependencies(other = null) {
        if (!this.isAlive) {
            return;
        }
        super.removeDependencies(other);
        const styleExist = Boolean(other) &&
            stylesContains(other.styles, this.dxf.style);
        if (!styleExist) {
            this.dxf.style = "Standard";
        }
        if (this.hasColumns) {
            for (const column of this._columns.linked_columns) {
                column.removeDependencies(other);
            }
        }
    }
    ocs() {
        // WCS entity which supports the "extrusion" attribute in a different way!
        return new OCS();
    }
    /** Register required resources to the resource registry. */
    registerResources(registry) {
        super.registerResources(registry);
        if (this.dxf.hasattr("style")) {
            registry.addTextStyle(this.dxf.style);
        }
        if (this._columns) {
            for (const mtext of this._columns.linked_columns) {
                mtext.registerResources(registry);
            }
        }
    }
    /** Translate resources from self to the copied entity. */
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        if (clone.dxf.hasattr("style")) {
            clone.dxf.style = mapping.getTextStyle(clone.dxf.style);
        }
        if (this._columns && clone._columns) {
            const selfCols = this._columns.linked_columns;
            const cloneCols = clone._columns.linked_columns;
            const n = Math.min(selfCols.length, cloneCols.length);
            for (let i = 0; i < n; i++) {
                selfCols[i].mapResources(cloneCols[i], mapping);
            }
        }
    }
}
export function exportMtextContent(text, tagwriter) {
    const txt = escapeDxfLineEndings(text);
    const strChunks = splitMtextString(txt, 250);
    if (strChunks.length === 0) {
        strChunks.push("");
    }
    while (strChunks.length > 1) {
        tagwriter.writeTag2(3, strChunks.shift());
    }
    tagwriter.writeTag2(1, strChunks[0]);
}
function stylesContains(styles, name) {
    if (typeof styles.has === "function") {
        return styles.has(name);
    }
    for (const s of styles) {
        if (s === name) {
            return true;
        }
    }
    return false;
}
// PORT: `@register_entity` for MText (mirrors upstream mtext.py).
factory.registerEntity(MText);
