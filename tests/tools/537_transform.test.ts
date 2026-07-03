//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_537_transform.py
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import * as transform from "../../src/transform.js";
import { VirtualLayout } from "../../src/layouts/base.js";
import { Matrix44, Vec2 } from "../../src/math/index.js";
import {
  MultiLeaderMTextBuilder,
  ConnectionSide,
} from "../../src/render/mleaderRenderer.js";
import { Layer } from "../../src/entities/layer.js";
import { expectApprox } from "../helpers.js";
import type { Vec3 } from "../../src/math/index.js";
import type { DXFGraphic } from "../../src/entities/dxfgfx.js";

// A layout with a POINT, a TEXT and a CIRCLE, either a real modelspace ("doc")
// or a VirtualLayout ("virtual"). Mirrors the indirect `msp` fixture.
function makeInplaceMsp(kind: "doc" | "virtual"): {
  layout: Iterable<DXFGraphic>;
  at(i: number): DXFGraphic;
} {
  let layout: { addPoint: Function; addText: Function; addCircle: Function; at(i: number): DXFGraphic } & Iterable<DXFGraphic>;
  if (kind === "doc") {
    layout = newDoc().modelspace() as never;
  } else {
    layout = new VirtualLayout() as never;
  }
  layout.addPoint([0, 0]);
  layout.addText("TEXT");
  layout.addCircle([0, 0], 1);
  return { layout, at: (i: number) => layout.at(i) };
}

describe("TestInplaceMethod", () => {
  it.each(["doc", "virtual"] as const)(
    "test transformation by matrix without errors (%s)",
    (kind) => {
      const msp = makeInplaceMsp(kind);
      const m = Matrix44.translate(1, 2, 0);
      const log = transform.inplace(msp.layout, m);
      expect(log.length).toBe(0);
      const point = msp.at(0);
      expect((point.dxf.get("location") as Vec3).isclose([1, 2, 0])).toBe(true);
      const text = msp.at(1);
      expect((text.dxf.get("insert") as Vec3).isclose([1, 2, 0])).toBe(true);
      const circle = msp.at(2);
      expect((circle.dxf.get("center") as Vec3).isclose([1, 2, 0])).toBe(true);
    },
  );

  it("test non uniform transformation", () => {
    // not supported by virtual layouts
    const msp = makeInplaceMsp("doc");
    const m = Matrix44.scale(1, 2, 1);
    const log = transform.inplace(msp.layout, m);
    expect(log.length).toBe(0);
    const entity = msp.at(2);
    expect(entity.dxftype()).toBe("ELLIPSE");
  });

  it("test entities without transformation support", () => {
    const m = Matrix44.translate(1, 0, 0);
    const log = transform.inplace([Layer.new() as unknown as DXFGraphic], m);
    expect(log.at(0).error).toBe(transform.Error.TRANSFORMATION_NOT_SUPPORTED);
  });

  it("test acis entities", () => {
    // new in v1.3.0: ACIS entities support a temporary transformation stored by
    // ezdxf and applied before export.
    const msp = new VirtualLayout();
    const body = msp.addBody(); // ACIS entity
    const m = Matrix44.translate(1, 2, 3);
    const log = transform.inplace(msp as unknown as Iterable<DXFGraphic>, m);
    expect(log.length).toBe(0);

    const m2 = body.temporaryTransformation().getMatrix()!;
    const v: [number, number, number] = [3, 2, 1];
    expect(m.transform(v).isclose(m2.transform(v))).toBe(true);
  });
});

describe("TestConvenientFunctions", () => {
  function makeMsp() {
    const msp = new VirtualLayout();
    msp.addPoint([1, 1, 1]);
    return msp;
  }

  it("test translate", () => {
    const msp = makeMsp();
    transform.translate(msp, [1, 2]);
    const point = msp.at(0);
    expect((point.dxf.get("location") as Vec3).isclose([2, 3, 1])).toBe(true);
  });

  it("test scale uniform", () => {
    const msp = makeMsp();
    transform.scaleUniform(msp, 2);
    const point = msp.at(0);
    expect((point.dxf.get("location") as Vec3).isclose([2, 2, 2])).toBe(true);
  });

  it("test scale", () => {
    const msp = makeMsp();
    transform.scale(msp, 2, 3, 4);
    const point = msp.at(0);
    expect((point.dxf.get("location") as Vec3).isclose([2, 3, 4])).toBe(true);
  });

  it("test z rotate", () => {
    const msp = makeMsp();
    transform.zRotate(msp, Math.PI / 2);
    const point = msp.at(0);
    expect((point.dxf.get("location") as Vec3).isclose([-1, 1, 1])).toBe(true);
  });

  it("test y rotate", () => {
    const msp = makeMsp();
    transform.yRotate(msp, Math.PI / 2);
    const point = msp.at(0);
    expect((point.dxf.get("location") as Vec3).isclose([1, 1, -1])).toBe(true);
  });

  it("test x rotate", () => {
    const msp = makeMsp();
    transform.xRotate(msp, Math.PI / 2);
    const point = msp.at(0);
    expect((point.dxf.get("location") as Vec3).isclose([1, -1, 1])).toBe(true);
  });
});

