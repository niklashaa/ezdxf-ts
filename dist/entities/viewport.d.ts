import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import { Vec2, Vec3, Matrix44 } from "../math/index.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import type { DrawingLike } from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { type CopyStrategy } from "./copy.js";
interface ViewportRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
}
interface ViewportMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    mapExistingHandle(source: DXFEntity, clone: DXFEntity, name: string, opts?: {
        optional?: boolean;
    }): void;
}
export declare const acdb_viewport: DefSubclass;
export declare const acdb_viewport_group_codes: Map<number, string | string[]>;
/** DXF VIEWPORT entity */
export declare class Viewport extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    private _frozenLayers;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    /** Set/get frozen layers as list of layer names. */
    get frozenLayers(): string[];
    set frozenLayers(names: Iterable<string>);
    private layerIndex;
    /** Freeze `layerName` in this viewport. */
    freeze(layerName: string): void;
    /** Returns `true` if `layerName` is frozen in this viewport. */
    isFrozen(layerName: string): boolean;
    /** Thaw `layerName` in this viewport. */
    thaw(layerName: string): void;
    get isVisible(): boolean;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    postLoadHook(doc: DrawingLike): (() => void) | null;
    loadFrozenLayerHandles(tags: Tags): Tags;
    loadXdataIntoDxfNamespace(): void;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportAcdbViewportR12(tagwriter: AbstractTagWriter): void;
    dxftags(): Tags;
    registerResources(registry: ViewportRegistryLike): void;
    mapResources(clone: this, mapping: ViewportMapperLike): void;
    takeSunOwnership(): void;
    renameFrozenLayer(oldName: string, newName: string): void;
    /**
     * Returns the default rectangular clipping path as list of vertices. Use
     * function `ezdxf.path.make_path` to get also non-rectangular shaped clipping
     * paths if defined.
     */
    clippingRectCorners(): Vec2[];
    /**
     * Returns the lower left and the upper right corner of the clipping rectangle
     * in paperspace coordinates.
     */
    clippingRect(): [Vec2, Vec2];
    /** Returns `true` if a non-rectangular clipping path is defined. */
    get hasExtendedClippingPath(): boolean;
    /** Returns the scaling factor from modelspace to viewport. */
    getScale(): number;
    /** Returns the normalized view direction vector. */
    getViewDirection(): Vec3;
    /** Returns `true` if the viewport is a top view. */
    get isTopView(): boolean;
    /** Returns the center of the VIEWPORT in modelspace. */
    getViewCenterPoint(): Vec3;
    /**
     * Returns the transformation matrix from modelspace to paperspace
     * coordinates.
     */
    getTransformationMatrix(): Matrix44;
    /**
     * Returns the aspect ratio of the viewport, return 0.0 if width or height is
     * zero.
     */
    getAspectRatio(): number;
    /**
     * Returns the limits of the modelspace to view in drawing units as tuple
     * (min_x, min_y, max_x, max_y).
     */
    getModelspaceLimits(): [number, number, number, number];
    /**
     * Returns the limits of the modelspace to view in drawing units as tuple
     * (min_x, min_y, max_x, max_y) and takes account of rotation.
     *
     * Viewport clip is complex because viewport can have no-centered tilt; for
     * that we compute matrix of pcs->wcs and apply it on frame corners.
     */
    private getModelspaceSlow;
}
export {};
