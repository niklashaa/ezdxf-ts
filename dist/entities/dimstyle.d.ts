import { MTextLineAlignment } from "../enums.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import type { DrawingLike } from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
interface DimStyleRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string): void;
    addEntity(entity: unknown): void;
    addBlockName(name: string): void;
}
interface DimStyleResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getTextStyle(name: string): string;
    getLinetype(name: string): string;
    getBlockName(name: string): string;
}
export declare const acdb_dimstyle: DefSubclass;
export declare const EXPORT_MAP_R2007: readonly string[];
export declare const EXPORT_MAP_R2000: readonly string[];
export declare const EXPORT_MAP_R12: readonly string[];
/** DXF DIMSTYLE table entity */
export declare class DimStyle extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static CODE_TO_DXF_ATTRIB: Map<number, string>;
    /** PORT: Python `@property dxfversion` → getter delegating to `doc`. */
    get dxfversion(): string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    postLoadHook(doc: DrawingLike): (() => void) | null;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: DimStyleRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: DimStyleResourceMapperLike): void;
    setHandles(): void;
    discardHandles(): void;
    setBlkHandle(attr: string, arrowName: string): void;
    getArrowBlockName(name: string): string;
    setLinetypes(dimline?: string, ext1?: string, ext2?: string): void;
    printDimAttribs(): void;
    /** Copy all dimension style variables to HEADER section of `doc`. */
    copyToHeader(doc: DrawingLike): void;
    /**
     * Set arrows by block names or AutoCAD standard arrow names, set DIMTSZ to
     * `0` which disables tick.
     *
     * @param blk block/arrow name for both arrows, if DIMSAH is 0
     * @param blk1 block/arrow name for first arrow, if DIMSAH is 1
     * @param blk2 block/arrow name for second arrow, if DIMSAH is 1
     * @param ldrblk block/arrow name for leader
     */
    setArrows(blk?: string, blk1?: string, blk2?: string, ldrblk?: string): void;
    /**
     * Set tick `size`, which also disables arrows, a tick is just an oblique
     * stroke as marker.
     *
     * @param size arrow size in drawing units
     */
    setTick(size?: number): void;
    /**
     * Set measurement text alignment, `halign` defines the horizontal alignment
     * (requires DXF R2000+), `valign` defines the vertical alignment.
     *
     * @param halign "left", "right", "center", "above1", "above2" (requires DXF R2000+)
     * @param valign "above", "center", "below"
     * @param vshift vertical text shift, if `valign` is "center"; >0 up, <0 down
     */
    setTextAlign(halign?: string, valign?: string, vshift?: number): void;
    /**
     * Set dimension text format, like prefix and postfix string, rounding rule
     * and number of decimal places.
     */
    setTextFormat({ prefix, postfix, rnd, dec, sep, leadingZeros, trailingZeros, }?: {
        prefix?: string;
        postfix?: string;
        rnd?: number;
        dec?: number;
        sep?: string;
        leadingZeros?: boolean;
        trailingZeros?: boolean;
    }): void;
    /** Set dimension line properties. */
    setDimlineFormat({ color, linetype, lineweight, extension, disable1, disable2, }?: {
        color?: number;
        linetype?: string;
        lineweight?: number;
        extension?: number;
        disable1?: boolean;
        disable2?: boolean;
    }): void;
    /** Set common extension line attributes. */
    setExtlineFormat({ color, lineweight, extension, offset, fixedLength, }?: {
        color?: number;
        lineweight?: number;
        extension?: number;
        offset?: number;
        fixedLength?: number;
    }): void;
    /**
     * Set extension line 1 attributes.
     *
     * @param linetype linetype for extension line 1, requires DXF R2007+
     * @param disable disable extension line 1 if `true`
     */
    setExtline1(linetype?: string, disable?: boolean): void;
    /**
     * Set extension line 2 attributes.
     *
     * @param linetype linetype for extension line 2, requires DXF R2007+
     * @param disable disable extension line 2 if `true`
     */
    setExtline2(linetype?: string, disable?: boolean): void;
    /**
     * Set tolerance text format, upper and lower value, text height factor,
     * number of decimal places or leading and trailing zero suppression.
     */
    setTolerance(upper: number, { lower, hfactor, align, dec, leadingZeros, trailingZeros, }?: {
        lower?: number;
        hfactor?: number;
        align?: MTextLineAlignment;
        dec?: number;
        leadingZeros?: boolean;
        trailingZeros?: boolean;
    }): void;
    /**
     * Set limits text format, upper and lower limit values, text height factor,
     * number of decimal places or leading and trailing zero suppression.
     */
    setLimits(upper: number, lower: number, { hfactor, dec, leadingZeros, trailingZeros, }?: {
        hfactor?: number;
        dec?: number;
        leadingZeros?: boolean;
        trailingZeros?: boolean;
    }): void;
    /** Support for "ReferencedBlocks" protocol. */
    referencedBlocks(): Iterable<string>;
}
export {};
