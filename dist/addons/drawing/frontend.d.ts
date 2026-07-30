import * as bbox from "../../bboxRoot.js";
import { Configuration } from "./config.js";
import { BackendInterface } from "./backend.js";
import { RenderContext, Properties, LayoutProperties } from "./properties.js";
import type { FilterFunc, Color } from "./typeHints.js";
import { MText, Viewport } from "../../entities/index.js";
import type { DXFEntity } from "../../entities/dxfentity.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";
import { DXFPolygon } from "../../entities/polygon.js";
import type { AbstractBoundaryPath } from "../../entities/boundaryPaths.js";
import { Layout } from "../../layouts/layout.js";
import { Vec3, OCS } from "../../math/index.js";
import { type Path } from "../../path/index.js";
import { MeshBuilder } from "../../render/index.js";
import * as fonts from "../../fonts/index.js";
import type { AbstractPipeline } from "./pipeline.js";
export type TEntityFunc = (entity: DXFGraphic, properties: Properties) => void;
/**
 * Drawing frontend, responsible for decomposing entities into graphic
 * primitives and resolving entity properties. Supports 2D and 3D backends.
 */
export declare class UniversalFrontend {
    ctx: RenderContext;
    pipeline: AbstractPipeline;
    config: Configuration;
    parentStack: DXFGraphic[];
    private _dispatch;
    private _proxyGraphicOnlyEntities;
    private _bboxCache;
    private _propertyOverrideFunctions;
    constructor(ctx: RenderContext, pipeline: AbstractPipeline, config?: Configuration, bboxCache?: bbox.Cache | null);
    get textEngine(): import("./unifiedTextRenderer.js").UnifiedTextRenderer;
    private _buildDispatchTable;
    logMessage(_message: string): void;
    skipEntity(_entity: DXFEntity, _msg: string): void;
    execPropertyOverride(entity: DXFGraphic, properties: Properties): void;
    overrideProperties(_entity: DXFGraphic, _properties: Properties): void;
    pushPropertyOverrideFunction(overrideFn: TEntityFunc): void;
    popPropertyOverrideFunction(): void;
    /** Draw all entities of the given `layout`. */
    drawLayout(layout: Layout, finalize?: boolean, opts?: {
        filterFunc?: FilterFunc;
        layoutProperties?: LayoutProperties | null;
    }): void;
    setBackground(color: Color): void;
    drawEntities(entities: Iterable<DXFGraphic>, opts?: {
        filterFunc?: FilterFunc;
    }): void;
    drawEntitiesCallback(ctx: RenderContext, entities: Iterable<DXFGraphic>): void;
    /** Draw a single DXF entity. */
    drawEntity(entity: DXFGraphic, properties: Properties): void;
    drawLineEntity(entity: DXFGraphic, properties: Properties): void;
    drawTextEntity(entity: DXFGraphic, properties: Properties): void;
    getFontFace(properties: Properties): fonts.FontFace;
    drawTextEntity2d(entity: DXFGraphic, properties: Properties): void;
    drawTextEntity3d(entity: DXFGraphic, _properties: Properties): void;
    drawMtextEntity(entity: DXFGraphic, properties: Properties): void;
    /** Draw the content of a MTEXT entity without inline formatting codes. */
    drawSimpleMtext(mtext: MText, properties: Properties): void;
    /** Draw the content of a MTEXT entity including inline formatting codes. */
    drawComplexMtext(mtext: MText, properties: Properties): void;
    drawCurveEntity(entity: DXFGraphic, properties: Properties): void;
    drawPointEntity(entity: DXFGraphic, properties: Properties): void;
    drawSolidEntity(entity: DXFGraphic, properties: Properties): void;
    drawHatchPattern(polygon: DXFPolygon, paths: Path[], properties: Properties): void;
    drawHatchEntity(entity: DXFGraphic, properties: Properties, opts?: {
        loops?: Path[] | null;
    }): void;
    drawMpolygonEntity(entity: DXFGraphic, properties: Properties): void;
    drawWipeoutEntity(entity: DXFGraphic, properties: Properties): void;
    drawViewport(vp: Viewport): void;
    drawOle2frameEntity(entity: DXFGraphic, _properties: Properties): void;
    drawImageEntity(entity: DXFGraphic, properties: Properties): void;
    private _drawFilledRect;
    drawMeshEntity(entity: DXFGraphic, properties: Properties): void;
    drawMeshBuilderEntity(builder: MeshBuilder, properties: Properties): void;
    drawPolylineEntity(entity: DXFGraphic, properties: Properties): void;
    drawCompositeEntity(entity: DXFGraphic, properties: Properties): void;
    drawProxyGraphic(data: Uint8Array | null | undefined, doc: unknown): void;
}
/**
 * Drawing frontend for 2D backends, responsible for decomposing entities into
 * graphic primitives and resolving entity properties.
 */
export declare class Frontend extends UniversalFrontend {
    constructor(ctx: RenderContext, out: BackendInterface, config?: Configuration, bboxCache?: bbox.Cache | null);
}
export declare function isSpatialText(extrusion: Vec3): boolean;
export declare function closedLoops(paths: AbstractBoundaryPath[], ocs: OCS, elevation: number, offset?: Vec3): Path[];
export declare function ignoreTextBoxes(paths: Iterable<Path>): IterableIterator<Path>;
export declare function drawViewports(frontend: UniversalFrontend, viewports: Viewport[]): void;
export declare function isComplexMtext(mtext: MText): boolean;
