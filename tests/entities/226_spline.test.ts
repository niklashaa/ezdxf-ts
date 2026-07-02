// Port of upstream/tests/test_02_dxf_graphics/test_226_spline.py
// Copyright (c) 2019-2020 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Spline } from "../../src/entities/spline.js";
import { Circle } from "../../src/entities/circle.js";
import { Arc } from "../../src/entities/arc.js";
import { Ellipse } from "../../src/entities/ellipse.js";
import { Line } from "../../src/entities/line.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";
import { Vec3, Matrix44, requiredKnotValues } from "../../src/math/index.js";

const SPLINE = `0
SPLINE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbSpline
70
0
71
3
72
0
73
0
74
0
`;

function makeSpline(): Spline {
  return Spline.fromText(SPLINE) as Spline;
}

const points: readonly [number, number, number][] = [
  [1.0, 1.0, 0.0],
  [2.5, 3.0, 0.0],
  [4.5, 2.0, 0],
  [6.5, 4.0, 0],
];
const weights: readonly number[] = [1, 2, 3, 4];

function cmpVertices(a: Iterable<Iterable<number>>, b: Iterable<Iterable<number>>): boolean {
  const bl = [...b].map((v) => new Vec3(v as never));
  let i = 0;
  for (const v of a) {
    if (!new Vec3(v as never).isclose(bl[i]!)) return false;
    i += 1;
  }
  return true;
}

/** cmp_tags with abs_tol; returns 0 when equal. */
function cmpTags(result: DXFTag[], expected: DXFTag[], absTol = 1e-6): number {
  if (result.length !== expected.length) return -1;
  let pos = 0;
  for (let i = 0; i < result.length; i++) {
    const r = result[i]!;
    const e = expected[i]!;
    if (r.code !== e.code) return pos;
    if (typeof r.value === "number" && typeof e.value === "number") {
      if (Math.abs(r.value - e.value) > absTol) return pos;
    } else if (r.value !== e.value) {
      return pos;
    }
    pos += 1;
  }
  return 0;
}

it("test registered", () => {
  expect(ENTITY_CLASSES.has("SPLINE")).toBe(true);
});

it("test default init", () => {
  const entity = new Spline();
  expect(entity.dxftype()).toBe("SPLINE");
  expect(entity.dxf.handle).toBeNull();
  expect(entity.dxf.owner).toBeNull();
});

it("test default new", () => {
  const entity = Spline.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: 7,
      flags: 4,
      degree: 4,
      knot_tolerance: 42,
      control_point_tolerance: 43,
      fit_tolerance: 44,
      start_tangent: [1, 2, 3],
      end_tangent: [4, 5, 6],
      extrusion: [7, 8, 9],
    },
  }) as Spline;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect(entity.dxf.flags).toBe(4);
  expect(entity.dxf.degree).toBe(4);
  expect(entity.dxf.knot_tolerance).toBe(42);
  expect(entity.dxf.control_point_tolerance).toBe(43);
  expect(entity.dxf.fit_tolerance).toBe(44);
  expect((entity.dxf.start_tangent as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect((entity.dxf.end_tangent as Vec3).isEqual([4, 5, 6])).toBe(true);
  expect((entity.dxf.extrusion as Vec3).isEqual([7, 8, 9])).toBe(true);
});

