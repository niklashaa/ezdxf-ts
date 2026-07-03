// Port of upstream/tests/test_08_addons/test_811a_drawing_frontend.py
// Copyright (c) 2020-2024, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import "../../../src/index.js"; // register entity classes
import { new as newDoc } from "../../../src/filemanagement.js";
import type { Drawing } from "../../../src/document.js";
import { Vec2 } from "../../../src/math/index.js";
import { RenderContext } from "../../../src/addons/drawing/properties.js";
import { Frontend, UniversalFrontend } from "../../../src/addons/drawing/frontend.js";
import {
  BackendProperties,
  Properties,
} from "../../../src/addons/drawing/properties.js";
import {
  BasicBackend,
  PathBackend,
} from "../../../src/addons/drawing/debugBackend.js";
import { BkPath2d } from "../../../src/addons/drawing/backend.js";
import { RenderPipeline2d } from "../../../src/addons/drawing/pipeline.js";
import type { BackendInterface } from "../../../src/addons/drawing/backend.js";
import type { DXFGraphic } from "../../../src/entities/dxfgfx.js";
import type { Modelspace } from "../../../src/layouts/layout.js";
import { cube } from "../../../src/render/forms.js";
import { XClip } from "../../../src/xclip.js";
import type { Insert } from "../../../src/entities/index.js";
import { loadSutFontCache } from "../../fonts/sut.js";

beforeAll(() => {
  loadSutFontCache();
});

class ClippingTrackingPipeline extends RenderPipeline2d {
  pushCount = 0;
  popCount = 0;

  override pushClippingShape(shape: never, transform: never): void {
    this.pushCount += 1;
    super.pushClippingShape(shape, transform);
  }

  override popClippingShape(): void {
    this.popCount += 1;
    super.popClippingShape();
  }
}

class ClippingTestFrontend extends UniversalFrontend {
  out: BackendInterface;
  constructor(ctx: RenderContext, backend: BackendInterface) {
    const pipeline = new ClippingTrackingPipeline(backend);
    super(ctx, pipeline);
    this.out = backend;
  }
  get trackingPipeline(): ClippingTrackingPipeline {
    return this.pipeline as ClippingTrackingPipeline;
  }
  get stackDepth(): number {
    return this.trackingPipeline.clippingPortal.stackDepth;
  }
}

class MyTestFrontend extends Frontend {
  out: BasicBackend | PathBackend;
  constructor(ctx: RenderContext, backend: BasicBackend | PathBackend) {
    super(ctx, backend);
    this.out = backend;
  }
}

function makeDoc(): Drawing {
  const d = newDoc();
  d.layers.new("Test1");
  d.styles.add("DEJAVU", { font: "DejaVuSans.ttf" });
  return d;
}

function uniqueTypes(result: unknown[][]): Set<unknown> {
  return new Set(result.map((e) => e[0]));
}

