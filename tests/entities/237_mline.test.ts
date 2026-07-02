// Copyright (c) 2018-2020 Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_02_dxf_graphics/test_237_mline.py — the MLINE /
// MLINESTYLE / MLineVertex subsystem.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `MagicMock`-patched `update_geometry` → a `vi.fn()` assigned onto the
//   instance; `assert_called_once()` → `toHaveBeenCalledOnce()`.
// * The audit tests use a minimal in-file `Auditor` mock (fixes/errors lists),
//   because the real `Auditor` is a phase-6 module (src/audit.ts is a stub
//   interface). The mock implements the graphic-audit no-ops that
//   `DXFGraphic.audit` invokes plus `addError` / `fixedError` and the
//   `hasErrors` / `hasFixes` getters the tests read.
// * `SupportsVirtualEntities` / `query_virtual_entities` (protocols.py) → the
//   duck-typed `virtualEntities()` method + a local helper, like the 111 test.
import { describe, it, expect, beforeAll, beforeEach, vi } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import { Tags } from "../../src/lldxf/tags.js";
import { MLineVertex, MLine, MLineStyle } from "../../src/entities/mline.js";
import { Matrix44, Vec3 } from "../../src/math/index.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import { AuditError, type Auditor } from "../../src/audit.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

/** PORT: minimal Auditor mock — real Auditor is phase 6. */
function makeAuditor(doc: unknown): Auditor & {
  fixes: { code: number; message: string }[];
  errors: { code: number; message: string }[];
  readonly hasFixes: boolean;
  readonly hasErrors: boolean;
} {
  const fixes: { code: number; message: string }[] = [];
  const errors: { code: number; message: string }[] = [];
  const noop = (): void => {};
  return {
    doc,
    entitydb: (doc as { entitydb?: unknown })?.entitydb,
    fixes,
    errors,
    get hasFixes(): boolean {
      return fixes.length > 0;
    },
    get hasErrors(): boolean {
      return errors.length > 0;
    },
    addError(code: number, message = ""): void {
      errors.push({ code, message });
    },
    fixedError(code: number, message = ""): void {
      fixes.push({ code, message });
    },
    trash: noop,
    addPostAuditJob: noop,
    checkOwnerExist: noop,
    checkForValidLayerName: noop,
    checkEntityColorIndex: noop,
    checkEntityLinetype: noop,
    checkEntityLineweight: noop,
    checkExtrusionVector: noop,
    checkTextStyle: noop,
    checkTransparency: noop,
  };
}

// PORT: `SupportsVirtualEntities` protocol is a duck-typed `virtualEntities()`.
function supportsVirtualEntities(e: unknown): boolean {
  return typeof (e as { virtualEntities?: unknown }).virtualEntities === "function";
}
function queryVirtualEntities(e: { virtualEntities(): Iterable<DXFEntity> }): DXFEntity[] {
  return [...e.virtualEntities()];
}

