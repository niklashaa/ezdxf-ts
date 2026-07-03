// Port of upstream/tests/test_02_dxf_graphics/test_243_replace_entity.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { addEntity, replaceEntity } from "../../src/entities/dxfgfx.js";
import { Point } from "../../src/entities/index.js";
import type { Modelspace } from "../../src/layouts/layout.js";
import type { EntityDB } from "../../src/entitydb.js";

// PORT: upstream module-scoped fixtures share one modelspace/entitydb across all
// tests in the module.
describe("replace entity", () => {
  let msp: Modelspace;
  let db: EntityDB;
  beforeAll(() => {
    msp = newDoc().modelspace();
    db = msp.entitydb;
  });

  it("add entity", () => {
    const point = msp.addPoint([0, 0]);
    const newPoint = Point.new({ dxfattribs: { location: [3, 3] } }) as Point;
    addEntity(newPoint, msp);
    expect(msp.has(point)).toBe(true);
    expect(db.has(point.dxf.handle)).toBe(true);
    expect(msp.has(newPoint)).toBe(true);
    expect(db.has(newPoint.dxf.handle)).toBe(true);
    expect(point.dxf.handle).not.toBe(newPoint.dxf.handle);
  });

  it("replace entity", () => {
    const point = msp.addPoint([0, 0]);
    const handle = point.dxf.handle;

    const newPoint = Point.new({ dxfattribs: { location: [3, 3] } }) as Point;
    replaceEntity(point, newPoint, msp);
    expect(point.isAlive).toBe(false);
    expect(msp.has(newPoint)).toBe(true);
    expect(db.has(newPoint.dxf.handle)).toBe(true);
    expect(newPoint.dxf.handle).toBe(handle);
  });

  it("replace entity without layout", () => {
    const point = Point.new({ dxfattribs: { location: [3, 3] } }) as Point;
    db.add(point);
    const handle = point.dxf.handle;

    expect(msp.has(point)).toBe(false);
    expect(db.has(point.dxf.handle)).toBe(true);

    const newPoint = Point.new({ dxfattribs: { location: [3, 3] } }) as Point;
    replaceEntity(point, newPoint, msp);
    expect(point.isAlive).toBe(false);
    expect(msp.has(newPoint)).toBe(false);
    expect(db.has(newPoint.dxf.handle)).toBe(true);
    expect(newPoint.dxf.handle).toBe(handle);
  });

  it("convert circle to ellipse", () => {
    const circle = msp.addCircle([3, 3], 2);
    const ellipse = circle.toEllipse(false);
    expect(db.has(circle.dxf.handle)).toBe(true);
    expect(ellipse.dxftype()).toBe("ELLIPSE");
    expect(db.has(ellipse.dxf.handle)).toBe(true);
    expect(msp.has(circle)).toBe(true);
    expect(msp.has(ellipse)).toBe(true);
  });

  it("replace circle by ellipse", () => {
    const circle = msp.addCircle([3, 3], 2);
    const circleHandle = circle.dxf.handle;
    const ellipse = circle.toEllipse(true);
    expect(circle.isAlive).toBe(false);
    expect(ellipse.dxftype()).toBe("ELLIPSE");
    expect(db.has(ellipse.dxf.handle)).toBe(true);
    expect(ellipse.dxf.handle).toBe(circleHandle);
    expect(msp.has(ellipse)).toBe(true);
  });

  it("convert circle to spline", () => {
    const circle = msp.addCircle([3, 3], 2);
    const spline = circle.toSpline(false);
    expect(db.has(circle.dxf.handle)).toBe(true);
    expect(spline.dxftype()).toBe("SPLINE");
    expect(db.has(spline.dxf.handle)).toBe(true);
    expect(msp.has(circle)).toBe(true);
    expect(msp.has(spline)).toBe(true);
  });

  it("replace circle by spline", () => {
    const circle = msp.addCircle([3, 3], 2);
    const circleHandle = circle.dxf.handle;
    const spline = circle.toSpline(true);
    expect(circle.isAlive).toBe(false);
    expect(spline.dxftype()).toBe("SPLINE");
    expect(db.has(spline.dxf.handle)).toBe(true);
    expect(spline.dxf.handle).toBe(circleHandle);
    expect(msp.has(spline)).toBe(true);
  });

  it("convert ellipse to spline", () => {
    const ellipse = msp.addEllipse([3, 3], [2, 0], 0.5);
    const spline = ellipse.toSpline(false);
    expect(db.has(ellipse.dxf.handle)).toBe(true);
    expect(spline.dxftype()).toBe("SPLINE");
    expect(db.has(spline.dxf.handle)).toBe(true);
    expect(msp.has(ellipse)).toBe(true);
    expect(msp.has(spline)).toBe(true);
  });

  it("replace ellipse by spline", () => {
    const ellipse = msp.addEllipse([3, 3], [2, 0], 0.5);
    const ellipseHandle = ellipse.dxf.handle;
    const spline = ellipse.toSpline(true);
    expect(ellipse.isAlive).toBe(false);
    expect(spline.dxftype()).toBe("SPLINE");
    expect(db.has(spline.dxf.handle)).toBe(true);
    expect(spline.dxf.handle).toBe(ellipseHandle);
    expect(msp.has(spline)).toBe(true);
  });
});
