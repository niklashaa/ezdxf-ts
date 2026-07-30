// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/math/_bspline.py — pure-Python B-spline basis
// function core (Cox-de-Boor). Ported behavior-exactly per CONVENTIONS.md.
//
// The high-level BSpline class and module-level knot generators live in
// bspline.py and are ported separately (wave 4). This module contains only the
// immutable Basis function class and the point/derivative Evaluator.
import { Vec3, NULLVEC } from "./vector.js";
import { binomialCoefficient } from "./linalg.js";
import { isClose } from "../python.js";
/**
 * Python `bisect.bisect_right(a, x, lo, hi)`: locate the insertion point for
 * `x` in `a[lo:hi]` to keep it sorted; all `a[lo:i] <= x < a[i:hi]`.
 */
function bisectRight(a, x, lo, hi) {
    while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (x < a[mid]) {
            hi = mid;
        }
        else {
            lo = mid + 1;
        }
    }
    return lo;
}
/**
 * Python list-slice `arr[start:stop]` (step 1) semantics, including negative
 * index wrapping and out-of-range clamping. Needed to mirror
 * `self._weights[span - order + 1 : span + 1]` faithfully.
 */
function pySlice(arr, start, stop) {
    const len = arr.length;
    let s = start;
    let e = stop;
    if (s < 0) {
        s += len;
        if (s < 0)
            s = 0;
    }
    else if (s > len) {
        s = len;
    }
    if (e < 0) {
        e += len;
        if (e < 0)
            e = 0;
    }
    else if (e > len) {
        e = len;
    }
    const result = [];
    for (let i = s; i < e; i++)
        result.push(arr[i]);
    return result;
}
/** Immutable Basis function class. */
export class Basis {
    _knots;
    _weights;
    _order;
    _count;
    constructor(knots, order, count, weights) {
        this._knots = [...knots];
        this._weights = weights ? [...weights] : [];
        this._order = Math.trunc(order);
        this._count = Math.trunc(count);
        // validation checks:
        const lenWeights = this._weights.length;
        if (lenWeights !== 0 && lenWeights !== this._count) {
            throw new Error("invalid weight count");
        }
        if (this._knots.length !== this._order + this._count) {
            throw new Error("invalid knot count");
        }
    }
    get maxT() {
        return this._knots[this._knots.length - 1];
    }
    get order() {
        return this._order;
    }
    get degree() {
        return this._order - 1;
    }
    get knots() {
        return this._knots;
    }
    get weights() {
        return this._weights;
    }
    /** Returns `true` if curve is a rational B-spline (has weights). */
    get isRational() {
        return this._weights.length > 0;
    }
    /** Returns the expanded basis vector. */
    basisVector(t) {
        const span = this.findSpan(t);
        const p = this._order - 1;
        const front = span - p;
        const back = this._count - span - 1;
        const basis = this.basisFuncs(span, t);
        return [
            ...new Array(front).fill(0.0),
            ...basis,
            ...new Array(back).fill(0.0),
        ];
    }
    /** Determine the knot span index. */
    findSpan(u) {
        // Linear search is more reliable than binary search of the Algorithm A2.1
        // from The NURBS Book by Piegl & Tiller.
        const knots = this._knots;
        const count = this._count; // text book: n+1
        if (u >= knots[count]) {
            // special case
            return count - 1; // n
        }
        const p = this._order - 1;
        // common clamped spline:
        if (knots[p] === 0.0) {
            // use binary search
            // This is fast and works most of the time, but
            // Test 621 : test_weired_closed_spline() goes into an infinite loop,
            // because of a weird knot configuration.
            return bisectRight(knots, u, p, count) - 1;
        }
        else {
            // use linear search
            let span = 0;
            while (knots[span] <= u && span < count) {
                span += 1;
            }
            return span - 1;
        }
    }
    basisFuncs(span, u) {
        // Source: The NURBS Book: Algorithm A2.2
        const order = this._order;
        const knots = this._knots;
        const N = new Array(order).fill(0.0);
        const left = new Array(order).fill(0.0);
        const right = new Array(order).fill(0.0);
        N[0] = 1.0;
        for (let j = 1; j < order; j++) {
            left[j] = u - knots[Math.max(0, span + 1 - j)];
            right[j] = knots[span + j] - u;
            let saved = 0.0;
            for (let r = 0; r < j; r++) {
                const temp = N[r] / (right[r + 1] + left[j - r]);
                N[r] = saved + right[r + 1] * temp;
                saved = left[j - r] * temp;
            }
            N[j] = saved;
        }
        if (this.isRational) {
            return this.spanWeighting(N, span);
        }
        else {
            return N;
        }
    }
    spanWeighting(nbasis, span) {
        const size = nbasis.length;
        const weights = pySlice(this._weights, span - this._order + 1, span + 1);
        if (weights.length !== size) {
            return nbasis;
        }
        const products = nbasis.map((nb, i) => nb * weights[i]);
        const s = products.reduce((acc, p) => acc + p, 0.0);
        return s === 0.0 ? nbasis : products.map((p) => p / s);
    }
    basisFuncsDerivatives(span, u, n = 1) {
        // Source: The NURBS Book: Algorithm A2.3
        const order = this._order;
        const p = order - 1;
        n = Math.min(n, p);
        const knots = this._knots;
        const left = new Array(order).fill(1.0);
        const right = new Array(order).fill(1.0);
        const ndu = Array.from({ length: order }, () => new Array(order).fill(1.0));
        for (let j = 1; j < order; j++) {
            left[j] = u - knots[Math.max(0, span + 1 - j)];
            right[j] = knots[span + j] - u;
            let saved = 0.0;
            for (let r = 0; r < j; r++) {
                // lower triangle
                ndu[j][r] = right[r + 1] + left[j - r];
                const temp = ndu[r][j - 1] / ndu[j][r];
                // upper triangle
                ndu[r][j] = saved + right[r + 1] * temp;
                saved = left[j - r] * temp;
            }
            ndu[j][j] = saved;
        }
        // load the basis_vector functions
        const derivatives = Array.from({ length: order }, () => new Array(order).fill(0.0));
        for (let j = 0; j < order; j++) {
            derivatives[0][j] = ndu[j][p];
        }
        // loop over function index
        const a = [
            new Array(order).fill(1.0),
            new Array(order).fill(1.0),
        ];
        for (let r = 0; r < order; r++) {
            let s1 = 0;
            let s2 = 1;
            // alternate rows in array a
            a[0][0] = 1.0;
            // loop to compute kth derivative
            for (let k = 1; k <= n; k++) {
                let d = 0.0;
                const rk = r - k;
                const pk = p - k;
                if (r >= k) {
                    a[s2][0] = a[s1][0] / ndu[pk + 1][rk];
                    d = a[s2][0] * ndu[rk][pk];
                }
                let j1;
                if (rk >= -1) {
                    j1 = 1;
                }
                else {
                    j1 = -rk;
                }
                let j2;
                if (r - 1 <= pk) {
                    j2 = k - 1;
                }
                else {
                    j2 = p - r;
                }
                for (let j = j1; j <= j2; j++) {
                    a[s2][j] = (a[s1][j] - a[s1][j - 1]) / ndu[pk + 1][rk + j];
                    d += a[s2][j] * ndu[rk + j][pk];
                }
                if (r <= pk) {
                    a[s2][k] = -a[s1][k - 1] / ndu[pk + 1][r];
                    d += a[s2][k] * ndu[r][pk];
                }
                derivatives[k][r] = d;
                // Switch rows
                const tmp = s1;
                s1 = s2;
                s2 = tmp;
            }
        }
        // Multiply through by the correct factors
        let r = p;
        for (let k = 1; k <= n; k++) {
            for (let j = 0; j < order; j++) {
                derivatives[k][j] *= r;
            }
            r *= p - k;
        }
        return derivatives.slice(0, n + 1);
    }
}
/** B-spline curve point and curve derivative evaluator. */
export class Evaluator {
    _basis;
    _controlPoints;
    constructor(basis, controlPoints) {
        this._basis = basis;
        this._controlPoints = controlPoints;
    }
    /**
     * Control point access with Python negative-index wrapping. Unclamped
     * (periodic) splines can produce `span - p + i < 0`; upstream relies on
     * Python list indexing wrapping to the end (see test_weired_closed_spline).
     */
    cp(index) {
        const cps = this._controlPoints;
        return index < 0 ? cps[cps.length + index] : cps[index];
    }
    point(u) {
        // Source: The NURBS Book: Algorithm A3.1
        const basis = this._basis;
        if (isClose(u, basis.maxT)) {
            u = basis.maxT;
        }
        const p = basis.degree;
        const span = basis.findSpan(u);
        const N = basis.basisFuncs(span, u);
        const terms = [];
        for (let i = 0; i <= p; i++) {
            terms.push(this.cp(span - p + i).mul(N[i]));
        }
        return Vec3.sum(terms);
    }
    *points(t) {
        for (const u of t) {
            yield this.point(u);
        }
    }
    /** Return point and derivatives up to n <= degree for parameter u. */
    derivative(u, n = 1) {
        // Source: The NURBS Book: Algorithm A3.2
        const basis = this._basis;
        if (isClose(u, basis.maxT)) {
            u = basis.maxT;
        }
        const p = basis.degree;
        const span = basis.findSpan(u);
        const basisFuncsDers = basis.basisFuncsDerivatives(span, u, n);
        let CK;
        if (basis.isRational) {
            // Homogeneous point representation required: (x*w, y*w, z*w, w)
            const CKw = [];
            const wders = [];
            const weights = basis.weights;
            const weightAt = (i) => i < 0 ? weights[weights.length + i] : weights[i];
            for (let k = 0; k <= n; k++) {
                let v = NULLVEC;
                let wder = 0.0;
                for (let j = 0; j <= p; j++) {
                    const index = span - p + j;
                    const basFuncWeight = basisFuncsDers[k][j] * weightAt(index);
                    // control_point * weight * bas_func_der = (x*w, y*w, z*w) * bas_func_der
                    v = v.add(this.cp(index).mul(basFuncWeight));
                    wder += basFuncWeight;
                }
                CKw.push(v);
                wders.push(wder);
            }
            // Source: The NURBS Book: Algorithm A4.2
            CK = [];
            for (let k = 0; k <= n; k++) {
                let v = CKw[k];
                for (let i = 1; i <= k; i++) {
                    v = v.sub(CK[k - i].mul(binomialCoefficient(k, i) * wders[i]));
                }
                CK.push(v.div(wders[0]));
            }
        }
        else {
            CK = [];
            for (let k = 0; k <= n; k++) {
                const terms = [];
                for (let j = 0; j <= p; j++) {
                    terms.push(this.cp(span - p + j).mul(basisFuncsDers[k][j]));
                }
                CK.push(Vec3.sum(terms));
            }
        }
        return CK;
    }
    *derivatives(t, n = 1) {
        for (const u of t) {
            yield this.derivative(u, n);
        }
    }
}
