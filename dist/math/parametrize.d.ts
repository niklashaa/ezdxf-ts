import { Vec3 } from "./vector.js";
export declare function createTVector(fitPoints: readonly Vec3[], method: string): number[];
export declare function uniformTVector(length: number): number[];
export declare function distanceTVector(fitPoints: readonly Vec3[]): number[];
export declare function centripetalTVector(fitPoints: readonly Vec3[]): number[];
export declare function linearDistances(points: Iterable<Vec3>): Generator<number>;
export declare function chordLength(points: Iterable<Vec3>): number;
export declare function arcTVector(fitPoints: readonly Vec3[]): number[];
export declare function arcDistances(fitPoints: readonly Vec3[]): Generator<number>;
/**
 * Estimate tangents for curve defined by given fit points. Calculated tangents
 * are normalized (unit-vectors).
 *
 * Available tangent estimation methods:
 *   - "3-points": 3 point interpolation
 *   - "5-points": 5 point interpolation
 *   - "bezier": tangents from an interpolated cubic bezier curve
 *   - "diff": finite difference
 */
export declare function estimateTangents(points: readonly Vec3[], method?: string, normalize?: boolean): Vec3[];
/**
 * Estimate tangent magnitude of start- and end tangents.
 *
 * Available estimation methods:
 *   - "chord": total chord length, curve approximation by straight segments
 *   - "arc": total arc length, curve approximation by arcs
 *   - "bezier-n": total length from cubic bezier curve approximation, n
 *     segments per section
 */
export declare function estimateEndTangentMagnitude(points: readonly Vec3[], method?: string): [number, number];
/** Returns from 3 points interpolated and optional normalized tangent vectors. */
export declare function tangents3PointInterpolation(fitPoints: readonly Vec3[], method?: string, normalize?: boolean): Vec3[];
/** Returns from 5 points interpolated and optional normalized tangent vectors. */
export declare function tangents5PointInterpolation(fitPoints: readonly Vec3[], normalize?: boolean): Vec3[];
export declare function finiteDifferenceInterpolation(fitPoints: readonly Vec3[], normalize?: boolean): Vec3[];
export declare function cardinalInterpolation(fitPoints: readonly Vec3[], tension: number): Vec3[];
