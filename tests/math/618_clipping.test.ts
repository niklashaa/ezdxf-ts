// Ported from ezdxf/tests/test_06_math/test_618_clipping.py
// PORT: upstream imports `circle` from ezdxf.render.forms. render.forms is not
// ported here; the fixture is reproduced by the local `circle` helper below,
// which is a faithful copy of forms.circle (cos/sin sampling, ccw).
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { BoundingBox2d } from "../../src/math/bbox.js";
import {
  ConvexClippingPolygon2d,
  ClippingRect2d,
  type Clipping,
} from "../../src/math/clipping.js";

// Faithful copy of ezdxf.render.forms.circle(count, radius): ccw polygon
// vertices sampled with cos/sin, first vertex at angle 0.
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

describe("TestClipSingleLineAtConvexBoundary", () => {
  const clippers: [string, () => Clipping][] = [
    [
      "polygon",
      () =>
        new ConvexClippingPolygon2d(
          Vec2.list([[0, 0], [2, 0], [2, 2], [0, 2]]),
        ),
    ],
    ["rect", () => new ClippingRect2d(new Vec2(0, 0), new Vec2(2, 2))],
  ];

  for (const [name, make] of clippers) {
    describe(name, () => {
      it("no clipping", () => {
        const clipper = make();
        expect(clipper.clipLine(new Vec2(-1, 3), new Vec2(3, 3)).length).toBe(0); // above
        expect(clipper.clipLine(new Vec2(-1, -1), new Vec2(3, -1)).length).toBe(0); // below
        expect(clipper.clipLine(new Vec2(-1, 0), new Vec2(-1, 2)).length).toBe(0); // left
        expect(clipper.clipLine(new Vec2(3, 0), new Vec2(3, 2)).length).toBe(0); // right
      });

      it("regular clip inside outside", () => {
        const [s, e] = make().clipLine(new Vec2(1, 1), new Vec2(3, 1))[0]!;
        expect(s.isclose([1, 1])).toBe(true);
        expect(e.isclose([2, 1])).toBe(true);
      });

      it("regular clip outside inside", () => {
        const [s, e] = make().clipLine(new Vec2(3, 1), new Vec2(1, 1))[0]!;
        expect(s.isclose([2, 1])).toBe(true);
        expect(e.isclose([1, 1])).toBe(true);
      });

      it("crossing horizontal left to right", () => {
        const [s, e] = make().clipLine(new Vec2(-1, 1), new Vec2(3, 1))[0]!;
        expect(s.isclose([0, 1])).toBe(true);
        expect(e.isclose([2, 1])).toBe(true);
      });

      it("crossing horizontal right to left", () => {
        const [s, e] = make().clipLine(new Vec2(3, 1), new Vec2(-1, 1))[0]!;
        expect(s.isclose([2, 1])).toBe(true);
        expect(e.isclose([0, 1])).toBe(true);
      });

      it("crossing vertical", () => {
        const [s, e] = make().clipLine(new Vec2(1, -1), new Vec2(1, 3))[0]!;
        expect(s.isclose([1, 0])).toBe(true);
        expect(e.isclose([1, 2])).toBe(true);
      });

      it("crossing diagonal", () => {
        const [s, e] = make().clipLine(new Vec2(-1, 0), new Vec2(2, 3))[0]!;
        expect(s.isclose([0, 1])).toBe(true);
        expect(e.isclose([1, 2])).toBe(true);
      });

      it("crossing diagonal edge to edge", () => {
        const [s, e] = make().clipLine(new Vec2(0, 0), new Vec2(2, 2))[0]!;
        expect(s.isclose([0, 0])).toBe(true);
        expect(e.isclose([2, 2])).toBe(true);
      });

      it.each([0, 2])("colinear horizontal edge (y=%d)", (y) => {
        const [s, e] = make().clipLine(new Vec2(-1, y), new Vec2(3, y))[0]!;
        expect(s.isclose([0, y])).toBe(true);
        expect(e.isclose([2, y])).toBe(true);
      });

      it.each([0, 2])("colinear vertical edge (x=%d)", (x) => {
        const [s, e] = make().clipLine(new Vec2(x, -1), new Vec2(x, 3))[0]!;
        expect(s.isclose([x, 0])).toBe(true);
        expect(e.isclose([x, 2])).toBe(true);
      });
    });
  }
});

describe("TestClipPolylineAtConvexBoundary", () => {
  const clippers: [string, () => Clipping][] = [
    [
      "polygon",
      () =>
        new ConvexClippingPolygon2d(
          Vec2.list([[0, 0], [8, 0], [8, 2], [0, 2]]),
        ),
    ],
    ["rect", () => new ClippingRect2d(new Vec2(0, 0), new Vec2(8, 2))],
  ];

  for (const [name, make] of clippers) {
    describe(name, () => {
      it("crossing zigzag", () => {
        const [p0, p1] = make().clipPolyline(
          Vec2.list([[0, -1], [4, 3], [8, -1]]),
        );
        expect(p0![0]!.isclose([1, 0])).toBe(true);
        expect(p0![1]!.isclose([3, 2])).toBe(true);
        expect(p1![0]!.isclose([5, 2])).toBe(true);
        expect(p1![1]!.isclose([7, 0])).toBe(true);
      });
    });
  }

  it("closed rectangle", () => {
    const rect = Vec2.list([[1, 1], [8, 1], [8, 8], [1, 8], [1, 1]]);
    const clipper = new ClippingRect2d(new Vec2(3, 0), new Vec2(6, 9));
    const result = clipper.clipPolyline(rect);
    expect(result.length).toBe(2);

    let bbox = new BoundingBox2d(result[0]!);
    expect(bbox.extmin.isclose([3, 1])).toBe(true);
    expect(bbox.extmax.isclose([6, 1])).toBe(true);

    bbox = new BoundingBox2d(result[1]!);
    expect(bbox.extmin.isclose([3, 8])).toBe(true);
    expect(bbox.extmax.isclose([6, 8])).toBe(true);
  });
});

