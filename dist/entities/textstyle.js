// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/textstyle.py — the DXF STYLE (text style) entity and
// the `getTextstyle` helper. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `is_backward`/`is_upside_down`/`is_vertical_stacked` — Python get/set
//   `@property` → TS getter/setter delegating to getFlagState/setFlagState.
// * `make_font` needs the `ezdxf.fonts` module (phase 6). The body is ported but
//   the font-abstraction calls go through a `fonts` stub that throws with a
//   "PORT: needs fonts, phase 6" note; `make_font` is not exercised by the
//   phase-3 tests.
// * `getTextstyle` needs the STYLE table (`doc.styles`, phase 4). The only
//   phase-3-runnable path is the doc-less one (returns a fresh Textstyle); the
//   doc paths are typed structurally.
// ============================================================================
import { isValidTableName, isGreaterOrEqualZero, isGreaterZero, } from "../lldxf/validator.js";
import { DXF12, SUBCLASS_MARKER, DEFAULT_TEXT_FONT, DEFAULT_TTF, BACKWARD, UPSIDE_DOWN, VERTICAL_STACKED, DXFValueError, DXFAttributeError, DXFTableEntryError, } from "../lldxf/const.js";
import { DXFAttr, DXFAttributes, DefSubclass, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { base_class, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
import { makeFont as shimMakeFont } from "../fonts/fonts.js";
// PORT: wired to the src/fonts shim (MonospaceFont fallback measurement).
// The TTF/SHX resolution machinery is phase 6: findFontFileName maps a
// FontFace to a best-effort file name (family-based) instead of scanning
// installed fonts — sufficient because the shim's makeFont ignores the file
// name and always measures via MonospaceFont.
const fonts = {
    FontFace(opts) {
        return { family: opts.family };
    },
    findFontFileName(face) {
        return face.family ? `${face.family}.ttf` : "";
    },
    makeFont(ttf, capHeight, widthFactor) {
        return shimMakeFont(ttf, capHeight, widthFactor);
    },
};
export const acdb_style = new DefSubclass("AcDbTextStyleTableRecord", {
    name: new DXFAttr(2, {
        default: "Standard",
        validator: isValidTableName,
    }),
    // Flags: Standard flag values (bit-coded values):
    // 1 = If set, this entry describes a shape
    // 4 = Vertical text
    // 16 = If set, table entry is externally dependent on a xref
    // 32 = If both this bit and bit 16 are set, the externally dependent xref ...
    // 64 = If set, the table entry was referenced by at least one entity in ...
    // Vertical text works only for SHX fonts in AutoCAD and BricsCAD
    flags: new DXFAttr(70, { default: 0 }),
    // Fixed height, 0 if not fixed
    height: new DXFAttr(40, {
        default: 0,
        validator: isGreaterOrEqualZero,
        fixer: RETURN_DEFAULT,
    }),
    // Width factor: a.k.a. "Stretch"
    width: new DXFAttr(41, {
        default: 1,
        validator: isGreaterZero,
        fixer: RETURN_DEFAULT,
    }),
    // Oblique angle in degree, 0 = vertical
    oblique: new DXFAttr(50, { default: 0 }),
    // Generation flags:
    // 2 = backward
    // 4 = mirrored in Y
    generation_flags: new DXFAttr(71, { default: 0 }),
    // Last height used:
    last_height: new DXFAttr(42, { default: 2.5 }),
    // Primary font file name:
    // ATTENTION: The font file name can be an empty string and the font family
    // may be stored in XDATA! See also posts at the (unrelated) issue #380.
    font: new DXFAttr(3, { default: DEFAULT_TEXT_FONT }),
    // Big font name, blank if none
    bigfont: new DXFAttr(4, { default: "" }),
});
// PORT: all group codes in acdb_style are unique — cast to the flat map the
// loader expects (see layer.ts).
const acdb_style_group_codes = groupCodeMapping(acdb_style);
/** DXF STYLE entity */
export class Textstyle extends DXFEntity {
    static DXFTYPE = "STYLE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_symbol_table_record, acdb_style);
    static ITALIC = 0b01000000000000000000000000;
    static BOLD = 0b10000000000000000000000000;
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.simpleDxfattribsLoader(dxf, acdb_style_group_codes);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        if (tagwriter.dxfversion > DXF12) {
            tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
            tagwriter.writeTag2(SUBCLASS_MARKER, acdb_style.name);
        }
        this.dxf.exportDxfAttribs(tagwriter, [
            "name",
            "flags",
            "height",
            "width",
            "oblique",
            "generation_flags",
            "last_height",
            "font",
            "bigfont",
        ]);
    }
    /** Returns `true` if extended font data is present. */
    get hasExtendedFontData() {
        return this.hasXdata("ACAD");
    }
    /**
     * Returns extended font data as tuple (font-family, italic-flag, bold-flag).
     *
     * The extended font data is optional and not reliable! Returns
     * ("", `false`, `false`) if extended font data is not present.
     */
    getExtendedFontData() {
        let family = "";
        let italic = false;
        let bold = false;
        let xdata;
        try {
            xdata = this.getXdata("ACAD");
        }
        catch (e) {
            if (!(e instanceof DXFValueError)) {
                throw e;
            }
            return [family, italic, bold];
        }
        if (xdata.length > 1) {
            const t0 = xdata[0];
            if (t0.code === 1000) {
                family = t0.value;
            }
            const t1 = xdata[1];
            if (t1.code === 1071) {
                const value = t1.value;
                italic = Boolean(Textstyle.ITALIC & value);
                bold = Boolean(Textstyle.BOLD & value);
            }
        }
        return [family, italic, bold];
    }
    /**
     * Set extended font data, the font-family name `family` is not validated by
     * `ezdxf`. Overwrites existing data.
     */
    setExtendedFontData(family = "", { italic = false, bold = false } = {}) {
        if (this.hasXdata("ACAD")) {
            this.discardXdata("ACAD");
        }
        let flags = 34; // unknown default flags
        if (italic) {
            flags += Textstyle.ITALIC;
        }
        if (bold) {
            flags += Textstyle.BOLD;
        }
        this.setXdata("ACAD", [
            [1000, family],
            [1071, flags],
        ]);
    }
    /** Discard extended font data. */
    discardExtendedFontData() {
        this.discardXdata("ACAD");
    }
    /**
     * Get/set text generation flag BACKWARDS, for mirrored text along the x-axis.
     */
    get isBackward() {
        return this.getFlagState(BACKWARD, "generation_flags");
    }
    set isBackward(state) {
        this.setFlagState(BACKWARD, state, "generation_flags");
    }
    /**
     * Get/set text generation flag UPSIDE_DOWN, for mirrored text along the
     * y-axis.
     */
    get isUpsideDown() {
        return this.getFlagState(UPSIDE_DOWN, "generation_flags");
    }
    set isUpsideDown(state) {
        this.setFlagState(UPSIDE_DOWN, state, "generation_flags");
    }
    /** Get/set style flag VERTICAL_STACKED, for vertical stacked text. */
    get isVerticalStacked() {
        return this.getFlagState(VERTICAL_STACKED, "flags");
    }
    set isVerticalStacked(state) {
        this.setFlagState(VERTICAL_STACKED, state, "flags");
    }
    /** `true` if entry describes a shape. */
    get isShapeFile() {
        return this.dxf.get("name") === "" && Boolean(this.dxf.get("flags") & 1);
    }
    /**
     * Returns a font abstraction for this text style. See upstream for the full
     * semantics.
     *
     * PORT: wired to the src/fonts MonospaceFont shim; real TTF metrics land
     * with the full fonts module (phase 6).
     */
    makeFont(capHeight, widthFactor) {
        let ttf = "";
        if (this.hasExtendedFontData) {
            const [family, italic, bold] = this.getExtendedFontData();
            if (family) {
                const textStyle = italic ? "Italic" : "Regular";
                const textWeight = bold ? 700 : 400;
                const fontFace = fonts.FontFace({
                    family,
                    style: textStyle,
                    weight: textWeight,
                });
                ttf = fonts.findFontFileName(fontFace);
            }
        }
        else {
            ttf = this.dxf.get("font", DEFAULT_TTF) ?? DEFAULT_TTF;
        }
        if (ttf === "") {
            ttf = DEFAULT_TTF;
        }
        if (capHeight === undefined || capHeight === 0.0) {
            capHeight = this.dxf.get("height");
        }
        if (capHeight === 0.0) {
            capHeight = 1.0;
        }
        if (widthFactor === undefined || widthFactor === 0.0) {
            widthFactor = this.dxf.get("width");
        }
        return fonts.makeFont(ttf, capHeight, widthFactor);
    }
}
/** Returns the Textstyle for the given DXF entity. */
export function getTextstyle(entity) {
    if (entity.doc === null) {
        return new Textstyle();
    }
    let name;
    try {
        name = entity.dxf.style;
    }
    catch (e) {
        if (e instanceof DXFAttributeError) {
            name = "Standard";
        }
        else {
            throw e;
        }
    }
    try {
        return entity.doc.styles.get(name);
    }
    catch (e) {
        if (e instanceof DXFTableEntryError) {
            return new Textstyle();
        }
        throw e;
    }
}
factory.registerEntity(Textstyle);
