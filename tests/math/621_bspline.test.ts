// Ported from ezdxf/tests/test_06_math/test_621_bspline.py
// Copyright (c) 2012-2024 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import { Matrix44 } from "../../src/math/matrix44.js";
import {
  BSpline,
  normalizeKnots,
  subdivideParams,
  roundKnots,
} from "../../src/math/bspline.js";
import { isClose } from "../../src/python.js";

// ezdxf.math.close_vectors: defined in ezdxf/math/__init__.py, not ported here.
function closeVectors(
  a: Iterable<Vec3>,
  b: Iterable<Vec3 | readonly number[]>,
  relTol = 1e-9,
  absTol = 1e-12,
): boolean {
  const bList = [...b];
  let i = 0;
  for (const v1 of a) {
    if (i >= bList.length) break;
    if (!v1.isclose(bList[i]!, relTol, absTol)) return false;
    i++;
  }
  return true;
}

const DEFPOINTS: readonly [number, number, number][] = [
  [0.0, 0.0, 0.0],
  [10.0, 20.0, 20.0],
  [30.0, 10.0, 25.0],
  [40.0, 10.0, 25.0],
  [50.0, 0.0, 30.0],
];

// PARAMS = list(np.linspace(0, 1, 21))
const PARAMS = Array.from({ length: 21 }, (_, i) => i / 20);

function weiredSpline1(): BSpline {
  // test spline from: 'CADKitSamples\Tamiya TT-01.dxf'
  const controlPoints: [number, number][] = [
    [-52.08772752271847, 158.6939842216689],
    [-52.08681215879965, 158.5299954819766],
    [-52.10118023714384, 158.453369560292],
    [-52.15481567142786, 158.3191250853181],
    [-52.19398877522381, 158.2621809388646],
    [-52.28596439525645, 158.1780834350967],
    [-52.33953844794299, 158.1503467960972],
    [-52.44810872122953, 158.1300340044323],
    [-52.50421992306838, 158.1373171840982],
    [-52.6075289246734, 158.1865954546344],
    [-52.65514787710273, 158.2285032895921],
    [-52.73668761545541, 158.3403743627349],
    [-52.77007322118961, 158.4091709021843],
    [-52.82282063670695, 158.5633574927312],
    [-52.84192253131899, 158.6479284406054],
    [-52.86740213628708, 158.8193660227095],
    [-52.87386770841857, 158.9069288997418],
    [-52.87483030423064, 159.0684635170357],
    [-52.86932199691667, 159.1438624785262],
    [-52.84560704446005, 159.2697570380293],
    [-52.82725914916205, 159.3212520891559],
    [-52.75022655463125, 159.4318434990425],
    [-52.6670694478151, 159.4452110783386],
    [-52.51141458339235, 159.3709884860868],
    [-52.45531159130934, 159.3310594465107],
    [-52.34571913237574, 159.2278392570542],
    [-52.29163139562603, 159.1638425241462],
    [-52.19834244727945, 159.0217561474263],
    [-52.15835994602539, 158.9423430023927],
    [-52.10315233959036, 158.778742732499],
    [-52.08772752271847, 158.6939842216689],
    [-52.08681215879965, 158.5299954819766],
  ];
  const knots = [
    -0.0624999999999976, -0.0624999999999976, 0.0, 0.0, 0.0624999999999998,
    0.0624999999999998, 0.1249999999999997, 0.1249999999999997,
    0.1874999999999996, 0.1874999999999996, 0.2499999999999994,
    0.2499999999999994, 0.3124999999999992, 0.3124999999999992,
    0.3749999999999991, 0.3749999999999991, 0.4374999999999989,
    0.4374999999999989, 0.4999999999999988, 0.4999999999999988,
    0.5624999999999987, 0.5624999999999987, 0.6249999999999984,
    0.6249999999999984, 0.7500000000000099, 0.7500000000000099,
    0.8125000000000074, 0.8125000000000074, 0.875000000000005,
    0.875000000000005, 0.9375000000000024, 0.9375000000000024, 1.0, 1.0, 1.0625,
    1.0625,
  ];
  return new BSpline(controlPoints, 4, knots);
}

