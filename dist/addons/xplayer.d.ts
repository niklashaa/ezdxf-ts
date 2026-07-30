import { Vec2 } from "../math/index.js";
import { NumpyPath2d } from "../npshapes.js";
import { Player } from "./hpgl2/backend.js";
/** Structural mirror of `ezdxf.addons.drawing.properties.BackendProperties`. */
export interface BackendProperties {
    color: string;
    lineweight: number;
    layer: string;
    pen: number;
    handle: string;
}
/**
 * Structural subset of `ezdxf.addons.drawing.backend.BackendInterface` used by
 * the HPGL/2 player.
 */
export interface DrawingBackend {
    setBackground(color: string): void;
    drawPoint(pos: Vec2, properties: BackendProperties): void;
    drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    drawPath(path: NumpyPath2d, properties: BackendProperties): void;
    drawFilledPaths(paths: readonly NumpyPath2d[], properties: BackendProperties): void;
    finalize(): void;
}
/** Replays the recordings of the HPGL2 Recorder on a backend of the drawing add-on. */
export declare function hpgl2ToDrawing(player: Player, backend: DrawingBackend, bgColor?: string, override?: (p: BackendProperties) => BackendProperties): void;
export declare function mapColor(color: string): (p: BackendProperties) => BackendProperties;
export declare function mapMonochrome(darkMode?: boolean): (p: BackendProperties) => BackendProperties;
