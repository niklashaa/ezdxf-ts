import { Vec3 } from "./vector.js";
/** Immutable Basis function class. */
export declare class Basis {
    private readonly _knots;
    private readonly _weights;
    private readonly _order;
    private readonly _count;
    constructor(knots: Iterable<number>, order: number, count: number, weights?: Iterable<number>);
    get maxT(): number;
    get order(): number;
    get degree(): number;
    get knots(): readonly number[];
    get weights(): readonly number[];
    /** Returns `true` if curve is a rational B-spline (has weights). */
    get isRational(): boolean;
    /** Returns the expanded basis vector. */
    basisVector(t: number): number[];
    /** Determine the knot span index. */
    findSpan(u: number): number;
    basisFuncs(span: number, u: number): number[];
    spanWeighting(nbasis: number[], span: number): number[];
    basisFuncsDerivatives(span: number, u: number, n?: number): number[][];
}
/** B-spline curve point and curve derivative evaluator. */
export declare class Evaluator {
    private readonly _basis;
    private readonly _controlPoints;
    constructor(basis: Basis, controlPoints: readonly Vec3[]);
    /**
     * Control point access with Python negative-index wrapping. Unclamped
     * (periodic) splines can produce `span - p + i < 0`; upstream relies on
     * Python list indexing wrapping to the end (see test_weired_closed_spline).
     */
    private cp;
    point(u: number): Vec3;
    points(t: Iterable<number>): Generator<Vec3>;
    /** Return point and derivatives up to n <= degree for parameter u. */
    derivative(u: number, n?: number): Vec3[];
    derivatives(t: Iterable<number>, n?: number): Generator<Vec3[]>;
}
