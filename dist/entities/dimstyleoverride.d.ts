import { MTextLineAlignment } from "../enums.js";
import type { UVec, UCS } from "../math/index.js";
import type { Dimension } from "./dimension.js";
import type { DimStyle } from "./dimstyle.js";
interface OverrideRegistryLike {
    addBlockName(name: string): void;
}
interface OverrideResourceMapperLike {
    getBlockName(name: string): string;
}
/** PORT: `SupportsOverride` Protocol — anything exposing `override()`. */
export interface SupportsOverride {
    override(): DimStyleOverride;
}
interface OverrideDoc {
    dxfversion: string;
    dimstyles: {
        get(name: string): DimStyle;
    };
    dimensionRenderer: {
        dispatch(override: DimStyleOverride, ucs?: UCS): unknown;
    };
    blocks: {
        newAnonymousBlock(typeChar?: string): {
            name: string;
        };
    };
    addAcadIncompatibilityMessage(msg: string): void;
}
export declare class DimStyleOverride {
    dimension: Dimension;
    dimstyle: DimStyle;
    dimstyle_attribs: Map<string, unknown>;
    constructor(dimension: Dimension, override?: Map<string, unknown> | null);
    /** Drawing object (internal API) */
    get doc(): OverrideDoc;
    /** DXF version (internal API) */
    get dxfversion(): string;
    /**
     * Get XDATA section ACAD:DSTYLE, to override DIMSTYLE attributes for this
     * DIMENSION entity. Returns a Map with DIMSTYLE attribute names as keys.
     * (internal API)
     */
    get_dstyle_dict(): Map<string, unknown>;
    /**
     * Returns DIMSTYLE `attribute` from override dict `dimstyle_attribs` or base
     * `DimStyle`.
     *
     * Returns `default` value for attributes not supported by DXF R12. This is a
     * hack to use the same algorithm to render DXF R2000 and DXF R12 DIMENSION
     * entities. But the DXF R2000 attributes are not stored in the DXF R12 file!
     * This method does not catch invalid attribute names!
     */
    get(attribute: string, def?: unknown): unknown;
    /**
     * Returns DIMSTYLE `attribute` from override dict `dimstyle_attribs` and
     * removes this `attribute` from the override dict.
     */
    pop(attribute: string, def?: unknown): unknown;
    /** Update override dict `dimstyle_attribs`. */
    update(attribs: Map<string, unknown>): void;
    /** PORT: `__getitem__` — returns DIMSTYLE attribute `key`, see also `get`. */
    getItem(key: string): unknown;
    /** PORT: `__setitem__` — set DIMSTYLE attribute `key` in `dimstyle_attribs`. */
    setItem(key: string, value: unknown): void;
    /**
     * PORT: `__delitem__` — deletes DIMSTYLE attribute `key` from
     * `dimstyle_attribs`, ignores missing keys silently.
     */
    delItem(key: string): void;
    register_resources_r12(registry: OverrideRegistryLike): void;
    map_resources_r12(copy: SupportsOverride, mapping: OverrideResourceMapperLike): void;
    /**
     * Writes overridden DIMSTYLE attributes into the ACAD:DSTYLE section of the
     * XDATA of the DIMENSION entity.
     */
    commit(): void;
    /**
     * Set arrows or user defined blocks and disable oblique stroke as tick.
     *
     * @param blk defines both arrows at once as name str or user defined block
     * @param blk1 defines left arrow as name str or as user defined block
     * @param blk2 defines right arrow as name str or as user defined block
     * @param ldrblk defines leader arrow as name str or as user defined block
     * @param size arrow size in drawing units
     */
    set_arrows(blk?: string | null, blk1?: string | null, blk2?: string | null, ldrblk?: string | null, size?: number | null): void;
    /** Get arrow names as strings like 'ARCHTICK' as tuple (dimblk1, dimblk2). */
    get_arrow_names(): [string, string];
    get_decimal_separator(): string;
    /**
     * Use oblique stroke as tick, disables arrows.
     *
     * @param size arrow size in drawing units
     */
    set_tick(size?: number): void;
    /**
     * Set measurement text alignment, `halign` defines the horizontal alignment,
     * `valign` defines the vertical alignment, `above1` and `above2` means above
     * extension line 1 or 2 and aligned with extension line.
     *
     * @param halign `left`, `right`, `center`, `above1`, `above2`, requires DXF R2000+
     * @param valign `above`, `center`, `below`
     * @param vshift vertical text shift, if `valign` is `center`; >0 shift upward,
     *   <0 shift downwards
     */
    set_text_align(halign?: string | null, valign?: string | null, vshift?: number | null): void;
    /**
     * Set tolerance text format, upper and lower value, text height factor,
     * number of decimal places or leading and trailing zero suppression.
     */
    set_tolerance(upper: number, lower?: number | null, hfactor?: number | null, align?: MTextLineAlignment | null, dec?: number | null, leading_zeros?: boolean | null, trailing_zeros?: boolean | null): void;
    /**
     * Set limits text format, upper and lower limit values, text height factor,
     * number of decimal places or leading and trailing zero suppression.
     */
    set_limits(upper: number, lower: number, hfactor?: number | null, dec?: number | null, leading_zeros?: boolean | null, trailing_zeros?: boolean | null): void;
    /**
     * Set dimension text format, like prefix and postfix string, rounding rule
     * and number of decimal places.
     */
    set_text_format(prefix?: string, postfix?: string, rnd?: number | null, dec?: number | null, sep?: string | null, leading_zeros?: boolean | null, trailing_zeros?: boolean | null): void;
    /**
     * Set dimension line properties.
     */
    set_dimline_format(color?: number | null, linetype?: string | null, lineweight?: number | null, extension?: number | null, disable1?: boolean | null, disable2?: boolean | null): void;
    /**
     * Set common extension line attributes.
     */
    set_extline_format(color?: number | null, lineweight?: number | null, extension?: number | null, offset?: number | null, fixed_length?: number | null): void;
    /**
     * Set attributes of the first extension line.
     */
    set_extline1(linetype?: string | null, disable?: boolean): void;
    /**
     * Set attributes of the second extension line.
     */
    set_extline2(linetype?: string | null, disable?: boolean): void;
    /**
     * Set dimension text.
     *
     * - `text` = " " to suppress dimension text
     * - `text` = "" or "<>" to use measured distance as dimension text
     * - otherwise display `text` literally
     */
    set_text(text?: string): void;
    /**
     * Set relative text movement, implemented as user location override without
     * leader.
     *
     * @param dh shift text in text direction
     * @param dv shift text perpendicular to text direction
     */
    shift_text(dh: number, dv: number): void;
    /**
     * Set text location by user, special version for linear dimensions, behaves
     * for other dimension types like `user_location_override`.
     *
     * @param location user defined text location
     * @param leader create leader from text to dimension line
     * @param relative `location` is relative to default location.
     */
    set_location(location: UVec, leader?: boolean, relative?: boolean): void;
    /**
     * Set text location by user, `location` is relative to the origin of the UCS
     * defined in the `render` method or WCS if the `ucs` argument is `None`.
     */
    user_location_override(location: UVec): void;
    /** Get designated DIMENSION renderer. (internal API) */
    get_renderer(ucs?: UCS): unknown;
    /**
     * Starts the dimension line rendering process and also writes overridden
     * dimension style attributes into the DSTYLE XDATA section. The rendering
     * process "draws" the graphical representation of the DIMENSION entity as DXF
     * primitives (TEXT, LINE, ARC, ...) into an anonymous content BLOCK.
     *
     * @param ucs user coordinate system
     * @param discard discard the content BLOCK created by ezdxf (works for
     *   BricsCAD; AutoCAD refuses DXF files containing DIMENSION entities without
     *   a content BLOCK)
     * @returns the rendering object of the DIMENSION entity for analytics
     */
    render(ucs?: UCS, discard?: boolean): unknown;
}
export {};
