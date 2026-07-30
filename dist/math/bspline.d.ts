import { Vec3, type UVec } from "./vector.js";
import { Evaluator } from "./bsplineCore.js";
export { createTVector } from "./parametrize.js";
import type { Matrix44 } from "./matrix44.js";
import type { Bezier4P } from "./bezier4p.js";
/**
 * Returns a cubic BSpline from fit points as close as possible to common CAD
 * applications like BricsCAD.
 */
export declare function fitPointsToCadCv(fitPoints: Iterable<UVec>, tangents?: Iterable<UVec>): BSpline;
/**
 * Returns a cubic BSpline from fit points **without** end tangents, using cubic
 * Bézier interpolation to create multiple Bézier curves combined into a single
 * B-spline.
 */
export declare function fitPointsToCubicBezier(fitPoints: Iterable<UVec>): BSpline;
/**
 * B-spline interpolation by the Global Curve Interpolation, given the fit
 * points and the degree of the B-spline.
 */
export declare function globalBsplineInterpolation(fitPoints: Iterable<UVec>, degree?: number, tangents?: Iterable<UVec>, method?: string): BSpline;
/**
 * B-spline interpolation by 'Local Cubic Curve Interpolation', which creates a
 * B-spline from fit points and estimated tangent directions.
 */
export declare function localCubicBsplineInterpolation(fitPoints: Iterable<UVec>, method?: string, tangents?: Iterable<UVec>): BSpline;
/** Returns the count of required knot-values for a B-spline. */
export declare function requiredKnotValues(count: number, order: number): number;
/** Returns the count of required fit points to calculate the spline control points. */
export declare function requiredFitPoints(order: number, tangents?: boolean): number;
/** Returns the required count of control points for a valid B-spline. */
export declare function requiredControlPoints(order: number): number;
/** Normalize knot vector into range [0, 1]. */
export declare function normalizeKnots(knots: readonly number[]): number[];
/** Returns a uniform knot vector for a B-spline of `order` and `count` control points. */
export declare function uniformKnotVector(count: number, order: number, normalize?: boolean): number[];
/** Returns an open (clamped) uniform knot vector. */
export declare function openUniformKnotVector(count: number, order: number, normalize?: boolean): number[];
/** Returns a 'clamped' knot vector for B-splines, normalized in the range [0, 1]. */
export declare function knotsFromParametrization(n: number, p: number, t: Iterable<number>, method?: string, constrained?: boolean): number[];
/** Returns an averaged knot vector from parametrization vector `t` (unconstrained). */
export declare function averagedKnotsUnconstrained(n: number, p: number, t: readonly number[]): number[];
/** Returns an averaged knot vector from parametrization vector `t` (constrained). */
export declare function averagedKnotsConstrained(n: number, p: number, t: readonly number[]): number[];
/** Returns a 'natural' knot vector from parametrization vector `t` (unconstrained). */
export declare function naturalKnotsUnconstrained(n: number, p: number, t: readonly number[]): number[];
/** Returns a 'natural' knot vector from parametrization vector `t` (constrained). */
export declare function naturalKnotsConstrained(n: number, p: number, t: readonly number[]): number[];
/**
 * Returns a knot vector from parametrization vector `t` for a B-spline
 * constrained by first derivatives at all fit points.
 */
export declare function doubleKnots(n: number, p: number, t: readonly number[]): number[];
/**
 * Interpolates the control points for a B-spline by global interpolation from
 * fit points without any constraints.
 */
export declare function unconstrainedGlobalBsplineInterpolation(fitPoints: readonly Vec3[], degree: number, tVector: readonly number[], knotGenerationMethod?: string): [Vec3[], number[]];
/**
 * Calculates the control points for a B-spline by global interpolation from fit
 * points and the 1st derivative of the start- and end point as constraints.
 */
export declare function globalBsplineInterpolationEndTangents(fitPoints: readonly Vec3[], startTangent: Vec3, endTangent: Vec3, degree: number, tVector: readonly number[], knotGenerationMethod?: string): [Vec3[], number[]];
/**
 * Calculates the control points for a B-spline by global interpolation from fit
 * points without any constraints in the same way as AutoCAD and BricsCAD.
 */
export declare function cadFitPointInterpolation(fitPoints: readonly Vec3[]): [Vec3[], number[]];
/**
 * Interpolates the control points for a B-spline by a global interpolation from
 * fit points and 1st derivatives as constraints.
 */