describe("TestMLine", () => {
  let msp: ReturnType<ReturnType<typeof newDoc>["modelspace"]>;
  beforeAll(() => {
    msp = newDoc().modelspace();
  });

  function mlineMockUpdateGeometry(): MLine {
    const mline = new MLine();
    mline.updateGeometry = vi.fn();
    return mline;
  }

  it("test unbounded mline", () => {
    const mline = new MLine();
    expect(mline.dxf.style_handle).toBeUndefined();
    expect(mline.dxf.style_name).toBe("Standard");
    expect(mline.style).toBeNull();
  });

  it("test generic mline", () => {
    const mline = msp.addMline();
    expect(mline.dxftype()).toBe("MLINE");
    expect(mline.dxf.style_name).toBe("Standard");
    expect(mline.dxf.count).toBe(0);
    expect((mline.dxf.start_location as Vec3).isEqual([0, 0, 0])).toBe(true);
  });

  it("test set justification", () => {
    const mline = mlineMockUpdateGeometry();
    mline.setJustification(mline.BOTTOM);
    expect(mline.dxf.justification).toBe(mline.BOTTOM);
    expect(mline.updateGeometry).toHaveBeenCalledOnce();
  });

  it("test set scale factor", () => {
    const mline = mlineMockUpdateGeometry();
    mline.setScaleFactor(17);
    expect(mline.dxf.scale_factor).toBe(17);
    expect(mline.updateGeometry).toHaveBeenCalledOnce();
  });

  it("test close state", () => {
    const mline = mlineMockUpdateGeometry();
    expect(mline.isClosed).toBe(false);
    mline.close(true);
    expect(mline.isClosed).toBe(true);
    expect(mline.updateGeometry).toHaveBeenCalledOnce();
  });

  it("test point count management", () => {
    const mline = new MLine();
    mline.loadVertices(Tags.fromText(VTX_2));
    expect(mline.vertices.length).toBe(2);
    expect(mline.length).toBe(2);
    expect(mline.dxf.count).toBe(2); // should be a callback to __len__()
  });

  it("test add first vertex", () => {
    const mline = new MLine();
    mline.extend([[0, 0, 0]]);
    expect(mline.startLocation().isEqual([0, 0, 0])).toBe(true);
    expect(mline.length).toBe(1);
  });

  it("test add two vertices", () => {
    // MLineStyle is required
    const mline = msp.addMline([
      [0, 0],
      [10, 0],
    ]);
    expect(mline.startLocation().isEqual([0, 0, 0])).toBe(true);
    expect(mline.length).toBe(2);
    expect(mline.vertices[0]!.line_direction.isclose([1, 0])).toBe(true);
    expect(mline.vertices[0]!.miter_direction.isclose([0, 1])).toBe(true);
    // continue last line segment
    expect(mline.vertices[1]!.line_direction.isclose([1, 0])).toBe(true);
    expect(mline.vertices[1]!.miter_direction.isclose([0, 1])).toBe(true);
  });

  it("test x rotation", () => {
    const mline = msp.addMline([
      [0, 5],
      [10, 5],
    ]);
    const m = Matrix44.xRotate(Math.PI / 2);
    mline.transform(m);
    expect(mline.startLocation().isclose([0, 0, 5])).toBe(true);
    expect((mline.dxf.extrusion as Vec3).isclose([0, -1, 0])).toBe(true);
    expect(mline.dxf.scale_factor).toBe(1);
  });

  it("test translate", () => {
    const mline = msp.addMline([
      [0, 5],
      [10, 5],
    ]);
    const m = Matrix44.translate(1, 1, 1);
    mline.transform(m);
    expect(mline.startLocation().isclose([1, 6, 1])).toBe(true);
    expect(mline.dxf.scale_factor).toBe(1);
  });

  it("test uniform scale", () => {
    const mline = msp.addMline([
      [0, 5],
      [10, 5],
    ]);
    const m = Matrix44.scale(2, 2, 2);
    mline.transform(m);
    expect(mline.startLocation().isclose([0, 10, 0])).toBe(true);
    expect(mline.dxf.scale_factor).toBe(2);
  });

  it("test non uniform scale", () => {
    const mline = msp.addMline([
      [1, 2, 3],
      [3, 4, 3],
    ]);
    const m = Matrix44.scale(2, 1, 3);
    mline.transform(m);
    expect(mline.startLocation().isclose([2, 2, 9])).toBe(true);
    expect(mline.dxf.scale_factor).toBe(1); // ignore non-uniform scaling
  });

  it("test support virtual entities protocol", () => {
    const mline = msp.addMline([
      [1, 2, 3],
      [3, 4, 3],
    ]);
    expect(supportsVirtualEntities(mline)).toBe(true);
    expect(queryVirtualEntities(mline).length).toBeGreaterThan(0);
  });

  it("test virtual sub entities source tracking", () => {
    const mline = msp.addMline([
      [1, 2, 3],
      [3, 4, 3],
    ]);
    const result = new Set([...mline.virtualEntities()].map((e) => e.sourceOfCopy));
    expect(result.size).toBe(1); // only one source of copy expected
    expect(result.has(mline as unknown as DXFEntity)).toBe(true); // mline is the source of copy
  });
});

