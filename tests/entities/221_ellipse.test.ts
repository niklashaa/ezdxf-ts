// Port of upstream/tests/test_02_dxf_graphics/test_221_ellipse.py
// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// PORT — the audit tests use a minimal in-file `Auditor` mock (fixes list +
// deferred trashcan), because the real `Auditor` is a phase-6 module. The mock
// is faithful to the observable behavior these tests assert (fix count,
// entity destruction after empty_trashcan).
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Ellipse, MIN_RATIO, MAX_RATIO } from "../../src/entities/ellipse.js";
import { Arc } from "../../src/entities/arc.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Vec3 } from "../../src/math/index.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import { AuditError } from "../../src/audit.js";
import type { Auditor } from "../../src/audit.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

const ELLIPSE = `0
ELLIPSE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbEllipse
10
0.0
20
0.0
30
0.0
11
1.0
21
0.0
31
0.0
40
1.0
41
0.0
42
6.283185307179586
`;

/** PORT: minimal Auditor mock — real Auditor is phase 6. */
function makeAuditor(doc: unknown): Auditor & {
  fixes: { code: number; message: string }[];
  emptyTrashcan(): void;
} {
  const trashcan = new Set<DXFEntity>();
  const fixes: { code: number; message: string }[] = [];
  const noop = (): void => {};
  return {
    doc,
    entitydb: undefined,
    fixes,
    addError() {},
    fixedError(code: number, message = "") {
      fixes.push({ code, message });
    },
    trash(entity: unknown) {
      const e = entity as DXFEntity;
      if (e && e.isAlive) trashcan.add(e);
    },
    emptyTrashcan() {
      for (const e of trashcan) e.destroy();
      trashcan.clear();
    },
    addPostAuditJob: noop,
    checkOwnerExist: noop,
    checkForValidLayerName: noop,
    checkEntityColorIndex: noop,
    checkEntityLinetype: noop,
    checkEntityLineweight: noop,
    checkExtrusionVector: noop,
    checkTextStyle: noop,
    checkTransparency: noop,
  } as unknown as Auditor & {
    fixes: { code: number; message: string }[];
    emptyTrashcan(): void;
  };
}

function makeEntity(): Ellipse {
  return Ellipse.fromText(ELLIPSE) as Ellipse;
}

it("test registered", () => {
  expect(ENTITY_CLASSES.has("ELLIPSE")).toBe(true);
});

it("test default init", () => {
  const entity = new Ellipse();
  expect(entity.dxftype()).toBe("ELLIPSE");
  expect(entity.dxf.handle).toBeNull();
  expect(entity.dxf.owner).toBeNull();
});

it("test default new", () => {
  const entity = Ellipse.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      color: 7,
      ratio: 0.5,
      center: [1, 2, 3],
      major_axis: [4, 5, 6],
      start_param: 10,
      end_param: 20,
    },
  }) as Ellipse;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
  expect((entity.dxf.center as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect((entity.dxf.major_axis as Vec3).isEqual([4, 5, 6])).toBe(true);
  expect(entity.dxf.ratio).toBe(0.5);
  expect(entity.dxf.start_param).toBe(10);
  expect(entity.dxf.end_param).toBe(20);
});

it("test extrusion can not be a null vector", () => {
  const e = Ellipse.new({ dxfattribs: { extrusion: [0, 0, 0] } }) as Ellipse;
  expect((e.dxf.extrusion as Vec3).isEqual([0, 0, 1])).toBe(true); // expected default extrusion
});

it("test major axis can not be a null vector", () => {
  expect(() => Ellipse.new({ dxfattribs: { major_axis: [0, 0, 0] } })).toThrow(
    DXFValueError,
  );
});

it.each([-2, -1, 0, 1, 2])("test ratio is always valid: %s", (ratio) => {
  const e = Ellipse.new({ dxfattribs: { ratio } }) as Ellipse;
  const abs = Math.abs(e.dxf.ratio as number);
  expect(MIN_RATIO <= abs && abs <= MAX_RATIO).toBe(true);
});

it.each([-1, -0.5, -1e-9])("test ratio can be negative: %s", (ratio) => {
  const e = Ellipse.new({ dxfattribs: { ratio } }) as Ellipse;
  expect((e.dxf.ratio as number) < 0).toBe(true);
});

it("test load from text", () => {
  const entity = makeEntity();
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
  expect((entity.dxf.center as Vec3).isEqual([0, 0, 0])).toBe(true);
  expect((entity.dxf.major_axis as Vec3).isEqual([1, 0, 0])).toBe(true);
  expect(entity.dxf.ratio).toBe(1);
  expect(entity.dxf.start_param).toBe(0);
  expect(entity.dxf.end_param).toBe(Math.PI * 2);
});