describe("BSpline clamped detection", () => {
  it("is clamped", () => {
    const spline = new BSpline(DEFPOINTS, 3);
    expect(spline.isClamped).toBe(true);
    expect(weiredSpline1().isClamped).toBe(false);
  });

  it.each([
    [[0.0, 0.0, 0.0, 0.0, 0.5, 1.0, 1.0, 1.0, 1.0]],
    [[2.0, 2.0, 2.0, 2.0, 3.0, 6.0, 6.0, 6.0, 6.0]],
  ])("is a clamped bspline %#", (knots) => {
    const s = new BSpline(DEFPOINTS, 4, knots);
    expect(s.isClamped).toBe(true);
  });

  it.each([
    { knots: [0.0, 1.0, 2.0, 3.0, 4.0, 5.0, 6.0, 7.0, 8.0], id: "no repetitive" },
    { knots: [0.0, 0.0, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0, 8.0], id: "2 repetitive" },
    { knots: [0.0, 0.0, 0.0, 3.0, 4.0, 5.0, 8.0, 8.0, 8.0], id: "3 repetitive" },
    {
      knots: [0.0, 0.0, 0.0, 0.0, 0.5, 1.0, 1.0, 1.0, 1.0000001],
      id: "inaccuracy at end",
    },
    {
      knots: [0.0, 0.0, 0.0, 0.0000001, 0.5, 1.0, 1.0, 1.0, 1.0],
      id: "inaccuracy at start",
    },
  ])("is not a clamped bspline ($id)", ({ knots }) => {
    const s = new BSpline(DEFPOINTS, 4, knots);
    expect(s.isClamped).toBe(false);
  });
});

describe("normalize knots", () => {
  it("normalize_knots", () => {
    expect(normalizeKnots([0, 0.25, 0.5, 0.75, 1.0])).toEqual([
      0, 0.25, 0.5, 0.75, 1.0,
    ]);
    expect(normalizeKnots([0, 1, 2, 3, 4])).toEqual([0, 0.25, 0.5, 0.75, 1.0]);
    expect(normalizeKnots([2, 3, 4, 5, 6])).toEqual([0, 0.25, 0.5, 0.75, 1.0]);
  });

  it("normalize knots if needed", () => {
    const s = new BSpline(DEFPOINTS, 4, [2, 2, 2, 2, 3, 6, 6, 6, 6]);
    const k = s.knots();
    expect(k[0]).toBe(0.0);
  });
});

describe("TestInsertKnotNonRational", () => {
  function makeSpline(): BSpline {
    const s = new BSpline([
      [0, 0],
      [10, 20],
      [30, 10],
      [40, 10],
      [50, 0],
      [60, 20],
      [70, 50],
      [80, 70],
    ]);
    const t = s.maxT / 2;
    return s.insertKnot(t);
  }

  it("knots", () => {
    const spline = makeSpline();
    const expected = [
      0.0, 0.0, 0.0, 0.0, 0.2, 0.4, 0.5, 0.6, 0.8, 1.0, 1.0, 1.0, 1.0,
    ];
    expect(
      spline.knots().every((k, i) => isClose(k, expected[i]!)),
    ).toBe(true);
  });

  it("control points", () => {
    const spline = makeSpline();
    const expected: [number, number, number][] = [
      [0.0, 0.0, 0.0],
      [10.0, 20.0, 0.0],
      [30.0, 10.0, 0.0],
      [38.333333333333336, 10.0, 0.0],
      [45.0, 5.000000000000001, 0.0],
      [51.66666666666667, 3.3333333333333326, 0.0],
      [60.0, 20.0, 0.0],
      [70.0, 50.0, 0.0],
      [80.0, 70.0, 0.0],
    ];
    expect(
      spline.controlPoints.every((p, i) => p.isclose(expected[i]!)),
    ).toBe(true);
  });
});

