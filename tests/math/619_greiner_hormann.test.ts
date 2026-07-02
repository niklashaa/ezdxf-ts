// Ported from ezdxf/tests/test_06_math/test_619_greiner_hormann.py
// PORT: upstream imports `circle` from ezdxf.render.forms. render.forms is not
// ported here; the fixture is reproduced by the local `circle` helper below,
// a faithful copy of forms.circle (cos/sin sampling, ccw).
// PORT: Python compares results with `set(EXPECTED) == set(result)`, relying on
// Vec2 being hashable. The `sameVertexSet` helper reproduces set-equality via
// isclose de-duplication and mutual membership.
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { BoundingBox2d } from "../../src/math/bbox.js";
import {
  greinerHormannUnion,
  greinerHormannDifference,
  greinerHormannIntersection,
  lineIntersection,
} from "../../src/math/clipping.js";
import { expectApprox } from "../helpers.js";

function circle(count: number, radius = 1): number[][] {
  const delta = (2 * Math.PI) / count;
  let alpha = 0.0;
  const result: number[][] = [];
  for (let index = 0; index < count; index++) {
    result.push([Math.cos(alpha) * radius, Math.sin(alpha) * radius]);
    alpha += delta;
  }
  return result;
}

/** Deduplicate a list of Vec2 by isclose. */
function uniqueVerts(vertices: readonly Vec2[]): Vec2[] {
  const unique: Vec2[] = [];
  for (const v of vertices) {
    if (!unique.some((u) => u.isclose(v))) {
      unique.push(v);
    }
  }
  return unique;
}

/** Reproduces Python `set(a) == set(b)` for Vec2 lists. */
function sameVertexSet(a: readonly Vec2[], b: readonly Vec2[]): boolean {
  const ua = uniqueVerts(a);
  const ub = uniqueVerts(b);
  if (ua.length !== ub.length) {
    return false;
  }
  return ua.every((v) => ub.some((u) => u.isclose(v)));
}