it("test load from text", () => {
  const entity = Spline.fromText(SPLINE) as Spline;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
  expect((entity.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true);
  expect(entity.dxf.flags).toBe(0);
  expect(entity.dxf.degree).toBe(3);
  expect(entity.dxf.n_knots).toBe(0);
  expect(entity.dxf.n_control_points).toBe(0);
  expect(entity.dxf.n_fit_points).toBe(0);
});

it("test write dxf", () => {
  const entity = Spline.fromText(SPLINE2) as Spline;
  const collector = new TagCollector();
  entity.exportDxf(collector);
  const expected = basicTagsFromText(SPLINE2);
  expect(cmpTags(collector.tags, expected, 1e-4)).toBe(0);
});

it.each(["start", "end"])("test set tangent: %s", (name) => {
  const spline = makeSpline();
  const attr = name + "_tangent";
  spline.dxf.set(attr, [1, 2, 3]);
  expect((spline.dxf.get(attr) as Vec3).isEqual([1, 2, 3])).toBe(true);
});

it.each(["start", "end"])("test users cant set invalid tangents: %s", (name) => {
  const spline = makeSpline();
  expect(() => spline.dxf.set(name + "_tangent", [0, 0, 0])).toThrow();
});

const SPLINE_INVALID_TANGENT = `0
SPLINE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbSpline
70
0
71
3
72
0
73
0
74
0
12
0
22
0
32
0
13
0
23
0
33
0
`;

it("test ignore invalid tangent values at loading stage", () => {
  const spline = Spline.fromText(SPLINE_INVALID_TANGENT) as Spline;
  expect(spline.dxf.hasattr("start_tangent")).toBe(false);
  expect(spline.dxf.hasattr("end_tangent")).toBe(false);
});

it("test knot values", () => {
  const spline = makeSpline();
  const values = [1, 2, 3, 4, 5, 6, 7];
  spline.knots = values;
  expect(spline.dxf.n_knots).toBe(7);
  expect([...spline.knots]).toEqual(values);
});

it("test weights", () => {
  const spline = makeSpline();
  const w = [1, 2, 3, 4, 5, 6, 7];
  spline.weights = w;
  expect([...spline.weights]).toEqual(w);
});

it("test control points", () => {
  const spline = makeSpline();
  spline.controlPoints = points;
  expect(spline.dxf.n_control_points).toBe(4);
  expect(cmpVertices(spline.controlPoints, points)).toBe(true);
});

it("test fit points", () => {
  const spline = makeSpline();
  spline.fitPoints = points;
  expect(spline.dxf.n_fit_points).toBe(4);
  expect(cmpVertices(spline.fitPoints, points)).toBe(true);
});

it("test set open uniform", () => {
  const spline = makeSpline();
  spline.setOpenUniform(points, 3);
  expect(spline.dxf.degree).toBe(3);
  expect(cmpVertices(spline.controlPoints, points)).toBe(true);
  expect(spline.dxf.n_control_points).toBe(points.length);
  expect(spline.dxf.n_knots).toBe(points.length + (spline.dxf.degree as number) + 1); // n + p + 2
  expect(spline.closed).toBe(false);
});

it("test set uniform", () => {
  const spline = makeSpline();
  spline.setUniform(points, 3);
  expect(spline.dxf.degree).toBe(3);
  expect(cmpVertices(spline.controlPoints, points)).toBe(true);
  expect(spline.dxf.n_control_points).toBe(points.length);
  expect(spline.dxf.n_knots).toBe(points.length + (spline.dxf.degree as number) + 1); // n + p + 2
  expect(spline.closed).toBe(false);
});

it("test set closed", () => {
  const spline = makeSpline();
  // closed spline: first `degree` control points will be repeated at the end
  const degree = 3;
  spline.setClosed(points, degree);
  expect(spline.dxf.degree).toBe(degree);
  expect(spline.dxf.n_control_points).toBe(points.length + degree);
  expect(spline.dxf.n_knots).toBe(spline.controlPoints.length + degree + 1); // n + p + 2
  expect(spline.closed).toBe(true);
});

it("test set open rational", () => {
  const spline = makeSpline();
  spline.setOpenRational(points, weights, 3);
  expect(spline.dxf.degree).toBe(3);
  expect(cmpVertices(spline.controlPoints, points)).toBe(true);
  expect([...spline.weights]).toEqual(weights);
  expect(spline.dxf.n_control_points).toBe(points.length);
  expect(spline.weights.length).toBe(points.length);
  expect(spline.dxf.n_knots).toBe(points.length + (spline.dxf.degree as number) + 1);
  expect(spline.closed).toBe(false);
});

it("test set uniform rational", () => {
  const spline = makeSpline();
  spline.setUniformRational(points, weights, 3);
  expect(spline.dxf.degree).toBe(3);
  expect(cmpVertices(spline.controlPoints, points)).toBe(true);
  expect([...spline.weights]).toEqual(weights);
  expect(spline.dxf.n_control_points).toBe(points.length);
  expect(spline.weights.length).toBe(points.length);
  expect(spline.dxf.n_knots).toBe(points.length + (spline.dxf.degree as number) + 1);
  expect(spline.closed).toBe(false);
});

it("test set closed rational", () => {
  const spline = makeSpline();
  // closed spline: first `degree` control points and weights repeated at end
  const degree = 3;
  spline.setClosedRational(points, weights, degree);
  expect(spline.dxf.degree).toBe(3);
  expect(spline.dxf.n_control_points).toBe(points.length + degree);
  expect(spline.weights.length).toBe(points.length + degree);
  expect(spline.dxf.n_knots).toBe(spline.controlPoints.length + degree + 1);
  expect(spline.closed).toBe(true);
});

describe("modelspace splines", () => {
  const doc = newDoc("R2000");
  const msp = doc.modelspace();

  it("test open spline", () => {
    const spline = msp.addOpenSpline(points, 3);
    expect(spline.dxf.degree).toBe(3);
    expect(cmpVertices(spline.controlPoints, points)).toBe(true);
    expect(spline.dxf.n_control_points).toBe(points.length);
    expect(spline.dxf.n_knots).toBe(points.length + (spline.dxf.degree as number) + 1);
    expect(spline.closed).toBe(false);
  });

  it("test open rational spline", () => {
    const spline = msp.addRationalSpline(points, weights, 3);
    expect(spline.dxf.degree).toBe(3);
    expect(cmpVertices(spline.controlPoints, points)).toBe(true);
    expect([...spline.weights]).toEqual(weights);
    expect(spline.dxf.n_control_points).toBe(points.length);
    expect(spline.weights.length).toBe(points.length);
    expect(spline.dxf.n_knots).toBe(points.length + (spline.dxf.degree as number) + 1);
    expect(spline.closed).toBe(false);
  });
});

it("test spline transform interface", () => {
  const spline = new Spline();
  spline.setUniform([
    [1, 0, 0],
    [3, 3, 0],
    [6, 0, 1],
  ]);
  spline.dxf.start_tangent = new Vec3(1, 0, 0);
  spline.dxf.end_tangent = new Vec3(2, 0, 0);
  spline.dxf.extrusion = new Vec3(3, 0, 0);
  spline.transform(Matrix44.translate(1, 2, 3));
  expect([...spline.controlPoints.at(0)]).toEqual([2, 2, 3]);
  // direction vectors are not transformed by translation
  expect((spline.dxf.start_tangent as Vec3).isEqual([1, 0, 0])).toBe(true);
  expect((spline.dxf.end_tangent as Vec3).isEqual([2, 0, 0])).toBe(true);
  expect((spline.dxf.extrusion as Vec3).isEqual([3, 0, 0])).toBe(true);
});

it("test from circle", () => {
  const spline = Spline.fromArc(
    Circle.new({
      dxfattribs: { center: [1, 1], radius: 2, layer: "circle" },
    }) as Circle,
  );
  expect(spline.dxf.handle).toBeNull();
  expect(spline.dxf.owner).toBeNull();
  expect(spline.dxf.layer).toBe("circle");
  expect(spline.dxf.degree).toBe(2);
  expect(spline.controlPoints.length > 2).toBe(true);
  expect(spline.weights.length > 2).toBe(true);
  expect(spline.fitPoints.length).toBe(0);
  expect(spline.knots.length).toBe(
    requiredKnotValues(spline.controlPoints.length, (spline.dxf.degree as number) + 1),
  );
});

it("test from arc", () => {
  const spline = Spline.fromArc(
    Arc.new({
      dxfattribs: {
        center: [1, 1],
        radius: 2,
        start_angle: 30, // degrees
        end_angle: 150,
        layer: "arc",
      },
    }) as Arc,
  );
  expect(spline.dxf.layer).toBe("arc");
  expect(spline.dxf.degree).toBe(2);
  expect(spline.controlPoints.length > 2).toBe(true);
  expect(spline.weights.length > 2).toBe(true);
  expect(spline.fitPoints.length).toBe(0);
  expect(spline.knots.length).toBe(
    requiredKnotValues(spline.controlPoints.length, (spline.dxf.degree as number) + 1),
  );
});

it("test from ellipse", () => {
  const spline = Spline.fromArc(
    Ellipse.new({
      dxfattribs: {
        center: [1, 1],
        major_axis: [2, 0],
        ratio: 0.5,
        start_param: 0.5, // radians
        end_param: 3,
        layer: "ellipse",
      },
    }) as Ellipse,
  );
  expect(spline.dxf.layer).toBe("ellipse");
  expect(spline.dxf.degree).toBe(2);
  expect(spline.controlPoints.length > 2).toBe(true);
  expect(spline.weights.length > 2).toBe(true);
  expect(spline.fitPoints.length).toBe(0);
  expect(spline.knots.length).toBe(
    requiredKnotValues(spline.controlPoints.length, (spline.dxf.degree as number) + 1),
  );
});

it("test from line with type error", () => {
  expect(() => Spline.fromArc(Line.new() as Line)).toThrow(TypeError);
});

const SPLINE2 = `  0
SPLINE
  5
95
330
1F
100
AcDbEntity
  8
0
100
AcDbSpline
210
0.0
220
0.0
230
1.0
 70
  1064
 71
     3
 72
    13
 73
     9
 74
     7
 42
0.000000001
 43
0.0000000001
 44
0.0
 40
0.0
 40
0.0
 40
0.0
 40
0.0
 40
127.1219886565656
 40
245.5280695814911
 40
411.2748644222964
 40
568.8185091687602
 40
643.1421258730084
 40
742.177473098128
 40
742.177473098128
 40
742.177473098128
 40
742.177473098128
 10
226.0
 20
276.0
 30
0.0
 10
175.2490432562881
 20
266.5994639691058
 30
0.0
 10
77.22678471247674
 20
248.4429240259472
 30
0.0
 10
139.5678769445405
 20
69.31979038269674
 30
0.0
 10
292.532981827299
 20
56.54395007082465
 30
0.0
 10
442.5199073432509
 20
34.24994434874142
 30
0.0
 10
505.7887841571028
 20
159.181589221269
 30
0.0
 10
446.0991144985865
 20
192.7966266652906
 30
0.0
 10
412.0
 20
212.0
 30
0.0
 11
226.0
 21
276.0
 31
0.0
 11
110.0
 21
224.0
 31
0.0
 11
142.0
 21
110.0
 31
0.0
 11
298.0
 21
54.0
 31
0.0
 11
454.0
 21
76.0
 31
0.0
 11
484.0
 21
144.0
 31
0.0
 11
412.0
 21
212.0
 31
0.0
`;
