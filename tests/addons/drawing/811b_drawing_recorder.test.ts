// Port of upstream/tests/test_08_addons/test_811b_drawing_recorder.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import "../../../src/index.js";
import { new as newDoc } from "../../../src/filemanagement.js";
import type { Drawing } from "../../../src/document.js";
import type { Modelspace } from "../../../src/layouts/layout.js";
import { NumpyPath2d } from "../../../src/npshapes.js";
import { Vec2 } from "../../../src/math/index.js";
import { rect } from "../../../src/path/shapes.js";
import { RenderContext } from "../../../src/addons/drawing/properties.js";
import { Frontend } from "../../../src/addons/drawing/frontend.js";
import {
  Recorder,
  BackendProperties,
  Override,
  FilledPathsRecord,
} from "../../../src/addons/drawing/recorder.js";
import { PathBackend } from "../../../src/addons/drawing/debugBackend.js";
import { expectApprox } from "../../helpers.js";
import { loadSutFontCache } from "../../fonts/sut.js";

beforeAll(() => {
  loadSutFontCache();
});

class MyTestFrontend extends Frontend {
  out: Recorder;
  constructor(ctx: RenderContext, backend: Recorder) {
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

function setup(): [Modelspace, MyTestFrontend] {
  const doc = makeDoc();
  const msp = doc.modelspace();
  const ctx = new RenderContext(doc);
  const frontend = new MyTestFrontend(ctx, new Recorder());
  return [msp, frontend];
}

function replay(frontend: MyTestFrontend, backend: PathBackend): unknown[][] {
  const player = frontend.out.player().copy();
  player.replay(backend);
  return backend.collector as unknown[][];
}

describe("Recorder / Player", () => {
  it("replay layout", () => {
    const [msp, frontend] = setup();
    msp.addPoint([0, 0]);
    msp.addPoint([0, 0]);
    frontend.drawLayout(msp);
    const [bg, pt0, pt1] = replay(frontend, new PathBackend());
    expect(bg![0]).toBe("bgcolor");
    expect(pt0![0]).toBe("point");
    expect(pt1![0]).toBe("point");
  });

  it("points", () => {
    const [msp, frontend] = setup();
    msp.addPoint([0, 0], { layer: "Test1" });
    msp.addPoint([0, 0], { layer: "fail" });
    frontend.drawEntities(msp);
    const [bg, pt0, pt1] = replay(frontend, new PathBackend());
    expect(bg![0]).toBe("bgcolor");
    expect(pt0![0]).toBe("point");
    expect((pt0![pt0!.length - 1] as BackendProperties).layer).toBe("Test1");
    expect(pt1![0]).toBe("point");
    expect((pt1![pt1!.length - 1] as BackendProperties).layer).toBe("fail");
  });

  it("line", () => {
    const [msp, frontend] = setup();
    msp.addLine([0, 0], [1, 0]);
    frontend.drawEntities(msp);
    const [, line] = replay(frontend, new PathBackend());
    expect(line![0]).toBe("line");
  });

  it("lwpolyline as path", () => {
    const [msp, frontend] = setup();
    msp.addLwpolyline([[0, 0], [1, 0], [2, 0]]);
    frontend.drawEntities(msp);
    const [, path] = replay(frontend, new PathBackend());
    expect(path![0]).toBe("path");
  });

  it("replay properties", () => {
    const [msp, frontend] = setup();
    const pline = msp.addLwpolyline([[0, 0], [1, 0], [2, 0]], "xyseb", {
      dxfattribs: { color: 1, lineweight: 70 },
    });
    frontend.drawEntities(msp);
    const [, path] = replay(frontend, new PathBackend());
    const properties = path![2] as BackendProperties;
    expect(properties.color).toBe("#ff0000");
    expectApprox(properties.lineweight, 0.7);
    expect(properties.layer).toBe("0");
    expect(properties.pen).toBe(1);
    expect(properties.handle).toBe(pline.dxf.handle);
  });

  it("override properties at replay", () => {
    const doc = makeDoc();
    const msp = doc.modelspace();
    const ctx = new RenderContext(doc);
    const override = (): Override =>
      new Override(new BackendProperties("#00ff00", 0.5, "1", 2, "FEFE"));

    msp.addLwpolyline([[0, 0], [1, 0], [2, 0]], "xyseb", {
      dxfattribs: { color: 1, lineweight: 70 },
    });
    const backendRecorder = new Recorder();
    new MyTestFrontend(ctx, backendRecorder).drawEntities(msp);

    const player = backendRecorder.player().copy();
    const replayBackend = new PathBackend();
    player.replay(replayBackend, override);

    const properties = (replayBackend.collector as unknown[][])[1]![2] as BackendProperties;
    expect(properties.color).toBe("#00ff00");
    expectApprox(properties.lineweight, 0.5);
    expect(properties.layer).toBe("1");
    expect(properties.pen).toBe(2);
    expect(properties.handle).toBe("FEFE");
  });

  it("banded lwpolyline as filled polygon", () => {
    const [msp, frontend] = setup();
    msp.addLwpolyline([[0, 0], [1, 0], [2, 0]], "xyseb", {
      dxfattribs: { const_width: 0.1 },
    });
    frontend.drawEntities(msp);
    const [, filledPolygon] = replay(frontend, new PathBackend());
    expect(filledPolygon![0]).toBe("filled_polygon");
  });

  it("2d text as filled paths (real DejaVuSans glyphs)", () => {
    const [msp, frontend] = setup();
    msp.addText("test\ntest", { dxfattribs: { style: "DEJAVU" } });
    frontend.drawEntities(msp);
    const [, ...filledPaths] = replay(frontend, new PathBackend());
    expect(filledPaths[0]![0]).toBe("filled_path");
    const textPaths = filledPaths[0]![1] as unknown[];
    expect(textPaths.length).toBe(8);
  });

  it("bounding box", () => {
    const [msp, frontend] = setup();
    const recorder = frontend.out;
    expect(recorder).toBeInstanceOf(Recorder);
    msp.addLwpolyline([[0, 0], [200, 0], [200, 100], [0, 100]]);
    frontend.drawLayout(msp);
    const player = recorder.player().copy();
    player.replay(new PathBackend());
    const bbox = player.bbox();
    expect(bbox.extmin.isclose([0, 0])).toBe(true);
    expect(bbox.extmax.isclose([200, 100])).toBe(true);
  });
});

describe("TestCroppingRecords", () => {
  it("null sized crop box removes everything", () => {
    const props = new BackendProperties();
    const recorder = new Recorder();
    recorder.drawPoint(new Vec2(0, 0), props);

    let player = recorder.player().copy();
    expect(player.records.length).toBe(1);
    player.cropRect([0, 0], [0, 0], 1);
    expect(player.records.length).toBe(0);

    player = recorder.player().copy();
    player.cropRect([0, 0], [0, 1], 1);
    expect(player.records.length).toBe(0);

    player = recorder.player().copy();
    player.cropRect([0, 0], [1, 0], 1);
    expect(player.records.length).toBe(0);
  });

  it("remove entities outside", () => {
    const props = new BackendProperties();
    const recorder = new Recorder();
    recorder.drawPoint(new Vec2(1000, 1000), props);
    recorder.drawLine(new Vec2(100, 0), new Vec2(100, 100), props);
    const path = NumpyPath2d.fromVertices(
      Vec2.list([[0, 100], [50, 100], [100, 100]]),
    );
    recorder.drawPath(path, props);

    const player = recorder.player();
    expect(player.records.length).toBe(3);
    player.cropRect([0, 0], [100, 100], 1);
    expect(player.records.length).toBe(0);
  });

  it("entities inside crop box do not change", () => {
    const props = new BackendProperties();
    const recorder = new Recorder();
    recorder.drawPoint(new Vec2(50, 50), props);

    const player = recorder.player();
    const rec0 = player.records[0];
    player.cropRect([0, 0], [100, 100], 1);
    expect(player.records[0]).toBe(rec0);
  });

  it("crop filled paths", () => {
    const props = new BackendProperties();
    const recorder = new Recorder();
    const square = new NumpyPath2d(rect(100, 100)); // center (0, 0)
    const hole = new NumpyPath2d(rect(50, 50)); // center (0, 0)
    recorder.drawFilledPaths([square, hole], props);

    const player = recorder.player();
    const record0 = player.records[0];
    expect(record0).toBeInstanceOf(FilledPathsRecord);
    const paths0 = (record0 as FilledPathsRecord).paths;

    player.cropRect([0, 0], [100, 100], 1);
    const record1 = player.records[0];
    expect(record1).toBeInstanceOf(FilledPathsRecord);
    expect((record1 as FilledPathsRecord).paths).not.toBe(paths0);

    const paths = (record1 as FilledPathsRecord).paths;
    expectExtents(paths[0]!, [0, 0], [50, 50]);
    expectExtents(paths[1]!, [0, 0], [25, 25]);
  });

  it("does not crop holes inside crop box", () => {
    const props = new BackendProperties();
    const recorder = new Recorder();
    const square = new NumpyPath2d(rect(100, 100));
    const hole = NumpyPath2d.fromVertices(
      Vec2.list([[10, 10], [20, 10], [20, 20], [10, 20]]),
      true,
    );
    recorder.drawFilledPaths([square, hole], props);

    const player = recorder.player();
    const record0 = player.records[0];
    expect(record0).toBeInstanceOf(FilledPathsRecord);
    const hole0 = (record0 as FilledPathsRecord).paths[1];
    player.cropRect([0, 0], [100, 100], 1);

    const record1 = player.records[0];
    expect(record1).toBeInstanceOf(FilledPathsRecord);
    expect((record1 as FilledPathsRecord).paths[1]).toBe(hole0);
  });

  it("does remove holes outside crop box", () => {
    const props = new BackendProperties();
    const recorder = new Recorder();
    const square = new NumpyPath2d(rect(100, 100));
    const hole = NumpyPath2d.fromVertices(
      Vec2.list([[-10, -10], [-20, -10], [-20, -20], [-10, -20]]),
      true,
    );
    recorder.drawFilledPaths([square, hole], props);

    const player = recorder.player();
    player.cropRect([0, 0], [100, 100], 1);

    const record0 = player.records[0];
    expect(record0).toBeInstanceOf(FilledPathsRecord);
    expect((record0 as FilledPathsRecord).paths.length).toBe(1);
  });
});

function expectExtents(
  path: NumpyPath2d,
  mn: [number, number],
  mx: [number, number],
): void {
  const [a, b] = path.extents();
  expect([a.x, a.y]).toEqual(mn);
  expect([b.x, b.y]).toEqual(mx);
}