describe("TestLineIntersection", () => {
  it("start point is not an intersection point", () => {
    const s1 = new Vec2(1, 1);
    const s2 = new Vec2(3, 1);
    const c1 = new Vec2(2, 1);
    const c2 = new Vec2(2, 2);
    expect(lineIntersection(s1, s2, c1, c2)[0]).toBeNull();
  });

  it("end point is not an intersection point", () => {
    const s1 = new Vec2(1, 1);
    const s2 = new Vec2(3, 1);
    const c1 = new Vec2(2, 2);
    const c2 = new Vec2(2, 1);
    expect(lineIntersection(s1, s2, c1, c2)[0]).toBeNull();
  });

  it("corner point is not an intersection point", () => {
    const s1 = new Vec2(1, 1);
    const s2 = new Vec2(3, 1);
    const c1 = new Vec2(1, 1);
    const c2 = new Vec2(1, 2);
    expect(lineIntersection(s1, s2, c1, c2)[0]).toBeNull();
  });

  it("vertical line does intersect skewed line", () => {
    const s1 = new Vec2(10, 1);
    const s2 = new Vec2(10, -7);
    const c1 = new Vec2(-10, 3);
    const c2 = new Vec2(17, -7);
    const point = lineIntersection(s1, s2, c1, c2)[0]!;
    expect(point.x).toBe(10);
    expect(point.isclose(new Vec2(10.0, -4.4074), 1e-9, 1e-4)).toBe(true);
  });

  it("horizontal line does intersect skewed line", () => {
    const s1 = new Vec2(-10, 10);
    const s2 = new Vec2(10, 10);
    const c1 = new Vec2(-10, 20);
    const c2 = new Vec2(10, 0);
    const point = lineIntersection(s1, s2, c1, c2)[0]!;
    expect(point.y).toBe(10);
    expect(point.isclose(new Vec2(0.0, 10.0), 1e-9, 1e-4)).toBe(true);
  });

  it("orthogonal lines do intersect", () => {
    const s1 = new Vec2(-10, 10);
    const s2 = new Vec2(10, 10);
    const c1 = new Vec2(5, 0);
    const c2 = new Vec2(5, 20);
    const [point, us, uc] = lineIntersection(s1, s2, c1, c2);
    expect(point!.y).toBe(10);
    expect(point!.x).toBe(5);
    expect(point!.isclose(new Vec2(5.0, 10.0), 1e-9, 1e-4)).toBe(true);
    expectApprox(us, 0.75);
    expectApprox(uc, 0.5);
  });

  it("parallel vertical lines do not intersect", () => {
    const s1 = new Vec2(10, 1);
    const s2 = new Vec2(10, -7);
    const c1 = new Vec2(12, -10);
    const c2 = new Vec2(12, 7);
    expect(lineIntersection(s1, s2, c1, c2)[0]).toBeNull();
  });

  it("parallel horizontal lines do not intersect", () => {
    const s1 = new Vec2(11, 0);
    const s2 = new Vec2(-11, 0);
    const c1 = new Vec2(0, 0);
    const c2 = new Vec2(1, 0);
    expect(lineIntersection(s1, s2, c1, c2)[0]).toBeNull();
  });

  it("collinear lines do not intersect", () => {
    const s1 = new Vec2(0, 0);
    const s2 = new Vec2(2, 2);
    const c1 = new Vec2(3, 3);
    const c2 = new Vec2(4, 4);
    expect(lineIntersection(s1, s2, c1, c2)[0]).toBeNull();
  });

  it.each([
    [4, 0],
    [0, 4],
    [4, 4],
  ])("coincident lines do not intersect (%d,%d)", (x, y) => {
    const s1 = new Vec2(0, 0);
    const s2 = new Vec2(x, y);
    expect(lineIntersection(s1, s2, s1, s2)[0]).toBeNull();
  });

  it("virtual intersection is not an intersection", () => {
    const s1 = new Vec2(0, 0);
    const s2 = new Vec2(4, 4);
    const c1 = new Vec2(3, 2);
    const c2 = new Vec2(5, 0);
    expect(lineIntersection(s1, s2, c1, c2)[0]).toBeNull();
  });

  it("issue 128", () => {
    const s1 = new Vec2(175.0, 5.0);
    const s2 = new Vec2(175.0, 50.0);
    const c1 = new Vec2(-10.1231, 30.1235);
    const c2 = new Vec2(300.2344, 30.1235);
    const point = lineIntersection(s1, s2, c1, c2)[0]!;
    expect(point.isclose(new Vec2(175.0, 30.1235))).toBe(true);
  });

  it("issue 664", () => {
    const s1 = new Vec2(16399619.87946683, -199438.8133075837);
    const s2 = new Vec2(16399700.34999472, -199438.8133075837);
    const c1 = new Vec2(16399659.76235549, -199423.8133075837);
    const c2 = new Vec2(16399659.76235549, -199463.8133075837);
    const point = lineIntersection(s1, s2, c1, c2)[0]!;
    expect(
      point.isclose(new Vec2(16399659.76235549, -199438.8133075837)),
    ).toBe(true);
  });
});

const rect = (): Vec2[] => Vec2.list([[-1, -1], [1, -1], [1, 1], [-1, 1]]);
const overlapping = (): Vec2[] =>
  Vec2.list([[0, 0], [2, 0], [2, 2], [0, 2]]);
const inside = (): Vec2[] =>
  Vec2.list([[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]]);
const outside = (): Vec2[] =>
  Vec2.list([[2, 2], [3, 2], [3, 3], [2, 3]]);

const UNION_OVERLAPPING = Vec2.list([
  [-1, -1],
  [1, -1],
  [1, 0],
  [2, 0],
  [2, 2],
  [0, 2],
  [0, 1],
  [-1, 1],
]);