describe("TestInsertKnotRational", () => {
  function makeSpline(): BSpline {
    const s = new BSpline(
      [
        [0, 0],
        [0, 1],
        [1, 1],
      ],
      3,
      undefined,
      [1, 1 / Math.sqrt(2), 1],
    );
    const t = s.maxT / 2;
    return s.insertKnot(t);
  }

  it("knots", () => {
    const spline = makeSpline();
    const expected = [0.0, 0.0, 0.0, 0.5, 1.0, 1.0, 1.0];
    expect(spline.knots().every((k, i) => isClose(k, expected[i]!))).toBe(true);
  });

  it("control points", () => {
    const spline = makeSpline();
    const expected: [number, number, number][] = [
      [0.0, 0.0, 0.0],
      [0.0, 0.41421356237309503, 0.0],
      [0.585786437626905, 1.0, 0.0],
      [1.0, 1.0, 0.0],
    ];
    expect(spline.controlPoints.every((p, i) => p.isclose(expected[i]!))).toBe(
      true,
    );
  });

  it("weights", () => {
    const spline = makeSpline();
    const expected = [1.0, 0.8535533905932737, 0.8535533905932737, 1.0];
    expect(spline.weights().every((w, i) => isClose(w, expected[i]!))).toBe(
      true,
    );
  });
});

describe("transform interface", () => {
  it("translate", () => {
    const spline = new BSpline(
      [
        [1, 0, 0],
        [3, 3, 0],
        [6, 0, 1],
      ],
      3,
    );
    const newSpline = spline.transform(Matrix44.translate(1, 2, 3));
    expect(newSpline.controlPoints[0]!.isEqual([2, 2, 3])).toBe(true);
  });
});

describe("bezier decomposition", () => {
  it("bezier_decomposition", () => {
    const bspline = BSpline.fromFitPoints([
      [0, 0],
      [10, 20],
      [30, 10],
      [40, 10],
      [50, 0],
      [60, 20],
      [70, 50],
      [80, 70],
    ]);
    const bezierSegments = [...bspline.bezierDecomposition()];
    expect(bezierSegments.length).toBe(5);
    expect(
      closeVectors(bezierSegments[0]!, [
        [0.0, 0.0, 0.0],
        [2.02070813064438, 39.58989657555839, 0.0],
        [14.645958536022286, 10.410103424441612, 0.0],
        [30.0, 10.0, 0.0],
      ]),
    ).toBe(true);
    expect(
      closeVectors(bezierSegments[bezierSegments.length - 1]!, [
        [60.0, 20.0, 0.0],
        [66.33216513897267, 43.20202388489432, 0.0],
        [69.54617236126121, 50.37880459351478, 0.0],
        [80.0, 70.0, 0.0],
      ]),
    ).toBe(true);
  });

  it("cubic bezier approximation", () => {
    const bspline = BSpline.fromFitPoints([
      [0, 0],
      [10, 20],
      [30, 10],
      [40, 10],
      [50, 0],
      [60, 20],
      [70, 50],
      [80, 70],
    ]);
    let bezierSegments = [...bspline.cubicBezierApproximation(3)];
    expect(bezierSegments.length).toBe(28);
    bezierSegments = [...bspline.cubicBezierApproximation(undefined, 40)];
    expect(bezierSegments.length).toBe(40);
  });
});

describe("subdivide_params", () => {
  it("subdivides", () => {
    expect([...subdivideParams([0.0, 1.0])]).toEqual([0.0, 0.5, 1.0]);
    expect([...subdivideParams([0.0, 0.5, 1.0])]).toEqual([
      0.0, 0.25, 0.5, 0.75, 1.0,
    ]);
  });
});

describe("weired spline", () => {
  it("weired closed spline", () => {
    const spline = weiredSpline1();
    // knots are normalized
    expect(spline.knots()[0]).toBe(0);
    expect(spline.maxT).toBe(1.0);

    const first = spline.point(0);
    const last = spline.point(spline.maxT);
    expect(first.isclose(last, 1e-9)).toBe(false);
    const cases: [number, Vec3][] = [
      [0.0, new Vec3(-52.08772752271847, 158.6939842216689, 0.0)],
      [0.1, new Vec3(-52.11342028962843, 158.42762802551263, 0.0)],
      [0.2, new Vec3(-52.32946275107123, 158.16060743164581, 0.0)],
      [0.3, new Vec3(-52.61574269538248, 158.1996048336622, 0.0)],
      [0.4, new Vec3(-52.81140581379403, 158.5333668544585, 0.0)],
      [0.5, new Vec3(-52.87434900632459, 158.9876962083887, 0.0)],
      [0.6, new Vec3(-52.81611529394961, 159.33426729288806, 0.0)],
      [0.7, new Vec3(-52.62299843370519, 159.41789638441713, 0.0)],
      [0.8, new Vec3(-52.335530988257595, 159.21191342347686, 0.0)],
      [0.9, new Vec3(-52.11567764442737, 158.81115356150667, 0.0)],
      [1.0, new Vec3(-52.13358634818519, 158.3800216821037, 0.0)],
    ];
    for (const [t, p] of cases) {
      expect(spline.point(t).isclose(p)).toBe(true);
    }
  });

  it("bezier decomposition issue", () => {
    const spline = weiredSpline1();
    expect(spline.isRational).toBe(false);
    expect(spline.isClamped).toBe(false);
    expect(() => [...spline.bezierDecomposition()]).toThrow(TypeError);
  });
});

