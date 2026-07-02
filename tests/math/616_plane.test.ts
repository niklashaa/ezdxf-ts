// Ported from ezdxf/tests/test_06_math/test_616_plane.py
//
// PORT: upstream imports `ezdxf.render.forms.square` and `ezdxf.math.BoundingBox`
// (both unported). `square(center=True)` is a trivial fixture inlined below; the
// BoundingBox usages are replaced by a local `extents()` min/max helper.
import { describe, it, expect } from "vitest";
import { Vec3, X_AXIS, Z_AXIS } from "../../src/math/vector";
import { Plane, splitPolygonByPlane } from "../../src/math/construct3d";

// ezdxf.render.forms.square(center=True), default size = 1.0
function squareCentered(size = 1.0): Vec3[] {
  const a = size / 2.0;
  return [
    new Vec3(-a, -a),
    new Vec3(a, -a),
    new Vec3(a, a),
    new Vec3(-a, a),
  ];
}

// stand-in for BoundingBox(vertices).extmin / .extmax
function extents(vertices: readonly Vec3[]): { min: Vec3; max: Vec3 } {
  let [minX, minY, minZ] = [Infinity, Infinity, Infinity];
  let [maxX, maxY, maxZ] = [-Infinity, -Infinity, -Infinity];
  for (const v of vertices) {
    minX = Math.min(minX, v.x);
    minY = Math.min(minY, v.y);
    minZ = Math.min(minZ, v.z);
    maxX = Math.max(maxX, v.x);
    maxY = Math.max(maxY, v.y);
    maxZ = Math.max(maxZ, v.z);
  }
  return { min: new Vec3(minX, minY, minZ), max: new Vec3(maxX, maxY, maxZ) };
}

describe("Plane", () => {
  it("init", () => {
    const p = new Plane(new Vec3(1, 0, 0), 5);
    expect(p.normal.isEqual([1, 0, 0])).toBe(true);
    expect(p.distanceFromOrigin).toBe(5);
  });

  it("init from 3 colinear points", () => {
    expect(() =>
      Plane.from3p(new Vec3(1, 0, 0), new Vec3(1, 0, 0), new Vec3(1, 0, 0)),
    ).toThrow();
  });

  it("init from 3p", () => {
    Plane.from3p(new Vec3(5, 0, 0), new Vec3(5, 1, 5), new Vec3(5, 0, 1));
  });

  it("equal", () => {
    const p1 = Plane.fromVector([5, 0, 0]);
    const p2 = Plane.fromVector([5, 0, 0]);
    expect(p1 === p2).toBe(false);
    expect(p1.isEqual(p1)).toBe(true);
  });

  it("init from vector", () => {
    const p = Plane.fromVector([5, 0, 0]);
    expect(p.normal.isEqual([1, 0, 0])).toBe(true);
    expect(p.distanceFromOrigin).toBe(5);
    expect(() => Plane.fromVector([0, 0, 0])).toThrow();
  });

  it("signed distance to", () => {
    const p = Plane.fromVector([5, 0, 0]);
    expect(p.signedDistanceTo(new Vec3(10, 0, 0))).toBe(5);
    expect(p.signedDistanceTo(new Vec3(0, 0, 0))).toBe(-5);
  });

  it("distance to", () => {
    const p = Plane.fromVector([5, 0, 0]);
    expect(p.distanceTo(new Vec3(10, 0, 0))).toBe(5);
    expect(p.distanceTo(new Vec3(0, 0, 0))).toBe(5);
  });

  it("is coplanar", () => {
    const p = Plane.fromVector([5, 0, 0]);
    expect(p.isCoplanarVertex(new Vec3(5, 5, 0))).toBe(true);
    expect(p.isCoplanarVertex(new Vec3(5, 0, 5))).toBe(true);
  });

  it("is coplanar plane", () => {
    const p1 = Plane.fromVector([5, 0, 0]);
    const p2 = Plane.fromVector([-1, 0, 0]);
    expect(p1.isCoplanarPlane(p2)).toBe(true);
  });
});

