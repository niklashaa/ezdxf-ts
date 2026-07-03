// Port of upstream/tests/test_03_dxf_layouts/test_301_add_gfx_to_layout.py
// Copyright (C) 2011-2021, Manfred Moitzi
// License: MIT License
//
// PORT — skips:
//   * "delete polyline3d" needs the POLYLINE entity (phase 5).

import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Modelspace } from "../../src/layouts/layout.js";
import { DXFTagStorage, Line } from "../../src/entities/index.js";
import { DXFTypeError } from "../../src/lldxf/const.js";
import type { Vec3 } from "../../src/math/vector.js";

const ALIEN_ENTITY = `0
POINT
100
AcDbEntity
8
0
100
AcDbPoint
10
0.0
20
0.0
30
0.0
`;

describe("add graphic entities to a layout", () => {
  let msp: Modelspace;
  beforeAll(() => {
    msp = newDoc().modelspace();
  });

  // DEFERRED sweep (phase 5): the POLYLINE entity now exists, so this is ported.
  it("delete polyline3d", () => {
    const entityCount = msp.length;
    const db = msp.entitydb;
    const dbCount = db.length;
    const pline = msp.addPolyline3d([
      [0, 0, 0],
      [1, 2, 3],
      [4, 5, 6],
    ]);
    expect(entityCount + 1).toBe(msp.length); // vertices linked to POLYLINE
    // database gets 1x POLYLINE, 3x VERTEX and 1x SEQEND
    expect(dbCount + 5).toBe(msp.entitydb.length);
    expect(pline.seqend!.dxf.owner).toBe(pline.dxf.handle); // POLYLINE owns SEQEND
    expect(pline.seqend!.dxf.handle).not.toBeNull();
    expect(msp.doc.entitydb.has(pline.seqend!.dxf.handle as string)).toBe(true);

    expect(pline.length).toBe(3);
    expect((pline.at(0).dxf.location as Vec3).isEqual([0, 0, 0])).toBe(true);
    expect((pline.at(1).dxf.location as Vec3).isEqual([1, 2, 3])).toBe(true);
    expect((pline.at(2).dxf.location as Vec3).isEqual([4, 5, 6])).toBe(true);
    expect(pline.getMode()).toBe("AcDb3dPolyline");
    expect(pline.is3dPolyline).toBe(true);
    expect(pline.is2dPolyline).toBe(false);
    expect(pline.isClosed).toBe(false);
    const points = [...pline.points()];
    expect(points[0]!.isEqual([0, 0, 0])).toBe(true);
    expect(points[1]!.isEqual([1, 2, 3])).toBe(true);
    expect(points[2]!.isEqual([4, 5, 6])).toBe(true);

    msp.deleteEntity(pline as never);
    expect(entityCount).toBe(msp.length);

    db.purge();
    expect(db.length).toBe(dbCount);
  });

  it("unlink unsupported graphic entity", () => {
    const size = msp.length;
    const alien = DXFTagStorage.fromText(ALIEN_ENTITY) as DXFTagStorage;
    msp.addEntity(alien as never);
    expect(alien.dxf.handle).not.toBeNull();
    // PORT: unset owner is Python `None` → `undefined` for DXFTagStorage.
    expect(alien.dxf.owner == null).toBe(true);
    expect(msp.length).toBe(size + 1);
    msp.unlinkEntity(alien as never);
    expect(msp.length).toBe(size);
    expect(alien.isAlive).toBe(true);
  });

  it("delete unsupported graphic entity", () => {
    const size = msp.length;
    const alien = DXFTagStorage.fromText(ALIEN_ENTITY) as DXFTagStorage;
    msp.addEntity(alien as never);
    msp.deleteEntity(alien as never);
    expect(msp.length).toBe(size);
    expect(alien.isAlive).toBe(false);
  });

  it("cannot add invalid dxf objects", () => {
    expect(() => msp.addEntity(new DXFTagStorage() as never)).toThrow(DXFTypeError);
  });

  it("create line", () => {
    const line = msp.addLine([0, 0], [1, 1]);
    expect((line.dxf.start as { isclose(o: unknown): boolean }).isclose([0, 0])).toBe(
      true,
    );
    expect((line.dxf.end as { isclose(o: unknown): boolean }).isclose([1, 1])).toBe(
      true,
    );
  });

  it("create point", () => {
    const point = msp.addPoint([1, 2]);
    expect((point.dxf.location as { isclose(o: unknown): boolean }).isclose([1, 2])).toBe(
      true,
    );
  });

  it("create circle", () => {
    const circle = msp.addCircle([3, 3], 5);
    expect((circle.dxf.center as { isclose(o: unknown): boolean }).isclose([3, 3])).toBe(
      true,
    );
    expect(circle.dxf.radius).toBe(5.0);
  });

  it("create arc", () => {
    const arc = msp.addArc([3, 3], 5, 30, 60);
    expect((arc.dxf.center as { isclose(o: unknown): boolean }).isclose([3, 3])).toBe(
      true,
    );
    expect(arc.dxf.radius).toBe(5.0);
    expect(arc.dxf.start_angle).toBe(30.0);
    expect(arc.dxf.end_angle).toBe(60.0);
  });

  it("create trace", () => {
    const trace = msp.addTrace([
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
    expect((trace.get(0) as { isclose(o: unknown): boolean }).isclose([0, 0])).toBe(true);
    expect((trace.dxf.vtx1 as { isclose(o: unknown): boolean }).isclose([1, 0])).toBe(
      true,
    );
    expect((trace.get(2) as { isclose(o: unknown): boolean }).isclose([1, 1])).toBe(true);
    expect((trace.dxf.vtx3 as { isclose(o: unknown): boolean }).isclose([0, 1])).toBe(
      true,
    );
  });

  it("create solid", () => {
    const trace = msp.addSolid([
      [0, 0],
      [1, 0],
      [1, 1],
    ]);
    expect((trace.dxf.vtx0 as { isclose(o: unknown): boolean }).isclose([0, 0])).toBe(
      true,
    );
    expect((trace.get(1) as { isclose(o: unknown): boolean }).isclose([1, 0])).toBe(true);
    expect((trace.dxf.vtx2 as { isclose(o: unknown): boolean }).isclose([1, 1])).toBe(
      true,
    );
    expect((trace.get(3) as { isclose(o: unknown): boolean }).isclose([1, 1])).toBe(true);
  });

  it("create 3dface", () => {
    const face = msp.add3dface([
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
    ]);
    expect((face.dxf.vtx0 as { isclose(o: unknown): boolean }).isclose([0, 0, 0])).toBe(
      true,
    );
    expect((face.get(1) as { isclose(o: unknown): boolean }).isclose([1, 0, 0])).toBe(
      true,
    );
    expect((face.dxf.vtx2 as { isclose(o: unknown): boolean }).isclose([1, 1, 0])).toBe(
      true,
    );
    expect((face.get(3) as { isclose(o: unknown): boolean }).isclose([0, 1, 0])).toBe(
      true,
    );
  });

  it("create text", () => {
    const text = msp.addText("text");
    expect(text.dxf.text).toBe("text");
  });

  it("create shape", () => {
    const shape = msp.addShape("TestShape", [1, 2], 3.0);
    expect(shape.dxf.name).toBe("TestShape");
    expect((shape.dxf.insert as { isclose(o: unknown): boolean }).isclose([1, 2])).toBe(
      true,
    );
    expect(shape.dxf.size).toBe(3);
    expect(shape.dxf.rotation).toBe(0);
    expect(shape.dxf.xscale).toBe(1);
    expect(shape.dxf.oblique).toBe(0);
  });

  it("post_bind_hook call", () => {
    // PORT: upstream subclasses DXFGraphic; here a LINE subclass exercises the
    // same factory.bind -> postBindHook path.
    class Checker extends Line {
      postBound = false;
      override postBindHook(): void {
        this.postBound = true;
      }
    }
    const checker = new Checker();
    checker.doc = msp.doc as never;
    msp.addEntity(checker as never);
    expect(checker.postBound).toBe(true);
  });
});
