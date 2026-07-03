// Ported from ezdxf/tests/test_06_math/test_651_construction_polyline.py
//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
import { describe, it, expect } from "vitest";
import { ConstructionPolyline } from "../../src/math/polyline.js";
import { Vec3 } from "../../src/math/vector.js";
import { unitCircle } from "../../src/path/shapes.js";
import { Circle } from "../../src/entities/index.js";

function poly1(): ConstructionPolyline {
  return new ConstructionPolyline([
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ]);
}

function poly2(): ConstructionPolyline {
  return new ConstructionPolyline(
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    true,
  );
}

describe("TestSequenceInterface", () => {
  it("empty polyline", () => {
    const cp = new ConstructionPolyline([]);
    expect(cp.count).toBe(0);
  });

  it("len open polyline", () => {
    expect(poly1().count).toBe(4);
  });

  it("len closed polyline", () => {
    expect(poly2().count).toBe(5);
  });

  it("get single vertex", () => {
    expect(poly1().at(1).isEqual([1, 0])).toBe(true);
  });

  it("get last vertex", () => {
    expect(poly1().at(-1).isEqual([0, 1])).toBe(true);
  });

  it("get vertex slice", () => {
    const verts = [...poly1().slice(1, 3)];
    expect(verts.length).toBe(2);
    expect(verts[0]!.isEqual([1, 0])).toBe(true);
    expect(verts[1]!.isEqual([1, 1])).toBe(true);
  });

  it("vertex slice has same type", () => {
    expect(poly1().slice(1, 3)).toBeInstanceOf(ConstructionPolyline);
  });

  it.skip("is immutable — TS has no __setitem__/__delitem__; class is immutable by construction", () => {});
});