it("test get start and end vertex", () => {
  const ellipse = Ellipse.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: {
      center: [1, 2, 3],
      major_axis: [4, 3, 0],
      ratio: 0.7,
      start_param: Math.PI / 2,
      end_param: Math.PI,
      extrusion: [0, 0, -1],
    },
  }) as Ellipse;

  const [start, end] = [
    ...ellipse.vertices([
      ellipse.dxf.start_param as number,
      ellipse.dxf.end_param as number,
    ]),
  ];
  // test values from BricsCAD
  expect(start!.isclose(new Vec3(3.1, -0.8, 3), 1e-9, 1e-6)).toBe(true);
  expect(end!.isclose(new Vec3(-3, -1, 3), 1e-9, 1e-6)).toBe(true);

  // for convenience, but Ellipse.vertices is much more efficient:
  expect(ellipse.startPoint.isclose(new Vec3(3.1, -0.8, 3), 1e-9, 1e-6)).toBe(true);
  expect(ellipse.endPoint.isclose(new Vec3(-3, -1, 3), 1e-9, 1e-6)).toBe(true);
});

it("test write dxf", () => {
  const entity = Ellipse.fromText(ELLIPSE) as Ellipse;
  const collector = new TagCollector();
  entity.exportDxf(collector);
  const expected = basicTagsFromText(ELLIPSE);
  expect(collector.tags.map((t) => [t.code, t.value])).toEqual(
    expected.map((t) => [t.code, t.value]),
  );
});

it("test from arc", () => {
  const arc = Arc.new({ dxfattribs: { center: [2, 2, 2], radius: 3 } }) as Arc;
  const ellipse = Ellipse.fromArc(arc);
  expect((ellipse.dxf.center as Vec3).isEqual([2, 2, 2])).toBe(true);
  expect((ellipse.dxf.major_axis as Vec3).isEqual([3, 0, 0])).toBe(true);
  expect(ellipse.dxf.ratio).toBe(1);
  expect(ellipse.dxf.start_param).toBe(0);
  expect(Math.abs((ellipse.dxf.end_param as number) - 2 * Math.PI) < 1e-9).toBe(true);
});

describe("TestEllipseParameters", () => {
  const doc = newDoc();
  const msp = doc.modelspace();

  it("test adding ellipse with too big ratio", () => {
    expect(() => msp.addEllipse([0, 0], [1, 0], 2.0)).toThrow(DXFValueError);
  });

  it("test adding ellipse with too small ratio", () => {
    // update: 2022-12-15: min ratio is 1e-10
    const ellipse = msp.addEllipse([0, 0], [1, 0], 0.0);
    expect((ellipse.dxf.ratio as number) >= 1e-10).toBe(true);
  });

  it("test adding ellipse with invalid major axis", () => {
    expect(() => msp.addEllipse([0, 0], [0, 0], 0.5)).toThrow(DXFValueError);
  });

  it("test audit max ratio", () => {
    const ellipse = msp.addEllipse([0, 0], [1, 0]);
    // can only happen for loaded DXF files
    ellipse.dxf.unprotectedSet("ratio", 2.0); // hack
    const auditor = makeAuditor(ellipse.doc);
    ellipse.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(ellipse.dxf.ratio).toBe(0.5);
    expect((ellipse.dxf.major_axis as Vec3).isclose(new Vec3(0.0, 2.0, 0.0))).toBe(true);
  });

  it("test audit min ratio", () => {
    const ellipse = msp.addEllipse([0, 0], [1, 0]);
    // can only happen for loaded DXF files
    ellipse.dxf.unprotectedSet("ratio", 1e-11); // hack
    const auditor = makeAuditor(ellipse.doc);
    ellipse.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    // update: 2022-12-15: min ratio is 1e-10
    expect(ellipse.dxf.ratio).toBe(1e-10);
    expect((ellipse.dxf.major_axis as Vec3).isclose(new Vec3(1.0, 0.0, 0.0))).toBe(
      true,
    ); // should not changed
  });

  it("test audit invalid major axis", () => {
    const ellipse = msp.addEllipse([0, 0], [1, 0]);
    // can only happen for loaded DXF files
    ellipse.dxf.unprotectedSet("major_axis", new Vec3(0, 0, 0)); // hack
    const auditor = makeAuditor(ellipse.doc);
    ellipse.audit(auditor);
    auditor.emptyTrashcan();
    expect(auditor.fixes.length).toBe(1);
    expect(ellipse.isAlive).toBe(false); // invalid ellipse should be deleted
  });
});

// tests for swap_axis() are done in test_648_construction_ellipse.py
// tests for params() are done in test_648_construction_ellipse.py

const MALFORMED_ELLIPSE = `0
ELLIPSE
5
0
62
7
330
0
6
LT_EZDXF
8
LY_EZDXF
100
AcDbEllipse
10
1.0
20
2.0
30
3.0
100
AcDbEllipse
11
1.0
21
0.0
31
0.0
40
1.0
41
0.0
42
6.283185307179586
`;

it("test malformed ellipse", () => {
  const ellipse = Ellipse.fromText(MALFORMED_ELLIPSE) as Ellipse;
  expect(ellipse.dxf.layer).toBe("LY_EZDXF");
  expect(ellipse.dxf.linetype).toBe("LT_EZDXF");
  expect(ellipse.dxf.color).toBe(7);
  expect((ellipse.dxf.center as Vec3).isclose(new Vec3(1, 2, 3))).toBe(true);
  expect((ellipse.dxf.major_axis as Vec3).isclose(new Vec3(1, 0, 0))).toBe(true);
  expect(ellipse.dxf.ratio).toBe(1);
  expect(ellipse.dxf.start_param).toBe(0);
  expect(ellipse.dxf.end_param).toBe(Math.PI * 2);
});
