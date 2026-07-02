// Ported from ezdxf/tests/test_06_math/test_658_bevel_tools.py
//
// PORT: this upstream test file mixes two modules. `inscribe_circle_tangent_length`
// and `bending_angle` live in ezdxf.math.construct3d; the chamfer / chamfer2 /
// fillet / polygonal_fillet tools live in ezdxf.path.tools.
import { describe, it, expect } from "vitest";
import { X_AXIS, Y_AXIS, Z_AXIS, Vec3 } from "../../src/math/vector";
import {
  inscribeCircleTangentLength,
  bendingAngle,
} from "../../src/math/construct3d";
import { closeVectors } from "../../src/math/index.js";
import {
  chamfer,
  chamfer2,
  fillet,
  polygonalFillet,
} from "../../src/path/tools.js";
import { expectApprox } from "../helpers";

describe("InscribeCircle", () => {
  it.each<[Vec3, Vec3, number]>([
    [X_AXIS, Y_AXIS, 0.0], // Radius = 0
    [X_AXIS, X_AXIS, 1.0], // colinear directions
    [X_AXIS, X_AXIS.negate(), 1.0], // opposite colinear directions
  ])("returns zero for invalid input", (d1, d2, r) => {
    expect(inscribeCircleTangentLength(d1, d2, r)).toBe(0.0);
  });

  const axisPairs: [Vec3, Vec3][] = [
    [X_AXIS, Y_AXIS],
    [X_AXIS, Z_AXIS],
    [Y_AXIS, X_AXIS],
    [Y_AXIS, Z_AXIS],
  ];
  const radii = [1.0, -1.0, 2.0, -2.0];
  for (const r of radii) {
    for (const [ax1, ax2] of axisPairs) {
      it(`90 deg directions r=${r}`, () => {
        expectApprox(inscribeCircleTangentLength(ax1, ax2, r), Math.abs(r));
      });
    }
  }

  it("45 deg direction", () => {
    expectApprox(
      inscribeCircleTangentLength(X_AXIS, new Vec3(1, 1, 0), 1.0),
      2.41421356237309515,
    );
  });
});

describe("bending_angle", () => {
  it("bending angle", () => {
    const pi2 = Math.PI / 2.0;
    const a = X_AXIS;
    expectApprox(bendingAngle(a, Y_AXIS, Z_AXIS), pi2);
    expectApprox(bendingAngle(a, Y_AXIS, Z_AXIS.negate()), -pi2);
    expectApprox(bendingAngle(a, Z_AXIS, Y_AXIS), -pi2);
    expectApprox(bendingAngle(a, Z_AXIS, Y_AXIS.negate()), pi2);
    const b = new Vec3(0, 1, 1);
    const normal = a.cross(b);
    expectApprox(bendingAngle(a, b, normal), pi2);
    expectApprox(bendingAngle(a, b, normal.negate()), -pi2);
  });
});

describe("Chamfer", () => {
  it("requires three points", () => {
    expect(() => chamfer([new Vec3(), new Vec3()], 1.0)).toThrow();
  });

  it.each([
    ["180deg", Vec3.list([[0, 0], [5, 0], [10, 0]])],
    ["360deg", Vec3.list([[0, 0], [5, 0], [0, 0]])],
  ])("colinear points are ignored (%s)", (_id, points) => {
    const p = chamfer(points, 1.0);
    expect(closeVectors(points, [...p.flattening(0)])).toBe(true);
  });

  it("one chamfer", () => {
    const p = chamfer(Vec3.list([[0, 0], [5, 0], [5, 5]]), 1.0);
    const points = [...p.flattening(0)];
    expect(points[0]!.isclose([0, 0])).toBe(true);
    expect(points[1]!.isclose([4.292893218813452, 0])).toBe(true);
    expect(points[2]!.isclose([5, 0.7071067811865475])).toBe(true);
    expect(points[3]!.isclose([5, 5])).toBe(true);
    expect(points.length).toBe(4);
  });

  it("two chamfers", () => {
    const p = chamfer(Vec3.list([[0, 0], [5, 0], [5, 5], [10, 5]]), 1.0);
    const points = [...p.flattening(0)];
    expect(points[3]!.isclose([5, 4.292893218813452])).toBe(true);
    expect(points[4]!.isclose([5.7071067811865475, 5])).toBe(true);
    expect(points[5]!.isclose([10, 5])).toBe(true);
    expect(points.length).toBe(6);
  });
});

