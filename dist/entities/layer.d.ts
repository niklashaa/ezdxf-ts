import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { RGB } from "../colors.js";
import { type Auditor } from "../audit.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare function isValidLayerColorIndex(aci: number): boolean;
export declare function fixLayerColor(aci: number): number;
export declare function isValidLayerLineweight(lw: number): boolean;
export declare function fixLayerLineweight(lw: number): number;
export declare const acdb_symbol_table_record: DefSubclass;
export declare const acdb_layer_table_record: DefSubclass;
interface LayerRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLinetype(name: string): void;
}
interface LayerResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    mapExistingHandle(source: DXFEntity, clone: DXFEntity, name: string, opts: {
        optional: boolean;
    }): void;
}
/** DXF LAYER entity */
export declare class Layer extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static DEFAULT_ATTRIBS: Record<string, unknown>;
    static readonly FROZEN = 1;
    static readonly THAW = 254;
    static readonly LOCK = 4;
    static readonly UNLOCK = 251;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    setRequiredAttributes(): void;
    /** Returns `true` if layer is frozen. */
    isFrozen(): boolean;
    /** Freeze layer. */
    freeze(): void;
    /** Thaw layer. */
    thaw(): void;
    /** Returns `true` if layer is locked. */
    isLocked(): boolean;
    /** Lock layer, entities on this layer are not editable in CAD applications. */
    lock(): void;
    /** Unlock layer, entities on this layer are editable in CAD applications. */
    unlock(): void;
    /** Returns `true` if layer is off. */
    isOff(): boolean;
    /** Returns `true` if layer is on. */
    isOn(): boolean;
    /** Switch layer `on` (visible). */
    on(): void;
    /** Switch layer `off` (invisible). */
    off(): void;
    /**
     * Get layer color, safe method for getting the layer color, because
     * `dxf.color` is negative for layer status `off`.
     */
    getColor(): number;
    /**
     * Set layer color, safe method for setting the layer color, because
     * `dxf.color` is negative for layer status `off`.
     */
    setColor(color: number): void;
    /**
     * Returns RGB true color as `RGB` or `null` if attribute `dxf.true_color` is
     * not set.
     */
    get rgb(): RGB | null;
    /** Set RGB true color as (r, g, b)-tuple e.g. (12, 34, 56). */
    set rgb(rgb: RGB | readonly number[]);
    /**
     * Get layer color, safe method for getting the layer color, because
     * `dxf.color` is negative for layer status `off`.
     */
    get color(): number;
    /**
     * Set layer color, safe method for setting the layer color, because
     * `dxf.color` is negative for layer status `off`.
     */
    set color(value: number);
    get description(): string;
    set description(value: string);
    get transparency(): number;
    set transparency(value: number);
    /**
     * Rename layer and all known (documented) references to this layer.
     *
     * @throws Error if `name` contains invalid characters, if layer `name`
     *   already exists, or when renaming layers "0"/"DEFPOINTS".
     */
    rename(name: string): void;
    private renameLayerReferences;
    /** Returns the `LayerOverrides` object for this layer. */
    getVpOverrides(): LayerOverrides;
    registerResources(registry: LayerRegistryLike): void;
    mapResources(clone: this, mapping: LayerResourceMapperLike): void;
    audit(auditor: Auditor): void;
}
/**
 * The layer attribute values overridden in a single VIEWPORT (ported as a plain
 * data holder — upstream is a `@dataclass`).
 */
export declare class OverrideAttributes {
    aci: number;
    rgb: RGB | null;
    transparency: number;
    linetype: string;
    lineweight: number;
    constructor(aci: number, rgb: RGB | null, transparency: number, linetype: string, lineweight: number);
}
/**
 * Stores the layer attributes overridden in VIEWPORT entities, where each
 * VIEWPORT can have individual layer attribute overrides (ACI color, true
 * color, linetype, lineweight, transparency).
 */
export declare class LayerOverrides {
    private _layer;
    private _overrides;
    constructor(layer: Layer);
    /**
     * Returns `true` if attribute overrides exist for the given VIEWPORT handle.
     * Returns `true` if `any` attribute overrides exist if the given handle is
     * `undefined`.
     */
    hasOverrides(vpHandle?: string): boolean;
    /**
     * Write VIEWPORT overrides back into the Layer entity. Without a commit() all
     * changes are lost!
     */
    commit(): void;
    private acquireOverrides;
    private getOverrides;
    /** Override the ACI color. @throws Error on invalid color value. */
    setColor(vpHandle: string, value: number): void;
    /** Returns the ACI override or the original layer value if none exists. */
    getColor(vpHandle: string): number;
    /**
     * Set the RGB override as (red, green, blue) tuple or `null` to remove the
     * true color setting. @throws Error on invalid RGB value.
     */
    setRgb(vpHandle: string, value: RGB | null): void;
    /**
     * Returns the RGB override or the original layer value if none exists.
     * Returns `null` if no true color value is set.
     */
    getRgb(vpHandle: string): RGB | null;
    /**
     * Set the transparency override. 0.0 is opaque and 1.0 is fully transparent.
     * @throws Error on invalid transparency value.
     */
    setTransparency(vpHandle: string, value: number): void;
    /**
     * Returns the transparency override or the original layer value if none
     * exists. Returns 0.0 for opaque and 1.0 for fully transparent.
     */
    getTransparency(vpHandle: string): number;
    /** Set the linetype override. @throws Error without a LTYPE table entry. */
    setLinetype(vpHandle: string, value: string): void;
    /** Returns the linetype override or the original layer value if none exists. */
    getLinetype(vpHandle: string): string;
    /** Returns the lineweight override or the original layer value if none exists. */
    getLineweight(vpHandle: string): number;
    /** Set the lineweight override. @throws Error on invalid lineweight value. */
    setLineweight(vpHandle: string, value: number): void;
    /**
     * Discard all attribute overrides for the given VIEWPORT handle or for all
     * VIEWPORT entities if the handle is `undefined`.
     */
    discard(vpHandle?: string): void;
}
/** Returns the default settings of the layer. */
export declare function defaultOvrSettings(layer: Layer): OverrideAttributes;
/**
 * Returns `true` if layer is frozen in the VIEWPORT defined by the vp_handle.
 */
export declare function isLayerFrozenInVp(layer: Layer, vpHandle: string): boolean;
/** Load all VIEWPORT overrides from the layer extension dictionary. */
export declare function loadLayerOverrides(layer: Layer): Map<string, OverrideAttributes>;
/**
 * Store all VIEWPORT overrides in the layer extension dictionary. Replaces all
 * existing overrides!
 */
export declare function storeLayerOverrides(layer: Layer, overrides: Map<string, OverrideAttributes>): void;
export {};
