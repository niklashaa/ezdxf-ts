// Ported from ezdxf/tests/test_06_math/test_658_bevel_tools.py
//
// PORT: this upstream test file mixes two modules. `inscribe_circle_tangent_length`
// and `bending_angle` live in ezdxf.math.construct3d (ported here). The chamfer /
// chamfer2 / fillet / polygonal_fillet tools live in ezdxf.path.tools (unported,
// phase 5) — those describe-blocks are skipped with a reason.
import { describe, it, expect } from "vitest";
import { X_AXIS, Y_AXIS, Z_AXIS, Vec3 } from "../../src/math/vector";
import {
  inscribeCircleTangentLength,
  bendingAngle,
} from "../../src/math/construct3d";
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

// Chamfer / fillet tools live in ezdxf.path.tools (unported, phase 5).
describe.skip("Chamfer — needs ezdxf.path.tools, phase 5", () => {});
describe.skip("Chamfer2 — needs ezdxf.path.tools, phase 5", () => {});
describe.skip("Fillet — needs ezdxf.path.tools, phase 5", () => {});
describe.skip("PolygonalFillet — needs ezdxf.path.tools, phase 5", () => {});
