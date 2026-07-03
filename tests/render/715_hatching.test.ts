// Port of upstream/tests/test_07_render/test_715_hatching.py
// Copyright (c) 2022, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec2, Bezier4P } from "../../src/math/index.js";
import { hatching } from "../../src/render/index.js";
import * as forms from "../../src/render/forms.js";
import { Path, fromVertices } from "../../src/path/index.js";
import { Hatch } from "../../src/entities/index.js";
import { expectApprox } from "../helpers.js";

describe("HatchBaseLine", () => {
  it("positive line distance", () => {
    const line = new hatching.HatchBaseLine(
      new Vec2([1, 2]),
      new Vec2(2, 0),
      new Vec2(2, 2),
    );
    expectApprox(line.normalDistance, 2.0);
  });

  it("negative line distance", () => {
    const line = new hatching.HatchBaseLine(
      new Vec2([1, 2]),
      new Vec2(2, 0),
      new Vec2(2, -2),
    );
    expectApprox(line.normalDistance, -2.0);
  });

  it("hatch line direction error", () => {
    expect(
      () => new hatching.HatchBaseLine(new Vec2(), new Vec2(), new Vec2(1, 0)),
    ).toThrow(hatching.HatchLineDirectionError);
  });

  it("dense hatching error", () => {
    expect(
      () =>
        new hatching.HatchBaseLine(new Vec2(), new Vec2(1, 0), new Vec2(1, 0)),
    ).toThrow(hatching.DenseHatchingLinesError);
    expect(
      () =>
        new hatching.HatchBaseLine(new Vec2(), new Vec2(1, 0), new Vec2(-1, 0)),
    ).toThrow(hatching.DenseHatchingLinesError);
  });

  it("no offset error", () => {
    expect(
      () =>
        new hatching.HatchBaseLine(new Vec2(), new Vec2(1, 0), new Vec2(0, 0)),
    ).toThrow(hatching.DenseHatchingLinesError);
  });

  it("very small offset error", () => {
    expect(
      () =>
        new hatching.HatchBaseLine(
          new Vec2(),
          new Vec2(1, 0),
          new Vec2(0, 1e-6),
        ),
    ).toThrow(hatching.DenseHatchingLinesError);
  });
});

describe("IntersectHatchLine", () => {
  const horizontalBaseline = () =>
    new hatching.HatchBaseLine(new Vec2(), new Vec2(1, 0), new Vec2(0, 1));

  it("intersect line collinear", () => {
    const a = new Vec2(3, 0);
    const b = new Vec2(10, 0);
    const distance = 0;
    const hatchLine = horizontalBaseline().hatchLine(distance);
    const ip = hatchLine.intersectLine(a, b, distance, distance);
    expect(ip.type).toBe(hatching.IntersectionType.COLLINEAR);
    expect(ip.p0).toBe(a);
    expect(ip.p1).toBe(b);
  });

  it("intersect line start", () => {
    const a = new Vec2(0, 0);
    const b = new Vec2(0, 10);
    const hatchLine = horizontalBaseline().hatchLine(0);
    const ip = hatchLine.intersectLine(a, b, 0, 10);
    expect(ip.type).toBe(hatching.IntersectionType.START);
    expect(ip.p0).toBe(a);
  });

  it("intersect line end", () => {
    const a = new Vec2(0, 0);
    const b = new Vec2(0, 10);
    const hatchLine = horizontalBaseline().hatchLine(10);
    const ip = hatchLine.intersectLine(a, b, 0, 10);
    expect(ip.type).toBe(hatching.IntersectionType.END);
    expect(ip.p0).toBe(b);
  });

  it.each([-2, 0, 6])("intersect line regular d=%s", (d) => {
    const baseline = horizontalBaseline();
    const a = new Vec2(4, -3);
    const b = new Vec2(4, 7);
    const distA = baseline.signedDistance(a);
    const distB = baseline.signedDistance(b);
    const hatchLine = baseline.hatchLine(d);
    const ip = hatchLine.intersectLine(a, b, distA, distB);
    expect(ip.type).toBe(hatching.IntersectionType.REGULAR);
    expect(ip.p0.isclose([4, d])).toBe(true);
  });

  it("cubic bezier curve", () => {
    // low level intersection tests:
    // test_630b - TestRayCubicBezierCurve2dIntersection()
    const curve = new Bezier4P(
      Vec2.list([
        [0, -2],
        [2, 6],
        [4, -6],
        [6, 2],
      ]),
    );
    const hatchLine = horizontalBaseline().hatchLine(0);
    const ips = hatchLine.intersectCubicBezierCurve(curve);
    expect(ips.length).toBe(3);
    expect(ips[0]!.p0.isclose([0.6762099922755492, 0.0])).toBe(true);
    expect(ips[1]!.p0.isclose([3.0, 0.0])).toBe(true);
    expect(ips[2]!.p0.isclose([5.323790007724451, 0.0])).toBe(true);
  });

  it("missing line in gear example", () => {
    const baseline = new hatching.HatchBaseLine(
      new Vec2(),
      new Vec2(1, 1),
      new Vec2(-1, 1),
    );
    const polygon = [
      new Vec2(-5.099019513592784, 6.164414002968977),
      new Vec2(-6.892024376045109, 7.245688373094721),
      new Vec2(-7.245688373094716, 6.892024376045114),
      new Vec2(-6.164414002968974, 5.099019513592788),
    ];
    const lines = [...hatching.hatchPolygons(baseline, [polygon])];
    expect(lines.length).toBe(2);
  });
});

