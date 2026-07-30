import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { TextEntityAlignment } from "../enums.js";
import { Vec3, Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { Auditor } from "../audit.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DrawingLike } from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
interface TextRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
    addTextStyle(name: string): void;
}
interface TextResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getTextStyle(name: string): string;
}
export declare const acdb_text: DefSubclass;
export declare const acdb_text_group_codes: ReadonlyMap<number, string | string[]>;
/** DXF TEXT entity */
export declare class Text extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static readonly LEFT = 0;
    static readonly CENTER = 1;
    static readonly RIGHT = 2;
    static readonly BASELINE = 0;
    static readonly BOTTOM = 1;
    static readonly MIDDLE = 2;
    static readonly TOP = 3;
    static readonly MIRROR_X = 2;
    static readonly MIRROR_Y = 4;
    static readonly BACKWARD = 2;
    static readonly UPSIDE_DOWN = 4;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    /** Export entity specific data as DXF tags. (internal API) */
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Export TEXT data as DXF tags. (internal API) */
    exportAcdbText(tagwriter: AbstractTagWriter): void;
    /** Export TEXT data as DXF tags. (internal API) */
    exportAcdbText2(tagwriter: AbstractTagWriter): void;
    /**
     * Set text alignment and location.
     *
     * The alignments ALIGNED and FIT are special, they require a second alignment
     * point, the text is aligned on the virtual line between these two points and
     * sits vertically at the baseline.
     *
     * @param p1 first alignment point as (x, y[, z])
     * @param p2 second alignment point as (x, y[, z]), required for ALIGNED and
     *   FIT else ignored
     * @param align new alignment as {@link TextEntityAlignment}, `null`/`undefined`
     *   to preserve the existing alignment.
     */
    setPlacement(p1: UVec, p2?: UVec | null, align?: TextEntityAlignment | null): Text;
    /**
     * Returns a tuple (`align`, `p1`, `p2`), `align` is the alignment enum
     * {@link TextEntityAlignment}, `p1` is the alignment point, `p2` is only
     * relevant if `align` is ALIGNED or FIT, otherwise it is `null`.
     */
    getPlacement(): [TextEntityAlignment, Vec3, Vec3 | null];
    /**
     * Just for experts: Sets the text alignment without setting the alignment
     * points, set adjustment points `dxf.insert` and `dxf.align_point` manually.
     */
    setAlignEnum(align?: TextEntityAlignment): Text;
    /**
     * Returns the current text alignment as {@link TextEntityAlignment}, see also
     * {@link setPlacement}.
     */
    getAlignEnum(): TextEntityAlignment;
    /** Transform the TEXT entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Optimized TEXT/ATTRIB/ATTDEF translation about `dx` in x-axis, `dy` in
     * y-axis and `dz` in z-axis, returns `self`.
     */
    translate(dx: number, dy: number, dz: number): this;
    /** Remove all dependencies from actual document. (internal API) */
    removeDependencies(other?: DrawingLike | null): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: TextRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: TextResourceMapperLike): void;
    /** Returns text content without formatting codes. */
    plainText(): string;
    /** Validity check. */
    audit(auditor: Auditor): void;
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
    wcsTransformationMatrix(): Matrix44;
    /** Returns the font name of the associated Textstyle. */
    fontName(): string;
    /**
     * Returns the text length for alignments FIT and ALIGNED, defined by the
     * distance from the insertion point to the align point or 0 for all other
     * alignments.
     */
    fitLength(): number;
}
/**
 * Apply rotation, width factor, translation to the insertion point and if
 * necessary transformation from OCS to WCS.
 */
export declare function textTransformationMatrix(entity: Text): Matrix44;
export {};