// visually checked:
const EXPECTED_FLATTENING = [
  new Vec3(0.0, 0.0, 0.0),
  new Vec3(0.1875, 1.5717773437500002, 0.0),
  new Vec3(0.28125, 2.1450805664062504, 0.0),
  new Vec3(0.375, 2.5898437500000004, 0.0),
  new Vec3(0.46874999999999994, 2.9159545898437504, 0.0),
  new Vec3(0.5625, 3.1333007812500004, 0.0),
  new Vec3(0.6562499999999999, 3.251770019531251, 0.0),
  new Vec3(0.7031249999999999, 3.277015686035157, 0.0),
  new Vec3(0.7499999999999999, 3.281250000000001, 0.0),
  new Vec3(0.8437499999999999, 3.231628417968751, 0.0),
  new Vec3(0.9374999999999999, 3.1127929687500013, 0.0),
  new Vec3(1.0312499999999998, 2.9346313476562513, 0.0),
  new Vec3(1.1249999999999998, 2.7070312500000013, 0.0),
  new Vec3(1.3124999999999998, 2.1430664062500013, 0.0),
  new Vec3(1.4999999999999998, 1.5000000000000018, 0.0),
  new Vec3(1.6874999999999998, 0.8569335937500013, 0.0),
  new Vec3(1.8749999999999996, 0.29296875000000133, 0.0),
  new Vec3(1.9687499999999996, 0.06536865234375133, 0.0),
  new Vec3(2.0624999999999996, -0.11279296874999867, 0.0),
  new Vec3(2.1562499999999996, -0.2316284179687489, 0.0),
  new Vec3(2.2499999999999996, -0.2812499999999989, 0.0),
  new Vec3(2.296875, -0.27701568603515514, 0.0),
  new Vec3(2.34375, -0.2517700195312489, 0.0),
  new Vec3(2.4375, -0.13330078124999956, 0.0),
  new Vec3(2.53125, 0.08404541015625044, 0.0),
  new Vec3(2.625, 0.41015625000000044, 0.0),
  new Vec3(2.71875, 0.8549194335937504, 0.0),
  new Vec3(2.8125, 1.4282226562500002, 0.0),
  new Vec3(3.0, 3.0, 0.0),
];

describe("flattening", () => {
  it("flattening", () => {
    const fitpoints: [number, number][] = [
      [0, 0],
      [1, 3],
      [2, 0],
      [3, 3],
    ];
    const bspline = BSpline.fromFitPoints(fitpoints);
    const flattened = [...bspline.flattening(0.01, 4)];
    expect(
      flattened.every((a, i) => a.isclose(EXPECTED_FLATTENING[i]!)),
    ).toBe(true);
  });
});

const POINTS_ORDER_4 = [
  new Vec3(0.0, 0.0, 0.0),
  new Vec3(2.9975, 5.277500000000001, 5.49125),
  new Vec3(5.980000000000002, 9.220000000000002, 10.030000000000005),
  new Vec3(8.932499999999997, 11.9925, 13.713749999999997),
  new Vec3(11.840000000000003, 13.760000000000002, 16.64),
  new Vec3(14.6875, 14.6875, 18.90625),
  new Vec3(17.459999999999997, 14.939999999999998, 20.61),
  new Vec3(20.1425, 14.682500000000001, 21.84875),
  new Vec3(22.72, 14.079999999999998, 22.719999999999995),
  new Vec3(25.177500000000002, 13.297500000000003, 23.321250000000006),
  new Vec3(27.5, 12.5, 23.75),
  new Vec3(29.682500000000005, 11.8125, 24.09375),
  new Vec3(31.759999999999994, 11.2, 24.399999999999995),
  new Vec3(33.7775, 10.587499999999999, 24.70625),
  new Vec3(35.779999999999994, 9.9, 25.05),
  new Vec3(37.8125, 9.0625, 25.46875),
  new Vec3(39.92, 7.999999999999999, 26.0),
  new Vec3(42.147499999999994, 6.637500000000001, 26.68125),
  new Vec3(44.540000000000006, 4.8999999999999995, 27.550000000000004),
  new Vec3(47.1425, 2.712500000000002, 28.643749999999997),
  new Vec3(50.0, 0.0, 30.0),
];

