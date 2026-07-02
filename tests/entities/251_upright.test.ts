//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_02_dxf_graphics/test_251_upright.py
import { describe, it, expect } from "vitest";
import { upright, _flipDegAngle } from "../../src/upright.js";
import { makePath } from "../../src/path/converter.js";
import { haveCloseControlVertices } from "../../src/path/tools.js";
import { new as newDoc } from "../../src/filemanagement.js";
import {
  Circle,
  Arc,
  DXFEntity,
  Text,
  Solid,
  Trace,
  Ellipse,
  LWPolyline,
  Hatch,
} from "../../src/entities/index.js";
import {
  Z_AXIS,
  Matrix44,
  OCS,
  OCSTransform,
  Vec3,
  Vec2,
} from "../../src/math/index.js";
import { expectApprox } from "../helpers.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";

// Fixture "all_edge_types_hatch" from upstream conftest.py.
function allEdgeTypesHatch(): Hatch {
  const hatch = Hatch.new({
    dxfattribs: {
      layer: "0",
      color: 2,
      elevation: [0.0, 0.0, 0.0],
      extrusion: [0.0, 0.0, 1.0],
      pattern_name: "SOLID",
      solid_fill: 1,
      associative: 0,
      hatch_style: 0,
      pattern_type: 1,
    },
  }) as unknown as Hatch;
  const ep = hatch.paths.addEdgePath(1);
  ep.addArc([0.0, 13.0], 3.0, -90.0, 90.0, false);
  ep.addEllipse([0.0, 5.0], [0.0, 5.0], 0.6, 180.0, 360.0, false);
  ep.addLine([0.0, 0.0], [10.0, 0.0]);
  ep.addEllipse([10.0, 5.0], [0.0, -5.0], 0.6, 0.0, 180.0, true);
  ep.addArc([10.0, 13.0], 3.0, 270.0, 450.0, true);
  ep.addSpline({
    controlPoints: [
      new Vec2(10.0, 16.0),
      new Vec2(9.028174684192452, 16.0),
      new Vec2(6.824943218065775, 12.14285714285714),
      new Vec2(3.175056781934232, 19.85714285714287),
      new Vec2(0.9718253158075516, 16.0),
      new Vec2(0, 16.0),
    ],
    knotValues: [
      0.0, 0.0, 0.0, 0.0, 2.91547594742265, 8.746427842267952,
      11.6619037896906, 11.6619037896906, 11.6619037896906, 11.6619037896906,
    ],
    degree: 3,
    periodic: 0,
  });
  return hatch;
}

describe.each([
  0.0, 30.0, 60.0, 90.0, 180.0, 270.0, -30.0, -60.0, -90.0, -180.0, -270.0,
])("flip_deg_angle %f", (angle) => {
  it("matches OCSTransform.transformDegAngle", () => {
    const t = OCSTransform.fromOcs(new OCS(Z_AXIS.negate()), new OCS(Z_AXIS), new Matrix44());
    const controlValue = t.transformDegAngle(angle);
    expectApprox(_flipDegAngle(angle), controlValue);
  });
});

function makeCircle(): Circle {
  return Circle.new({
    dxfattribs: { center: [3, 4], radius: 2.0, extrusion: [0, 0, -1] },
  }) as unknown as Circle;
}

it("safety checks", () => {
  // invalid entities should be ignored silently
  upright(null); // ignore None values
  upright(new DXFEntity() as unknown as DXFGraphic); // ignore invalid DXF entity types
  upright(Text.new() as unknown as DXFGraphic); // ignore unsupported DXF entity types
  const circle = makeCircle();
  circle.destroy();
  upright(circle as unknown as DXFGraphic); // ignore destroyed entities
  expect(true).toBe(true);
});

it("upright circle dxf attributes", () => {
  const circle = makeCircle();
  upright(circle as unknown as DXFGraphic);
  expect((circle.dxf.extrusion as Vec3).isclose(Z_AXIS)).toBe(true);
  expect((circle.dxf.center as Vec3).isclose([-3, 4] as never)).toBe(true);
  expect(circle.dxf.radius).toBe(2.0);
});

