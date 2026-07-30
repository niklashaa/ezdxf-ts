import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_style: DefSubclass;
/** DXF STYLE entity */
export declare class Textstyle extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static readonly ITALIC = 16777216;
    static readonly BOLD = 33554432;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Returns `true` if extended font data is present. */
    get hasExtendedFontData(): boolean;
    /**
     * Returns extended font data as tuple (font-family, italic-flag, bold-flag).
     *
     * The extended font data is optional and not reliable! Returns
     * ("", `false`, `false`) if extended font data is not present.
     */
    getExtendedFontData(): [string, boolean, boolean];
    /**
     * Set extended font data, the font-family name `family` is not validated by
     * `ezdxf`. Overwrites existing data.
     */
    setExtendedFontData(family?: string, { italic, bold }?: {
        italic?: boolean | undefined;
        bold?: boolean | undefined;
    }): void;
    /** Discard extended font data. */
    discardExtendedFontData(): void;
    /**
     * Get/set text generation flag BACKWARDS, for mirrored text along the x-axis.
     */
    get isBackward(): boolean;
    set isBackward(state: boolean);
    /**
     * Get/set text generation flag UPSIDE_DOWN, for mirrored text along the
     * y-axis.
     */
    get isUpsideDown(): boolean;
    set isUpsideDown(state: boolean);
    /** Get/set style flag VERTICAL_STACKED, for vertical stacked text. */
    get isVerticalStacked(): boolean;
    set isVerticalStacked(state: boolean);
    /** `true` if entry describes a shape. */
    get isShapeFile(): boolean;
    /**
     * Returns a font abstraction for this text style. See upstream for the full
     * semantics.
     *
     * PORT: wired to the src/fonts MonospaceFont shim; real TTF metrics land
     * with the full fonts module (phase 6).
     */
    makeFont(capHeight?: number, widthFactor?: number): unknown;
}
/** Returns the Textstyle for the given DXF entity. */
export declare function getTextstyle(entity: DXFEntity): Textstyle;
