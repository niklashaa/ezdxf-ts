import * as bbox from "../../bboxRoot.js";
import * as fonts from "../../fonts/index.js";
import { Vec2, Matrix44, type UVec } from "../../math/index.js";
import { type Path } from "../../path/index.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
import { Viewport } from "../../entities/index.js";
import { ClippingPortal, type ClippingShape } from "../../tools/clippingPortal.js";
import { BackendInterface, BkPath2d, BkPoints2d, type ImageData } from "./backend.js";
import { ColorPolicy, Configuration } from "./config.js";
import { BackendProperties, type Properties, type RenderContext } from "./properties.js";
import type { Color } from "./typeHints.js";
import { UnifiedTextRenderer } from "./unifiedTextRenderer.js";
export type DrawEntitiesCallback = (ctx: RenderContext, entities: Iterable<DXFGraphic>) => void;
/**
 * The drawing pipeline separates the frontend from the backend and implements
 * automatic linetype rendering, font rendering, VIEWPORT rendering and
 * foreground color mapping. Organized as concatenated render stages.
 */
export declare abstract class AbstractPipeline {
    textEngine: UnifiedTextRenderer;
    defaultFontFace: fonts.FontFace;
    draw_entities: DrawEntitiesCallback;
    abstract setDrawEntitiesCallback(callback: DrawEntitiesCallback): void;
    abstract setConfig(config: Configuration): void;
    abstract setCurrentEntityHandle(handle: string): void;
    abstract pushClippingShape(shape: ClippingShape, transform: Matrix44 | null): void;
    abstract popClippingShape(): void;
    abstract drawViewport(vp: Viewport, layoutCtx: RenderContext, bboxCache?: bbox.Cache | null): void;
    abstract drawPoint(pos: UVec, properties: Properties): void;
    abstract drawLine(start: UVec, end: UVec, properties: Properties): void;
    abstract drawSolidLines(lines: Iterable<readonly [UVec, UVec]>, properties: Properties): void;
    abstract drawPath(path: Path, properties: Properties): void;
    abstract drawFilledPaths(paths: Iterable<Path>, properties: Properties): void;
    abstract drawFilledPolygon(points: Iterable<UVec>, properties: Properties): void;
    abstract drawText(text: string, transform: Matrix44, properties: Properties, capHeight: number, dxftype?: string): void;
    abstract drawImage(imageData: ImageData, properties: Properties): void;
    abstract finalize(): void;
    abstract setBackground(color: Color): void;
    abstract enterEntity(entity: DXFGraphic, properties: Properties): void;
    abstract exitEntity(entity: DXFGraphic): void;
}
declare abstract class RenderStage2d {
    next_stage: RenderStage2d;
    setConfig(_config: Configuration): void;
    abstract drawPoint(pos: Vec2, properties: Properties): void;
    abstract drawLine(start: Vec2, end: Vec2, properties: Properties): void;
    abstract drawSolidLines(lines: [Vec2, Vec2][], properties: Properties): void;
    abstract drawPath(path: BkPath2d, properties: Properties): void;
    abstract drawFilledPaths(paths: BkPath2d[], properties: Properties): void;
    abstract drawFilledPolygon(points: BkPoints2d, properties: Properties): void;
    abstract drawImage(imageData: ImageData, properties: Properties): void;
}
/** Render pipeline for 2D backends. */
export declare class RenderPipeline2d extends AbstractPipeline {
    backend: BackendInterface;
    config: Configuration;
    clippingPortal: ClippingPortal;
    currentVpScale: number;
    private _currentEntityHandle;
    private _colorMapping;
    private _pipeline;
    constructor(backend: BackendInterface);
    buildRenderPipeline(): RenderStage2d;
    getVpLtypeScale(): number;
    getBackendProperties(properties: Properties): BackendProperties;
    setDrawEntitiesCallback(callback: DrawEntitiesCallback): void;
    setConfig(config: Configuration): void;
    setCurrentEntityHandle(handle: string): void;
    pushClippingShape(shape: ClippingShape, transform: Matrix44 | null): void;
    popClippingShape(): void;
    drawViewport(vp: Viewport, layoutCtx: RenderContext, bboxCache?: bbox.Cache | null): void;
    /** Set current viewport, returns `true` for valid viewports. */
    enterViewport(vp: Viewport): boolean;
    exitViewport(): void;
    /** Render text as filled paths. */
    drawText(text: string, transform: Matrix44, properties: Properties, capHeight: number, dxftype?: string): void;
    finalize(): void;
    setBackground(color: Color): void;
    enterEntity(entity: DXFGraphic, properties: Properties): void;
    exitEntity(entity: DXFGraphic): void;
    drawPoint(pos: UVec, properties: Properties): void;
    drawLine(start: UVec, end: UVec, properties: Properties): void;
    drawSolidLines(lines: Iterable<readonly [UVec, UVec]>, properties: Properties): void;
    drawPath(path: Path, properties: Properties): void;
    drawFilledPaths(paths: Iterable<Path>, properties: Properties): void;
    drawFilledPolygon(points: Iterable<UVec>, properties: Properties): void;
    drawImage(imageData: ImageData, properties: Properties): void;
}
export declare function invertColor(color: Color): Color;
export declare function swapBw(color: string): Color;
export declare function colorToMonochrome(color: Color, scale?: number, offset?: number): Color;
export declare function applyColorPolicy(color: Color, policy: ColorPolicy, customColor: Color): Color;
/** Yields all DXF entities that need to be processed by the viewport limits. */
export declare function filterVpEntities(msp: Iterable<DXFGraphic>, limits: readonly number[], bboxCache?: bbox.Cache | null): IterableIterator<DXFGraphic>;
export declare function prepareStringForRendering(text: string, dxftype: string): string;
export {};
