//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//
// Ported from ezdxf/tests/test_08_addons/test_820_openscad.py
import { describe, it, expect } from "vitest";
import * as openscad from "../../src/addons/openscad.js";
import { MeshBuilder } from "../../src/render/mesh.js";
import { Matrix44 } from "../../src/math/index.js";

it("matrix44 to multmatrix str", () => {
  const s = openscad.strMatrix44(Matrix44.translate(20, 30, 40));
  expect(s).toBe(
    "[[1.0, 0.0, 0.0, 20.0]," +
      " [0.0, 1.0, 0.0, 30.0]," +
      " [0.0, 0.0, 1.0, 40.0]," +
      " [0.0, 0.0, 0.0, 1.0]]",
  );
});

describe("TestScriptBuilder", () => {
  it("build boolean operation", () => {
    const m = new MeshBuilder();
    const script = openscad.booleanOperation(openscad.UNION, m, m);
    expect(script).toBe(
      "union() {\n" +
        "polyhedron(points = [\n" +
        "], faces = [\n" +
        "], convexity = 10);\n" +
        "\n" +
        "polyhedron(points = [\n" +
        "], faces = [\n" +
        "], convexity = 10);\n" +
        "\n" +
        "}",
    );
  });

  it.each([
    [openscad.UNION, "union()"],
    [openscad.DIFFERENCE, "difference()"],
    [openscad.INTERSECTION, "intersection()"],
  ])("build all operations %#", (op, func) => {
    const m = new MeshBuilder();
    expect(openscad.booleanOperation(op, m, m).startsWith(func)).toBe(true);
  });

  it("add multmatrix operation", () => {
    const script = new openscad.Script();
    script.addMultmatrix(Matrix44.translate(20, 30, 40));
    const result = script.getString();
    expect(result.startsWith("multmatrix(m = [[")).toBe(true);
    // operation without a pending ';'
    expect(result.endsWith("]])")).toBe(true);
  });

  it("add translation operation", () => {
    const script = new openscad.Script();
    script.addTranslate([10, 20, 30]);
    expect(script.getString()).toBe("translate(v = [10, 20, 30])");
  });

  it("add rotation operation", () => {
    const script = new openscad.Script();
    script.addRotate(10, 20, 30);
    expect(script.getString()).toBe("rotate(a = [10, 20, 30])");
  });

  it("add rotation about axis operation", () => {
    const script = new openscad.Script();
    script.addRotateAboutAxis(40, [10, 20, 30]);
    expect(script.getString()).toBe("rotate(a = 40, v = [10, 20, 30])");
  });

  it("add scale operation", () => {
    const script = new openscad.Script();
    script.addScale(10, 20, 30);
    expect(script.getString()).toBe("scale(v = [10, 20, 30])");
  });

  it("add resize operation", () => {
    const script = new openscad.Script();
    script.addResize(10, 20, 30);
    expect(script.getString()).toBe("resize(newsize = [10, 20, 30])");
  });

  it("add auto resize operation", () => {
    const script = new openscad.Script();
    script.addResize(10, 0, 0, true);
    expect(script.getString()).toBe("resize(newsize = [10, 0, 0], auto = true)");
  });

  it("add multi auto resize operation", () => {
    const script = new openscad.Script();
    script.addResize(10, 0, 0, [false, true, false]);
    expect(script.getString()).toBe(
      "resize(newsize = [10, 0, 0], auto = [false, true, false])",
    );
  });

  it("add mirror operation", () => {
    const script = new openscad.Script();
    script.addMirror([10, 0, 0]);
    expect(script.getString()).toBe("mirror(v = [1, 0, 0])");
  });
});

it("str polygon", () => {
  const s = openscad.strPolygon([
    [0, 0],
    [0, 0],
  ]);
  expect(s).toBe(
    "polygon(points = [\n  [0, 0],\n  [0, 0],\n],\nconvexity = 10);",
  );
});

it("str polygon is automatically closed", () => {
  const s = openscad.strPolygon([
    [0, 0],
    [1, 0],
  ]);
  expect(s).toBe(
    "polygon(points = [\n  [0, 0],\n  [1, 0],\n  [0, 0],\n],\nconvexity = 10);",
  );
});

it("str polygon with holes", () => {
  const s = openscad.strPolygon(
    [
      [0, 0],
      [0, 0],
    ],
    [
      [
        [1, 1],
        [1, 1],
      ],
      [
        [2, 2],
        [2, 2],
      ],
    ],
  );
  expect(s).toBe(
    "polygon(points = [\n" + // list of 6 vertices
      "  [0, 0],\n" +
      "  [0, 0],\n" +
      "  [1, 1],\n" +
      "  [1, 1],\n" +
      "  [2, 2],\n" +
      "  [2, 2],\n" +
      "],\n" +
      "paths = [\n" + // list of 3 paths
      "  [0, 1],\n" + // list of vertex indices of exterior path
      "  [2, 3],\n" + // list of vertex indices of the 1st hole
      "  [4, 5],\n" + // list of vertex indices of the 2nd hole
      "],\n" +
      "convexity = 10);",
  );
});