describe("Frontend", () => {
  let doc: Drawing;
  let msp: Modelspace;
  let ctx: RenderContext;
  beforeAll(() => {
    doc = makeDoc();
  });
  const setup = () => {
    doc = makeDoc();
    msp = doc.modelspace();
    ctx = new RenderContext(doc);
  };
  const basicFrontend = () => new MyTestFrontend(ctx, new BasicBackend());
  const pathFrontend = () => new MyTestFrontend(ctx, new PathBackend());
  const getResult = (f: MyTestFrontend) =>
    (f.out as BasicBackend).collector as unknown[][];

  it("basic frontend init", () => {
    setup();
    const basic = basicFrontend();
    expect(basic.out).toBeInstanceOf(BasicBackend);
  });

  it("backend default draw path", () => {
    const backend = new BasicBackend();
    const path = BkPath2d.fromVertices(
      Vec2.list([
        [0, 0],
        [1, 0],
        [2, 0],
      ]),
    );
    backend.drawPath(path, new BackendProperties());
    const result = backend.collector as unknown[][];
    expect(result.length).toBe(2);
    expect(result[0]![0]).toBe("line");
  });

  it("draw layout", () => {
    setup();
    const basic = basicFrontend();
    msp.addPoint([0, 0]);
    msp.addPoint([0, 0]);
    basic.drawLayout(msp);
    const result = getResult(basic);
    expect(result.length).toBe(3);
    expect(result[0]![0]).toBe("bgcolor");
    expect(result[1]![0]).toBe("point");
    expect(result[2]![0]).toBe("point");
  });

  it("draw entities", () => {
    setup();
    const basic = basicFrontend();
    msp.addPoint([0, 0]);
    msp.addPoint([0, 0]);
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(2);
    expect(result[0]![0]).toBe("point");
    expect(result[1]![0]).toBe("point");
  });

  it("filter draw entities", () => {
    setup();
    const basic = basicFrontend();
    msp.addPoint([0, 0], { layer: "L1" });
    msp.addPoint([0, 0], { layer: "L2" });
    basic.drawEntities(msp, {
      filterFunc: (e: DXFGraphic) => e.dxf.layer === "L1",
    });
    const result = getResult(basic);
    expect(result.length).toBe(1);
    expect((result[0]![2] as BackendProperties).layer).toBe("L1");
  });

  it("point and layers", () => {
    setup();
    const basic = basicFrontend();
    msp.addPoint([0, 0], { layer: "Test1" });
    msp.addPoint([0, 0], { layer: "fail" });
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(2);
    expect(result[0]![0]).toBe("point");
    expect((result[0]![result[0]!.length - 1] as BackendProperties).layer).toBe("Test1");
    expect(result[1]![0]).toBe("point");
    expect((result[1]![result[1]!.length - 1] as BackendProperties).layer).toBe("fail");
  });

  it("line", () => {
    setup();
    const basic = basicFrontend();
    msp.addLine([0, 0], [1, 0]);
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(1);
    expect(result[0]![0]).toBe("line");
  });

  it("lwpolyline basic", () => {
    setup();
    const basic = basicFrontend();
    msp.addLwpolyline([[0, 0], [1, 0], [2, 0]]);
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(2);
    expect(uniqueTypes(result)).toEqual(new Set(["line"]));
  });

  it("lwpolyline path", () => {
    setup();
    const pf = pathFrontend();
    msp.addLwpolyline([[0, 0], [1, 0], [2, 0]]);
    pf.drawEntities(msp);
    const result = getResult(pf);
    expect(result.length).toBe(1);
    expect(uniqueTypes(result)).toEqual(new Set(["path"]));
  });

  it("banded lwpolyline", () => {
    setup();
    const basic = basicFrontend();
    msp.addLwpolyline([[0, 0], [1, 0], [2, 0]], "xyseb", {
      dxfattribs: { const_width: 0.1 },
    });
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(1);
    expect(uniqueTypes(result)).toEqual(new Set(["filled_polygon"]));
  });

  it("polyline 2d", () => {
    setup();
    const basic = basicFrontend();
    msp.addPolyline2d([[0, 0], [1, 0], [2, 0]]);
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(2);
    expect(result[0]![0]).toBe("line");
    expect(result[1]![0]).toBe("line");
  });

  it("banded polyline 2d", () => {
    setup();
    const basic = basicFrontend();
    msp.addPolyline2d(
      [
        [0, 0, 0.1, 0.2],
        [1, 0, 0.2, 0.1],
        [2, 0, 0.1, 0.5],
      ],
      "xyse",
    );
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(1);
    expect(result[0]![0]).toBe("filled_polygon");
  });

  it("polyline 3d basic", () => {
    setup();
    const basic = basicFrontend();
    msp.addPolyline3d([[0, 0, 0], [1, 0, 1], [2, 0, 5]]);
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(2);
    expect(uniqueTypes(result)).toEqual(new Set(["line"]));
  });

  it("polyline 3d path", () => {
    setup();
    const pf = pathFrontend();
    msp.addPolyline3d([[0, 0, 0], [1, 0, 1], [2, 0, 5]]);
    pf.drawEntities(msp);
    const result = getResult(pf);
    expect(result.length).toBe(1);
    expect(uniqueTypes(result)).toEqual(new Set(["path"]));
  });

  it("2d arc basic", () => {
    setup();
    const basic = basicFrontend();
    msp.addCircle([0, 0], 2);
    msp.addArc([0, 0], 2, 30, 60, true, { layer: "Test1" });
    msp.addEllipse([0, 0], [1, 0, 0], 0.5, 1, 2, { layer: "Test1" });
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBeGreaterThan(3);
    expect(uniqueTypes(result)).toEqual(new Set(["line"]));
  });

  it("3d circle basic", () => {
    setup();
    const basic = basicFrontend();
    msp.addCircle([0, 0], 2, { extrusion: [0, 1, 1] });
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBeGreaterThan(30);
    expect(uniqueTypes(result)).toEqual(new Set(["line"]));
  });

  it("3d circle path", () => {
    setup();
    const pf = pathFrontend();
    msp.addCircle([0, 0], 2, { extrusion: [0, 1, 1] });
    pf.drawEntities(msp);
    const result = getResult(pf);
    expect(result.length).toBe(1);
    expect(uniqueTypes(result)).toEqual(new Set(["path"]));
  });

  it("basic spline", () => {
    setup();
    const basic = basicFrontend();
    msp.addSpline([[0, 0], [3, 2], [4, 5], [6, 4], [12, 0]]);
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBeGreaterThan(1);
    expect(uniqueTypes(result)).toEqual(new Set(["line"]));
  });

  it("hatch", () => {
    setup();
    const pf = pathFrontend();
    const hatch = msp.addHatch();
    hatch.paths.addPolylinePath([[0, 0], [1, 0], [1, 1], [0, 1]]);
    pf.drawEntities(msp);
    const result = getResult(pf);
    expect(result.length).toBe(1);
    expect(result[0]![0]).toBe("filled_path");
  });

  it("mesh", () => {
    setup();
    const basic = basicFrontend();
    cube().renderMesh(msp);
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(24);
    expect(uniqueTypes(result)).toEqual(new Set(["line"]));
  });

  it("polyface", () => {
    setup();
    const basic = basicFrontend();
    cube().renderPolyface(msp);
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(24);
    expect(uniqueTypes(result)).toEqual(new Set(["line"]));
  });

  it("2d text (real DejaVuSans glyphs)", () => {
    setup();
    const basic = basicFrontend();
    // \n is ignored. Since v1.0.4 the frontend renders text as filled polygons.
    msp.addText("test\ntest", { dxfattribs: { style: "DEJAVU" } });
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(8);
    expect(result[0]![0]).toBe("filled_polygon");
  });

  it("ignore 3d text", () => {
    setup();
    const basic = basicFrontend();
    msp.addText("test", { dxfattribs: { extrusion: [0, 1, 1] } });
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(0);
  });

  it("mtext (real DejaVuSans glyphs)", () => {
    setup();
    const basic = basicFrontend();
    msp.addMtext("line1\nline2", { style: "DEJAVU" });
    basic.drawEntities(msp);
    const result = getResult(basic);
    expect(result.length).toBe(10);
    expect(result[0]![0]).toBe("filled_polygon");
  });
});