describe("Chamfer2", () => {
  it("requires three points", () => {
    expect(() => chamfer2([new Vec3(), new Vec3()], 1.0, 1.0)).toThrow();
  });

  it.each([
    ["180deg", Vec3.list([[0, 0], [5, 0], [10, 0]])],
    ["360deg", Vec3.list([[0, 0], [5, 0], [0, 0]])],
  ])("colinear points are ignored (%s)", (_id, points) => {
    const p = chamfer2(points, 1.0, 1.0);
    expect(closeVectors(points, [...p.flattening(0)])).toBe(true);
  });

  it("one chamfer", () => {
    const p = chamfer2(Vec3.list([[0, 0], [5, 0], [5, 5]]), 1.0, 1.0);
    const points = [...p.flattening(0)];
    expect(points[0]!.isclose([0, 0])).toBe(true);
    expect(points[1]!.isclose([4, 0])).toBe(true);
    expect(points[2]!.isclose([5, 1])).toBe(true);
    expect(points[3]!.isclose([5, 5])).toBe(true);
    expect(points.length).toBe(4);
  });

  it("two chamfers", () => {
    const p = chamfer2(Vec3.list([[0, 0], [5, 0], [5, 5], [10, 5]]), 0.5, 0.5);
    const points = [...p.flattening(0)];
    expect(points[0]!.isclose([0, 0])).toBe(true);
    expect(points[1]!.isclose([4.5, 0])).toBe(true);
    expect(points[2]!.isclose([5, 0.5])).toBe(true);
    expect(points[3]!.isclose([5, 4.5])).toBe(true);
    expect(points[4]!.isclose([5.5, 5])).toBe(true);
    expect(points[5]!.isclose([10, 5])).toBe(true);
    expect(points.length).toBe(6);
  });
});

