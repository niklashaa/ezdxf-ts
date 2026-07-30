import { Vec2, Matrix44 } from "../../math/index.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
import { NumpyPath2d, NumpyPoints2d } from "../../npshapes.js";
import { Configuration } from "./config.js";
import type { Properties, BackendProperties } from "./properties.js";
import type { Color } from "./typeHints.js";
export type BkPath2d = NumpyPath2d;
export type BkPoints2d = NumpyPoints2d;
export declare const BkPath2d: typeof NumpyPath2d;
export declare const BkPoints2d: typeof NumpyPoints2d;
/**
 * An array of RGBA pixels. PORT: upstream uses a numpy ndarray; here only the
 * `shape` [height, width, channels] is required for the ported behavior — the
 * actual pixel manipulation (PIL) is not ported.
 */
export interface ImagePixels {
    readonly shape: readonly number[];
    data?: Uint8Array;
}
/** Image data. */
export declare class ImageData {
    image: ImagePixels;
    transform: Matrix44;
    pixelBoundaryPath: NumpyPoints2d;
    useClippingBoundary: boolean;
    removeOutside: boolean;
    constructor(args: {
        image: ImagePixels;
        transform: Matrix44;
        pixelBoundaryPath: NumpyPoints2d;
        useClippingBoundary?: boolean;
        removeOutside?: boolean;
    });
    /** Returns the image size as tuple [width, height]. */
    imageSize(): [number, number];
    /**
     * Returns the transformation matrix to align the image coordinate system
     * with the WCS.
     */
    flipMatrix(): Matrix44;
}
/** Public interface for 2D rendering backends. */
export declare abstract class BackendInterface {
    abstract configure(config: Configuration): void;
    abstract enterEntity(entity: DXFGraphic, properties: Properties): void;
    abstract exitEntity(entity: DXFGraphic): void;
    abstract setBackground(color: Color): void;
    abstract drawPoint(pos: Vec2, properties: BackendProperties): void;
    abstract drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    abstract drawSolidLines(lines: Iterable<readonly [Vec2, Vec2]>, properties: BackendProperties): void;
    abstract drawPath(path: BkPath2d, properties: BackendProperties): void;
    abstract drawFilledPaths(paths: Iterable<BkPath2d>, properties: BackendProperties): void;
    abstract drawFilledPolygon(points: BkPoints2d, properties: BackendProperties): void;
    abstract drawImage(imageData: ImageData, properties: BackendProperties): void;
    abstract clear(): void;
    abstract finalize(): void;
}
/** Abstract base backend with default implementations. */
export declare abstract class Backend extends BackendInterface {
    entityStack: [DXFGraphic, Properties][];
    config: Configuration;
    configure(config: Configuration): void;
    enterEntity(entity: DXFGraphic, properties: Properties): void;
    exitEntity(entity: DXFGraphic): void;
    /** Obtain the current entity being drawn. */
    get currentEntity(): DXFGraphic | null;
    abstract setBackground(color: Color): void;
    abstract drawPoint(pos: Vec2, properties: BackendProperties): void;
    abstract drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    /** Fast method to draw a bunch of solid lines with the same properties. */
    drawSolidLines(lines: Iterable<readonly [Vec2, Vec2]>, properties: BackendProperties): void;
    /**
     * Draw an outline path. Fall-back implementation which approximates Bezier
     * curves by flattening as line segments.
     */
    drawPath(path: BkPath2d, properties: BackendProperties): void;
    /** Draw multiple filled paths. Default: draw all paths as filled polygons. */
    drawFilledPaths(paths: Iterable<BkPath2d>, properties: BackendProperties): void;
    abstract drawFilledPolygon(points: BkPoints2d, properties: BackendProperties): void;
    abstract drawImage(imageData: ImageData, properties: BackendProperties): void;
    abstract clear(): void;
    finalize(): void;
}
/**
 * Separate paths into exterior paths and holes. Exterior paths are oriented
 * counter-clockwise, holes are oriented clockwise.
 */
export declare function orientedPaths(paths: Iterable<BkPath2d>): [BkPath2d[], BkPath2d[]];
