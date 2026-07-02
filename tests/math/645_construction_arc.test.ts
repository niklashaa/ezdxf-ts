// Ported from ezdxf/tests/test_06_math/test_645_construction_arc.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { ConstructionLine } from "../../src/math/line.js";
import { ConstructionCircle } from "../../src/math/circle.js";
import {
  ConstructionArc,
  arcSegmentCount,
  arcChordLength,
} from "../../src/math/arc.js";
import { isClose } from "../../src/python.js";

const TAU = 2.0 * Math.PI;

describe("ConstructionArc", () => {
  it("arc from 2p angle complex", () => {
    const p1: [number, number] = [-15.73335, 10.98719];
    const p2: [number, number] = [-12.67722, 8.76554];
    const angle = 55.24723;
    const arc = ConstructionArc.from2pAngle(p1, p2, angle);

    const arcResult = new ConstructionArc(
      [-12.0826, 12.79635],
      4.07443,
      -153.638906,
      -98.391676,
    );

    expect(arc.center.isclose(arcResult.center, 1e-9, 1e-5)).toBe(true);
    expect(isClose(arc.radius, arcResult.radius, 1e-9, 1e-5)).toBe(true);
    expect(isClose(arc.startAngle, arcResult.startAngle, 1e-9, 1e-4)).toBe(true);
    expect(isClose(arc.endAngle, arcResult.endAngle, 1e-9, 1e-4)).toBe(true);
  });

  it("arc from 2p angle simple", () => {
    const p1: [number, number] = [2, 1];
    const p2: [number, number] = [0, 3];
    const angle = 90;

    let arc = ConstructionArc.from2pAngle(p1, p2, angle);
    expect(arc.center.isclose([0, 1])).toBe(true);
    expect(isClose(arc.radius, 2)).toBe(true);
    expect(isClose(arc.startAngle, 0, 1e-9, 1e-12)).toBe(true);
    expect(isClose(arc.endAngle, 90)).toBe(true);

    arc = ConstructionArc.from2pAngle(p2, p1, angle);
    expect(arc.center.isclose([2, 3])).toBe(true);
    expect(isClose(arc.radius, 2)).toBe(true);
    expect(isClose(arc.startAngle, 180)).toBe(true);
    expect(isClose(arc.endAngle, -90)).toBe(true);
  });

  it("arc from 2p radius", () => {
    const p1: [number, number] = [2, 1];
    const p2: [number, number] = [0, 3];
    const radius = 2;

    let arc = ConstructionArc.from2pRadius(p1, p2, radius);
    expect(arc.center.isclose([0, 1])).toBe(true);
    expect(isClose(arc.radius, radius)).toBe(true);
    expect(isClose(arc.startAngle, 0)).toBe(true);
    expect(isClose(arc.endAngle, 90)).toBe(true);

    arc = ConstructionArc.from2pRadius(p2, p1, radius);
    expect(arc.center.isclose([2, 3])).toBe(true);
    expect(isClose(arc.radius, radius)).toBe(true);
    expect(isClose(arc.startAngle, 180)).toBe(true);
    expect(isClose(arc.endAngle, -90)).toBe(true);
  });

  it("arc from 3p", () => {
    const p1: [number, number] = [-15.73335, 10.98719];
    const p2: [number, number] = [-12.67722, 8.76554];
    const p3: [number, number] = [-8.00817, 12.79635];
    const arc = ConstructionArc.from3p(p1, p2, p3);

    const arcResult = new ConstructionArc(
      [-12.0826, 12.79635],
      4.07443,
      -153.638906,
      -98.391676,
    );

    expect(arc.center.isclose(arcResult.center, 1e-9, 1e-5)).toBe(true);
    expect(isClose(arc.radius, arcResult.radius, 1e-9, 1e-5)).toBe(true);
    expect(isClose(arc.startAngle, arcResult.startAngle, 1e-9, 1e-4)).toBe(true);
    expect(isClose(arc.endAngle, arcResult.endAngle, 1e-9, 1e-4)).toBe(true);
  });

  // PORT: needs ezdxf.new("R12") / modelspace / add_to_layout — entities and
  // layouts are not ported yet.
  it.skip("spatial arc from 3p — needs ezdxf.new / modelspace / add_to_layout", () => {});

  it("bounding box", () => {
    let bbox = new ConstructionArc([0, 0], 1, 0, 90).boundingBox;
    expect(bbox.extmin.isclose([0, 0])).toBe(true);
    expect(bbox.extmax.isclose([1, 1])).toBe(true);

    bbox = new ConstructionArc([0, 0], 1, 0, 180).boundingBox;
    expect(bbox.extmin.isclose([-1, 0])).toBe(true);
    expect(bbox.extmax.isclose([1, 1])).toBe(true);

    bbox = new ConstructionArc([0, 0], 1, 270, 90).boundingBox;
    expect(bbox.extmin.isclose([0, -1])).toBe(true);
    expect(bbox.extmax.isclose([1, 1])).toBe(true);
  });

  it("angles", () => {
    const arc = new ConstructionArc(undefined, 1, 30, 60);
    expect([...arc.angles(2)]).toEqual([30, 60]);
    expect([...arc.angles(3)]).toEqual([30, 45, 60]);

    arc.startAngle = 180;
    arc.endAngle = 0;
    expect([...arc.angles(2)]).toEqual([180, 0]);
    expect([...arc.angles(3)]).toEqual([180, 270, 0]);

    arc.startAngle = -90;
    arc.endAngle = -180;
    expect([...arc.angles(2)]).toEqual([270, 180]);
    expect([...arc.angles(4)]).toEqual([270, 0, 90, 180]);
  });

  it("vertices", () => {
    const angles = [0, 45, 90, 135, -45, -90, -135, 180];
    const arc = new ConstructionArc([1, 1]);
    const vertices = [...arc.vertices(angles)];
    vertices.forEach((v, i) => {
      const a = (angles[i]! * Math.PI) / 180.0;
      expect(
        v.isclose(new Vec2(1 + Math.cos(a), 1 + Math.sin(a))),
      ).toBe(true);
    });
  });

  it("tangents", () => {
    const angles = [0, 45, 90, 135, -45, -90, -135, 180];
    const sin45 = Math.sin(Math.PI / 4);
    const result: [number, number][] = [
      [0, 1],
      [-sin45, sin45],
      [-1, 0],
      [-sin45, -sin45],
      [sin45, sin45],
      [1, 0],
      [sin45, -sin45],
      [0, -1],
    ];
    const arc = new ConstructionArc([1, 1]);
    const vertices = [...arc.tangents(angles)];
    vertices.forEach((v, i) => {
      expect(v.isclose(new Vec2(result[i]!))).toBe(true);
    });
  });

  it("angle span", () => {
    expect(new ConstructionArc(undefined, 1, 30, 270).angleSpan).toBe(240);
    // crossing 0-degree:
    expect(
      new ConstructionArc(undefined, 1, 30, 270, false).angleSpan,
    ).toBe(120);
    // crossing 0-degree:
    expect(new ConstructionArc(undefined, 1, 300, 60).angleSpan).toBe(120);
    expect(
      new ConstructionArc(undefined, 1, 300, 60, false).angleSpan,
    ).toBe(240);
  });

  it("arc segment count", () => {
    const radius = 100;
    const maxSagitta = 2;
    expect(arcSegmentCount(radius, TAU, maxSagitta)).toBe(16);
    const alpha = TAU / 16;
    const l2 = Math.sin(alpha / 2) * radius;
    const sagitta = radius - Math.sqrt(radius ** 2 - l2 ** 2);
    expect(maxSagitta / 2 < sagitta && sagitta < maxSagitta).toBe(true);
  });

  describe("arc segment count errors", () => {
    it("radius zero", () => {
      expect(arcSegmentCount(0, TAU, 1)).toBe(1);
    });
    it("sagitta gt radius", () => {
      expect(arcSegmentCount(1, TAU, 2)).toBe(1);
    });
  });

  it("arc chord length domain error", () => {
    const radius = 0.1;
    expect(arcChordLength(radius, radius * 4)).toBe(0.0);
  });

  it.each([
    [1, 0, 180, 0.35, 3],
    [1, 0, 180, 0.1, 5],
    [0, 0, 360, 0.1, 0], // radius 0 works but yields nothing
    [-1, 0, 180, 0.35, 3], // negative radius same as positive radius
    [1, 270, 90, 0.1, 5], // start angle > end angle
    [1, 90, -90, 0.1, 5],
    [1, 0, 0, 0.1, 0], // angle span 0 works but yields nothing
    [1, -45, -45, 0.1, 0],
  ])("flattening r=%s s=%s e=%s sagitta=%s", (r, s, e, sagitta, count) => {
    const arc = new ConstructionArc([0, 0], r, s, e);
    expect([...arc.flattening(sagitta)].length).toBe(count);
  });

  it.each([
    [2, 0],
    [2, 2],
    [0, 2],
    [2, -2],
    [0, -2],
  ])("point is in arc range (%s, %s)", (px, py) => {
    const arc = new ConstructionArc([0, 0], 1, -90, 90);
    expect(arc.isPointInArcRange(new Vec2(px, py))).toBe(true);
  });

  it.each([
    [-2, 0],
    [-2, 2],
    [-2, -2],
  ])("point is not in arc range (%s, %s)", (px, py) => {
    const arc = new ConstructionArc([0, 0], 1, -90, 90);
    expect(arc.isPointInArcRange(new Vec2(px, py))).toBe(false);
  });

  it.each([
    [[0, 0], [2, 0]], // touches the arc
    [[0, 0], [3, 0]], // intersect
    [[0, 0], [0, 2]], // touches the arc
    [[0, 0], [0, 3]], // intersect
    [[0, 0], [2, 2]], // intersect
    [[0, -1], [2, -1]], // intersect
  ] as [number[], number[]][])(
    "arc intersect line in one point %j %j",
    (s, e) => {
      const arc = new ConstructionArc([0, 0], 2, -90, 90);
      expect(arc.intersectLine(new ConstructionLine(s, e)).length).toBe(1);
    },
  );

  it.each([
    [[-2, 0], [2, 0]], // touches
    [[-2, 1], [2, 1]], // intersect
  ] as [number[], number[]][])(
    "arc intersect line in two points %j %j",
    (s, e) => {
      const arc = new ConstructionArc([0, 0], 2, 0, 180);
      expect(arc.intersectLine(new ConstructionLine(s, e)).length).toBe(2);
    },
  );

  it.each([
    [[0, 2], [1, 2]],
    [[2, 0], [2, 1]],
    [[1, 1], [2, 2]],
  ] as [number[], number[]][])(
    "arc does not intersect line %j %j",
    (s, e) => {
      const arc = new ConstructionArc([0, 0], 1, 0, 90);
      expect(arc.intersectLine(new ConstructionLine(s, e)).length).toBe(0);
    },
  );

  it.each([
    [[0.0, 1.0], 1.0],
    [[0.0, 0.5], 0.5],
    [[2.0, 0.0], 1.0],
  ] as [number[], number][])(
    "arc intersect circle in one point %j r=%s",
    (c, r) => {
      const arc = new ConstructionArc([0, 0], 1, -90, 90);
      expect(arc.intersectCircle(new ConstructionCircle(c, r)).length).toBe(1);
    },
  );

  it.each([
    [[1.0, 0.0], 1.0],
    [[0.5, 0.0], 1.0],
  ] as [number[], number][])(
    "arc intersect circle in two points %j r=%s",
    (c, r) => {
      const arc = new ConstructionArc([0, 0], 1, -90, 90);
      expect(arc.intersectCircle(new ConstructionCircle(c, r)).length).toBe(2);
    },
  );

  it.each([
    [[0.0, 0.0], 0.5], // concentric circle
    [[0.0, 0.0], 1.0], // concentric circle
    [[0.0, 0.0], 2.0], // concentric circle
    [[2.0, 0.0], 0.5], // ) O
  ] as [number[], number][])(
    "arc does not intersect circle %j r=%s",
    (c, r) => {
      const arc = new ConstructionArc([0, 0], 1, -90, 90);
      expect(arc.intersectCircle(new ConstructionCircle(c, r)).length).toBe(0);
    },
  );

  it.each([
    [[2.0, 0.0], 1.0, 90, 270], // touches in one point: )(
    [[1.5, 0.0], 1.0, 90, 180], // intersect
  ] as [number[], number, number, number][])(
    "arc intersect arc in one point %j r=%s s=%s e=%s",
    (c, r, s, e) => {
      const arc = new ConstructionArc([0, 0], 1, -90, 90);
      expect(arc.intersectArc(new ConstructionArc(c, r, s, e)).length).toBe(1);
    },
  );

  it.each([
    [[0.5, 0.0], 1.0, 90, 270], // intersect
    [[1.5, 0.0], 1.0, 90, 270], // intersect
  ] as [number[], number, number, number][])(
    "arc intersect arc in two points %j r=%s s=%s e=%s",
    (c, r, s, e) => {
      const arc = new ConstructionArc([0, 0], 1, -90, 90);
      expect(arc.intersectArc(new ConstructionArc(c, r, s, e)).length).toBe(2);
    },
  );

  it.each([
    [[0.0, 0.0], 1.0, 90, 270], // concentric arcs
    [[-0.5, 0.0], 1.0, 90, 270], // insect circle but not arc: ( )
  ] as [number[], number, number, number][])(
    "arc does not intersect arc %j r=%s s=%s e=%s",
    (c, r, s, e) => {
      const arc = new ConstructionArc([0, 0], 1, -90, 90);
      expect(arc.intersectArc(new ConstructionArc(c, r, s, e)).length).toBe(0);
    },
  );
});