describe("SplitConvexPolygon", () => {
  it("split horizontal square", () => {
    const polygon = squareCentered();
    const plane = new Plane(X_AXIS, 0);
    const [front, back] = splitPolygonByPlane(polygon, plane);
    expect(front.length).toBe(4);
    expect(back.length).toBe(4);
    const frontExt = extents(front);
    expect(frontExt.min.isEqual([0, -0.5, 0])).toBe(true);
    expect(frontExt.max.isEqual([0.5, 0.5, 0])).toBe(true);
    const backExt = extents(back);
    expect(backExt.min.isEqual([-0.5, -0.5, 0])).toBe(true);
    expect(backExt.max.isEqual([0, 0.5, 0])).toBe(true);
  });

  it("ignore coplanar square", () => {
    const polygon = squareCentered();
    const plane = new Plane(Z_AXIS, 0);
    const [front, back] = splitPolygonByPlane(polygon, plane, { coplanar: false });
    expect(front.length).toBe(0);
    expect(back.length).toBe(0);
  });

  it("return coplanar square front", () => {
    const polygon = squareCentered();
    const plane = new Plane(Z_AXIS, 0);
    const [front, back] = splitPolygonByPlane(polygon, plane, { coplanar: true });
    expect(front.length).toBe(4);
    expect(back.length).toBe(0);
  });

  it("return coplanar square back", () => {
    const polygon = squareCentered();
    const plane = new Plane(Z_AXIS.negate(), 0);
    const [front, back] = splitPolygonByPlane(polygon, plane, { coplanar: true });
    expect(front.length).toBe(0);
    expect(back.length).toBe(4);
  });
});

describe("IntersectLine", () => {
  const plane = () => new Plane(Z_AXIS, 5);

  it("intersection line", () => {
    const ip = plane().intersectLine(new Vec3(0, 0, 0), new Vec3(0, 0, 10));
    expect(ip!.isclose([0, 0, 5])).toBe(true);
  });

  it("line above plane", () => {
    const ip = plane().intersectLine(new Vec3(0, 0, 6), new Vec3(0, 0, 10));
    expect(ip).toBeNull();
  });

  it("line below plane", () => {
    const ip = plane().intersectLine(new Vec3(0, 0, 0), new Vec3(0, 0, 4));
    expect(ip).toBeNull();
  });

  it("colinear start point intersection", () => {
    const ip = plane().intersectLine(new Vec3(0, 0, 5), new Vec3(0, 0, 10));
    expect(ip!.isclose([0, 0, 5])).toBe(true);
  });

  it("ignore coplanar start point intersection", () => {
    const ip = plane().intersectLine(new Vec3(0, 0, 5), new Vec3(0, 0, 10), {
      coplanar: false,
    });
    expect(ip).toBeNull();
  });

  it("colinear end point intersection", () => {
    const ip = plane().intersectLine(new Vec3(0, 0, 0), new Vec3(0, 0, 5));
    expect(ip!.isclose([0, 0, 5])).toBe(true);
  });

  it("ignore coplanar end point intersection", () => {
    const ip = plane().intersectLine(new Vec3(0, 0, 0), new Vec3(0, 0, 5), {
      coplanar: false,
    });
    expect(ip).toBeNull();
  });

  it("coplanar line has no intersection", () => {
    const p = plane();
    let ip = p.intersectLine(new Vec3(0, 0, 5), new Vec3(1, 0, 5), { coplanar: true });
    expect(ip).toBeNull();
    ip = p.intersectLine(new Vec3(0, 0, 5), new Vec3(1, 0, 5), { coplanar: false });
    expect(ip).toBeNull();
  });
});

describe("IntersectRay", () => {
  it("intersection line", () => {
    const plane = new Plane(Z_AXIS, 5);
    const ip = plane.intersectRay(new Vec3(0, 0, 0), new Vec3(0, 0, 10));
    expect(ip!.isclose([0, 0, 5])).toBe(true);
  });

  it("coplanar ray has no intersection", () => {
    const plane = new Plane(Z_AXIS, 5);
    const ip = plane.intersectRay(new Vec3(0, 0, 0), new Vec3(1, 0, 0));
    expect(ip).toBeNull();
  });

  it("plane parallel to yz", () => {
    const plane = new Plane(new Vec3(1, 0, 0), 3);
    const ip = plane.intersectRay(new Vec3(0, 0, 2), new Vec3(1, 0, 0));
    expect(ip!.isclose([3, 0, 2])).toBe(true);
  });
});