// =============================================================================
// Property override tests
// =============================================================================

class FrontendWithOverride extends MyTestFrontend {
  overrideEnabled = true;
  override overrideProperties(entity: DXFGraphic, properties: Properties): void {
    if (!this.overrideEnabled) {
      return;
    }
    if (properties.layer === "T1") {
      properties.layer = "Tx";
    }
    properties.color = "#000000";
    if ((entity.dxf.text as string) === "T2") {
      properties.isVisible = false;
    }
  }
}

function makeOverrideContent(msp: Modelspace): void {
  msp.deleteAllEntities();
  msp.addText("T0", { dxfattribs: { layer: "T0", color: 7, style: "DEJAVU" } });
  msp.addText("T1", { dxfattribs: { layer: "T1", color: 6, style: "DEJAVU" } });
  msp.addText("T2", { dxfattribs: { layer: "T2", color: 5, style: "DEJAVU" } });
}

function overridePropertyFunction(
  entity: DXFGraphic,
  properties: Properties,
): void {
  if (properties.layer === "T1") {
    properties.layer = "Tx";
  }
  properties.color = "#000000";
  if ((entity.dxf.text as string) === "T2") {
    properties.isVisible = false;
  }
}

describe("property override", () => {
  function makeCtx(): [Modelspace, RenderContext] {
    const doc = makeDoc();
    return [doc.modelspace(), new RenderContext(doc)];
  }

  function useOverrideMethod(): unknown[][] {
    const [msp, ctx] = makeCtx();
    const backend = new BasicBackend();
    const frontend = new FrontendWithOverride(ctx, backend);
    makeOverrideContent(msp);
    frontend.drawEntities(msp);
    frontend.overrideEnabled = false;
    frontend.drawEntities(msp);
    return backend.collector as unknown[][];
  }

  function useOverrideFunction(): unknown[][] {
    const [msp, ctx] = makeCtx();
    const backend = new BasicBackend();
    const frontend = new Frontend(ctx, backend);
    makeOverrideContent(msp);
    frontend.pushPropertyOverrideFunction(overridePropertyFunction);
    frontend.drawEntities(msp);
    frontend.popPropertyOverrideFunction();
    frontend.drawEntities(msp);
    return backend.collector as unknown[][];
  }

  it.each([useOverrideMethod, useOverrideFunction])(
    "property override %#",
    (override) => {
      const collector = override();
      expect(collector.length).toBe(10);

      // can modify color property
      let result = collector[0]!;
      expect(result[0]).toBe("filled_polygon");
      expect((result[2] as BackendProperties).color).toBe("#000000");

      // can modify layer property
      result = collector[2]!;
      expect(result[0]).toBe("filled_polygon");
      expect((result[2] as BackendProperties).layer).toBe("Tx");

      // override disabled
      result = collector[4]!;
      expect(result[0]).toBe("filled_polygon");
      expect((result[2] as BackendProperties).color).toBe("#ffffff");

      result = collector[6]!;
      expect(result[0]).toBe("filled_polygon");
      expect((result[2] as BackendProperties).layer).toBe("T1");

      result = collector[8]!;
      expect(result[0]).toBe("filled_polygon");
      expect((result[2] as BackendProperties).layer).toBe("T2");
    },
  );
});