it("test circle non uniform scaling", () => {
  const msp = newDoc().modelspace();
  msp.addCircle([0, 0], 1);
  transform.scale(msp, 3, 2, 1);

  const ellipse = msp.at(0);
  expect(ellipse.dxftype()).toBe("ELLIPSE");
  expect((ellipse.dxf.get("center") as Vec3).isclose([0, 0, 0])).toBe(true);
  expect((ellipse.dxf.get("major_axis") as Vec3).isclose([3, 0, 0])).toBe(true);
  expectApprox(ellipse.dxf.get("ratio") as number, 0.6666666);
});

it("test polyline non uniform scaling", () => {
  const msp = newDoc().modelspace();
  // semi-circle: center=(0, 0); radius=1
  msp.addLwpolyline([
    [-1, 0, 0, 0, 1],
    [1, 0],
  ]);
  transform.scale(msp, 3, 2, 1);

  const ellipse = msp.at(0);
  expect(ellipse.dxftype()).toBe("ELLIPSE");
  expect((ellipse.dxf.get("center") as Vec3).isclose([0, 0, 0])).toBe(true);
  expect((ellipse.dxf.get("major_axis") as Vec3).isclose([3, 0, 0])).toBe(true);
  expectApprox(ellipse.dxf.get("ratio") as number, 0.6666666);
});

it("test virtual entities do not support non uniform scaling", () => {
  const msp = new VirtualLayout();
  msp.addCircle([0, 0], 1);
  const log = transform.scale(msp, 3, 2, 1);

  // does not transform the CIRCLE
  const circle = msp.at(0);
  expect(circle.dxftype()).toBe("CIRCLE");
  expectApprox(circle.dxf.get("radius") as number, 1.0);

  expect(log.length).toBe(1);
  expect(log.at(0).error).toBe(transform.Error.VIRTUAL_ENTITY_NOT_SUPPORTED);
});

describe("TestVirtualCopies", () => {
  function makeMsp() {
    const msp = new VirtualLayout();
    msp.addCircle([0, 0], 1);
    msp.addPoint([1, 1, 1]);
    return msp;
  }

  it("test just copy", () => {
    const msp = makeMsp();
    const [, entities] = transform.copies(msp);
    expect(entities.length).toBe(2);
    expect(entities.every((e) => e.isVirtual)).toBe(true);
  });

  it("test scale virtual circular arcs non uniform", () => {
    const msp = makeMsp();
    const [log, entities] = transform.copies(msp, Matrix44.scale(2, 3, 1));
    expect(log.length).toBe(0);
    expect(entities[0]!.dxftype()).toBe("ELLIPSE");
    expect(entities[1]!.dxftype()).toBe("POINT");
  });

  it("test scale virtual polyline with bulge non uniform", () => {
    const layout = new VirtualLayout();
    layout.addLwpolyline([
      [-1, 0, 0, 0, 1],
      [1, 0],
    ]);

    const [log, entities] = transform.copies(layout, Matrix44.scale(2, 3, 1));
    expect(log.length).toBe(0);
    expect(entities.length).toBe(1);
    expect(entities[0]!.dxftype()).toBe("ELLIPSE");
  });
});

describe("TestMLeaderNonUniformScaling", () => {
  function makeMsp(): ReturnType<ReturnType<typeof newDoc>["modelspace"]> {
    const doc = newDoc();
    const msp = doc.modelspace();
    const mlBuilder = (
      msp as unknown as {
        addMultileaderMtext(style: string): MultiLeaderMTextBuilder;
      }
    ).addMultileaderMtext("Standard");
    mlBuilder.setContent("Line1\nLine2");
    mlBuilder.addLeaderLine(ConnectionSide.right, [new Vec2(40, 15)]);
    mlBuilder.build(new Vec2(5, 0));
    return msp;
  }

  it("test transformation will not be applied inplace", () => {
    const msp = makeMsp();
    const log = transform.scale(msp as never, 2, 3, 1);
    expect(log.at(0).error).toBe(transform.Error.NON_UNIFORM_SCALING_ERROR);
    expect((msp.at(0) as DXFGraphic).dxftype()).toBe("MULTILEADER");
  });

  it("test mleader will not copied", () => {
    const msp = makeMsp();
    const [log, clones] = transform.copies(msp as never, Matrix44.scale(2, 3, 1));
    expect(log.at(0).error).toBe(transform.Error.NON_UNIFORM_SCALING_ERROR);
    expect(clones.length).toBe(0);
  });
});
