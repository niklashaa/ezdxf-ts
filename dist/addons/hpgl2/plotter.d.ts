import { Vec2, Path } from "./deps.js";
import { RGB, Properties } from "./properties.js";
import { Backend } from "./backend.js";
import { Page } from "./page.js";
/**
 * The `Plotter` class represents a virtual plotter device.
 *
 * The HPGL/2 commands sent by the `Interpreter` are processed into simple
 * polylines and filled polygons and sent to a low level `Backend`.
 *
 * HPGL/2 uses a units system called "Plot Units":
 * 1 plot unit (plu) = 0.025mm; 40 plu = 1 mm; 1016 plu = 1 inch
 *
 * The Plotter device does not support font rendering and page rotation (RO).
 * The scaling commands IP, RP, SC are supported.
 */
export declare class Plotter {
    backend: Backend;
    private _outputBackend;
    private _polygonBuffer;
    page: Page;
    properties: Properties;
    isPenDown: boolean;
    isAbsoluteMode: boolean;
    isPolygonMode: boolean;
    hasMergeControl: boolean;
    private _userLocation;
    private _penStateStack;
    constructor(backend: Backend);
    /** Returns the current pen location as point in the user coordinate system. */
    get userLocation(): Vec2;
    /** Returns the current pen location as page point in plotter units. */
    get pageLocation(): Vec2;
    setupPage(sizeX: number, sizeY: number): void;
    setScalingPoints(p1: Vec2, p2: Vec2): void;
    setScalingPointsRelative1(xp1: number, yp1: number): void;
    setScalingPointsRelative2(xp1: number, yp1: number, xp2: number, yp2: number): void;
    resetScaling(): void;
    setPointFactor(origin: Vec2, scaleX: number, scaleY: number): void;
    setIsotropicScaling(xMin: number, xMax: number, yMin: number, yMax: number, left?: number, bottom?: number): void;
    setAnisotropicScaling(xMin: number, xMax: number, yMin: number, yMax: number): void;
    setMergeControl(status: boolean): void;
    penUp(): void;
    penDown(): void;
    pushPenState(): void;
    popPenState(): void;
    moveTo(location: Vec2): void;
    moveToAbs(userLocation: Vec2): void;
    moveToRel(userLocation: Vec2): void;
    setAbsoluteMode(): void;
    setRelativeMode(): void;
    setCurrentPen(index: number): void;
    setMaxPenCount(index: number): void;
    setPenWidth(index: number, width: number): void;
    setPenColor(index: number, color: RGB): void;
    setFillType(fillType: number, spacing: number, angle: number): void;
    enterPolygonMode(status: number): void;
    exitPolygonMode(): void;
    fillPolygon(fillMethod: number): void;
    edgePolygon(): void;
    plotPolyline(points: readonly Vec2[]): void;
    plotAbsPolyline(points: readonly Vec2[]): void;
    plotRelPolyline(points: readonly Vec2[]): void;
    plotAbsCircle(radius: number, chordAngle: number): void;
    plotAbsArc(center: Vec2, sweepAngle: number, chordAngle: number): void;
    plotRelArc(centerRel: Vec2, sweepAngle: number, chordAngle: number): void;
    plotAbsArcThreePoints(inter: Vec2, end: Vec2, chordAngle: number): void;
    plotRelArcThreePoints(inter: Vec2, end: Vec2, chordAngle: number): void;
    plotAbsCubicBezier(ctrl1: Vec2, ctrl2: Vec2, end: Vec2): void;
    plotRelCubicBezier(ctrl1: Vec2, ctrl2: Vec2, end: Vec2): void;
    plotFilledPolygonBuffer(paths: readonly Path[]): void;
    plotOutlinePolygonBuffer(paths: readonly Path[]): void;
}
/**
 * Returns the absolute location of increment points, each point is an increment
 * of the previous point starting at the current pen location.
 */
export declare function relToAbsPointsDynamic(current: Vec2, points: readonly Vec2[]): IterableIterator<Vec2>;
/**
 * Returns the absolute location of increment points, all points are relative to
 * the current pen location.
 */
export declare function relToAbsPointsStatic(current: Vec2, points: readonly Vec2[]): Vec2[];
export declare function arcAngles(start: number, sweepAngle: number, chordAngle: number): IterableIterator<number>;
/**
 * Returns the sweeping angle from start angle to end angle passing the
 * intermediate angle.
 */
export declare function sweepingAngle(start: number, intermediate: number, end: number): number;