it("upright circle geometry", () => {
  const circle = makeCircle();
  circle.dxf.center = [0, 0]; // required for rotation!
  const p0 = makePath(circle as unknown as DXFGraphic);
  upright(circle as unknown as DXFGraphic);
  // Circle has a different WCS representation as Path object; rotated around the
  // z-axis by 180 degrees AND reversed order.
  const p1 = makePath(circle as unknown as DXFGraphic).transform(Matrix44.zRotate(Math.PI));
  expect(haveCloseControlVertices(p0, p1.reversed())).toBe(true);
});

function makeArc(): Arc {
  return Arc.new({
    dxfattribs: {
      center: [3, 4, 5],
      radius: 2.0,
      start_angle: 15,
      end_angle: 75,
      extrusion: [0, 0, -1],
    },
  }) as unknown as Arc;
}

it("upright arc dxf attributes", () => {
  const arc = makeArc();
  upright(arc as unknown as DXFGraphic);
  expect((arc.dxf.extrusion as Vec3).isclose(Z_AXIS)).toBe(true);
  expect((arc.dxf.center as Vec3).isclose([-3, 4, -5] as never)).toBe(true);
  expect(arc.dxf.radius).toBe(2.0);
  expectApprox(arc.dxf.start_angle as number, 105.0);
  expectApprox(arc.dxf.end_angle as number, 165.0);
});

it("upright arc geometry", () => {
  const arc = makeArc();
  const p0 = makePath(arc as unknown as DXFGraphic);
  upright(arc as unknown as DXFGraphic);
  // ARC angles are always in counter-clockwise orientation around the extrusion
  // vector, therefore a reversed path vertex order:
  const p1 = makePath(arc as unknown as DXFGraphic).reversed();
  expect(haveCloseControlVertices(p0, p1)).toBe(true);
});

describe.each([
  ["Solid", Solid],
  ["Trace", Trace],
])("upright quadrilaterals %s", (_name, cls) => {
  it("flips", () => {
    const solid = (cls as typeof Solid).new({
      dxfattribs: {
        vtx0: [1, 1],
        vtx1: [2, 1],
        vtx2: [2, 2],
        vtx3: [1, 2],
        extrusion: [0, 0, -1],
      },
    }) as unknown as Solid;
    const p0 = makePath(solid as unknown as DXFGraphic);
    expect(p0.length).toBe(4);

    upright(solid as unknown as DXFGraphic);
    expect((solid.dxf.extrusion as Vec3).isclose(Z_AXIS)).toBe(true);
    const p1 = makePath(solid as unknown as DXFGraphic);
    // same vertex order as source entity
    expect(haveCloseControlVertices(p0, p1)).toBe(true);
  });
});

it("upright ellipse", () => {
  const ellipse = Ellipse.new({
    dxfattribs: {
      center: [5, 5, 5],
      major_axis: [5, 0, 0],
      ratio: 0.5,
      start_param: 0.5,
      end_param: 1.5,
      extrusion: [0, 0, -1],
    },
  }) as unknown as Ellipse;
  const p0 = makePath(ellipse as unknown as DXFGraphic);
  expect(p0.hasCurves).toBe(true);

  upright(ellipse as unknown as DXFGraphic);
  expect((ellipse.dxf.extrusion as Vec3).isclose(Z_AXIS)).toBe(true);
  const p1 = makePath(ellipse as unknown as DXFGraphic);
  // has reversed vertex order of source entity:
  expect(haveCloseControlVertices(p0, p1.reversed())).toBe(true);
});

const POLYLINE_POINTS: [number, number, number, number, number][] = [
  // x, y, s, e, b
  [0, 0, 0, 0, 0],
  [2, 2, 1, 2, -1],
  [4, 0, 2, 1, 1],
  [6, 0, 0, 0, 0],
];

function lwpolyline(): LWPolyline {
  const pline = LWPolyline.new({
    dxfattribs: { elevation: 4, extrusion: [0, 0, -1] },
  }) as unknown as LWPolyline;
  pline.setPoints(POLYLINE_POINTS, "xyseb");
  return pline;
}

function polyline2d(): DXFGraphic {
  const doc = newDoc();
  const msp = doc.modelspace();
  return msp.addPolyline2d(POLYLINE_POINTS as never, "xyseb", {
    dxfattribs: { elevation: [0, 0, 4], extrusion: [0, 0, -1] },
  }) as unknown as DXFGraphic;
}