const DERIVATIVES_ORDER_4 = [
  [new Vec3(0.0, 0.0, 0.0), new Vec3(60.0, 120.0, 120.0), new Vec3(0.0, -600.0, -420.0)],
  [
    new Vec3(2.9975, 5.277500000000001, 5.49125),
    new Vec3(59.85, 91.65, 99.975),
    new Vec3(-5.9999999999999964, -534.0000000000001, -381.0000000000001),
  ],
  [
    new Vec3(5.980000000000002, 9.220000000000002, 10.030000000000005),
    new Vec3(59.400000000000006, 66.6, 81.9),
    new Vec3(-11.999999999999964, -468.0, -342.0),
  ],
  [
    new Vec3(8.932499999999997, 11.9925, 13.713749999999997),
    new Vec3(58.64999999999999, 44.849999999999994, 65.77499999999999),
    new Vec3(-18.0, -402.0, -303.0),
  ],
  [
    new Vec3(11.840000000000003, 13.760000000000002, 16.64),
    new Vec3(57.6, 26.4, 51.6),
    new Vec3(-24.0, -336.0, -264.0),
  ],
  [
    new Vec3(14.6875, 14.6875, 18.90625),
    new Vec3(56.25, 11.25, 39.375),
    new Vec3(-30.0, -270.0, -225.0),
  ],
  [
    new Vec3(17.459999999999997, 14.939999999999998, 20.61),
    new Vec3(54.599999999999994, -0.5999999999999943, 29.1),
    new Vec3(-36.0, -204.0, -186.0),
  ],
  [
    new Vec3(20.1425, 14.682500000000001, 21.84875),
    new Vec3(52.65, -9.150000000000002, 20.775000000000002),
    new Vec3(-42.00000000000003, -138.0, -147.0),
  ],
  [
    new Vec3(22.72, 14.079999999999998, 22.719999999999995),
    new Vec3(50.39999999999999, -14.399999999999999, 14.399999999999999),
    new Vec3(-47.99999999999997, -71.99999999999997, -107.99999999999999),
  ],
  [
    new Vec3(25.177500000000002, 13.297500000000003, 23.321250000000006),
    new Vec3(47.85, -16.35, 9.975000000000001),
    new Vec3(-54.00000000000006, -5.999999999999993, -69.0),
  ],
  [new Vec3(27.5, 12.5, 23.75), new Vec3(45.0, -15.0, 7.5), new Vec3(-60.0, 60.0, -30.0)],
  [
    new Vec3(29.682500000000005, 11.8125, 24.09375),
    new Vec3(42.45000000000001, -12.75, 6.374999999999999),
    new Vec3(-41.99999999999997, 29.99999999999998, -14.999999999999972),
  ],
  [
    new Vec3(31.759999999999994, 11.2, 24.399999999999995),
    new Vec3(40.79999999999999, -12.0, 6.000000000000001),
    new Vec3(-24.0, 1.7763568394002505e-14, 0.0),
  ],
  [
    new Vec3(33.7775, 10.587499999999999, 24.70625),
    new Vec3(40.050000000000004, -12.749999999999996, 6.375),
    new Vec3(-5.999999999999943, -30.000000000000014, 15.000000000000028),
  ],
  [
    new Vec3(35.779999999999994, 9.9, 25.05),
    new Vec3(40.2, -14.999999999999998, 7.499999999999993),
    new Vec3(11.999999999999943, -59.99999999999998, 29.999999999999943),
  ],
  [
    new Vec3(37.8125, 9.0625, 25.46875),
    new Vec3(41.25, -18.75, 9.375),
    new Vec3(30.0, -90.0, 45.0),
  ],
  [
    new Vec3(39.92, 7.999999999999999, 26.0),
    new Vec3(43.2, -24.000000000000004, 11.999999999999993),
    new Vec3(48.000000000000114, -120.00000000000003, 60.00000000000006),
  ],
  [
    new Vec3(42.147499999999994, 6.637500000000001, 26.68125),
    new Vec3(46.04999999999998, -30.75, 15.374999999999986),
    new Vec3(65.99999999999989, -150.0, 74.99999999999989),
  ],
  [
    new Vec3(44.540000000000006, 4.8999999999999995, 27.550000000000004),
    new Vec3(49.80000000000001, -39.0, 19.5),
    new Vec3(84.00000000000011, -180.0, 90.00000000000011),
  ],
  [
    new Vec3(47.1425, 2.712500000000002, 28.643749999999997),
    new Vec3(54.44999999999999, -48.74999999999999, 24.375),
    new Vec3(102.00000000000023, -209.99999999999994, 104.99999999999989),
  ],
  [
    new Vec3(50.0, 0.0, 30.0),
    new Vec3(60.0, -60.0, 30.0),
    new Vec3(120.0, -240.0, 120.0),
  ],
];

