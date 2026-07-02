// Ported from ezdxf/tests/test_06_math/test_624_global_bspline_interpolation.py
// Copyright (c) Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import { expectApprox } from "../helpers.js";
import { isClose } from "../../src/python.js";
import {
  globalBsplineInterpolation,
  cadFitPointInterpolation,
  knotsFromParametrization,
  requiredKnotValues,
  averagedKnotsUnconstrained,
  naturalKnotsConstrained,
  averagedKnotsConstrained,
  naturalKnotsUnconstrained,
  doubleKnots,
  createTVector,
} from "../../src/math/bspline.js";
import {
  uniformTVector,
  distanceTVector,
  centripetalTVector,
  arcTVector,
  arcDistances,
  estimateTangents,
} from "../../src/math/parametrize.js";

// ezdxf.math.close_vectors: defined in ezdxf/math/__init__.py, not ported here.
function closeVectors(
  a: Iterable<Vec3>,
  b: Iterable<Vec3>,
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

const POINTS1 = Vec3.list([
  [1, 1],
  [2, 4],
  [4, 1],
  [7, 6],
]);
const POINTS2 = Vec3.list([
  [1, 1],
  [2, 4],
  [4, 1],
  [7, 6],
  [5, 8],
  [3, 3],
  [1, 7],
]);

// Each row is wrapped in a tuple so vitest's `.each` passes the whole point
// list as a single argument instead of spreading its elements.
const fitPointsCases: [Vec3[]][] = [[POINTS1], [POINTS2]];

describe.each(fitPointsCases)("parametrization vectors (points %#)", (fitPoints) => {
  it("uniform t array", () => {
    const tVector = uniformTVector(fitPoints.length);
    expect(tVector.length).toBe(fitPoints.length);
    expect(tVector[0]).toBe(0.0);
    expect(tVector[tVector.length - 1]).toBe(1.0);
    for (let i = 0; i < tVector.length - 1; i++) {
      expect(tVector[i]! <= tVector[i + 1]!).toBe(true);
    }
  });

  it("chord length t array", () => {
    const tVector = distanceTVector(fitPoints);
    expect(tVector.length).toBe(fitPoints.length);
    expect(tVector[0]).toBe(0.0);
    expectApprox(tVector[tVector.length - 1]!, 1.0);
    for (let i = 0; i < tVector.length - 1; i++) {
      expect(tVector[i]! <= tVector[i + 1]!).toBe(true);
    }
  });

  it("centripetal length t array", () => {
    const tVector = centripetalTVector(fitPoints);
    expect(tVector.length).toBe(fitPoints.length);
    expect(tVector[0]).toBe(0.0);
    expectApprox(tVector[tVector.length - 1]!, 1.0);
    for (let i = 0; i < tVector.length - 1; i++) {
      expect(tVector[i]! <= tVector[i + 1]!).toBe(true);
    }
  });

  it("arc length t array", () => {
    const tVector = arcTVector(fitPoints);
    expect(tVector.length).toBe(fitPoints.length);
    expect(tVector[0]).toBe(0.0);
    expectApprox(tVector[tVector.length - 1]!, 1.0);
    for (let i = 0; i < tVector.length - 1; i++) {
      expect(tVector[i]! <= tVector[i + 1]!).toBe(true);
    }
  });
});

describe("arc distances", () => {
  it("arc distances", () => {
    const p = Vec3.list([
      [0, 0],
      [2, 2],
      [4, 0],
      [6, -2],
      [8, 0],
    ]);
    const radius = 2.0;
    const arcLength = Math.PI * 0.5 * radius;
    const diagonal = Math.sqrt(2.0) * radius;
    const distances = [...arcDistances(p)];
    expect(distances.length).toBe(4);
    expect(isClose(distances[0]!, arcLength)).toBe(true);
    expect(isClose(distances[1]!, diagonal)).toBe(true);
    expect(isClose(distances[2]!, arcLength)).toBe(true);
    expect(isClose(distances[3]!, arcLength)).toBe(true);
  });
});

describe("knot validation", () => {
  it("invalid order/count combination", () => {
    const count = 4;
    const order = 5;
    expect(() => requiredKnotValues(count, order)).toThrow(DXFValueError);
    expect(() =>
      knotsFromParametrization(count - 1, order - 1, []),
    ).toThrow(DXFValueError);
  });
});

function checkKnots(count: number, order: number, knots: number[]): void {
  expect(knots.length).toBe(requiredKnotValues(count, order));
  expect(new Set(knots.slice(0, order)).size).toBe(1);
  expect(new Set(knots.slice(knots.length - order)).size).toBe(1);
  for (let i = 0; i < knots.length - 1; i++) {
    expect(knots[i]! <= knots[i + 1]!).toBe(true);
  }
}

const FIT_POINTS_2 = Vec3.list([
  [0, 0],
  [0, 10],
  [10, 10],
  [20, 10],
  [20, 0],
  [30, 0],
  [30, 10],
  [40, 10],
  [40, 0],
]);

describe("knot generation", () => {
  it.each([
    [2, "average"],
    [3, "average"],
    [4, "average"],
    [2, "natural"],
    [3, "natural"],
    [4, "natural"],
  ])("knot generation (p=%d, %s)", (p, method) => {
    const fitPoints = FIT_POINTS_2;
    const count = fitPoints.length;
    const n = count - 1;
    const tVector = distanceTVector(fitPoints);
    const knots = knotsFromParametrization(n, p as number, tVector, method as string);
    checkKnots(n + 1, (p as number) + 1, knots);
  });

  it.each([2, 3, 4, 5])("unconstrained averaged knots (p=%d)", (p) => {
    const tVector = distanceTVector(FIT_POINTS_2);
    const n = FIT_POINTS_2.length - 1;
    const knots = averagedKnotsUnconstrained(n, p, tVector);
    checkKnots(n + 1, p + 1, knots);
  });

  it.each([2, 3, 4, 5])("constrained averaged knots (p=%d)", (p) => {
    const tVector = distanceTVector(FIT_POINTS_2);
    const n = FIT_POINTS_2.length - 1;
    const knots = averagedKnotsConstrained(n + 2, p, tVector);
    checkKnots(n + 3, p + 1, knots);
  });

  it.each([2, 3, 4, 5])("unconstrained natural knots (p=%d)", (p) => {
    const tVector = distanceTVector(FIT_POINTS_2);
    const n = FIT_POINTS_2.length - 1;
    const knots = naturalKnotsUnconstrained(n, p, tVector);
    checkKnots(n + 1, p + 1, knots);
  });

  it.each([2, 3, 4, 5])("constrained natural knots (p=%d)", (p) => {
    const tVector = distanceTVector(FIT_POINTS_2);
    const n = FIT_POINTS_2.length - 1;
    const knots = naturalKnotsConstrained(n + 2, p, tVector);
    checkKnots(n + 3, p + 1, knots);
  });

  it.each([2, 3, 4, 5])("double knots (p=%d)", (p) => {
    const tVector = distanceTVector(FIT_POINTS_2);
    const n = FIT_POINTS_2.length - 1;
    const knots = doubleKnots(n, p, tVector);
    checkKnots((n + 1) * 2, p + 1, knots);
  });
});

describe.each(fitPointsCases)("bspline interpolation (points %#)", (fitPoints) => {
  it("bspline interpolation", () => {
    const spline = globalBsplineInterpolation(fitPoints, 3, undefined, "chord");
    expect(spline.controlPoints.length).toBe(fitPoints.length);

    const tArray = createTVector(fitPoints, "chord");
    expect(tArray[0]).toBe(0.0);
    expectApprox(tArray[tArray.length - 1]!, 1.0);
    expect(tArray.length).toBe(fitPoints.length);

    const tPoints = tArray.map((t) => spline.point(t));
    expect(closeVectors(tPoints, fitPoints)).toBe(true);
  });

  it("bspline interpolation first derivatives", () => {
    const tangents = estimateTangents(fitPoints);
    const spline = globalBsplineInterpolation(fitPoints, 3, tangents);
    expect(spline.controlPoints.length).toBe(2 * fitPoints.length);
  });
});

describe("create t vectors for identical points", () => {
  it.each(["distance", "centripetal", "arc"])("method %s", (method) => {
    expect(
      createTVector(
        Vec3.list([
          [0, 0],
          [0, 0],
        ]),
        method,
      ).length,
    ).toBe(0);
  });
});

const EXPECTED: [number, number][] = [
  [0.0, 0.0],
  [0.010310831479728222, 0.32375901937484741],
  [0.030277278274297714, 0.6140977144241333],
  [0.059526983648538589, 0.87245100736618042],
  [0.097687594592571259, 1.1002539396286011],
  [0.14438676834106445, 1.2989413738250732],
  [0.19925214350223541, 1.469948410987854],
  [0.26191136240959167, 1.6147100925445557],
  [0.33199205994606018, 1.7346612215042114],
  [0.40912193059921265, 1.8312369585037231],
  [0.49292856454849243, 1.9058722257614136],
  [0.58303964138031006, 1.9600019454956055],
  [0.67908281087875366, 1.9950611591339111],
  [0.78068572282791138, 2.0124847888946533],
  [0.88747602701187134, 2.0137078762054443],
  [0.9990813136100769, 2.0001654624938965],
  [1.1151292324066162, 1.973292350769043],
  [1.2352476119995117, 1.9345237016677856],
  [1.3590638637542725, 1.8852944374084473],
  [1.4862056970596313, 1.8270395994186401],
  [1.6163008213043213, 1.761194109916687],
  [1.7489768266677856, 1.6891928911209106],
  [1.8838614225387573, 1.6124709844589233],
  [2.0205821990966797, 1.532463550567627],
  [2.1587669849395752, 1.4506052732467651],
  [2.2980430126190186, 1.3683313131332397],
  [2.4380383491516113, 1.2870765924453735],
  [2.5783803462982178, 1.2082761526107788],
  [2.7186968326568604, 1.1333650350570679],
  [2.8586153984069824, 1.0637780427932739],
  [2.9977638721466064, 1.0009502172470093],
  [3.1357693672180176, 0.94631654024124146],
  [3.2722601890563965, 0.90131211280822754],
  [3.4068636894226074, 0.86737185716629028],
  [3.5392072200775146, 0.84593069553375244],
  [3.6689188480377197, 0.83842372894287109],
  [3.795626163482666, 0.84628582000732422],
  [3.9189567565917969, 0.87095201015472412],
  [4.0385379791259766, 0.91385728120803833],
  [4.1539978981018066, 0.97643661499023438],
  [4.2649641036987305, 1.0601249933242798],
  [4.3710641860961914, 1.1663573980331421],
  [4.4719257354736328, 1.2965688705444336],
  [4.567176342010498, 1.4521942138671875],
  [4.6564435958862305, 1.6346687078475952],
  [4.7393555641174316, 1.8454270362854004],
  [4.8155393600463867, 2.0859043598175049],
  [4.8846230506896973, 2.3575356006622314],
  [4.9462337493896484, 2.6617558002471924],
  [5.0, 3.0],
];

describe("check values", () => {
  it("check_values", () => {
    const testPoints: [number, number][] = [
      [0.0, 0.0],
      [1.0, 2.0],
      [3.0, 1.0],
      [5.0, 3.0],
    ];
    const spline = globalBsplineInterpolation(testPoints, 3, undefined, "distance");
    const result = [...spline.approximate(49)];
    expect(result.length).toBe(50);
    for (let i = 0; i < result.length; i++) {
      const p1 = result[i]!;
      const p2 = EXPECTED[i]!;
      expect(isClose(p1.x, p2[0]!, 1e-9, 1e-6)).toBe(true);
      expect(isClose(p1.y, p2[1]!, 1e-9, 1e-6)).toBe(true);
    }
  });
});

describe("cad fit point interpolation", () => {
  it("for 2 points", () => {
    const points = Vec3.list([
      [0, 0],
      [0, 10],
    ]);
    const [controlPoints, knots] = cadFitPointInterpolation(points);
    expect(controlPoints[0]!.isclose(points[0]!)).toBe(true);
    expect(controlPoints[controlPoints.length - 1]!.isclose(points[points.length - 1]!)).toBe(true);
    expect(controlPoints.length).toBe(4);
    expect(knots.length).toBe(requiredKnotValues(4, 4));
    expect(knots.length).toBe(8);
  });

  it("for 5 points", () => {
    const points = Vec3.list([
      [0, 0],
      [0, 10],
      [10, 10],
      [20, 10],
      [20, 0],
    ]);
    const [controlPoints, knots] = cadFitPointInterpolation(points);
    expect(controlPoints.length).toBe(7);
    expect(knots.length).toBe(requiredKnotValues(7, 4));
    expect(knots.length).toBe(11);

    // Checked visually by BricsCAD 2022 and TrueView 2022.
    expect(controlPoints[0]!.isclose(points[0]!)).toBe(true);
    expect(
      controlPoints[1]!.isclose(new Vec3(-0.8333333333333334, 4.285714285714286, -0.0)),
    ).toBe(true);
    expect(controlPoints[2]!.isclose(new Vec3(-2.5, 12.857142857142858, 0.0))).toBe(true);
    expect(controlPoints[3]!.isclose(new Vec3(10.0, 8.571428571428573, 0.0))).toBe(true);
    expect(controlPoints[4]!.isclose(new Vec3(22.5, 12.857142857142858, 0.0))).toBe(true);
    expect(
      controlPoints[5]!.isclose(new Vec3(20.833333333333332, 4.2857142857142865, -0.0)),
    ).toBe(true);
    expect(controlPoints[6]!.isclose(points[points.length - 1]!)).toBe(true);
  });
});
