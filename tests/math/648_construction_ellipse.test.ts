// Ported from ezdxf/tests/test_06_math/test_648_construction_ellipse.py
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import { ConstructionEllipse, angleToParam } from "../../src/math/ellipse.js";
import { isClose } from "../../src/python.js";
import { new as newDoc } from "../../src/filemanagement.js";

const TAU = 2.0 * Math.PI;
const radians = (deg: number): number => (deg * Math.PI) / 180.0;

/** np.linspace(start, stop, num) with endpoint=True. */
function linspace(start: number, stop: number, num: number): number[] {
  if (num <= 0) return [];
  if (num === 1) return [start];
  const step = (stop - start) / (num - 1);
  const out: number[] = [];
  for (let i = 0; i < num - 1; i++) {
    out.push(start + step * i);
  }
  out.push(stop);
  return out;
}

function nonZeroRandom(limit = 10): number {
  const sign = Math.random() < 0.5 ? 1 : -1;
  return (0.001 + Math.random() * (limit - 0.001)) * sign;
}

function uniform(a: number, b: number): number {
  return a + Math.random() * (b - a);
}

describe("ConstructionEllipse", () => {
  it("default init", () => {
    const e = new ConstructionEllipse();
    expect(e.center.isEqual([0, 0, 0])).toBe(true);
    expect(e.majorAxis.isEqual([1, 0, 0])).toBe(true);
    expect(e.minorAxis.isEqual([0, 1, 0])).toBe(true);
    expect(e.extrusion.isEqual([0, 0, 1])).toBe(true);
    expect(e.ratio).toBe(1.0);
    expect(e.startParam).toBe(0);
    expect(e.endParam).toBe(TAU);
  });

  it("dxfattribs", () => {
    const e = new ConstructionEllipse();
    const attribs = e.dxfattribs();
    expect((attribs.center as Vec3).isEqual([0, 0, 0])).toBe(true);
    expect((attribs.major_axis as Vec3).isEqual([1, 0, 0])).toBe(true);
    expect("minor_axis" in attribs).toBe(false);
    expect((attribs.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true);
    expect(attribs.ratio).toBe(1.0);
    expect(attribs.start_param).toBe(0);
    expect(attribs.end_param).toBe(TAU);
  });

  it("get start and end vertex", () => {
    const ellipse = new ConstructionEllipse(
      [1, 2, 3],
      [4, 3, 0],
      [0, 0, -1],
      0.7,
      Math.PI / 2,
      Math.PI,
    );

    const [start, end] = [
      ...ellipse.vertices([ellipse.startParam, ellipse.endParam]),
    ];
    // test values from BricsCAD
    expect(start!.isclose(new Vec3(3.1, -0.8, 3), 1e-9, 1e-6)).toBe(true);
    expect(end!.isclose(new Vec3(-3, -1, 3), 1e-9, 1e-6)).toBe(true);

    // for convenience, but vertices() is much more efficient:
    expect(ellipse.startPoint.isclose(new Vec3(3.1, -0.8, 3), 1e-9, 1e-6)).toBe(
      true,
    );
    expect(ellipse.endPoint.isclose(new Vec3(-3, -1, 3), 1e-9, 1e-6)).toBe(true);
  });

  it("from arc", () => {
    const ellipse = ConstructionEllipse.fromArc([2, 2, 2], 3);
    expect(ellipse.center.isEqual([2, 2, 2])).toBe(true);
    expect(ellipse.majorAxis.isEqual([3, 0, 0])).toBe(true);
    expect(ellipse.ratio).toBe(1);
    expect(ellipse.startParam).toBe(0);
    expect(isClose(ellipse.endParam, TAU)).toBe(true);
  });

  it("swap axis full ellipse", () => {
    const ellipse = new ConstructionEllipse([0, 0, 0], [5, 0, 0], undefined, 2);
    expect(ellipse.minorAxis.isclose([0, 10, 0])).toBe(true);

    ellipse.swapAxis();
    expect(ellipse.ratio).toBe(0.5);
    expect(ellipse.majorAxis.isEqual([0, 10, 0])).toBe(true);
    expect(ellipse.minorAxis.isEqual([-5, 0, 0])).toBe(true);
    expect(ellipse.startParam).toBe(0);
    expect(ellipse.endParam).toBe(Math.PI * 2);
  });

  it("swap axis half ellipse", () => {
    const ellipse = new ConstructionEllipse(
      [0, 0, 0],
      [5, 0, 0],
      undefined,
      2,
      Math.PI / 2.0,
      (Math.PI / 2.0) * 3.0,
    );
    expect(ellipse.minorAxis.isclose([0, 10, 0])).toBe(true);

    ellipse.swapAxis();
    expect(ellipse.ratio).toBe(0.5);
    expect(ellipse.majorAxis.isEqual([0, 10, 0])).toBe(true);
    expect(ellipse.minorAxis.isEqual([-5, 0, 0])).toBe(true);
    expect(ellipse.startParam).toBe(0);
    expect(ellipse.endParam).toBe(Math.PI);
  });

  it("swap axis arbitrary params", () => {
    const randomTestsCount = 100;
    for (let i = 0; i < randomTestsCount; i++) {
      const ellipse = new ConstructionEllipse(
        undefined,
        [nonZeroRandom(), nonZeroRandom(), 0],
        [0, 0, Math.random() < 0.5 ? 1 : -1],
        2,
        uniform(0, TAU),
        uniform(0, TAU),
      );
      // Test if coordinates of start- and end point stay at the same location
      // before and after swapping axis.
      const startPoint = ellipse.startPoint;
      const endPoint = ellipse.endPoint;
      const minorAxis = ellipse.minorAxis;
      ellipse.swapAxis();
      expect(ellipse.majorAxis.isclose(minorAxis, 1e-9, 1e-9)).toBe(true);
      expect(ellipse.startPoint.isclose(startPoint, 1e-9, 1e-9)).toBe(true);
      expect(ellipse.endPoint.isclose(endPoint, 1e-9, 1e-9)).toBe(true);
    }
  });

  it("params", () => {
    const count = 9;
    const e = new ConstructionEllipse(
      undefined,
      undefined,
      undefined,
      1,
      Math.PI / 2,
      -Math.PI / 2,
    );
    const params = [...e.params(count)];
    const expected = linspace(Math.PI / 2, (Math.PI / 2.0) * 3.0, count);
    expect(params).toEqual(expected);
  });

  it("angle to param", () => {
    const randomTestsCount = 100;

    let angle = 1.23;
    expect(isClose(angleToParam(1.0, angle), angle)).toBe(true);

    angle = 1.23 + Math.PI / 2;
    expect(isClose(angleToParam(1.0, angle), angle)).toBe(true);

    angle = 1.23 + Math.PI;
    expect(isClose(angleToParam(1.0, angle), angle)).toBe(true);

    angle = 1.23 + (3 * Math.PI) / 2;
    expect(isClose(angleToParam(1.0, angle), angle)).toBe(true);

    angle = Math.PI / 2 + 1e-15;
    expect(isClose(angleToParam(1.0, angle), angle)).toBe(true);

    for (let i = 0; i < randomTestsCount; i++) {
      const ratio = uniform(1e-6, 1);
      angle = uniform(0, TAU);
      const param = angleToParam(ratio, angle);
      const ellipse = new ConstructionEllipse(
        undefined,
        // avoid (0, 0, 0) as major axis
        [nonZeroRandom(), nonZeroRandom(), 0],
        [0, 0, Math.random() < 0.5 ? 1 : -1],
        ratio,
        0,
        param,
      );
      const calculatedAngle = ellipse.extrusion.angleAbout(
        ellipse.majorAxis,
        ellipse.endPoint,
      );
      const calculatedAngleWithoutDirection = ellipse.majorAxis.angleBetween(
        ellipse.endPoint,
      );
      expect(isClose(calculatedAngle, angle, 1e-9, 1e-9)).toBe(true);
      expect(
        isClose(calculatedAngle, calculatedAngleWithoutDirection) ||
          isClose(TAU - calculatedAngle, calculatedAngleWithoutDirection),
      ).toBe(true);
    }
  });

  it("vertices", () => {
    const e = new ConstructionEllipse(
      [3, 3],
      [2, 0],
      undefined,
      0.5,
      0,
      Math.PI * 1.5,
    );
    const params = [...e.params(7)];
    const result: [number, number, number][] = [
      [5.0, 3.0, 0.0],
      [4.414213562373095, 3.7071067811865475, 0.0],
      [3.0, 4.0, 0.0],
      [1.585786437626905, 3.7071067811865475, 0.0],
      [1.0, 3.0, 0.0],
      [1.5857864376269046, 2.2928932188134525, 0.0],
      [3.0, 2.0, 0.0],
    ];
    const verts = [...e.vertices(params)];
    verts.forEach((v, i) => {
      expect(v.isclose(result[i]!)).toBe(true);
    });

    const [v1, v2] = [...e.vertices([0, TAU])];
    expect(v1!.isclose(v2!)).toBe(true);
  });

  it("tangents", () => {
    const e = new ConstructionEllipse(
      [3, 3],
      [2, 0],
      undefined,
      0.5,
      0,
      Math.PI * 1.5,
    );
    const params = [...e.params(7)];
    const result: [number, number, number][] = [
      [0.0, 1.0, 0.0],
      [-0.894427190999916, 0.447213595499958, 0.0],
      [-1.0, 3.061616997868383e-17, 0.0],
      [-0.894427190999916, -0.4472135954999579, 0.0],
      [-2.4492935982947064e-16, -1.0, 0.0],
      [0.8944271909999159, -0.44721359549995804, 0.0],
      [1.0, 0.0, 0.0],
    ];
    const tangents = [...e.tangents(params)];
    tangents.forEach((v, i) => {
      expect(v.isclose(result[i]!)).toBe(true);
    });
  });

  it("params from vertices random", () => {
    const center = Vec3.random(5);
    const majorAxis = Vec3.random(5);
    const extrusion = Vec3.random();
    const ratio = 0.75;
    const e = new ConstructionEllipse(center, majorAxis, extrusion, ratio);

    const params: number[] = [];
    for (let i = 0; i < 20; i++) {
      params.push(uniform(0.0001, TAU - 0.0001));
    }
    const vertices = [...e.vertices(params)];
    const newParams = [...e.paramsFromVertices(vertices)];
    params.forEach((expected, i) => {
      expect(isClose(expected, newParams[i]!)).toBe(true);
    });

    // This creates the same vertex as v1 and v2
    const [v1, v2] = [...e.vertices([0, TAU])];
    expect(v1!.isclose(v2!)).toBe(true);

    // This should create the same param for v1 and v2, but floating point
    // inaccuracy produces unpredictable results:
    const [p1, p2] = [...e.paramsFromVertices([v1!, v2!])];
    expect(isClose(p1!, 0, 1e-9, 1e-9) || isClose(p1!, TAU, 1e-9, 1e-9)).toBe(
      true,
    );
    expect(isClose(p2!, 0, 1e-9, 1e-9) || isClose(p2!, TAU, 1e-9, 1e-9)).toBe(
      true,
    );
  });

  it("to ocs", () => {
    const e = new ConstructionEllipse().toOcs();
    expect(e.center.isEqual([0, 0, 0])).toBe(true);
  });

  it.each([
    // known tests from ARC
    [0, 180, 0.35, 3],
    [0, 180, 0.1, 5],
    [270, 90, 0.1, 5], // start angle > end angle
    [90, -90, 0.1, 5],
    [0, 0, 0.1, 0], // angle span 0 works but yields nothing
    [-45, -45, 0.1, 0],
  ])("flattening s=%s e=%s distance=%s", (s, e, distance, count) => {
    const ellipse = new ConstructionEllipse(
      undefined,
      undefined,
      undefined,
      1,
      radians(s),
      radians(e),
    );
    expect([...ellipse.flattening(distance, 2)].length).toBe(count);
  });

  it("flattening ellipse", () => {
    // Visually checked in BricsCAD:
    const e = new ConstructionEllipse([0, 0, 0], [3, 0], undefined, 0.25);
    expect([...e.flattening(0.1)].length).toBe(13);
    expect([...e.flattening(0.01)].length).toBe(37);
  });

  // PORT: no upstream test exists for ConstructionEllipse.add_to_layout;
  // hand-written to exercise the ported `addToLayout`.
  it("add to layout creates an ELLIPSE entity in the layout", () => {
    const msp = newDoc().modelspace();
    // (center, majorAxis, extrusion, ratio, startParam, endParam)
    const e = new ConstructionEllipse([1, 2, 0], [3, 0], [0, 0, 1], 0.5, 0, Math.PI);
    const ellipse = e.addToLayout(msp);
    expect(ellipse.dxftype()).toBe("ELLIPSE");
    expect(msp.has(ellipse)).toBe(true);
    const center = new Vec3(ellipse.dxf.get("center") as Vec3);
    const major = new Vec3(ellipse.dxf.get("major_axis") as Vec3);
    expect(center.isclose([1, 2, 0])).toBe(true);
    expect(major.isclose([3, 0, 0])).toBe(true);
    expect(ellipse.dxf.get("ratio")).toBeCloseTo(0.5);
    expect(ellipse.dxf.get("start_param")).toBeCloseTo(0);
    expect(ellipse.dxf.get("end_param")).toBeCloseTo(Math.PI);
  });

  // PORT: add_to_layout swaps axis when ratio > 1 (via dxfattribs()), so the
  // stored ratio is always in (0, 1].
  it("add to layout swaps axis when ratio exceeds 1", () => {
    const msp = newDoc().modelspace();
    const e = new ConstructionEllipse([0, 0, 0], [2, 0], [0, 0, 1], 2.0);
    const ellipse = e.addToLayout(msp);
    expect(ellipse.dxf.get("ratio") as number).toBeLessThanOrEqual(1.0);
  });
});