describe("TestExtendedData", () => {
  it("empty polyline raises ValueError", () => {
    expect(() => new ConstructionPolyline([]).data(0)).toThrow(Error);
  });

  it("data 0", () => {
    const [a, b, v] = poly1().data(0);
    expect([a, b]).toEqual([0, 0]);
    expect(v.isEqual([0, 0])).toBe(true);
  });

  it("data 1", () => {
    const [a, b, v] = poly1().data(1);
    expect([a, b]).toEqual([1, 1]);
    expect(v.isEqual([1, 0])).toBe(true);
  });

  it("data 2", () => {
    const [a, b, v] = poly1().data(2);
    expect([a, b]).toEqual([2, 1]);
    expect(v.isEqual([1, 1])).toBe(true);
  });

  it("data 3", () => {
    const [a, b, v] = poly1().data(3);
    expect([a, b]).toEqual([3, 1]);
    expect(v.isEqual([0, 1])).toBe(true);
  });

  it("data for negative index", () => {
    const p = poly1();
    let [a, b, v] = p.data(-1);
    expect([a, b]).toEqual([3, 1]);
    expect(v.isEqual([0, 1])).toBe(true);
    [a, b, v] = p.data(-2);
    expect([a, b]).toEqual([2, 1]);
    expect(v.isEqual([1, 1])).toBe(true);
  });

  it("vertices at the same location", () => {
    const cp = new ConstructionPolyline([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
    for (let i = 0; i < 3; i++) {
      const [a, b, v] = cp.data(i);
      expect([a, b]).toEqual([0, 0]);
      expect(v.isEqual([0, 0])).toBe(true);
    }
  });

  it("raises index error", () => {
    expect(() => poly1().data(4)).toThrow(RangeError);
  });
});

describe("TestLength", () => {
  it("empty polyline", () => {
    expect(new ConstructionPolyline([]).length).toBe(0.0);
  });

  it("open polyline", () => {
    expect(poly1().length).toBe(3.0);
  });

  it("closed polyline", () => {
    expect(poly2().length).toBe(4.0);
  });

  it("vertices at the same location", () => {
    const cp = new ConstructionPolyline([
      [0, 0],
      [0, 0],
      [0, 0],
    ]);
    expect(cp.length).toBe(0.0);
  });
});

describe("TestIsClosed", () => {
  it("empty polyline is not closed", () => {
    expect(new ConstructionPolyline([]).isClosed).toBe(false);
  });

  it("polyline with too few vertices is not closed", () => {
    expect(new ConstructionPolyline([[0, 0]]).isClosed).toBe(false);
    expect(
      new ConstructionPolyline([
        [0, 0],
        [0, 0],
      ]).isClosed,
    ).toBe(false);
  });

  it("poly1 is not closed", () => {
    expect(poly1().isClosed).toBe(false);
  });

  it("poly2 is closed", () => {
    expect(poly2().isClosed).toBe(true);
  });
});

describe("TestIndexAt", () => {
  it.each([-1, 0, 1])("empty polyline (d=%s)", (d) => {
    expect(new ConstructionPolyline([]).indexAt(d)).toBe(0);
  });

  it.each([-1, 0, 1])("polyline with one vertex (d=%s)", (d) => {
    expect(new ConstructionPolyline([[1, 1]]).indexAt(d)).toBe(0);
  });

  it("short polyline", () => {
    const poly = new ConstructionPolyline([
      [0, 0],
      [1, 0],
    ]);
    expect(poly.indexAt(0.0)).toBe(0);
    expect(poly.indexAt(0.5)).toBe(1);
    expect(poly.indexAt(1)).toBe(1);
  });

  it("long polyline", () => {
    const poly = new ConstructionPolyline([
      [0, 0],
      [1, 0],
      [2, 0],
      [3, 0],
    ]);
    expect(poly.indexAt(0.0)).toBe(0);
    expect(poly.indexAt(0.999)).toBe(1);
    expect(poly.indexAt(1.0)).toBe(1);
    expect(poly.indexAt(1.001)).toBe(2);
    expect(poly.indexAt(1.999)).toBe(2);
    expect(poly.indexAt(2.0)).toBe(2);
    expect(poly.indexAt(2.001)).toBe(3);
    expect(poly.indexAt(2.999)).toBe(3);
    expect(poly.indexAt(3.0)).toBe(3);
    expect(poly.indexAt(3.001)).toBe(3);
  });
});

describe("TestVertexAt", () => {
  it("empty polyline raises error", () => {
    expect(() => new ConstructionPolyline([]).vertexAt(0.0)).toThrow(Error);
  });

  it("too few vertices raises error", () => {
    expect(() => new ConstructionPolyline([[0, 0]]).vertexAt(0.0)).toThrow(Error);
  });

  it("out of range raises error", () => {
    const p = poly1();
    expect(() => p.vertexAt(-1)).toThrow(Error);
    expect(() => p.vertexAt(p.length + 0.01)).toThrow(Error);
  });

  it("interpolation at vertex location", () => {
    const p = poly1();
    expect(p.vertexAt(0.0).isEqual([0, 0])).toBe(true);
    expect(p.vertexAt(1.0).isEqual([1, 0])).toBe(true);
    expect(p.vertexAt(2.0).isEqual([1, 1])).toBe(true);
    expect(p.vertexAt(3.0).isEqual([0, 1])).toBe(true);
  });

  it("interpolate last vertex of closed polyline", () => {
    const p = poly2();
    expect(p.vertexAt(0.0).isEqual([0, 0])).toBe(true);
    expect(p.vertexAt(p.length).isEqual([0, 0])).toBe(true);
  });

  it("interpolate at first edge", () => {
    const p = poly1();
    expect(p.vertexAt(0.1).isclose([0.1, 0])).toBe(true);
    expect(p.vertexAt(0.5).isclose([0.5, 0])).toBe(true);
    expect(p.vertexAt(0.9).isclose([0.9, 0])).toBe(true);
  });

  it("interpolate at second edge", () => {
    const p = poly1();
    expect(p.vertexAt(1.1).isclose([1.0, 0.1])).toBe(true);
    expect(p.vertexAt(1.5).isclose([1.0, 0.5])).toBe(true);
    expect(p.vertexAt(1.9).isclose([1.0, 0.9])).toBe(true);
  });

  it("interpolation for coincident vertices in front", () => {
    const cp = new ConstructionPolyline([
      [0, 0],
      [0, 0],
      [0, 0],
      [1, 0],
    ]);
    expect(cp.vertexAt(0.0).isclose([0.0, 0.0])).toBe(true);
    expect(cp.vertexAt(0.1).isclose([0.1, 0.0])).toBe(true);
    expect(cp.vertexAt(0.5).isclose([0.5, 0.0])).toBe(true);
    expect(cp.vertexAt(0.9).isclose([0.9, 0.0])).toBe(true);
    expect(cp.vertexAt(1.0).isclose([1.0, 0.0])).toBe(true);
  });

  it("interpolation for coincident vertices after", () => {
    const cp = new ConstructionPolyline([
      [0, 0],
      [1, 0],
      [1, 0],
      [1, 0],
    ]);
    expect(cp.vertexAt(0.0).isclose([0.0, 0.0])).toBe(true);
    expect(cp.vertexAt(0.1).isclose([0.1, 0.0])).toBe(true);
    expect(cp.vertexAt(0.5).isclose([0.5, 0.0])).toBe(true);
    expect(cp.vertexAt(0.9).isclose([0.9, 0.0])).toBe(true);
    expect(cp.vertexAt(1.0).isclose([1.0, 0.0])).toBe(true);
  });

  it("interpolation for coincident vertices between", () => {
    const cp = new ConstructionPolyline([
      [0, 0],
      [0.5, 0],
      [0.5, 0],
      [0.5, 0],
      [1, 0],
    ]);
    expect(cp.vertexAt(0.0).isclose([0.0, 0.0])).toBe(true);
    expect(cp.vertexAt(0.1).isclose([0.1, 0.0])).toBe(true);
    expect(cp.vertexAt(0.5).isclose([0.5, 0.0])).toBe(true);
    expect(cp.vertexAt(0.9).isclose([0.9, 0.0])).toBe(true);
    expect(cp.vertexAt(1.0).isclose([1.0, 0.0])).toBe(true);
  });
});

describe("TestDivide", () => {
  it.each([-1, 0, 1])("raises error invalid count (%s)", (count) => {
    expect(() => [...poly1().divide(count)]).toThrow(Error);
  });

  it("divide by 3", () => {
    const p = poly1();
    const vertices: Vec3[] = [...p.divide(3)];
    expect(vertices[0]!.isclose(p.at(0))).toBe(true);
    expect(vertices[1]!.isclose([1, 0.5])).toBe(true);
    expect(vertices[2]!.isclose(p.at(-1))).toBe(true);
  });

  it("divide by length", () => {
    const p = poly1();
    const vertices: Vec3[] = [...p.divideByLength(0.7)];
    expect(vertices.length).toBe(5);
    expect(vertices[vertices.length - 1]!.isclose(p.vertexAt(2.8))).toBe(true);
  });

  it("divide by length force last vertex", () => {
    const p = poly1();
    const vertices: Vec3[] = [...p.divideByLength(0.7, true)];
    expect(vertices.length).toBe(6);
    expect(vertices[vertices.length - 1]!.isclose(p.at(-1))).toBe(true);
  });
});

describe("TestApproximationAccuracy", () => {
  it("unit circle", () => {
    const circle = Circle.new({
      dxfattribs: { center: [0, 0], radius: 1.0 },
    }) as Circle;
    const cp = new ConstructionPolyline(circle.flattening(0.01));
    expect(cp.isClosed).toBe(true);
    expect(cp.count > 20).toBe(true);
    expect(Math.abs(cp.length - 2 * Math.PI) < 0.02).toBe(true);
  });

  it("unit circle by path", () => {
    const p = unitCircle();
    const cp = new ConstructionPolyline(p.flattening(0.01, 16));
    expect(cp.isClosed).toBe(true);
    expect(cp.count > 60).toBe(true);
    expect(Math.abs(cp.length - 2 * Math.PI) < 0.002).toBe(true);
  });
});