describe("TestMLineStyle", () => {
  let doc: ReturnType<typeof newDoc>;
  beforeAll(() => {
    doc = newDoc();
  });

  it("test standard mline style", () => {
    const mlineStyle = (doc.mline_styles as { get(n: string): MLineStyle }).get("Standard");
    expect(mlineStyle.dxftype()).toBe("MLINESTYLE");

    const elements = mlineStyle.elements;
    expect(elements.length).toBe(2);
    expect(elements.at(0).offset).toBe(0.5);
    expect(elements.at(0).color).toBe(256);
    expect(elements.at(0).linetype).toBe("BYLAYER");
    expect(elements.at(1).offset).toBe(-0.5);
    expect(elements.at(1).color).toBe(256);
    expect(elements.at(1).linetype).toBe("BYLAYER");
  });

  it("test set defined style", () => {
    const style = (doc.mline_styles as { "new": (n: string) => MLineStyle }).new("DefinedStyle");
    const mline = doc.modelspace().addMline();
    mline.setStyle("DefinedStyle");
    expect(mline.dxf.style_name).toBe("DefinedStyle");
    expect(mline.dxf.style_handle).toBe(style.dxf.handle);
  });

  it("test set undefined style", () => {
    const mline = doc.modelspace().addMline();
    expect(() => mline.setStyle("UndefinedStyle")).toThrow(DXFValueError);
  });

  it("test ordered indices", () => {
    const style = new MLineStyle();
    style.elements.append(5); // top order
    style.elements.append(-5); // bottom border
    style.elements.append(0);
    style.elements.append(1);
    expect(style.orderedIndices()).toEqual([1, 2, 3, 0]);
  });

  it("test invalid element count", () => {
    const style = (doc.mline_styles as { "new": (n: string) => MLineStyle }).new(
      "InvalidMLineStyle",
    );
    expect(style.elements.length).toBe(0);
    const auditor = makeAuditor(doc);
    style.audit(auditor);
    expect(auditor.hasErrors).toBe(true); // invalid element count
  });
});

describe("TestMLineVertex", () => {
  it("test load tags", () => {
    const tags = Tags.fromText(VTX_1);
    const vtx = MLineVertex.load(tags);
    expect(vtx.location).toBeInstanceOf(Vec3);
    expect(vtx.location.isEqual([0, 0, 0])).toBe(true);
    expect(vtx.line_direction.isEqual([1, 0, 0])).toBe(true);
    expect(vtx.miter_direction.isEqual([0, 1, 0])).toBe(true);
    expect(vtx.line_params.length).toBe(3);
    const [p1, p2, p3] = vtx.line_params;
    expect(p1).toEqual([0.5, 0.0]);
    expect(p2).toEqual([0.0, 0.0]);
    expect(p3).toEqual([-0.5, 0.0]);
    expect(vtx.fill_params.length).toBe(3);
    expect(vtx.fill_params.reduce((s, p) => s + p.length, 0)).toBe(0);
  });

  it("test new", () => {
    const vtx = MLineVertex.new(
      [1, 1],
      [1, 0],
      [0, 1],
      [
        [0.5, 0],
        [0, 0],
      ],
      [[], []],
    );
    expect(vtx.location.isEqual([1, 1, 0])).toBe(true);
    expect(vtx.line_direction.isEqual([1, 0, 0])).toBe(true);
    expect(vtx.miter_direction.isEqual([0, 1, 0])).toBe(true);
    expect(vtx.line_params.length).toBe(2);
    const [p1, p2] = vtx.line_params;
    expect(p1).toEqual([0.5, 0]);
    expect(p2).toEqual([0, 0]);
    expect(vtx.fill_params.length).toBe(2);
    expect(vtx.fill_params.reduce((s, p) => s + p.length, 0)).toBe(0);
  });

  it("test export dxf", () => {
    const t = Tags.fromText(VTX_1);
    const vtx = MLineVertex.load(t);
    const collector = new TagCollector();
    vtx.exportDxf(collector);

    const tags = new Tags(collector.tags);
    expect(tags[0]!.code).toBe(11);
    expect(tags[0]!.value).toBe(vtx.location.x);
    expect(tags[1]!.code).toBe(21);
    expect(tags[1]!.value).toBe(vtx.location.y);
    expect(tags[2]!.code).toBe(31);
    expect(tags[2]!.value).toBe(vtx.location.z);

    expect(tags[3]!.code).toBe(12);
    expect(tags[3]!.value).toBe(vtx.line_direction.x);
    expect(tags[4]!.code).toBe(22);
    expect(tags[4]!.value).toBe(vtx.line_direction.y);
    expect(tags[5]!.code).toBe(32);
    expect(tags[5]!.value).toBe(vtx.line_direction.z);

    expect(tags[6]!.code).toBe(13);
    expect(tags[6]!.value).toBe(vtx.miter_direction.x);
    expect(tags[7]!.code).toBe(23);
    expect(tags[7]!.value).toBe(vtx.miter_direction.y);
    expect(tags[8]!.code).toBe(33);
    expect(tags[8]!.value).toBe(vtx.miter_direction.z);

    // line- and fill parameters
    const rest = tags.slice(9);
    const expected = t.slice(3);
    expect(rest.length).toBe(expected.length);
    for (let i = 0; i < rest.length; i++) {
      expect(rest[i]!.code).toBe(expected[i]!.code);
      expect(rest[i]!.value).toBe(expected[i]!.value);
    }
  });
});

