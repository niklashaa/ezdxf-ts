// Port of upstream/tests/test_08_addons/test_803_entities_to_code.py
// Copyright (c) 2019 Manfred Moitzi
// License: MIT License
//
// PORT: the dxf2code add-on emits TypeScript/JavaScript source (not Python) —
// see the module header of src/addons/dxf2code.ts. Therefore:
//   * the `_fmt*` string-comparison tests below assert the *TS* emission
//     (documented per test where it differs from upstream Python);
//   * the `translate_to_code_and_execute` round-trip tests run the emitted JS
//     via a `new Function` sandbox (the TS analogue of Python's `exec`), bound
//     with the ezdxf-ts layout + helpers, and compare the recreated entity.
import { describe, it, expect, beforeAll } from "vitest";
import "../../src/index.js";
import { new as ezdxfNew } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import {
  entitiesToCode,
  tableEntriesToCode,
  blockToCode,
  _fmtMapping,
  _fmtList,
  _fmtApiCall,
  _fmtDxfTags,
} from "../../src/addons/dxf2code.js";
import { dxftag } from "../../src/lldxf/types.js";
import { Tags } from "../../src/lldxf/tags.js";
import { LinetypePattern } from "../../src/entities/ltype.js";
import { Vec3 } from "../../src/math/index.js";
import { Line } from "../../src/entities/line.js";
import { Point } from "../../src/entities/point.js";
import { Circle } from "../../src/entities/circle.js";
import { Arc } from "../../src/entities/arc.js";
import { Text } from "../../src/entities/text.js";
import { Solid } from "../../src/entities/solid.js";
import { Shape } from "../../src/entities/shape.js";
import { Ellipse } from "../../src/entities/ellipse.js";
import { Insert } from "../../src/entities/insert.js";
import { AttDef } from "../../src/entities/attrib.js";
import { MText } from "../../src/entities/mtext.js";
import { LWPolyline } from "../../src/entities/lwpolyline.js";
import { Spline } from "../../src/entities/spline.js";
import { Leader } from "../../src/entities/leader.js";
import { Mesh } from "../../src/entities/mesh.js";
import { Layer } from "../../src/entities/layer.js";
import { Linetype } from "../../src/entities/ltype.js";
import { Hatch } from "../../src/entities/hatch.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

let doc: Drawing;
let msp: ReturnType<Drawing["modelspace"]>;
beforeAll(() => {
  doc = ezdxfNew("R2010");
  msp = doc.modelspace();
});

// PORT: the TS analogue of Python's `exec(code, globals())`. The emitted code
// assigns to bare names `e`/`a`/`t`/`tags`/`b`/`ep`; pre-declare them.
function runGenerated(code: string): void {
  const body = `"use strict";\nlet e, a, t, tags, b, ep;\n${code}`;
  // eslint-disable-next-line @typescript-eslint/no-implied-eval
  const fn = new Function(
    "msp",
    "doc",
    "dxftag",
    "Tags",
    "LinetypePattern",
    "Vec3",
    body,
  );
  fn(msp, doc, dxftag, Tags, LinetypePattern, Vec3);
}

function translateToCodeAndExecute(entity: DXFEntity): DXFEntity {
  const code = String(entitiesToCode([entity], "msp"));
  runGenerated(code);
  return [...msp].at(-1) as unknown as DXFEntity;
}