describe("TestClipPolygonAtConvexBoundary", () => {
  const clippers: [string, () => Clipping][] = [
    [
      "polygon",
      () =>
        new ConvexClippingPolygon2d(
          Vec2.list([[-1, -1], [1, -1], [1, 1], [-1, 1]]),
        ),
    ],
    ["rect", () => new ClippingRect2d(new Vec2(-1, -1), new Vec2(1, 1))],
  ];

  const rect = (): Vec2[] => Vec2.list([[-1, -1], [1, -1], [1, 1], [-1, 1]]);
  const overlapping = (): Vec2[] =>
    Vec2.list([[0, 0], [2, 0], [2, 2], [0, 2]]);
  const inside = (): Vec2[] =>
    Vec2.list([[0, 0], [0.5, 0], [0.5, 0.5], [0, 0.5]]);
  const outside = (): Vec2[] =>
    Vec2.list([[1, 1], [2, 1], [2, 2], [1, 2]]);

  const contains = (result: readonly Vec2[], v: Vec2): boolean =>
    result.some((r) => r.isclose(v));

  for (const [name, make] of clippers) {
    describe(name, () => {
      it("subject do overlap clipping rect", () => {
        const result = make().clipPolygon(overlapping())[0]!;
        expect(result.length).toBe(4);
        expect(contains(result, new Vec2(0, 0))).toBe(true);
        expect(contains(result, new Vec2(1, 0))).toBe(true);
        expect(contains(result, new Vec2(1, 1))).toBe(true);
        expect(contains(result, new Vec2(0, 1))).toBe(true);
      });

      it("subject is inside rect", () => {
        const result = make().clipPolygon(inside())[0]!;
        expect(result.length).toBe(4);
        for (const v of inside()) {
          expect(result.some((r) => r.isclose(v))).toBe(true);
        }
      });

      it("subject is outside rect", () => {
        const result = make().clipPolygon(outside())[0]!;
        expect(result.length).toBe(0);
      });

      it("circle outside rect", () => {
        const c = Vec2.list(circle(16, 3));
        const result = make().clipPolygon(c)[0]!;
        expect(result.length).toBe(4);
        for (const v of rect()) {
          expect(result.some((r) => r.isclose(v))).toBe(true);
        }
      });

      it("circle inside rect", () => {
        const c = Vec2.list(circle(16, 0.7));
        const result = make().clipPolygon(c)[0]!;
        expect(result.length).toBe(16);
        for (const v of c) {
          expect(result.some((r) => r.isclose(v))).toBe(true);
        }
      });
    });
  }

  it("clockwise oriented clipping rect", () => {
    const r = rect();
    r.reverse();
    const clipper = new ConvexClippingPolygon2d(r);
    const result = clipper.clipPolygon(inside())[0]!;
    expect(result.length).toBe(4);
    for (const v of inside()) {
      expect(result.some((rr) => rr.isclose(v))).toBe(true);
    }
  });

  it("rect outside circle", () => {
    const c = Vec2.list(circle(16, 0.7));
    const clipper = new ConvexClippingPolygon2d(c);
    const result = clipper.clipPolygon(rect())[0]!;
    expect(result.length).toBe(16);
    for (const v of c) {
      expect(result.some((r) => r.isclose(v))).toBe(true);
    }
  });

  it("rect inside circle", () => {
    const c = Vec2.list(circle(16, 3));
    const clipper = new ConvexClippingPolygon2d(c);
    const result = clipper.clipPolygon(rect())[0]!;
    expect(result.length).toBe(4);
    for (const v of rect()) {
      expect(result.some((r) => r.isclose(v))).toBe(true);
    }
  });
});

it("imprecisions in edge intersection", () => {
  const clipper = new ConvexClippingPolygon2d([
    new Vec2(8.000000000000455, 9.000000000000165),
    new Vec2(15.000000000000887, 9.000000000000165),
    new Vec2(15.000000000000887, 11.000000000000834),
    new Vec2(8.000000000000455, 11.000000000000834),
  ]);
  const polygon = [
    new Vec2(8.000000000000435, 9.000000000000169),
    new Vec2(15.000000000000874, 9.000000000000169),
    new Vec2(15.000000000000895, 11.00000000000084),
    new Vec2(8.000000000000464, 11.00000000000084),
    new Vec2(8.000000000000435, 9.000000000000377),
    new Vec2(8.000000000000435, 9.000000000000169),
  ];
  const result = clipper.clipPolygon(polygon);
  expect(result.length).toBeGreaterThan(0);
});