// =============================================================================
// INSERT clipping stack balance tests
// =============================================================================

function makeBlockWithLine(
  doc: Drawing,
  name: string,
  lineEnd: [number, number],
): string {
  const blk = doc.blocks.new(name);
  blk.addLine([0, 0], lineEnd);
  return name;
}

describe("INSERT clipping stack balance", () => {
  function makeCtx(): [Drawing, RenderContext] {
    const doc = makeDoc();
    return [doc, new RenderContext(doc)];
  }

  it("push/pop balanced when frame policy true", () => {
    const [doc, ctx] = makeCtx();
    const blkName = makeBlockWithLine(doc, "CLIP_BLK", [10, 10]);
    const msp = doc.modelspace();
    const insert = msp.addBlockref(blkName, [0, 0]);
    new XClip(insert).setBlockClippingPath([[-1, -1], [2, 2]]);
    doc.header.set("$XCLIPFRAME", 2);

    const frontend = new ClippingTestFrontend(ctx, new BasicBackend());
    frontend.drawEntities(msp);

    expect(frontend.trackingPipeline.pushCount).toBe(1);
    expect(frontend.trackingPipeline.popCount).toBe(1);
    expect(frontend.stackDepth).toBe(0);
  });

  it("push/pop balanced when frame policy false", () => {
    const [doc, ctx] = makeCtx();
    const blkName = makeBlockWithLine(doc, "CLIP_BLK2", [10, 10]);
    const msp = doc.modelspace();
    const insert = msp.addBlockref(blkName, [0, 0]);
    new XClip(insert).setBlockClippingPath([[-1, -1], [2, 2]]);
    doc.header.set("$XCLIPFRAME", 0);

    const frontend = new ClippingTestFrontend(ctx, new BasicBackend());
    frontend.drawEntities(msp);

    expect(frontend.trackingPipeline.pushCount).toBe(1);
    expect(frontend.trackingPipeline.popCount).toBe(1);
    expect(frontend.stackDepth).toBe(0);
  });

  it("no clipping nothing pushed", () => {
    const [doc, ctx] = makeCtx();
    const blkName = makeBlockWithLine(doc, "NO_CLIP_BLK", [10, 10]);
    const msp = doc.modelspace();
    msp.addBlockref(blkName, [0, 0]);

    const frontend = new ClippingTestFrontend(ctx, new BasicBackend());
    frontend.drawEntities(msp);

    expect(frontend.trackingPipeline.pushCount).toBe(0);
    expect(frontend.trackingPipeline.popCount).toBe(0);
    expect(frontend.stackDepth).toBe(0);
  });

  it("nested clipping stacks balanced", () => {
    const [doc, ctx] = makeCtx();
    const innerBlk = makeBlockWithLine(doc, "INNER_BLK", [5, 5]);
    doc.blocks.new("OUTER_BLK").addBlockref(innerBlk, [0, 0]);

    const msp = doc.modelspace();
    const outerInsert = msp.addBlockref("OUTER_BLK", [0, 0]);
    new XClip(outerInsert).setBlockClippingPath([[-2, -2], [20, 20]]);

    for (const e of doc.blocks.get("OUTER_BLK")!) {
      if (e.dxftype() === "INSERT" && e.dxf.name === innerBlk) {
        new XClip(e as unknown as Insert).setBlockClippingPath([[-1, -1], [6, 6]]);
      }
    }

    doc.header.set("$XCLIPFRAME", 0);

    const frontend = new ClippingTestFrontend(ctx, new BasicBackend());
    frontend.drawEntities(msp);

    expect(frontend.trackingPipeline.pushCount).toBe(2);
    expect(frontend.trackingPipeline.popCount).toBe(2);
    expect(frontend.stackDepth).toBe(0);
  });
});
