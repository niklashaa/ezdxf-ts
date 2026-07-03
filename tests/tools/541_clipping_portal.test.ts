// Ported from ezdxf/tests/test_05_tools/test_541_clipping_portal.py
//
// Covers ClippingRect in src/tools/clippingPortal.ts.
import { describe, it, expect } from "vitest";
import { ClippingRect } from "../../src/tools/clippingPortal";
import { Vec2 } from "../../src/math/vector";
import { NumpyPoints2d } from "../../src/npshapes";

describe("ClippingRect", () => {
  it("clipping points", () => {
    const clipper = new ClippingRect([
      [-1, -1],
      [1, 1],
    ]);
    expect(clipper.clipPoint(new Vec2(3, 3))).toBeNull();
    expect(clipper.clipPoint(new Vec2(0.5, 0.5))!.isclose([0.5, 0.5])).toBe(true);
  });

  it("clipping lines", () => {
    const clipper = new ClippingRect([
      [-1, -1],
      [1, 1],
    ]);
    const croppedSegments = clipper.clipLine(new Vec2(-3, 0), new Vec2(3, 0));
    expect(croppedSegments.length).toBe(1);

    const points = croppedSegments[0]!;
    expect(points.length).toBe(2);
    const [start, end] = points;
    expect(start.isclose([-1, 0])).toBe(true);
    expect(end.isclose([1, 0])).toBe(true);
  });

  it("clip polyline", () => {
    const clipper = new ClippingRect([
      [-2, -2],
      [2, 2],
    ]);
    const polyline = new NumpyPoints2d(
      Vec2.list([
        [0, 1],
        [3, 0],
        [0, -1],
      ]),
    );
    const polygons = clipper.clipPolygon(polyline);
    expect(polygons.length).toBe(1);
    expect(polygons[0]!.length).toBe(4);
  });
});
