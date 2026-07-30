/** Replicates `numpy.linspace(start, stop, num)` (endpoint included). */
function* linspace(start, stop, num) {
    if (num <= 0)
        return;
    if (num === 1) {
        yield start;
        return;
    }
    const step = (stop - start) / (num - 1);
    for (let i = 0; i < num - 1; i++) {
        yield start + step * i;
    }
    yield stop;
}
/**
 * A cubic Hermite spline or cubic Hermite interpolator is a spline where each
 * piece is a third-degree polynomial specified in Hermite form, that is, by its
 * values and first derivatives at the end points of the corresponding domain
 * interval.
 *
 * Source: https://en.wikipedia.org/wiki/Cubic_Hermite_spline
 */
export class CSpline {
    p0;
    p1;
    m0;
    m1;
    // https://de.wikipedia.org/wiki/Kubisch_Hermitescher_Spline
    constructor(p0, p1, m0, m1) {
        this.p0 = p0;
        this.p1 = p1;
        this.m0 = m0;
        this.m1 = m1;
    }
    point(t) {
        const t2 = t * t;
        const t3 = t2 * t;
        const h00 = t3 * 2.0 - t2 * 3.0 + 1.0;
        const h10 = -t3 * 2.0 + t2 * 3.0;
        const h01 = t3 - t2 * 2.0 + t;
        const h11 = t3 - t2;
        return this.p0
            .mul(h00)
            .add(this.p1.mul(h10))
            .add(this.m0.mul(h01))
            .add(this.m1.mul(h11));
    }
}
export function* approximate(csplines, count) {
    for (const cspline of csplines) {
        for (const t of linspace(0.0, 1.0, count)) {
            yield cspline.point(t);
        }
    }
}
