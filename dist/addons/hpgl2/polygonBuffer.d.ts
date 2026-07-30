import { Backend } from "./backend.js";
import { Vec2, Path } from "./deps.js";
import { Properties } from "./properties.js";
export declare class PolygonBuffer extends Backend {
    path: Path;
    startNewSubPolygon: boolean;
    drawPolyline(_properties: Properties, points: readonly Vec2[]): void;
    drawPaths(_properties: Properties, paths: readonly Path[], filled: boolean): void;
    getPaths(): Path[];
    closePath(): void;
    reset(location: Vec2): void;
}
