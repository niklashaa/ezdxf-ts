import { RGB } from "../../colors.js";
import { Vec2, type BoundingBox2d } from "../../math/index.js";
import type { BaseLayout } from "../../layouts/base.js";
import type { Drawing } from "../../document.js";
import type { Color } from "./typeHints.js";
import { BackendInterface, type BkPath2d, type BkPoints2d, type ImageData } from "./backend.js";
import { Configuration } from "./config.js";
import type { BackendProperties } from "./properties.js";
/** Color output mode of the {@link DXFBackend}. */
export declare enum ColorMode {
    ACI = 0,// Use color index as primary color, assigned by layer
    RGB = 1
}
/**
 * Creates simple DXF files of POINT, LINE, LWPOLYLINE and HATCH entities.
 */
export declare class DXFBackend extends BackendInterface {
    layout: BaseLayout;
    doc: Drawing;
    colorMode: ColorMode;
    bgColor: RGB;
    isDarkBg: boolean;
    private _layers;
    private _dxfattribs;
    constructor(layout: BaseLayout, colorMode?: ColorMode);
    setBackground(color: Color): void;
    getLayerName(pen: number): string;
    resolveProperties(properties: BackendProperties): Record<string, unknown>;
    setSolidFill(hatch: {
        setSolidFill(color?: number, style?: number, rgb?: RGB | null): void;
    }, properties: BackendProperties): void;
    drawPoint(pos: Vec2, properties: BackendProperties): void;
    drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    drawSolidLines(lines: Iterable<readonly [Vec2, Vec2]>, properties: BackendProperties): void;
    drawPath(path: BkPath2d, properties: BackendProperties): void;
    drawFilledPaths(paths: Iterable<BkPath2d>, properties: BackendProperties): void;
    drawFilledPolygon(points: BkPoints2d, properties: BackendProperties): void;
    drawImage(_imageData: ImageData, _properties: BackendProperties): void;
    configure(_config: Configuration): void;
    clear(): void;
    finalize(): void;
    enterEntity(): void;
    exitEntity(): void;
}
export declare function alphaToTransparency(alpha: number): number;
export declare function makeLineweight(width: number): number;
export declare function updateExtents(doc: Drawing, box: BoundingBox2d): void;
export declare function addBackground(msp: BaseLayout, box: BoundingBox2d, color: RGB): unknown;
export { Vec2 };
