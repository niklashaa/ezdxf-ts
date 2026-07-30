import { Vec2 } from "../math/index.js";
import { EdgePath, PolylinePath, LineEdge, ArcEdge, EllipseEdge, SplineEdge } from "../entities/boundaryPaths.js";
import type { DXFPolygon } from "../entities/polygon.js";
import type { MultiLeader, MLeaderContext, MLeaderStyle, LeaderData, LeaderLine } from "../entities/mleader.js";
import type { Drawing } from "../document.js";
import type { Modelspace } from "../layouts/layout.js";
export declare const EDGE_START_MARKER = "EDGE_START_MARKER";
export declare const EDGE_END_MARKER = "EDGE_END_MARKER";
export declare const HATCH_LAYER = "HATCH";
export declare const POLYLINE_LAYER = "POLYLINE_MARKER";
export declare const LINE_LAYER = "LINE_MARKER";
export declare const ARC_LAYER = "ARC_MARKER";
export declare const ELLIPSE_LAYER = "ELLIPSE_MARKER";
export declare const SPLINE_LAYER = "SPLINE_MARKER";
export declare class HatchAnalyzer {
    markerSize: number;
    angle: number;
    doc: Drawing;
    msp: Modelspace;
    constructor({ markerSize, angle, }?: {
        markerSize?: number;
        angle?: number;
    });
    initLayers(): void;
    initMarkers(): void;
    addHatch(hatch: DXFPolygon): void;
    addBoundaryMarkers(hatch: DXFPolygon): void;
    addStartMarker(location: Vec2, name: string, layer: string): void;
    addEndMarker(location: Vec2, name: string, layer: string): void;
    addMarker(blkName: string, location: Vec2, name: string, layer: string): void;
    addPolylineMarkers(p: PolylinePath, num: number): void;
    addEdgeMarkers(p: EdgePath, num: number): void;
    addLineEdgeMarkers(line: LineEdge, name: string): void;
    addArcEdgeMarkers(arc: ArcEdge, name: string): void;
    addEllipseEdgeMarkers(ellipse: EllipseEdge, name: string): void;
    addSplineEdgeMarkers(spline: SplineEdge, name: string): void;
    static report(hatch: DXFPolygon): string[];
    static printReport(hatch: DXFPolygon): void;
}
export declare function hatchReport(hatch: DXFPolygon): string[];
export declare function polylinePathReport(p: PolylinePath, num: number): string[];
export declare function edgePathReport(p: EdgePath, num: number): string[];
export declare const MULTILEADER = "MULTILEADER_MARKER";
export declare const POINT_MARKER = "POINT_MARKER";
/**
 * Multileader can not be added as foreign entity to a new document. Annotations
 * have to be added to the source document.
 */
export declare class MultileaderAnalyzer {
    markerSize: number;
    reportWidth: number;
    multileader: MultiLeader;
    doc: Drawing;
    msp: Modelspace;
    constructor(multileader: MultiLeader, { markerSize, reportWidth, }?: {
        markerSize?: number;
        reportWidth?: number;
    });
    initLayers(): void;
    initMarkers(): void;
    get context(): MLeaderContext;
    get mleaderstyle(): MLeaderStyle | undefined;
    dividerLine(symbol?: string): string;
    shortenLines(lines: Iterable<string>): string[];
    report(): string[];
    printReport(): void;
    printOverriddenProperties(): void;
    overriddenAttributes(): string[];
    multileaderAttributes(): string[];
    printOverrideState(): void;
    printContextAttributes(): void;
    contextAttributes(): string[];
    printMtextAttributes(): void;
    mtextAttributes(): string[];
    printBlockAttributes(): void;
    blockAttributes(): string[];
    printLeaderAttributes(): void;
    leaderAttributes(): string[];
    _leaderAttributes(index: number, leader: LeaderData): string[];
    _leaderLines(lines: LeaderLine[]): string[];
    printBlockAttribs(): void;
    blockReferenceAttribs(): string[];
    arrowHeads(): string[];
    printMleaderstyle(): void;
    mleaderstyleAttributes(): string[];
}