describe("TestMLineAudit", () => {
  let doc: ReturnType<typeof newDoc>;
  let mline1: MLine;
  let auditor: ReturnType<typeof makeAuditor>;

  beforeAll(() => {
    doc = newDoc();
    const newStyle = (doc.mline_styles as { "new": (n: string) => MLineStyle }).new("NewStyle1");
    newStyle.elements.append(0.5);
    newStyle.elements.append(0);
  });

  beforeEach(() => {
    auditor = makeAuditor(doc);
    mline1 = doc.modelspace().addMline([
      [0, 0],
      [1, 1],
    ]);
  });

  it("test valid mline", () => {
    mline1.audit(auditor);
    expect(auditor.hasErrors).toBe(false);
    expect(auditor.hasFixes).toBe(false);
  });

  it("test fix invalid style name", () => {
    mline1.dxf.style_name = "test";
    mline1.audit(auditor);
    expect(mline1.dxf.style_name).toBe("Standard");
    expect(auditor.hasFixes).toBe(false); // silent fix
  });

  it("test fix invalid style handle", () => {
    mline1.dxf.style_name = "test";
    mline1.dxf.style_handle = "0";
    mline1.audit(auditor);
    expect(mline1.dxf.style_name).toBe("Standard");
    expect(mline1.dxf.style_handle).toBe(
      (doc.mline_styles as { at(n: string): MLineStyle }).at("Standard").dxf.handle,
    );
    expect(auditor.hasFixes).toBe(true);
  });

  it("test fix invalid style handle by name", () => {
    const newStyle = (doc.mline_styles as { get(n: string): MLineStyle }).get("NewStyle1");
    mline1.dxf.style_name = "NewStyle1";
    mline1.dxf.style_handle = "0";
    mline1.audit(auditor);
    expect(mline1.dxf.style_name).toBe(newStyle.dxf.name);
    expect(mline1.dxf.style_handle).toBe(newStyle.dxf.handle);
    expect(auditor.hasFixes).toBe(true);
  });

  it("test fix invalid line direction", () => {
    mline1.vertices[0]!.line_direction = new Vec3(0, 0, 0);
    mline1.audit(auditor);
    expect(auditor.hasFixes).toBe(true);
  });

  it("test fix invalid miter direction", () => {
    mline1.vertices[0]!.miter_direction = new Vec3(0, 0, 0);
    mline1.audit(auditor);
    expect(auditor.hasFixes).toBe(true);
  });

  it("test fix invalid line parameters", () => {
    mline1.vertices[0]!.line_params = [];
    mline1.audit(auditor);
    expect(auditor.hasFixes).toBe(true);
  });
});

const VTX_1 = `11
0.0
21
0.0
31
0.0
12
1.0
22
0.0
32
0.0
13
0.0
23
1.0
33
0.0
74
2
41
0.5
41
0.0
75
0
74
2
41
0.0
41
0.0
75
0
74
2
41
-0.5
41
0.0
75
0
`;

const VTX_2 = `11
0.0
21
0.0
31
0.0
11
10.0
21
0.0
31
0.0
`;
