import { MTextEntityAlignment } from "../enums.js";
import { Vec3, type UVec } from "../math/index.js";
import { SubscriptAttributes } from "./mixins.js";
export declare enum Mirror {
    NONE = 0,
    MIRROR_X = 2,
    MIRROR_Y = 4
}
/**
 * Minimal layout protocol used by {@link MTextSurrogate.render} — any layout
 * (modelspace, paperspace, block) exposes `addText`. PORT: `GenericLayoutType`.
 */
export interface TextLayout {
    addText(text: string, opts: {
        dxfattribs?: Record<string, unknown>;
    }): unknown;
}
/**
 * MTEXT surrogate for DXF R12 build up by TEXT Entities. This add-on was
 * added to simplify the transition from `dxfwrite` to `ezdxf`.
 *
 * The rich-text formatting capabilities for the regular MTEXT entity are not
 * supported, if these features are required use the regular MTEXT entity and
 * the `MTextExplode` add-on to explode the MTEXT entity into DXF primitives.
 *
 * The align-point is always the insert-point, there is no need for a second
 * align-point because the horizontal alignments FIT, ALIGN, BASELINE_MIDDLE
 * are not supported.
 */
export declare class MTextSurrogate extends SubscriptAttributes {
    static readonly MIRROR_NONE = Mirror.NONE;
    static readonly MIRROR_X = Mirror.MIRROR_X;
    static readonly MIRROR_Y = Mirror.MIRROR_Y;
    content: string[];
    insert: Vec3;
    line_spacing: number;
    align: MTextEntityAlignment;
    char_height: number;
    style: string;
    oblique: number;
    rotation: number;
    width_factor: number;
    mirror: number;
    layer: string;
    color: number;
    /**
     * @param text content as string
     * @param insert insert location in drawing units
     * @param opts.line_spacing line spacing in percent of height, 1.5 = 150%
     * @param opts.align text alignment as `MTextEntityAlignment`
     * @param opts.char_height text height in drawing units
     * @param opts.style `Textstyle` name as string
     * @param opts.oblique oblique angle in degrees, where 0 is vertical
     * @param opts.rotation text rotation angle in degrees
     * @param opts.width_factor text width factor
     * @param opts.mirror `Mirror.MIRROR_X`/`Mirror.MIRROR_Y`
     * @param opts.layer layer name as string
     * @param opts.color ACI color
     */
    constructor(text: string, insert: UVec, opts?: {
        line_spacing?: number;
        align?: MTextEntityAlignment;
        char_height?: number;
        style?: string;
        oblique?: number;
        rotation?: number;
        width_factor?: number;
        mirror?: Mirror | number;
        layer?: string;
        color?: number;
    });
    /** Absolute line spacing in drawing units. */
    get line_height(): number;
    /**
     * Render the multi-line content as separated TEXT entities into the given
     * `layout` instance.
     */
    render(layout: TextLayout): void;
    /** Calculate the align-point depending on the line number. */
    private _get_align_point;
    /** Rotate `alignpoint` around insert-point about rotation degrees. */
    private _rotate;
    /** Build keyword arguments for TEXT entity creation. */
    private _dxfattribs;
}