// Compare two DXF attribute values (numbers, strings, or vectors).
function attrEqual(a: unknown, b: unknown): boolean {
  if (a instanceof Vec3 || b instanceof Vec3) {
    return new Vec3(a as never).isclose(new Vec3(b as never));
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

function getAttr(e: DXFEntity, name: string): unknown {
  return (e as unknown as { getDxfAttrib(n: string): unknown }).getDxfAttrib(name);
}

describe("_fmt helpers", () => {
  it("fmt mapping", () => {
    const d = { a: 1, b: "str", c: new Vec3(), d: "xxx \"yyy\" 'zzz'" };
    const r = _fmtMapping(d);
    expect(r[0]).toBe("'a': 1,");
    expect(r[1]).toBe('\'b\': "str",');
    // PORT: vectors emit as JS array literals `[0, 0, 0]` (not `(0.0, 0.0, 0.0)`).
    expect(r[2]).toBe("'c': [0, 0, 0],");
    expect(r[3]).toBe('\'d\': "xxx \\"yyy\\" \'zzz\'",');
  });

  it("fmt int list", () => {
    const r = _fmtList([1, 2, 3]);
    expect(r[0]).toBe("1,");
    expect(r[1]).toBe("2,");
    expect(r[2]).toBe("3,");
  });

  it("fmt float list", () => {
    // PORT: JS `String(1.0) === "1"` (upstream Python emits "1.0").
    const r = _fmtList([1.0, 2.0, 3.0]);
    expect(r[0]).toBe("1,");
    expect(r[1]).toBe("2,");
    expect(r[2]).toBe("3,");
  });

  it("fmt vector list", () => {
    // PORT: vectors/tuples emit as JS array literals.
    const r = _fmtList([new Vec3(), [1.0, 2.0, 3.0]]);
    expect(r[0]).toBe("[0, 0, 0],");
    expect(r[1]).toBe("[1, 2, 3],");
  });

  it("fmt api call", () => {
    // PORT: positional-arg values emit as JS literals (`[0, 0]` not `(0, 0)`).
    const r = _fmtApiCall("msp.add_line(", ["start", "end"], {
      start: [0, 0],
      end: [1, 0],
      color: 7,
    });
    expect(r[0]).toBe("msp.add_line(");
    expect(r[1]).toBe("    start=[0, 0],");
    expect(r[2]).toBe("    end=[1, 0],");
    expect(r[3]).toBe("    dxfattribs={");
    expect(r[4]).toBe("        'color': 7,");
    expect(r[5]).toBe("    },");
    expect(r[6]).toBe(")");
  });

  it("fmt dxf tags", () => {
    const tags = [dxftag(1, "TEXT"), dxftag(10, [1, 2, 3])];
    const code = "[" + _fmtDxfTags(tags).join("") + "]";
    // eslint-disable-next-line @typescript-eslint/no-implied-eval
    const r = new Function("dxftag", `return ${code}`)(dxftag) as unknown[];
    expect(r.length).toBe(tags.length);
    for (let i = 0; i < tags.length; i++) {
      expect((r[i] as { code: number }).code).toBe(tags[i]!.code);
      expect(attrEqual((r[i] as { value: unknown }).value, tags[i]!.value)).toBe(
        true,
      );
    }
  });
});

describe("round-trip translate + execute", () => {
  it("line to code", () => {
    const entity = Line.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7, start: [1, 2, 3], end: [4, 5, 6] },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["color", "start", "end"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(
        true,
      );
    }
  });

  it("point to code", () => {
    const entity = Point.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7, location: [1, 2, 3] },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["color", "location"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("circle to code", () => {
    const entity = Circle.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7, center: [1, 2, 3], radius: 2 },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["color", "center", "radius"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("arc to code", () => {
    const entity = Arc.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {
        color: 7,
        center: [1, 2, 3],
        radius: 2,
        start_angle: 30,
        end_angle: 60,
      },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["color", "center", "radius", "start_angle", "end_angle"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("text to code", () => {
    const entity = Text.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7, text: "xyz", insert: [2, 3, 4] },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["color", "text", "insert"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("solid to code", () => {
    const entity = Solid.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {
        vtx0: [1, 2, 3],
        vtx1: [4, 5, 6],
        vtx2: [7, 8, 9],
        vtx3: [3, 2, 1],
      },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["vtx0", "vtx1", "vtx2", "vtx3"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("shape to code", () => {
    const entity = Shape.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7, name: "shape_name", insert: [2, 3, 4] },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["color", "name", "insert"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("ellipse to code", () => {
    const entity = Ellipse.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {
        color: 7,
        center: [1, 2, 3],
        major_axis: [2, 0, 0],
        ratio: 0.5,
        start_param: 1,
        end_param: 3,
      },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of [
      "color",
      "center",
      "major_axis",
      "ratio",
      "start_param",
      "end_param",
    ]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("insert to code", () => {
    const entity = Insert.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { name: "block1", insert: [2, 3, 4] },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["name", "insert"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("attdef to code", () => {
    const entity = AttDef.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { tag: "TAG1", text: "Text1", insert: [2, 3, 4] },
    });
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["tag", "text", "insert"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
  });

  it("mtext to code", () => {
    const entity = MText.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7, insert: [2, 3, 4] },
    }) as unknown as MText;
    const text = "xxx \"yyy\" 'zzz'";
    entity.text = text;
    const newEntity = translateToCodeAndExecute(entity as unknown as DXFEntity);
    for (const name of ["color", "insert"]) {
      expect(attrEqual(getAttr(newEntity, name), getAttr(entity as never, name))).toBe(true);
    }
    expect((newEntity as unknown as MText).text).toBe("xxx \"yyy\" 'zzz'");
  });

  it("lwpolyline to code", () => {
    const entity = LWPolyline.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7 },
    }) as unknown as LWPolyline;
    entity.setPoints([
      [1, 2, 0, 0, 0],
      [4, 3, 0, 0, 0],
      [7, 8, 0, 0, 0],
    ]);
    const newEntity = translateToCodeAndExecute(
      entity as unknown as DXFEntity,
    ) as unknown as LWPolyline;
    for (const name of ["color", "count"]) {
      expect(attrEqual(getAttr(newEntity as never, name), getAttr(entity as never, name))).toBe(true);
    }
    const np = newEntity.getPoints();
    const ep = entity.getPoints();
    for (let i = 0; i < ep.length; i++) {
      expect(np[i]).toEqual(ep[i]);
    }
  });

  it("polyline to code", () => {
    // POLYLINE does not work without an entity space
    const polyline = msp.addPolyline3d([
      [1, 2, 3],
      [2, 3, 7],
      [9, 3, 1],
      [4, 4, 4],
      [0, 5, 8],
    ]) as unknown as { dxftype(): string; dxf: { flags: number }; points(): Iterable<Vec3>; length: number };

    const newEntity = translateToCodeAndExecute(
      polyline as unknown as DXFEntity,
    ) as unknown as typeof polyline;
    const all = [...msp];
    // Are the last two entities POLYLINE entities?
    expect(all.at(-2)!.dxftype()).toBe(all.at(-1)!.dxftype());
    expect((newEntity as unknown as { length: number }).length).toBe(polyline.length);
    expect(newEntity.dxf.flags).toBe(polyline.dxf.flags);
    const np = [...newEntity.points()];
    const ep = [...polyline.points()];
    for (let i = 0; i < ep.length; i++) {
      expect(np[i]!.isclose(ep[i]!)).toBe(true);
    }
  });

  it("spline to code", () => {
    const entity = Spline.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7, degree: 3 },
    }) as unknown as Spline;
    entity.fitPoints = [[1, 2, 0], [4, 3, 0], [7, 8, 0]];
    entity.controlPoints = [[1, 2, 0], [4, 3, 0], [7, 8, 0]];
    entity.knots = [1, 2, 3, 4, 5, 6, 7];
    entity.weights = [1.0, 2.0, 3.0];
    const newEntity = translateToCodeAndExecute(
      entity as unknown as DXFEntity,
    ) as unknown as Spline;
    for (const name of ["color", "n_knots", "n_control_points", "n_fit_points", "degree"]) {
      expect(attrEqual(getAttr(newEntity as never, name), getAttr(entity as never, name))).toBe(true);
    }
    expect([...newEntity.knots]).toEqual([...entity.knots]);
    const cmpVertices = (a: Iterable<unknown>, b: Iterable<unknown>): boolean => {
      const av = [...a];
      const bv = [...b];
      return av.every((v0, i) => new Vec3(v0 as never).isclose(new Vec3(bv[i] as never)));
    };
    expect(cmpVertices(newEntity.controlPoints, entity.controlPoints)).toBe(true);
    expect(cmpVertices(newEntity.fitPoints, entity.fitPoints)).toBe(true);
    expect([...newEntity.weights]).toEqual([...entity.weights]);
  });

  it("leader to code", () => {
    const entity = Leader.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7 },
    }) as unknown as Leader;
    entity.setVertices([
      [1, 2, 0],
      [4, 3, 0],
      [7, 8, 0],
    ]);
    const newEntity = translateToCodeAndExecute(
      entity as unknown as DXFEntity,
    ) as unknown as Leader;
    expect((newEntity as unknown as { dxf: { color: number } }).dxf.color).toBe(
      (entity as unknown as { dxf: { color: number } }).dxf.color,
    );
    const nv = [...(newEntity as unknown as { vertices: Iterable<Vec3> }).vertices];
    const ev = [...(entity as unknown as { vertices: Iterable<Vec3> }).vertices];
    for (let i = 0; i < ev.length; i++) {
      expect(new Vec3(nv[i] as never).isclose(new Vec3(ev[i] as never))).toBe(true);
    }
  });

  it("mesh to code", async () => {
    const { cube } = await import("../../src/render/forms.js");
    const entity = Mesh.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: { color: 7 },
    }) as unknown as Mesh;
    const c = cube();
    entity.vertices = c.vertices;
    entity.faces = c.faces as never;
    expect([...entity.vertices].length).toBe(8);
    const newEntity = translateToCodeAndExecute(
      entity as unknown as DXFEntity,
    ) as unknown as Mesh;
    const nv = [...newEntity.vertices];
    const ev = [...entity.vertices];
    expect(nv.every((v0, i) => new Vec3(v0 as never).isclose(new Vec3(ev[i] as never)))).toBe(true);
    expect([...newEntity.faces].map((f) => [...f])).toEqual(
      [...entity.faces].map((f) => [...f]),
    );
  });

  it("hatch to code", () => {
    const hatch = new Hatch();
    hatch.setPatternFill("ANGLE");
    hatch.paths.addPolylinePath(
      [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ],
      true,
    );
    const newHatch = translateToCodeAndExecute(
      hatch as unknown as DXFEntity,
    ) as unknown as Hatch;
    expect(newHatch).toBeInstanceOf(Hatch);
    expect(newHatch.hasPatternFill).toBe(true);
    expect(newHatch.pattern!.lines.length).toBe(hatch.pattern!.lines.length);
  });
});

describe("table + block entries", () => {
  it("layer entry", () => {
    const layer = Layer.new({ handle: "LAYER", dxfattribs: { name: "TestTest", color: 3 } });
    const code = tableEntriesToCode([layer as unknown as DXFEntity], "doc");
    runGenerated(String(code));
    const created = doc.layers.get("TestTest");
    expect(created.dxf.color).toBe(3);
  });

  it("ltype entry", () => {
    const ltype = Linetype.new({
      handle: "FFFF",
      dxfattribs: { name: "TEST", description: "TESTDESC" },
    }) as unknown as Linetype;
    ltype.setupPattern([0.2, 0.1, -0.1]);
    const code = tableEntriesToCode([ltype as unknown as DXFEntity], "doc");
    runGenerated(String(code));
    const newLtype = doc.linetypes.get("TEST") as unknown as Linetype;
    expect((newLtype as unknown as { dxf: { description: string } }).dxf.description).toBe(
      (ltype as unknown as { dxf: { description: string } }).dxf.description,
    );
    expect([...newLtype.patternTags.tags]).toEqual([...ltype.patternTags.tags]);
    // all imports added
    expect([...code.imports].some((line) => line.endsWith("tags'"))).toBe(true);
    expect([...code.imports].some((line) => line.endsWith("types'"))).toBe(true);
    expect([...code.imports].some((line) => line.endsWith("ltype'"))).toBe(true);
  });

  it("block to code", () => {
    const testdoc = ezdxfNew();
    const block = testdoc.blocks.new("TestBlock", [0, 0, 0], { description: "test" });
    block.addLine([1, 1], [2, 2]);
    const code = blockToCode(block as never, "doc");
    runGenerated(String(code));
    const newBlock = doc.blocks.get("TestBlock")!;
    expect(newBlock.block!.dxf.description).toBe(block.block!.dxf.description);
    expect([...newBlock][0]!.dxftype()).toBe([...block][0]!.dxftype());
  });
});