export declare function globalBsplineInterpolationFirstDerivatives(fitPoints: readonly Vec3[], derivatives: readonly Vec3[], degree: number, tVector: readonly number[]): [Vec3[], number[]];
/**
 * Interpolates the control points for a cubic B-spline by local interpolation
 * from fit points and tangents as unit vectors for each fit point.
 */
export declare function localCubicBsplineInterpolationFromTangents(fitPoints: readonly Vec3[], tangents: readonly Vec3[]): [Vec3[], number[]];
/** Minimal ConstructionArc interface used by the BSpline factories. */
export interface ArcLike {
    center: Vec3;
    radius: number;
    startAngle: number;
    endAngle: number;
    vertices(angles: Iterable<number>): Iterable<UVec>;
    angles(num: number): Iterable<number>;
}
/** Minimal ConstructionEllipse interface used by the BSpline factories. */
export interface EllipseLike {
    center: UVec;
    majorAxis: Vec3;
    minorAxis: Vec3;
    startParam: number;
    paramSpan: number;
    vertices(params: Iterable<number>): Iterable<UVec>;
    params(num: number): Iterable<number>;
}
/** Minimal geomdl BSpline.Curve interface for from_nurbs_python_curve. */
export interface NurbsPythonCurve {
    ctrlpts: Iterable<UVec>;
    order: number;
    knotvector: Iterable<number>;
    weights?: Iterable<number>;
}
/** B-spline construction tool. */
export declare class BSpline {
    private readonly _controlPoints;
    private readonly _basis;
    private readonly _clamped;
    constructor(controlPoints: Iterable<UVec>, order?: number, knots?: Iterable<number>, weights?: Iterable<number>);
    toString(): string;
    /** Control points as tuple of Vec3. */
    get controlPoints(): readonly Vec3[];
    /** Count of control points, (n + 1 in text book notation). */
    get count(): number;
    /** Biggest knot value. */
    get maxT(): number;
    /** Order (k) of B-spline = p + 1 */
    get order(): number;
    /** Degree (p) of B-spline = order - 1 */
    get degree(): number;
    get evaluator(): Evaluator;
    /** Returns true if curve is a rational B-spline (has weights). */
    get isRational(): boolean;
    /** Returns true if curve is a clamped (open) B-spline. */
    get isClamped(): boolean;
    /** Returns BSpline defined by fit points. */
    static fromFitPoints(points: Iterable<UVec>, degree?: number, method?: string): BSpline;
    /** Returns an ellipse approximation as BSpline with `num` control points. */
    static ellipseApproximation(ellipse: EllipseLike, num?: number): BSpline;
    /** Returns an arc approximation as BSpline with `num` control points. */
    static arcApproximation(arc: ArcLike, num?: number): BSpline;
    /** Returns the ellipse as BSpline of 2nd degree with as few control points as possible. */
    static fromEllipse(ellipse: EllipseLike): BSpline;
    /** Returns the arc as BSpline of 2nd degree with as few control points as possible. */
    static fromArc(arc: ArcLike): BSpline;
    /** Interface to the NURBS-Python (geomdl) package. */
    static fromNurbsPythonCurve(curve: NurbsPythonCurve): BSpline;
    /** Returns a new BSpline object with reversed control point order. */
    reverse(): BSpline;
    /** Returns the knot values as an array of floats (order + count values). */
    knots(): readonly number[];
    /** Returns the weights, one for each control point, or an empty array. */
    weights(): readonly number[];
    /** Approximates curve by vertices, vertices count = segments + 1. */
    approximate(segments?: number): Iterable<Vec3>;
    /** Yields evenly spaced parameters for given segment count. */
    params(segments: number): number[];
    /**
     * Adaptive recursive flattening. `segments` is the minimum count of
     * approximation segments between two knots.
     */
    flattening(distance: number, segments?: number): Generator<Vec3>;
    /** Returns point for parameter `t`. */
    point(t: number): Vec3;
    /** Yields points for parameter vector `t`. */
    points(t: Iterable<number>): Iterable<Vec3>;
    /** Return point and derivatives up to `n` <= degree for parameter `t`. */
    derivative(t: number, n?: number): Vec3[];
    /** Yields points and derivatives up to `n` <= degree for parameter vector `t`. */
    derivatives(t: Iterable<number>, n?: number): Iterable<Vec3[]>;
    /** Insert an additional knot, without altering the shape of the curve. */
    insertKnot(t: number): BSpline;
    private _insertKnotRational;
    /** Insert multiple knots, without altering the shape of the curve. */
    knotRefinement(u: Iterable<number>): BSpline;
    /** Returns a new BSpline object transformed by a Matrix44 transformation matrix. */
    transform(m: Matrix44): BSpline;
    /** Decompose a non-rational B-spline into multiple Bézier curves. */
    bezierDecomposition(): Generator<Vec3[]>;
    /** Approximate arbitrary B-splines by multiple segments of cubic Bézier curves. */
    cubicBezierApproximation(level?: number, segments?: number): Iterable<Bezier4P<Vec3>>;
    /**
     * Returns an educated guess of approximation segment parameters, subdivided
     * `level` times.
     */
    approximationParams(level?: number): number[];
    /** Returns a new BSpline with a t-times elevated degree. */
    degreeElevation(t: number): BSpline;
    /** Returns the parameter t for a point on the curve closest to the input point. */
    pointInversion(point: UVec, epsilon?: number, maxIterations?: number, init?: number): number;
    /** Returns a B-spline measurement tool. */
    measure(segments?: number): Measurement;
    /** Splits the B-spline at parameter `t` and returns two new B-splines. */
    split(t: number): [BSpline, BSpline];
}
export declare function subdivideParams(p: readonly number[]): Generator<number>;
/** Creates an open uniform (periodic) B-spline curve (unclamped). */
export declare function openUniformBspline(controlPoints: Iterable<UVec>, order?: number, weights?: Iterable<number>): BSpline;
/** Creates a closed uniform (periodic) B-spline curve. */
export declare function closedUniformBspline(controlPoints: Iterable<UVec>, order?: number, weights?: Iterable<number>): BSpline;
/** Returns a rational B-spline for a circular 2D arc. */
export declare function rationalBsplineFromArc(center?: UVec, radius?: number, startAngle?: number, endAngle?: number, segments?: number): BSpline;
/** Returns a rational B-spline for an elliptic arc. */
export declare function rationalBsplineFromEllipse(ellipse: EllipseLike, segments?: number): BSpline;
/** Returns rational B-spline parameters for a circular 2D arc with center at (0,0), radius 1. */
export declare function nurbsArcParameters(startAngle: number, endAngle: number, segments?: number): [Vec3[], number[], number[]];
/** B-spline basis function. Simple recursive implementation for testing and comparison. */
export declare function bsplineBasis(u: number, index: number, degree: number, knots: readonly number[]): number;
/** Create basis vector at parameter u. Used with bsplineBasis for testing. */
export declare function bsplineBasisVector(u: number, count: number, degree: number, knots: readonly number[]): number[];
/** Returns a new BSpline with a t-times elevated degree (algorithm A5.9). */
export declare function degreeElevation(spline: BSpline, t: number): BSpline;
/** Returns the homogeneous point representation (x*w, y*w, z*w, w). */
export declare function toHomogeneousPoints(spline: BSpline): number[][];
/** Reverts homogeneous points into control points and weights. */
export declare function fromHomogeneousPoints(hgPoints: Iterable<readonly number[]>): [Vec3[], number[]];
/** Returns the parameter t for a point on the curve closest to the input point. */
export declare function pointInversion(spline: BSpline, point: Vec3, epsilon?: number, maxIterations?: number, init?: number): number;
/** B-spline measurement tool. All measurements are based on the approximated curve. */
export declare class Measurement {
    private readonly _spline;
    private readonly _parameters;
    private readonly _distances;
    private readonly _offsets;
    readonly extmin: Vec3;
    readonly extmax: Vec3;
    constructor(spline: BSpline, segments: number);
    private static _measure;
    /** Returns the approximated length of the B-spline. */
    get length(): number;
    /** Returns the distance along the curve from the start point for parameter t. */
    distance(t: number): number;
    /** Returns the parameter t for a given distance along the curve from the start point. */
    paramAt(distance: number): number;
    /** Returns the interpolated B-spline parameters for dividing the curve into `count` segments. */
    divide(count: number): number[];
}
/** Splits a B-spline at a parameter t. */
export declare function splitBspline(spline: BSpline, t: number): [BSpline, BSpline];
/** Returns rounded knot-values. `tolerance` defines the minimal difference (e.g. 1e-9). */
export declare function roundKnots(knots: number[], tolerance: number): number[];
