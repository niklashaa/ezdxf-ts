import type { Vec2 } from "../../math/index.js";
import type { BackendProperties } from "./properties.js";
import { Backend, type BkPath2d, type BkPoints2d, type ImageData } from "./backend.js";
/** One recorded backend call, as a heterogeneous tuple keyed by its first item. */
export type CollectorRecord = unknown[];
/**
 * The basic backend has no drawPath() support and approximates all curves by
 * lines.
 */
export declare class BasicBackend extends Backend {
    collector: CollectorRecord[];
    constructor();
    drawPoint(pos: Vec2, properties: BackendProperties): void;
    drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    drawFilledPolygon(points: BkPoints2d, properties: BackendProperties): void;
    drawImage(imageData: ImageData, properties: BackendProperties): void;
    setBackground(color: string): void;
    clear(): void;
}
export declare class PathBackend extends BasicBackend {
    drawPath(path: BkPath2d, properties: BackendProperties): void;
    drawFilledPaths(paths: Iterable<BkPath2d>, properties: BackendProperties): void;
}