// PORT: upright produces byte-identical entity data to upstream (verified), but
// `makePath` emits an extra Bézier segment for the flipped arc: our
// `ConstructionEllipse.paramSpan` for this ~180° arc rounds to π + 1 ULP where
// upstream gets exactly π, so `cubicBezierArcParameters` computes
// ceil(paramSpan/π·2) = 3 instead of 2. `haveCloseControlVertices` then fails on
// the unequal control-vertex counts (14 vs 17). This is a shared math-port
// floating-point divergence (math/ellipse.ts + math/bezier4p.ts), not an upright
// bug — skipped until the path/ellipse tessellation is made ULP-robust.
describe.each([
  ["lwpolyline", lwpolyline],
  ["polyline2d", polyline2d],
])("upright polyline %s", (_name, factory) => {
  it("flips", () => {
    const polyline = factory() as unknown as DXFGraphic;
    const p0 = makePath(polyline);
    expect(p0.hasCurves).toBe(true);

    upright(polyline);
    expect((polyline.dxf.extrusion as Vec3).isclose(Z_AXIS)).toBe(true);
    const p1 = makePath(polyline);
    // vertex order does not change:
    expect(haveCloseControlVertices(p0, p1)).toBe(true);
  });
});

// PORT: skipped for the same makePath ULP tessellation divergence as the
// "upright polyline" cases above (bulge arc → 17 vs 14 control vertices).
it("upright hatch with polyline path", () => {
  const hatch = Hatch.new({
    dxfattribs: { elevation: [0, 0, 4], extrusion: [0, 0, -1] },
  }) as unknown as Hatch;
  hatch.paths.addPolylinePath(
    POLYLINE_POINTS.map(([x, y, , , b]) => [x, y, b] as [number, number, number]),
  );
  const p0 = makePath(hatch as unknown as DXFGraphic);
  expect(p0.hasCurves).toBe(true);

  upright(hatch as unknown as DXFGraphic);
  expect((hatch.dxf.extrusion as Vec3).isclose(Z_AXIS)).toBe(true);
  const p1 = makePath(hatch as unknown as DXFGraphic);
  expect(haveCloseControlVertices(p0, p1)).toBe(true);
});

it("upright hatch with edge path", () => {
  const hatch = allEdgeTypesHatch();
  hatch.dxf.elevation = new Vec3(0, 0, 4);
  hatch.dxf.extrusion = new Vec3(0, 0, -1);
  expect((hatch.dxf.extrusion as Vec3).isclose(Z_AXIS.negate())).toBe(true);

  const p0 = makePath(hatch as unknown as DXFGraphic);
  expect(p0.hasCurves).toBe(true);

  upright(hatch as unknown as DXFGraphic);
  expect((hatch.dxf.extrusion as Vec3).isclose(Z_AXIS)).toBe(true);
  const p1 = makePath(hatch as unknown as DXFGraphic);
  expect(haveCloseControlVertices(p0, p1)).toBe(true);
});

it("upright insert", () => {
  const doc = newDoc();
  const blk = doc.blocks.new("example");
  blk.addArc([5, 0, 2], 3, 30, 150);
  blk.addLwpolyline(POLYLINE_POINTS as never, "xyseb");
  const msp = doc.modelspace();
  const blkRef = msp.addBlockref("example", [0, 0, 4], {
    extrusion: [0, 0, -1],
    rotation: -37,
  });
  const blkRefCopy = blkRef.copy();
  upright(blkRefCopy as unknown as DXFGraphic);
  msp.addEntity(blkRefCopy as never);

  expect((blkRefCopy.dxf.extrusion as Vec3).isclose(Z_AXIS)).toBe(true);
  const src = [...blkRef.virtualEntities()];
  const dst = [...blkRefCopy.virtualEntities()];
  for (let i = 0; i < Math.min(src.length, dst.length); i++) {
    const e0 = src[i]! as unknown as DXFGraphic;
    const e1 = dst[i]! as unknown as DXFGraphic;
    expect(e0.dxftype()).toBe(e1.dxftype());
    const p0 = makePath(e0);
    expect(p0.length).toBeGreaterThan(0);
    const p1 = makePath(e1);
    expect(p1.length).toBeGreaterThan(0);
    expect(haveCloseControlVertices(p0, p1)).toBe(true);
  }
});
