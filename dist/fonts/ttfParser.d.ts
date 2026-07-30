import { Path } from "../path/index.js";
export declare class UnsupportedFontError extends Error {
}
export declare class TTFont {
    private dv;
    private tables;
    unitsPerEm: number;
    indexToLocFormat: number;
    numGlyphs: number;
    numberOfHMetrics: number;
    usWeightClass: number;
    usWidthClass: number;
    familyName: string;
    subfamilyName: string;
    private locaOffsets;
    private glyfOffset;
    private hmtxAdvances;
    private _cmap;
    private _glyphContourCache;
    constructor(data: Uint8Array, fontNumber?: number);
    private u8;
    private i8;
    private u16;
    private i16;
    private u32;
    private tagAt;
    private table;
    private readTableDirectory;
    private readHead;
    private readMaxp;
    private readHhea;
    private readOS2;
    private readName;
    private decodeNameString;
    private readHmtx;
    private readLoca;
    private readCmap;
    private parseCmapSubtable;
    /** Returns the character-code -> glyph-id map (best Unicode subtable). */
    getBestCmap(): Map<number, number>;
    get hasCmap(): boolean;
    /** Raw glyph advance width in font units for the given glyph-id. */
    getAdvanceWidthGid(gid: number): number;
    private getGlyphContours;
    private parseGlyphContours;
    private parseSimpleGlyph;
    private parseCompositeGlyph;
    private f2dot14;
    /**
     * Returns the raw (unscaled, font-unit) outline of the given glyph-id as an
     * ezdxf {@link Path}. Quadratic TrueType splines become `curve3To` segments,
     * with implied on-curve midpoints inserted between consecutive off-curve
     * points — the standard TrueType contour interpretation.
     */
    getGlyphPathByGid(gid: number): Path;
    private renderContour;
}