const DATA: [string, number][] = [
  ["10 l 10 l 10", 10],
  ["2 l 2 r 2 r 2 l 6 l 10 l 2 l 2 r 2 r 2 l 6", 14],
  ["2 l 2 r 2 l 2 r 2 r 4 l 4 l 10 l 2 l 2 r 2 l 2 r 2 r 4 l 4", 18],
  ["2 r 2 l 2 r 2 l 2 l 4 r 4 l 10 l 2 r 2 l 2 r 2 l 2 l 4 r 4", 18],
  [
    "2 l 2 r 2 r 2 l 2 l 4 r 2 r 4 l 2 l 10 l 2 r 2 l 2 l 2 r 2 r 4 l 2 l 4 r 2",
    22,
  ],
  ["3 @2,2 @2,-2 3 l 10 l @-2,-2 @-2,2 2 @-2,-2 @-2,2", 14],
  [
    "3 @1,1 @1,1 @1,-1 @1,-1 3 l 10 l @-1,-1 @-1,-1 @-1,1 @-1,1 2 @-1,-1 @-1,-1 @-1,1 @-1,1",
    14,
  ],
];

describe.each(DATA)("hatch_polygons %s", (d, count) => {
  it(`yields ${count} lines`, () => {
    const baseline = new hatching.HatchBaseLine(
      new Vec2(),
      new Vec2(1, 0),
      new Vec2(0, 1),
    );
    const lines = [...hatching.hatchPolygons(baseline, [[...forms.turtle(d)]])];
    expect(lines.length).toBe(count);
  });
});

describe.each(DATA)("hatch_paths %s", (d, count) => {
  it(`yields ${count} lines`, () => {
    const baseline = new hatching.HatchBaseLine(
      new Vec2(),
      new Vec2(1, 0),
      new Vec2(0, 1),
    );
    const lines = [
      ...hatching.hatchPaths(baseline, [fromVertices(forms.turtle(d), true)]),
    ];
    expect(lines.length).toBe(count);
  });
});

it("hatch curved path", () => {
  const p = new Path([0, 0]);
  p.lineTo([10, 0]);
  p.curve3To([10, 10], [14, 5]);
  p.lineTo([0, 10]);
  const baseline = new hatching.HatchBaseLine(
    new Vec2(),
    new Vec2(1, 0),
    new Vec2(0, 1),
  );
  const lines = [...hatching.hatchPaths(baseline, [p])];
  expect(lines.length).toBe(10);
});

it("hatch path with hole", () => {
  const baseline = new hatching.HatchBaseLine(
    new Vec2(),
    new Vec2(1, 0),
    new Vec2(0, 1),
  );
  const polygons = [
    Vec2.list(forms.square(10)),
    Vec2.list(forms.translate(forms.square(6), [2, 2])),
  ];
  const ctrlLines = [...hatching.hatchPolygons(baseline, polygons)];

  const p = new Path([0, 0]);
  p.lineTo([10, 0]);
  p.curve3To([10, 10], [14, 5]);
  p.lineTo([0, 10]);
  p.closeSubPath();
  p.moveTo([2, 2]);
  p.lineTo([8, 2]);
  p.lineTo([8, 8]);
  p.lineTo([2, 8]);

  const lines = [...hatching.hatchPaths(baseline, [p])];
  expect(lines.length).toBe(ctrlLines.length);
});

it("vertical hatching with hole", () => {
  const size = 10;
  const angle = 90;

  const polygons = [
    Vec2.list(forms.square(size)),
    Vec2.list(forms.translate(forms.square(size - 2), [1, 1])),
    Vec2.list(forms.translate(forms.square(3), [2, 2])),
    Vec2.list(forms.translate(forms.square(3), [4, 3])),
  ];
  const direction = Vec2.fromDegAngle(angle);
  const offset = direction.orthogonal().mul(0.1);
  const baseline = new hatching.HatchBaseLine(new Vec2(0, 0), direction, offset);
  const lines = [...hatching.hatchPolygons(baseline, polygons)];
  expect(lines.length).toBe(241);
});