describe("TestBooleanUnion", () => {
  it("overlapping polygons are united", () => {
    const polygons = greinerHormannUnion(rect(), overlapping());
    expect(polygons.length).toBe(1);
    const result = polygons[0]!;
    expect(result.length).toBe(9);
    expect(result[0]!.isclose(result[result.length - 1]!)).toBe(true);
    expect(sameVertexSet(UNION_OVERLAPPING, result)).toBe(true);
  });

  it("vertex order is not important", () => {
    const r = rect();
    r.reverse();
    let result = greinerHormannUnion(r, overlapping())[0]!;
    expect(sameVertexSet(UNION_OVERLAPPING, result)).toBe(true);

    const o = overlapping();
    o.reverse();
    result = greinerHormannUnion(r, o)[0]!;
    expect(sameVertexSet(UNION_OVERLAPPING, result)).toBe(true);
  });

  it("a polygon inside another polygon is ignored", () => {
    expect(greinerHormannUnion(rect(), inside()).length).toBe(0);
  });

  it("a failed union returns an empty list", () => {
    expect(greinerHormannUnion(rect(), outside()).length).toBe(0);
  });

  it("disconnected polygons cannot be united", () => {
    expect(greinerHormannUnion(rect(), circle(16, 3)).length).toBe(0);
  });

  it("overlapping but collinear edges cannot be united", () => {
    const offset = new Vec2(1.5, 0);
    const rect2 = rect().map((v) => offset.add(v));
    expect(greinerHormannUnion(rect(), rect2).length).toBe(0);
  });

  it("polygons with a shared edge cannot be united", () => {
    const offset = new Vec2(2, 0);
    const rect2 = rect().map((v) => offset.add(v));
    expect(greinerHormannUnion(rect(), rect2).length).toBe(0);
  });
});

const DIFF_OVERLAPPING = [
  new Vec2(-1, -1),
  new Vec2(1, -1),
  new Vec2(1, 0),
  new Vec2(0, 0),
  new Vec2(0, 1),
  new Vec2(-1, 1),
];

describe("TestBooleanDifference", () => {
  it("difference of overlapping polygons", () => {
    const polygons = greinerHormannDifference(rect(), overlapping());
    expect(polygons.length).toBe(1);
    const result = polygons[0]!;
    expect(result.length).toBe(7);
    expect(result[0]!.isclose(result[result.length - 1]!)).toBe(true);
    expect(sameVertexSet(DIFF_OVERLAPPING, result)).toBe(true);
  });

  it("polygon inside polygon", () => {
    expect(greinerHormannDifference(rect(), inside()).length).toBe(0);
  });

  it("polygon inside polygon reverse difference", () => {
    expect(greinerHormannDifference(inside(), rect()).length).toBe(0);
  });

  it("polygon outside polygon", () => {
    expect(greinerHormannDifference(rect(), outside()).length).toBe(0);
  });
});

const INTERSECT_OVERLAPPING = [
  new Vec2(0, 0),
  new Vec2(1, 0),
  new Vec2(1, 1),
  new Vec2(0, 1),
];

describe("TestBooleanIntersection", () => {
  it("intersection of overlapping polygons", () => {
    const polygons = greinerHormannIntersection(rect(), overlapping());
    expect(polygons.length).toBe(1);
    const result = polygons[0]!;
    expect(result.length).toBe(5);
    expect(result[0]!.isclose(result[result.length - 1]!)).toBe(true);
    expect(sameVertexSet(INTERSECT_OVERLAPPING, result)).toBe(true);
  });

  it("polygon inside polygon", () => {
    expect(greinerHormannIntersection(rect(), inside()).length).toBe(0);
  });

  it("polygon outside polygon", () => {
    expect(greinerHormannIntersection(rect(), outside()).length).toBe(0);
  });
});

