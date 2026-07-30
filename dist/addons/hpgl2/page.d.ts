import { Vec2 } from "./deps.js";
export declare const INCH_TO_PLU = 1016;
export declare const MM_TO_PLU = 40;
export declare class Page {
    sizeX: number;
    sizeY: number;
    p1: Vec2;
    p2: Vec2;
    userScaling: boolean;
    userScaleX: number;
    userScaleY: number;
    userOrigin: Vec2;
    constructor(sizeX: number, sizeY: number);
    setScalingPoints(p1: Vec2, p2: Vec2): void;
    applyScalingFactors(sx: number, sy: number): void;
    setScalingPointsRelative1(xp1: number, yp1: number): void;
    setScalingPointsRelative2(xp1: number, yp1: number, xp2: number, yp2: number): void;
    resetScaling(): void;
    setIsotropicScaling(xMin: number, xMax: number, yMin: number, yMax: number, left?: number, bottom?: number): void;
    setAnisotropicScaling(xMin: number, xMax: number, yMin: number, yMax: number): void;
    setUcs(origin: Vec2, sx?: number, sy?: number): void;
    /** Returns the page location as page point in plotter units. */
    pagePoint(x: number, y: number): Vec2;
    /** Returns the user vector in page vector in plotter units. */
    pageVector(x: number, y: number): Vec2;
    /** Returns all user points as page points in plotter units. */
    pagePoints(points: readonly Vec2[]): Vec2[];
    /** Returns all user vectors as page vectors in plotter units. */
    pageVectors(vectors: readonly Vec2[]): Vec2[];
    /** Scale a length in user units to plotter units, scaling can be non-uniform. */
    scaleLength(length: number): [number, number];
}