const POINTS_ORDER_3 = [
  new Vec3(0.0, 0.0, 0.0),
  new Vec3(3.0000000000000004, 5.437500000000001, 5.606250000000001),
  new Vec3(6.000000000000001, 9.75, 10.425),
  new Vec3(9.0, 12.937499999999998, 14.456249999999999),
  new Vec3(12.000000000000002, 15.000000000000002, 17.700000000000003),
  new Vec3(15.0, 15.937499999999998, 20.15625),
  new Vec3(18.0, 15.75, 21.825),
  new Vec3(20.9875, 14.5125, 22.74375),
  new Vec3(23.8, 13.199999999999998, 23.4),
  new Vec3(26.387500000000003, 12.1125, 23.943749999999998),
  new Vec3(28.749999999999996, 11.249999999999998, 24.374999999999996),
  new Vec3(30.8875, 10.612499999999997, 24.693749999999994),
  new Vec3(32.8, 10.2, 24.899999999999995),
  new Vec3(34.4875, 10.0125, 24.99375),
  new Vec3(36.05, 9.9, 25.05),
  new Vec3(37.8125, 9.375, 25.3125),
  new Vec3(39.800000000000004, 8.399999999999999, 25.799999999999997),
  new Vec3(42.0125, 6.975, 26.5125),
  new Vec3(44.45, 5.099999999999999, 27.450000000000003),
  new Vec3(47.112500000000004, 2.7750000000000026, 28.612499999999997),
  new Vec3(50.0, 0.0, 30.0),
];

const POINTS_ORDER_2 = [
  new Vec3(0.0, 0.0, 0.0),
  new Vec3(2.0, 4.0, 4.0),
  new Vec3(4.0, 8.0, 8.0),
  new Vec3(6.0, 12.0, 12.0),
  new Vec3(8.0, 16.0, 16.0),
  new Vec3(10.0, 20.0, 20.0),
  new Vec3(13.999999999999998, 18.0, 21.0),
  new Vec3(17.999999999999996, 16.0, 22.0),
  new Vec3(22.000000000000004, 14.0, 23.0),
  new Vec3(26.0, 12.0, 24.0),
  new Vec3(30.0, 10.0, 25.0),
  new Vec3(32.0, 10.0, 25.0),
  new Vec3(34.0, 10.0, 25.0),
  new Vec3(36.0, 10.0, 25.0),
  new Vec3(38.0, 10.0, 25.0),
  new Vec3(40.0, 10.0, 25.0),
  new Vec3(42.0, 7.999999999999998, 26.0),
  new Vec3(44.0, 6.000000000000001, 27.0),
  new Vec3(46.0, 3.999999999999999, 28.0),
  new Vec3(48.0, 2.0000000000000018, 28.999999999999996),
  new Vec3(50.0, 0.0, 30.0),
];

