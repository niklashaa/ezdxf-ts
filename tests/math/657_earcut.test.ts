// Port of upstream tests/test_06_math/test_657_mapbox_earcut.py
// Copyright (c) 2022, Manfred Moitzi — MIT License
//
// PORT: The upstream file parametrizes every test over two implementations
// (`CPython` pure-Python and `Cython` ezdxf.acc). We port only the pure path,
// so each test runs once against the ported `earcut`.
//
// PORT: Upstream pulls test-data generators / helpers from unported modules
// (`ezdxf.render.forms`, `ezdxf.math.BoundingBox2d`, `ezdxf.math.area`). Those
// helpers are inlined below so these tests exercise the real `earcut`; they are
// faithful ports of the upstream implementations.
import { describe, it, expect } from "vitest";
import { Vec2, type UVec } from "../../src/math/vector";
import { isClose } from "../../src/python";
import { earcut } from "../../src/math/mapboxEarcut";
import { expectApprox } from "../helpers";

// --- inlined test-data helpers -------------------------------------------

// ezdxf.render.forms.square
function square(size = 1.0, center = false): Vec2[] {
  if (center) {
    const a = size / 2.0;
    return [new Vec2(-a, -a), new Vec2(a, -a), new Vec2(a, a), new Vec2(-a, a)];
  }
  return [
    new Vec2(0, 0),
    new Vec2(size, 0),
    new Vec2(size, size),
    new Vec2(0, size),
  ];
}

// ezdxf.render.forms.gear
function gear(
  count: number,
  topWidth: number,
  bottomWidth: number,
  height: number,
  outsideRadius: number,
): Vec2[] {
  const TOP_START = 0;
  const TOP_END = 1;
  const BOTTOM_START = 2;
  const BOTTOM_END = 3;

  const baseRadius = outsideRadius - height;
  const alphaTop = Math.asin(topWidth / 2.0 / outsideRadius);
  const alphaBottom = Math.asin(bottomWidth / 2.0 / baseRadius);
  const alphaDifference = (alphaBottom - alphaTop) / 2.0;
  const beta = (2 * Math.PI - count * alphaBottom) / count;
  let angle = -alphaTop / 2.0; // center of first tooth is in x-axis direction
  let state = TOP_START;
  const result: Vec2[] = [];
  for (let i = 0; i < 4 * count; i++) {
    const radius =
      state === TOP_START || state === TOP_END ? outsideRadius : baseRadius;
    const v = new Vec2(radius * Math.cos(angle), radius * Math.sin(angle));

    if (state === TOP_START) {
      angle += alphaTop;
    } else if (state === TOP_END) {
      angle += alphaDifference;
    } else if (state === BOTTOM_START) {
      angle += beta;
    } else if (state === BOTTOM_END) {
      angle += alphaDifference;
    }

    result.push(v);

    state += 1;
    if (state > BOTTOM_END) {
      state = TOP_START;
    }
  }
  return result;
}

// ezdxf.render.forms.translate
function translate(vertices: Iterable<UVec>, vec: UVec): Vec2[] {
  const v = new Vec2(vec);
  return Vec2.list(vertices).map((p) => v.add(p));
}

// ezdxf.math.area (construct2d) — shoelace area of a polygon
function area(vertices: Iterable<UVec>): number {
  const points = Vec2.list(vertices);
  if (points.length < 3) {
    return 0.0;
  }
  if (!points[0]!.isclose(points[points.length - 1]!)) {
    points.push(points[0]!);
  }
  let s = 0.0;
  for (let i = 0; i < points.length - 1; i++) {
    s += points[i]!.x * points[i + 1]!.y - points[i]!.y * points[i + 1]!.x;
  }
  return Math.abs(s) * 0.5;
}

// ezdxf.math.BoundingBox2d (minimal)
class BoundingBox2d {
  private minX = 0;
  private minY = 0;
  private maxX = 0;
  private maxY = 0;
  private hasData = false;

  constructor(vertices?: Iterable<UVec>) {
    if (vertices) {
      this.extend(vertices);
    }
  }