describe("Fillet", () => {
  it("requires three points", () => {
    expect(() => fillet([new Vec3(), new Vec3()], 1.0)).toThrow();
  });

  it.each([
    ["180deg", Vec3.list([[0, 0], [5, 0], [10, 0]])],
    ["360deg", Vec3.list([[0, 0], [5, 0], [0, 0]])],
  ])("colinear points are ignored (%s)", (_id, points) => {
    const p = fillet(points, 1.0);
    expect(closeVectors(points, [...p.flattening(0.1)])).toBe(true);
  });

  it("points for 45 deg", () => {
    const p = fillet(Vec3.list([[-5, 0], [0, 0], [-5, -5]]), 1.0);
    // result is visually checked in CAD application
    expect(
      closeVectors(p.flattening(1, 16), [
        [-5.0, 0.0, 0.0],
        [-2.414213562373095, 0.0, 0.0],
        [-2.338885112974325, -0.0028274449650404843, 0.0],
        [-2.2647391508495334, -0.011198832627437505, 0.0],
        [-2.192024742400491, -0.02494774213810442, 0.0],
        [-2.1209909540289686, -0.04390775264795457, 0.0],
        [-2.0518868521367364, -0.06791244330790133, 0.0],
        [-1.9849615031255663, -0.09679539326885803, 0.0],
        [-1.920463973397228, -0.13039018168173805, 0.0],
        [-1.8586433293534927, -0.1685303876974547, 0.0],
        [-1.7997486373961311, -0.2110495904669214, 0.0],
        [-1.744028963926914, -0.25778136914105143, 0.0],
        [-1.6917333753476123, -0.3085593028707582, 0.0],
        [-1.6431109380599964, -0.36321697080695503, 0.0],
        [-1.5984107184658374, -0.42158795210055533, 0.0],
        [-1.5578817829669058, -0.4835058259024724, 0.0],
        [-1.5217731979649725, -0.5488041713636196, 0.0],
        [-1.4903340298618082, -0.6173165676349102, 0.0],
        [-1.46411929882365, -0.687992996594291, 0.0],
        [-1.4434790212617288, -0.7596985247840479, 0.0],
        [-1.428354757945307, -0.832139358351603, 0.0],
        [-1.418688069643647, -0.9050217034443786, 0.0],
        [-1.4144205171260105, -0.9780517662097967, 0.0],
        [-1.4154936611616598, -1.0509357527952796, 0.0],
        [-1.421849062519857, -1.1233798693482493, 0.0],
        [-1.4334282819698645, -1.1950903220161282, 0.0],
        [-1.4501728802809442, -1.2657733169463383, 0.0],
        [-1.4720244182223583, -1.3351350602863021, 0.0],
        [-1.498924456563369, -1.4028817581834412, 0.0],
        [-1.5308145560732387, -1.4687196167851782, 0.0],
        [-1.5676362775212291, -1.5323548422389353, 0.0],
        [-1.6093311816766027, -1.593493640692134, 0.0],
        [-1.6558408293086213, -1.6518422182921977, 0.0],
        [-1.7071067811865475, -1.7071067811865475, 0.0],
        [-5.0, -5.0, 0.0],
      ]),
    ).toBe(true);
  });

  it("points for 135 deg", () => {
    const p = fillet(Vec3.list([[-5, 0], [0, 0], [-5, 5]]), 1.0);
    // result is visually checked in CAD application
    expect(
      closeVectors(p.flattening(1, 16), [
        [-5.0, 0.0, 0.0],
        [-2.414213562373095, 0.0, 0.0],
        [-2.338885112974325, 0.0028274449650404843, 0.0],
        [-2.2647391508495334, 0.011198832627437505, 0.0],
        [-2.192024742400491, 0.02494774213810442, 0.0],
        [-2.1209909540289686, 0.04390775264795457, 0.0],
        [-2.0518868521367364, 0.06791244330790133, 0.0],
        [-1.9849615031255663, 0.09679539326885803, 0.0],
        [-1.920463973397228, 0.13039018168173805, 0.0],
        [-1.8586433293534927, 0.1685303876974547, 0.0],
        [-1.7997486373961311, 0.2110495904669214, 0.0],
        [-1.744028963926914, 0.25778136914105143, 0.0],
        [-1.6917333753476123, 0.3085593028707582, 0.0],
        [-1.6431109380599964, 0.36321697080695503, 0.0],
        [-1.5984107184658374, 0.42158795210055533, 0.0],
        [-1.5578817829669058, 0.4835058259024724, 0.0],
        [-1.5217731979649725, 0.5488041713636196, 0.0],
        [-1.4903340298618082, 0.6173165676349102, 0.0],
        [-1.46411929882365, 0.687992996594291, 0.0],
        [-1.4434790212617288, 0.7596985247840479, 0.0],
        [-1.428354757945307, 0.832139358351603, 0.0],
        [-1.418688069643647, 0.9050217034443786, 0.0],
        [-1.4144205171260105, 0.9780517662097967, 0.0],
        [-1.4154936611616598, 1.0509357527952796, 0.0],
        [-1.421849062519857, 1.1233798693482493, 0.0],
        [-1.4334282819698645, 1.1950903220161282, 0.0],
        [-1.4501728802809442, 1.2657733169463383, 0.0],
        [-1.4720244182223583, 1.3351350602863021, 0.0],
        [-1.498924456563369, 1.4028817581834412, 0.0],
        [-1.5308145560732387, 1.4687196167851782, 0.0],
        [-1.5676362775212291, 1.5323548422389353, 0.0],
        [-1.6093311816766027, 1.593493640692134, 0.0],
        [-1.6558408293086213, 1.6518422182921977, 0.0],
        [-1.7071067811865475, 1.7071067811865475, 0.0],
        [-5.0, 5.0, 0.0],
      ]),
    ).toBe(true);
  });
});

describe("PolygonalFillet", () => {
  it("requires three points", () => {
    expect(() => polygonalFillet([new Vec3(), new Vec3()], 1.0)).toThrow();
  });

  it.each([
    ["180deg", Vec3.list([[0, 0], [5, 0], [10, 0]])],
    ["360deg", Vec3.list([[0, 0], [5, 0], [0, 0]])],
  ])("colinear points are ignored (%s)", (_id, points) => {
    const p = polygonalFillet(points, 1.0);
    expect(closeVectors(points, [...p.flattening(0)])).toBe(true);
  });

  it.each([
    [0, 3],
    [1, 3],
    [4, 3],
    [16, 4 + 2],
    [32, 8 + 2],
  ])("for required segment count (count=%d)", (count, expected) => {
    const p = polygonalFillet(Vec3.list([[0, 0], [5, 0], [5, 5]]), 1, count);
    // min line segment count is 3
    expect(p.length).toBe(expected);
  });
});