describe("point/derivative calculation", () => {
  it.each([
    { order: 2, results: POINTS_ORDER_2 },
    { order: 3, results: POINTS_ORDER_3 },
    { order: 4, results: POINTS_ORDER_4 },
  ])("point calculation to pre-calculated results (order $order)", ({
    order,
    results,
  }) => {
    const spline = new BSpline(DEFPOINTS, order);
    const points = [...spline.points(PARAMS)];
    for (let i = 0; i < results.length; i++) {
      expect(points[i]!.isclose(results[i]!)).toBe(true);
    }
  });

  it("derivative calculation to pre-calculated results", () => {
    const spline = new BSpline(DEFPOINTS, 4);
    const ders = [...spline.derivatives(PARAMS, 2)];
    for (let i = 0; i < DERIVATIVES_ORDER_4.length; i++) {
      const points = ders[i]!;
      const expected = DERIVATIVES_ORDER_4[i]!;
      for (let j = 0; j < expected.length; j++) {
        expect(points[j]!.isclose(expected[j]!)).toBe(true);
      }
    }
  });

  it("point calculation against derivative calculation", () => {
    const spline = new BSpline(DEFPOINTS, 4);
    const curvePoints = [...spline.derivatives(PARAMS, 1)].map((p) => p[0]!);
    const expected = [...spline.points(PARAMS)];
    for (let i = 0; i < expected.length; i++) {
      expect(curvePoints[i]!.isclose(expected[i]!)).toBe(true);
    }
  });
});

describe("bezier decomposition issue 1261", () => {
  it("decomposes", () => {
    const bspline = new BSpline(
      [
        new Vec3(138.7341842517817, 140.6329647855705, 3.9968e-12),
        new Vec3(137.8688179331311, 141.9813616807911, 4.4658e-12),
        new Vec3(133.4979383171521, 146.8141917003327, 4.7002e-12),
        new Vec3(117.801399951808, 150.5582827051759, 3.6238e-12),
        new Vec3(104.4582484561979, 147.3755444269566, 4.0679e-12),
        new Vec3(99.74073200372732, 144.6589073782108, 3.233e-12),
      ],
      4,
      [
        0.0, 0.0, 0.0, 0.0, 0.149930310426686, 0.574965155213343, 1.0, 1.0, 1.0,
        1.0,
      ],
    );
    const result = [...bspline.bezierDecomposition()];
    const expected = [
      [
        new Vec3(138.7341842517817, 140.6329647855705, 3.9968e-12),
        new Vec3(137.8688179331311, 141.9813616807911, 4.4658e-12),
        new Vec3(136.7290491458935, 143.24159058075014, 4.526923121019351e-12),
        new Vec3(135.27281224889438, 144.31957761671416, 4.530024100563068e-12),
      ],
      [
        new Vec3(135.27281224889438, 144.31957761671416, 4.530024100563068e-12),
        new Vec3(131.14455144741166, 147.3755444269546, 4.538815013856715e-12),
        new Vec3(124.47297569960983, 148.96691356606527, 4.081307506928357e-12),
        new Vec3(117.80139995180639, 148.96691356606576, 3.963578753464179e-12),
      ],
      [
        new Vec3(117.80139995180639, 148.96691356606576, 3.963578753464179e-12),
        new Vec3(111.12982420400294, 148.96691356606624, 3.84585e-12),
        new Vec3(104.4582484561979, 147.3755444269566, 4.0679e-12),
        new Vec3(99.74073200372732, 144.6589073782108, 3.233e-12),
      ],
    ];
    expect(result.length).toBe(expected.length);
    for (let i = 0; i < result.length; i++) {
      for (let j = 0; j < result[i]!.length; j++) {
        expect(result[i]![j]!.isclose(expected[i]![j]!)).toBe(true);
      }
    }
  });
});

describe("round_knots", () => {
  it("round_knots", () => {
    // Based on example spline in discussion #1284.
    const knots = [
      0.5, 0.5, 0.5000000000000006, 0.541666666666667, 0.541666666666667,
      0.5833333333333331, 0.5833333333333331, 0.625, 0.625, 0.666666666666667,
      0.666666666666667, 0.7083333333333331, 0.7083333333333331, 0.75, 0.75,
      0.775274290106482, 0.775274290106482, 0.775274290106482,
    ];
    const knots2 = roundKnots(knots, 1e-9);
    expect(knots2[0]).toBe(knots2[2]);
  });

  it.each([[0], [-1], [1]])("round_knots errors (%d)", (t) => {
    const knots = [1, 2, 3];
    const knots2 = roundKnots(knots, t);
    expect(knots2).toBe(knots);
  });
});