  extend(vertices: Iterable<UVec>): void {
    for (const p of Vec2.list(vertices)) {
      if (!this.hasData) {
        this.minX = this.maxX = p.x;
        this.minY = this.maxY = p.y;
        this.hasData = true;
      } else {
        this.minX = Math.min(this.minX, p.x);
        this.minY = Math.min(this.minY, p.y);
        this.maxX = Math.max(this.maxX, p.x);
        this.maxY = Math.max(this.maxY, p.y);
      }
    }
  }

  get extmin(): Vec2 {
    return new Vec2(this.minX, this.minY);
  }

  get extmax(): Vec2 {
    return new Vec2(this.maxX, this.maxY);
  }
}

// --- driver + area of the triangulation ----------------------------------

function earcutDriver(
  exterior: Iterable<UVec>,
  holes?: Iterable<Iterable<UVec>>,
): Vec2[][] {
  const points = Vec2.list(exterior);
  if (points.length === 0) {
    return [];
  }
  let holes_: Vec2[][] = [];
  if (holes) {
    holes_ = [...holes].map((hole) => Vec2.list(hole));
  }
  return earcut(points, holes_).map((t) => [...t]);
}

function totalArea(triangles: Iterable<readonly Vec2[]>): number {
  let total = 0.0;
  for (const triangle of triangles) {
    const sides: number[] = [];
    for (let i = 0; i < 3; i++) {
      const pt = triangle[i]!;
      const pt2 = triangle[(i + 1) % 3]!;
      sides.push(pt.distance(pt2));
    }
    const [a, b, c] = sides as [number, number, number];
    total +=
      0.25 *
      Math.sqrt((a + b + c) * (-a + b + c) * (a - b + c) * (a + b - c));
  }
  return total;
}

// --- polygon_data0 fixture (conftest.py POLYGON_DATA0) -------------------

interface PolyData {
  name: string;
  vertices: readonly (readonly [number, number])[];
}

const POLYGON_DATA0: PolyData[] = [
  {
    name: "Star",
    vertices: [
      [350, 75],
      [379, 161],
      [469, 161],
      [397, 215],
      [423, 301],
      [350, 250],
      [277, 301],
      [303, 215],
      [231, 161],
      [321, 161],
    ],
  },
  {
    name: "Simple Diamond",
    vertices: [
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 0],
    ],
  },
  {
    name: "No Concave Vertex",
    vertices: [
      [-2.0, -17.0],
      [-2.0, -8.0],
      [-8.0, -2.0],
      [-17.0, -2.0],
      [-20.0, -8.0],
      [-18.0, -17.0],
      [-12.0, -24.0],
      [-7.0, -22.0],
    ],
  },
  {
    name: "Slanted Side",
    vertices: [
      [-10.0, -20.0],
      [-10.0, -30.0],
      [0.0, -20.0],
      [0.0, -10.0],
      [-20.0, -10.0],
      [-20.0, -20.0],
    ],
  },
  {
    name: "New Thing",
    vertices: [
      [-20.0, -20.0],
      [-10.0, -20.0],
      [-10.0, -30.0],
      [0.0, -20.0],
      [10.0, -20.0],
      [0.0, -10.0],
      [10.0, 0.0],
      [0.0, 0.0],
      [-10.0, -10.0],
      [-10.0, 0.0],
      [-20.0, -10.0],
      [-30.0, -10.0],
    ],
  },
  {
    name: "Edge Case 1",
    vertices: [
      [40.04332790675601, -30.70794551983977],
      [54.13, -30.70794551983977],
      [54.13, -28.03],
      [69.13, -28.03],
      [69.11, -52.53],
      [40.04332790675601, -52.53],
    ],
  },
  {
    name: "Edge Case 2",
    vertices: [
      [229.28340553, 78.91250014],
      [258.42948809, 17.98278109],
      [132.01956999, -22.96900817],
      [107.97774096, 23.39276058],
      [65.85573925, 28.63846858],
      [41.66373597, -92.78859248],
      [-5.59948763, -54.18987786],
      [-44.61508682, -69.7461117],
      [-28.41208894, -106.93810071],
      [-71.11899145, -125.56044277],
      [-100.84787818, -88.51853387],
      [-211.53564549, -160.76853269],
      [-244.22754588, -147.51172179],
      [-226.83717643, -42.0984372],
      [-230.65279618, -10.5455196],
      [-240.50239817, 70.87826746],
      [-12.48219264, 137.70176109],
      [4.65848369, 204.21077075],
      [176.5243417, 193.73497584],
      [171.13537712, 87.27009315],
      [229.28340553, 78.91250014],
    ],
  },
  {
    name: "Edge Case 3-A",
    vertices: [
      [229, 78],
      [66, 28.7],
      [-244.2, -147.5],
      [-226, -42],
      [229, 78],
    ],
  },
  {
    name: "Edge Case 3-B",
    vertices: [
      [229000, 78000],
      [66000, 28700],
      [-244200, -147500],
      [-226000, -42000],
      [229000, 78000],
    ],
  },
  {
    name: "Edge Case 4",
    vertices: [
      [-1179, -842],
      [-489, -1049],
      [101, -1226],
      [520, -558],
      [779, -175],
      [856, 257],
      [544, 806],
      [-72, 713],
      [-1004, 945],
      [-988, 62],
      [-1179, -842],
    ],
  },
];

