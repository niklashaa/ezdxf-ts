// Minimal TrueType/OpenType font table parser (DataView-based).
// Copyright (c) 2023-2026 ezdxf-ts contributors — MIT License
//
// PORT / DESIGN NOTE
// ------------------
// Upstream ezdxf delegates all TTF parsing to the `fontTools` Python package
// and reads font files from the filesystem. This project targets the browser,
// so there is no filesystem and no fontTools: fonts are REGISTERED as binary
// data (see fontManager.ts `registerFont`) and parsed by this hand-written
// `sfnt` table reader.
//
// Implemented (enough for ezdxf's TTFontRenderer):
//   * head  - unitsPerEm, indexToLocFormat
//   * hhea  - numberOfHMetrics
//   * hmtx  - per-glyph advance widths
//   * cmap  - character -> glyph-id (formats 0, 4, 6, 12; best-subtable pick)
//   * name  - family / subfamily (nameID 1 / 2)
//   * OS/2  - usWeightClass, usWidthClass
//   * glyf/loca - simple AND composite glyph OUTLINES -> ezdxf Path
//
// Not implemented (documented deviations): CFF/CFF2 outlines (OTF fonts parse
// metrics + name but yield empty outline paths), the `kern` table (ezdxf uses
// kerning=False by default), font collections (.ttc fontNumber>0), hinting.
import { Path } from "../path/index.js";
export class UnsupportedFontError extends Error {
}
// Composite-glyph component flags
const ARG_1_AND_2_ARE_WORDS = 0x0001;
const ARGS_ARE_XY_VALUES = 0x0002;
const WE_HAVE_A_SCALE = 0x0008;
const MORE_COMPONENTS = 0x0020;
const WE_HAVE_AN_X_AND_Y_SCALE = 0x0040;
const WE_HAVE_A_TWO_BY_TWO = 0x0080;
// Simple-glyph point flags
const ON_CURVE = 0x01;
const X_SHORT = 0x02;
const Y_SHORT = 0x04;
const REPEAT = 0x08;
const X_SAME_OR_POS = 0x10;
const Y_SAME_OR_POS = 0x20;
export class TTFont {
    dv;
    tables = new Map();
    unitsPerEm = 1000;
    indexToLocFormat = 0;
    numGlyphs = 0;
    numberOfHMetrics = 0;
    usWeightClass = 400;
    usWidthClass = 5;
    familyName = "";
    subfamilyName = "";
    locaOffsets = [];
    glyfOffset = 0;
    hmtxAdvances = [];
    _cmap = new Map();
    _glyphContourCache = new Map();
    constructor(data, fontNumber = 0) {
        this.dv = new DataView(data.buffer, data.byteOffset, data.byteLength);
        let sfntOffset = 0;
        const tag = this.u32(0);
        if (tag === 0x74746366) {
            // 'ttcf' font collection
            const count = this.u32(8);
            if (fontNumber >= count) {
                throw new UnsupportedFontError("font number out of range in collection");
            }
            sfntOffset = this.u32(12 + fontNumber * 4);
        }
        this.readTableDirectory(sfntOffset);
        this.readHead();
        this.readMaxp();
        this.readHhea();
        this.readOS2();
        this.readName();
        this.readHmtx();
        this.readLoca();
        this.readCmap();
    }
    // --- primitive readers ----------------------------------------------------
    u8(o) {
        return this.dv.getUint8(o);
    }
    i8(o) {
        return this.dv.getInt8(o);
    }
    u16(o) {
        return this.dv.getUint16(o);
    }
    i16(o) {
        return this.dv.getInt16(o);
    }
    u32(o) {
        return this.dv.getUint32(o);
    }
    tagAt(o) {
        return (String.fromCharCode(this.u8(o)) +
            String.fromCharCode(this.u8(o + 1)) +
            String.fromCharCode(this.u8(o + 2)) +
            String.fromCharCode(this.u8(o + 3)));
    }
    table(name) {
        return this.tables.get(name);
    }
    readTableDirectory(sfntOffset) {
        const numTables = this.u16(sfntOffset + 4);
        let p = sfntOffset + 12;
        for (let i = 0; i < numTables; i++) {
            const tag = this.tagAt(p);
            const offset = this.u32(p + 8);
            const length = this.u32(p + 12);
            this.tables.set(tag, { offset, length });
            p += 16;
        }
    }
    readHead() {
        const t = this.table("head");
        if (!t) {
            throw new UnsupportedFontError("missing 'head' table");
        }
        this.unitsPerEm = this.u16(t.offset + 18);
        this.indexToLocFormat = this.i16(t.offset + 50);
    }
    readMaxp() {
        const t = this.table("maxp");
        if (t) {
            this.numGlyphs = this.u16(t.offset + 4);
        }
    }
    readHhea() {
        const t = this.table("hhea");
        if (t) {
            this.numberOfHMetrics = this.u16(t.offset + 34);
        }
    }
    readOS2() {
        const t = this.table("OS/2");
        if (t) {
            this.usWeightClass = this.u16(t.offset + 4);
            this.usWidthClass = this.u16(t.offset + 6);
        }
    }
    readName() {
        const t = this.table("name");
        if (!t) {
            return;
        }
        const base = t.offset;
        const count = this.u16(base + 2);
        const stringOffset = base + this.u16(base + 4);
        // Mirror upstream get_ttf_font_face / get_fontname: iterate records in table
        // order, assign family from nameID 1 and style from nameID 2, and stop once
        // both are set. This matches fontTools' record ordering, which selects the
        // legacy (RIBBI) family used by ezdxf, e.g. "Open Sans Condensed" (nameID 1)
        // rather than the typographic "Open Sans Condensed Light".
        let family = "";
        let style = "";
        for (let i = 0; i < count; i++) {
            const rec = base + 6 + i * 12;
            const platformID = this.u16(rec);
            const nameID = this.u16(rec + 6);
            if (nameID !== 1 && nameID !== 2) {
                continue;
            }
            const length = this.u16(rec + 8);
            const off = stringOffset + this.u16(rec + 10);
            const value = this.decodeNameString(platformID, off, length);
            if (nameID === 1) {
                family = value;
            }
            else {
                style = value;
            }
            if (family && style) {
                break;
            }
        }
        this.familyName = family;
        this.subfamilyName = style;
    }
    decodeNameString(platformID, off, length) {
        if (platformID === 3 || platformID === 0) {
            // UTF-16BE
            let s = "";
            for (let i = 0; i + 1 < length; i += 2) {
                s += String.fromCharCode(this.u16(off + i));
            }
            return s;
        }
        // Mac Roman / Latin-1 approximation
        let s = "";
        for (let i = 0; i < length; i++) {
            s += String.fromCharCode(this.u8(off + i));
        }
        return s;
    }
    readHmtx() {
        const hmtx = this.table("hmtx");
        if (!hmtx) {
            return;
        }
        const n = this.numberOfHMetrics;
        let p = hmtx.offset;
        let last = 0;
        for (let i = 0; i < n; i++) {
            last = this.u16(p);
            this.hmtxAdvances.push(last);
            p += 4;
        }
        // remaining glyphs share the last advance width
        for (let i = n; i < this.numGlyphs; i++) {
            this.hmtxAdvances.push(last);
        }
    }
    readLoca() {
        const loca = this.table("loca");
        const glyf = this.table("glyf");
        if (!loca || !glyf) {
            return; // e.g. CFF/OTF fonts
        }
        this.glyfOffset = glyf.offset;
        const n = this.numGlyphs + 1;
        if (this.indexToLocFormat === 0) {
            for (let i = 0; i < n; i++) {
                this.locaOffsets.push(this.u16(loca.offset + i * 2) * 2);
            }
        }
        else {
            for (let i = 0; i < n; i++) {
                this.locaOffsets.push(this.u32(loca.offset + i * 4));
            }
        }
    }
    // --- cmap -----------------------------------------------------------------
    readCmap() {
        const t = this.table("cmap");
        if (!t) {
            return;
        }
        const base = t.offset;
        const numSubtables = this.u16(base + 2);
        // Preference order (platformID, encodingID): (3,10) (3,1) (0,*) (3,0)
        let bestOff = -1;
        let bestScore = -1;
        for (let i = 0; i < numSubtables; i++) {
            const rec = base + 4 + i * 8;
            const platformID = this.u16(rec);
            const encodingID = this.u16(rec + 2);
            const subOff = base + this.u32(rec + 4);
            let score = -1;
            if (platformID === 3 && encodingID === 10)
                score = 5;
            else if (platformID === 3 && encodingID === 1)
                score = 4;
            else if (platformID === 0)
                score = 3;
            else if (platformID === 3 && encodingID === 0)
                score = 2;
            else
                score = 1;
            if (score > bestScore) {
                bestScore = score;
                bestOff = subOff;
            }
        }
        if (bestOff >= 0) {
            this.parseCmapSubtable(bestOff);
        }
    }
    parseCmapSubtable(off) {
        const format = this.u16(off);
        if (format === 0) {
            for (let i = 0; i < 256; i++) {
                this._cmap.set(i, this.u8(off + 6 + i));
            }
        }
        else if (format === 6) {
            const first = this.u16(off + 6);
            const count = this.u16(off + 8);
            for (let i = 0; i < count; i++) {
                this._cmap.set(first + i, this.u16(off + 10 + i * 2));
            }
        }
        else if (format === 4) {
            const segX2 = this.u16(off + 6);
            const segCount = segX2 / 2;
            const endBase = off + 14;
            const startBase = endBase + segX2 + 2;
            const deltaBase = startBase + segX2;
            const rangeBase = deltaBase + segX2;
            for (let s = 0; s < segCount; s++) {
                const end = this.u16(endBase + s * 2);
                const start = this.u16(startBase + s * 2);
                const delta = this.u16(deltaBase + s * 2);
                const rangeOffset = this.u16(rangeBase + s * 2);
                for (let c = start; c <= end && c !== 0xffff; c++) {
                    let gid;
                    if (rangeOffset === 0) {
                        gid = (c + delta) & 0xffff;
                    }
                    else {
                        const gidOff = rangeBase + s * 2 + rangeOffset + (c - start) * 2;
                        gid = this.u16(gidOff);
                        if (gid !== 0) {
                            gid = (gid + delta) & 0xffff;
                        }
                    }
                    if (gid !== 0) {
                        this._cmap.set(c, gid);
                    }
                }
            }
        }
        else if (format === 12) {
            const nGroups = this.u32(off + 12);
            let p = off + 16;
            for (let g = 0; g < nGroups; g++) {
                const startChar = this.u32(p);
                const endChar = this.u32(p + 4);
                const startGid = this.u32(p + 8);
                for (let c = startChar; c <= endChar; c++) {
                    this._cmap.set(c, startGid + (c - startChar));
                }
                p += 12;
            }
        }
    }
    /** Returns the character-code -> glyph-id map (best Unicode subtable). */
    getBestCmap() {
        return this._cmap;
    }
    get hasCmap() {
        return this._cmap.size > 0;
    }
    /** Raw glyph advance width in font units for the given glyph-id. */
    getAdvanceWidthGid(gid) {
        return this.hmtxAdvances[gid] ?? 0;
    }
    // --- glyf outlines --------------------------------------------------------
    getGlyphContours(gid, depth = 0) {
        if (depth > 8) {
            return [];
        }
        const cached = this._glyphContourCache.get(gid);
        if (cached && depth === 0) {
            return cached;
        }
        const contours = this.parseGlyphContours(gid, depth);
        if (depth === 0) {
            this._glyphContourCache.set(gid, contours);
        }
        return contours;
    }
    parseGlyphContours(gid, depth) {
        if (this.locaOffsets.length === 0) {
            return []; // no glyf table (OTF/CFF)
        }
        const start = this.locaOffsets[gid];
        const end = this.locaOffsets[gid + 1];
        if (start === undefined || end === undefined || end <= start) {
            return []; // empty glyph (e.g. space)
        }
        const g = this.glyfOffset + start;
        const numberOfContours = this.i16(g);
        if (numberOfContours < 0) {
            return this.parseCompositeGlyph(g + 10, depth);
        }
        return this.parseSimpleGlyph(g, numberOfContours);
    }
    parseSimpleGlyph(g, numberOfContours) {
        let p = g + 10;
        const endPts = [];
        for (let i = 0; i < numberOfContours; i++) {
            endPts.push(this.u16(p));
            p += 2;
        }
        const numPoints = numberOfContours ? endPts[numberOfContours - 1] + 1 : 0;
        const instrLen = this.u16(p);
        p += 2 + instrLen;
        // read flags
        const flags = [];
        while (flags.length < numPoints) {
            const flag = this.u8(p++);
            flags.push(flag);
            if (flag & REPEAT) {
                let repeat = this.u8(p++);
                while (repeat-- > 0 && flags.length < numPoints) {
                    flags.push(flag);
                }
            }
        }
        // read x coordinates (delta encoded)
        const xs = [];
        let x = 0;
        for (let i = 0; i < numPoints; i++) {
            const flag = flags[i];
            if (flag & X_SHORT) {
                const dx = this.u8(p++);
                x += flag & X_SAME_OR_POS ? dx : -dx;
            }
            else if (!(flag & X_SAME_OR_POS)) {
                x += this.i16(p);
                p += 2;
            }
            xs.push(x);
        }
        // read y coordinates (delta encoded)
        const ys = [];
        let y = 0;
        for (let i = 0; i < numPoints; i++) {
            const flag = flags[i];
            if (flag & Y_SHORT) {
                const dy = this.u8(p++);
                y += flag & Y_SAME_OR_POS ? dy : -dy;
            }
            else if (!(flag & Y_SAME_OR_POS)) {
                y += this.i16(p);
                p += 2;
            }
            ys.push(y);
        }
        const contours = [];
        let startPt = 0;
        for (let c = 0; c < numberOfContours; c++) {
            const endPt = endPts[c];
            const contour = [];
            for (let i = startPt; i <= endPt; i++) {
                contour.push({ x: xs[i], y: ys[i], onCurve: (flags[i] & ON_CURVE) !== 0 });
            }
            contours.push(contour);
            startPt = endPt + 1;
        }
        return contours;
    }
    parseCompositeGlyph(p, depth) {
        const result = [];
        let more = true;
        while (more) {
            const flags = this.u16(p);
            const componentGid = this.u16(p + 2);
            p += 4;
            let arg1;
            let arg2;
            if (flags & ARG_1_AND_2_ARE_WORDS) {
                arg1 = this.i16(p);
                arg2 = this.i16(p + 2);
                p += 4;
            }
            else {
                arg1 = this.i8(p);
                arg2 = this.i8(p + 1);
                p += 2;
            }
            let a = 1;
            let b = 0;
            let cc = 0;
            let d = 1;
            if (flags & WE_HAVE_A_SCALE) {
                a = d = this.f2dot14(p);
                p += 2;
            }
            else if (flags & WE_HAVE_AN_X_AND_Y_SCALE) {
                a = this.f2dot14(p);
                d = this.f2dot14(p + 2);
                p += 4;
            }
            else if (flags & WE_HAVE_A_TWO_BY_TWO) {
                a = this.f2dot14(p);
                b = this.f2dot14(p + 2);
                cc = this.f2dot14(p + 4);
                d = this.f2dot14(p + 6);
                p += 8;
            }
            let dx = 0;
            let dy = 0;
            if (flags & ARGS_ARE_XY_VALUES) {
                dx = arg1;
                dy = arg2;
            }
            const componentContours = this.getGlyphContours(componentGid, depth + 1);
            for (const contour of componentContours) {
                const transformed = contour.map((pt) => ({
                    x: a * pt.x + cc * pt.y + dx,
                    y: b * pt.x + d * pt.y + dy,
                    onCurve: pt.onCurve,
                }));
                result.push(transformed);
            }
            more = (flags & MORE_COMPONENTS) !== 0;
        }
        return result;
    }
    f2dot14(o) {
        return this.i16(o) / 16384;
    }
    /**
     * Returns the raw (unscaled, font-unit) outline of the given glyph-id as an
     * ezdxf {@link Path}. Quadratic TrueType splines become `curve3To` segments,
     * with implied on-curve midpoints inserted between consecutive off-curve
     * points — the standard TrueType contour interpretation.
     */
    getGlyphPathByGid(gid) {
        const contours = this.getGlyphContours(gid);
        const path = new Path();
        for (const contour of contours) {
            if (contour.length === 0) {
                continue;
            }
            this.renderContour(path, contour);
        }
        return path;
    }
    renderContour(path, contour) {
        // find a starting on-curve point; if none, synthesize one at the midpoint
        // of the first and last off-curve points.
        const n = contour.length;
        let startIndex = -1;
        for (let i = 0; i < n; i++) {
            if (contour[i].onCurve) {
                startIndex = i;
                break;
            }
        }
        let startPt;
        let ordered;
        if (startIndex === -1) {
            // all off-curve: implied on-curve start at midpoint of last and first
            const first = contour[0];
            const last = contour[n - 1];
            startPt = { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2, onCurve: true };
            ordered = contour.slice();
        }
        else {
            startPt = contour[startIndex];
            ordered = contour.slice(startIndex + 1).concat(contour.slice(0, startIndex));
        }
        path.moveTo([startPt.x, startPt.y]);
        let prevOff = null;
        for (const pt of ordered) {
            if (pt.onCurve) {
                if (prevOff) {
                    path.curve3To([pt.x, pt.y], [prevOff.x, prevOff.y]);
                    prevOff = null;
                }
                else {
                    path.lineTo([pt.x, pt.y]);
                }
            }
            else {
                if (prevOff) {
                    // implied on-curve point midway between the two off-curve points
                    const mid = { x: (prevOff.x + pt.x) / 2, y: (prevOff.y + pt.y) / 2 };
                    path.curve3To([mid.x, mid.y], [prevOff.x, prevOff.y]);
                }
                prevOff = pt;
            }
        }
        // close back to the start
        if (prevOff) {
            path.curve3To([startPt.x, startPt.y], [prevOff.x, prevOff.y]);
        }
        path.closeSubPath();
    }
}