const DATA_1094 = [
  Vec2.list([
    [-18.900001889999952, 1450.7000002308125],
    [-18.900001889999952, 1470.7351470734998],
    [1278.90012789, 1470.7351470734998],
    [1278.90012789, 1450.70001562087],
    [1503.6001841952093, 1450.7000156208703],
    [1503.6001841952093, 1388.3850000081884],
    [1503.6001841952093, 1388.3850000081884],
    [1647.3246376764234, 1388.3850000081884],
    [1647.3246376764234, 1548.1475422037274],
    [1831.0471719722357, 1548.1475422037274],
    [1831.0471719722357, 1388.3850000081884],
    [1831.0471719722357, 1388.3850000081884],
    [1980.6216566984945, 1388.3850000081884],
    [1980.6216566984945, 1224.6149999918116],
    [1831.0471719722357, 1224.6149999918116],
    [1831.0471719722357, 1160.3525263520064],
    [1647.3246376764234, 1160.3525263520064],
    [1647.3246376764234, 1160.3525263520064],
    [1647.3246376764234, 1224.6149999918116],
    [1647.3246376764234, 1224.6149999918116],
    [1503.6001841952093, 1224.6149999918116],
    [1503.6001841952093, 1162.2999997691875],
    [1278.90012789, 1162.2999997691877],
    [1278.90012789, 1162.2999997691877],
    [1278.90012789, 286.7000156208702],
    [1503.6001841952093, 286.70001562087026],
    [1503.6001841952093, 224.3850000081885],
    [1503.6001841952093, 224.3850000081885],
    [1647.3246376764234, 224.3850000081885],
    [1647.3246376764234, 384.1475422037275],
    [1831.0471719722357, 384.1475422037275],
    [1831.0471719722357, 224.3850000081885],
    [1831.0471719722357, 224.3850000081885],
    [1980.6216566984945, 224.3850000081885],
    [1980.6216566984945, 60.61499999181149],
    [1831.0471719722357, 60.614999991811544],
    [1831.0471719722357, -3.6474736479937064],
    [1647.3246376764234, -3.6474736479937064],
    [1647.3246376764234, -3.6474736479937064],
    [1647.3246376764234, 60.61499999181149],
    [1647.3246376764234, 60.61499999181149],
    [1503.6001841952093, 60.61499999181149],
    [1503.6001841952093, -1.7000002308124635],
    [1278.90012789, -1.7000002308124635],
    [1278.90012789, -1.7000002308124635],
    [1278.90012789, -21.735002173499993],
    [-18.900001890000045, -21.735002173499993],
    [-18.900001890000045, -21.735002173499993],
    [-18.900001890000045, -1.7000156208705448],
    [-243.6001841952094, -1.7000156208702606],
    [-243.6001841952094, -1.7000156208702606],
    [-243.6001841952094, 60.61499999181149],
    [-243.6001841952094, 60.61499999181149],
    [-237.7502641782885, 60.61499999181149],
    [-237.7502641782885, 224.3850000081885],
    [-243.6001841952094, 224.3850000081885],
    [-243.6001841952094, 286.70000023081246],
    [-18.900001890000027, 286.7000002308125],
    [-18.900001890000027, 286.7000002308125],
    [-18.90000188999997, 1162.2999843791297],
    [-243.6001841952094, 1162.2999843791297],
    [-243.6001841952094, 1162.2999843791297],
    [-243.6001841952094, 1450.7000002308125],
    [-18.900001889999952, 1450.7000002308125],
  ]),
  Vec2.list([
    [-392.2502641782885, 1224.6149999918116],
    [-237.7502641782885, 1224.6149999918116],
    [-237.7502641782885, 1388.3850000081884],
    [-392.2502641782885, 1388.3850000081884],
    [-392.2502641782885, 1224.6149999918116],
  ]),
];

it("issue 1094 is_inside_polygon function was incorrect", () => {
  const data = DATA_1094;
  const boxExpected = new BoundingBox2d([...data[0]!, ...data[1]!]);
  const result = greinerHormannUnion(data[0]!, data[1]!);

  expect(result.length).toBe(1);
  const boxResult = new BoundingBox2d(result[0]!);
  expect(boxResult.extmin.isclose(boxExpected.extmin)).toBe(true);
  expect(boxResult.extmax.isclose(boxExpected.extmax)).toBe(true);
});