// --- tests ---------------------------------------------------------------

describe("mapbox earcut", () => {
  it("triangulate ccw square", () => {
    const sq = square(2);
    const triangles = earcutDriver(sq);
    expect(triangles.length).toBe(2);
    expectApprox(totalArea(triangles), 4.0);
  });

  it("triangulate cw square", () => {
    const sq = [...square(2)].reverse();
    const triangles = earcutDriver(sq);
    expect(triangles.length).toBe(2);
    expectApprox(totalArea(triangles), 4.0);
  });

  it("triangulate concave gear shape", () => {
    const shape = gear(32, 1, 3, 2, 10);
    const triangles = earcutDriver(shape);
    expect(triangles.length).toBe(126);
    expectApprox(totalArea(triangles), 265.17899685816224);
  });

  it("triangulate square with square hole", () => {
    const sq = square(4, true);
    const hole = square(2, true);
    const triangles = earcutDriver(sq, [hole]);
    expect(triangles.length).toBe(8);
    expectApprox(totalArea(triangles), 16.0 - 4.0);
  });

  it("triangulate square with two holes", () => {
    const sq = square(4, true);
    const hole0 = translate(square(1, true), [-1, -1]);
    const hole1 = translate(square(1, true), [1, 1]);
    const triangles = earcutDriver(sq, [hole0, hole1]);
    expect(triangles.length).toBe(14);
    expectApprox(totalArea(triangles), 16.0 - 2.0);
  });

  it("triangulate square with steiner point", () => {
    const sq = square(4, true);
    const steinerPoint: UVec[] = [[0, 0]]; // defined as a hole with a single point
    const triangles = earcutDriver(sq, [steinerPoint]);
    expect(triangles.length).toBe(4);
    expectApprox(totalArea(triangles), 16.0);
  });

  it("empty exterior", () => {
    const triangles = earcutDriver([]);
    expect(triangles.length).toBe(0);
  });

  it("empty holes", () => {
    const sq = square(2);
    expect(earcutDriver(sq, [[]]).length).toBe(2);
  });

  it.each(POLYGON_DATA0.map((d) => [d.name, d] as const))(
    "polygon_data0: %s",
    (_name, data) => {
      const triangles = earcutDriver(data.vertices);
      const area0 = area(data.vertices);
      const area1 = totalArea(triangles);
      const absoluteError = Math.abs(area0 - area1);

      expect(
        isClose(area0, area1),
        `${data.name}: area absolute error ` +
          `(${area0.toFixed(3)} - ${area1.toFixed(3)} = ${absoluteError.toFixed(6)})`,
      ).toBe(true);

      const bbox0 = new BoundingBox2d(data.vertices);
      const bbox1 = new BoundingBox2d();
      for (const t of triangles) {
        bbox1.extend(t);
      }
      expect(bbox0.extmin.isclose(bbox1.extmin)).toBe(true);
      expect(bbox0.extmax.isclose(bbox1.extmax)).toBe(true);
    },
  );
});