describe("LinePatternRendering", () => {
  const baseline = () =>
    new hatching.HatchBaseLine(
      new Vec2(),
      new Vec2(1, 0),
      new Vec2(0, 1),
      [1.0, -0.5, 1.5, -1.0],
    );

  it("pattern length", () => {
    expect(baseline().patternRenderer(0).patternLength).toBe(4.0);
  });

  it("render full pattern", () => {
    const renderer = baseline().patternRenderer(0);
    const lines = [...renderer.renderFullPattern(0)];
    const [dash1, dash2] = lines;
    expect([dash1![0].x, dash1![0].y]).toEqual([0, 0]);
    expect([dash1![1].x, dash1![1].y]).toEqual([1, 0]);
    expect([dash2![0].x, dash2![0].y]).toEqual([1.5, 0]);
    expect([dash2![1].x, dash2![1].y]).toEqual([3.0, 0]);
  });

  it("render start to offset", () => {
    const renderer = baseline().patternRenderer(0);
    const lines = [...renderer.renderOffsetToOffset(0, 0.0, 2.0)];
    const [dash1, dash2] = lines;
    expect([dash1![0].x, dash1![0].y]).toEqual([0, 0]);
    expect([dash1![1].x, dash1![1].y]).toEqual([1, 0]);
    expect([dash2![0].x, dash2![0].y]).toEqual([1.5, 0]);
    expect([dash2![1].x, dash2![1].y]).toEqual([2.0, 0]);
  });

  it("render offset to end", () => {
    const renderer = baseline().patternRenderer(0);
    const lines = [...renderer.renderOffsetToOffset(0, 0.5, 4.0)];
    const [dash1, dash2] = lines;
    expect([dash1![0].x, dash1![0].y]).toEqual([0.5, 0]);
    expect([dash1![1].x, dash1![1].y]).toEqual([1, 0]);
    expect([dash2![0].x, dash2![0].y]).toEqual([1.5, 0]);
    expect([dash2![1].x, dash2![1].y]).toEqual([3.0, 0]);
  });

  it("render offset to offset", () => {
    const renderer = baseline().patternRenderer(0);
    const lines = [...renderer.renderOffsetToOffset(0, 0.5, 2.0)];
    const [dash1, dash2] = lines;
    expect([dash1![0].x, dash1![0].y]).toEqual([0.5, 0]);
    expect([dash1![1].x, dash1![1].y]).toEqual([1, 0]);
    expect([dash2![0].x, dash2![0].y]).toEqual([1.5, 0]);
    expect([dash2![1].x, dash2![1].y]).toEqual([2.0, 0]);
  });

  it("hatch line full pattern", () => {
    const renderer = baseline().patternRenderer(0);
    const lines = [...renderer.render(new Vec2(0, 0), new Vec2(12, 0))];
    expect(lines.length).toBe(6); // expected 3 full pattern sequences
    expect([lines[0]![0].x, lines[0]![0].y]).toEqual([0, 0]);
    expect([lines[lines.length - 1]![1].x, lines[lines.length - 1]![1].y]).toEqual(
      [11, 0],
    );
  });

  it("hatch line with start and end offset", () => {
    const renderer = baseline().patternRenderer(0);
    const lines = [...renderer.render(new Vec2(1, 0), new Vec2(10, 0))];
    expect(lines.length).toBe(6);
    expect([lines[0]![0].x, lines[0]![0].y]).toEqual([1, 0]);
    expect([lines[lines.length - 1]![1].x, lines[lines.length - 1]![1].y]).toEqual(
      [10, 0],
    );
  });
});

it("explode earth1 pattern", () => {
  const hatch = Hatch.new() as Hatch;
  hatch.setPatternDefinition([
    [0.0, [0.0, 0.0], [1.5875, 1.5875], [1.5875, -1.5875]],
    [0.0, [0.0, 0.5953125], [1.5875, 1.5875], [1.5875, -1.5875]],
    [0.0, [0.0, 1.190625], [1.5875, 1.5875], [1.5875, -1.5875]],
    [90.0, [0.1984375, 1.3890625], [-1.5875, 1.5875], [1.5875, -1.5875]],
    [90.0, [0.79375, 1.3890625], [-1.5875, 1.5875], [1.5875, -1.5875]],
    [90.0, [1.3890625, 1.3890625], [-1.5875, 1.5875], [1.5875, -1.5875]],
  ]);
  hatch.dxf.solid_fill = 0;
  // 1. polyline path
  hatch.paths.addPolylinePath(
    [
      [0.0, 223.0, 0.0],
      [10.0, 223.0, 0.0],
      [10.0, 233.0, 0.0],
      [0.0, 233.0, 0.0],
    ],
    true,
    3,
  );
  // jiggleOrigin=true has random behavior, which is not good for a test!
  const lines = [...hatching.hatchEntity(hatch, true, false)];
  expect(lines.length).toBe(139);
});
