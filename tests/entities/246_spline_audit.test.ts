// Port of upstream/tests/test_02_dxf_graphics/test_246_spline_audit.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
//
// PORT — the SPLINE audit tests use a minimal in-file `Auditor` mock (fixes
// list + deferred trashcan), because the real `Auditor` is a phase-6 module.
// The mock is faithful to the observable behavior these tests assert (fix
// count/code, and entity destruction only after empty_trashcan()).
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Spline } from "../../src/entities/spline.js";
import {
  requiredFitPoints,
  requiredControlPoints,
  uniformKnotVector,
} from "../../src/math/index.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import { AuditError } from "../../src/audit.js";
import type { Auditor } from "../../src/audit.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

type MockAuditor = Auditor & {
  fixes: { code: number; message: string }[];
  emptyTrashcan(): void;
};

/** PORT: minimal Auditor mock — real Auditor is phase 6. */
function makeAuditor(doc: unknown): MockAuditor {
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
  } as unknown as MockAuditor;
}

const doc = newDoc();
const msp = doc.modelspace();

function freshSpline(): Spline {
  return msp.addSpline();
}
function freshAuditor(): MockAuditor {
  return makeAuditor(doc);
}

function addNFitPoints(s: Spline, count: number): void {
  for (let x = 0; x < count; x++) {
    s.fitPoints.append([x, 0, 0]);
  }
}

function addNControlPoints(s: Spline, count: number): void {
  for (let x = 0; x < count; x++) {
    s.controlPoints.append([x, 0, 0]);
  }
}

it.each([
  [0, 2],
  [1, 2],
  [2, 2],
  [3, 3],
  [4, 4],
  [5, 5],
])("test required fit points without given end tangents: order=%s", (order, expected) => {
  expect(requiredFitPoints(order, false)).toBe(expected);
});

it.each([
  [0, 2],
  [1, 2],
  [2, 2],
  [3, 2],
  [4, 2],
  [5, 3],
])("test required fit points with given end tangents: order=%s", (order, expected) => {
  expect(requiredFitPoints(order, true)).toBe(expected);
});

it.each([
  [0, 2],
  [1, 2],
  [2, 2],
  [3, 3],
  [4, 4],
])("test required control points calculation: order=%s", (order, expected) => {
  expect(requiredControlPoints(order)).toBe(expected);
});

it("test any points present", () => {
  const auditor = freshAuditor();
  const spline = freshSpline();
  spline.audit(auditor);
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_SPLINE_DEFINITION);

  // Test if invalid spline will be destroyed:
  auditor.emptyTrashcan();
  expect(spline.isAlive).toBe(false);
});

it("test degree of spline", () => {
  const auditor = freshAuditor();
  const spline = freshSpline();
  // Attribute validator prevents setting an invalid degree:
  expect(() => {
    spline.dxf.degree = 0;
  }).toThrow(DXFValueError);

  // But could be loaded from DXF file:
  // Hack to test entity validator for degree < 1
  spline.dxf.unprotectedSet("degree", 0);
  spline.audit(auditor);
  expect(auditor.fixes.length).toBe(1);
  expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_SPLINE_DEFINITION);

  // Test if invalid spline will be destroyed:
  auditor.emptyTrashcan();
  expect(spline.isAlive).toBe(false);
});

describe("TestFitPoints", () => {
  it.each([1, 2, 3, 4])("test if fit point count is valid: degree=%s", (degree) => {
    const auditor = freshAuditor();
    const spline = freshSpline();
    const order = degree + 1;
    spline.dxf.degree = degree;
    addNFitPoints(spline, requiredFitPoints(order, true) - 1);

    spline.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_SPLINE_FIT_POINT_COUNT);

    // Test if invalid spline will be destroyed:
    auditor.emptyTrashcan();
    expect(spline.isAlive).toBe(false);
  });

  it("test remove unused knot values", () => {
    const auditor = freshAuditor();
    const spline = freshSpline();
    addNFitPoints(spline, 4);
    // Add arbitrary knot values -- have no meaning for splines defined by fit points:
    spline.knots = [1, 2, 3, 4];
    spline.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_SPLINE_KNOT_VALUE_COUNT);
    expect(spline.knots.length).toBe(0);

    // Spline is usable, test if spline will not be destroyed:
    auditor.emptyTrashcan();
    expect(spline.isAlive).toBe(true);
  });

  it("test remove unused weights", () => {
    const auditor = freshAuditor();
    const spline = freshSpline();
    addNFitPoints(spline, 4);
    // Add arbitrary weights -- have no meaning for splines defined by fit points:
    spline.weights = [1, 2, 2, 1];
    spline.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_SPLINE_WEIGHT_COUNT);
    expect(spline.weights.length).toBe(0);

    // Spline is usable, test if spline will not be destroyed:
    auditor.emptyTrashcan();
    expect(spline.isAlive).toBe(true);
  });
});

describe("TestControlPoints", () => {
  it.each([1, 2, 3, 4])("test auditing control point count: degree=%s", (degree) => {
    const auditor = freshAuditor();
    const spline = freshSpline();
    const order = degree + 1;
    spline.dxf.degree = degree;
    addNControlPoints(spline, requiredControlPoints(order) - 1);

    spline.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(
      AuditError.INVALID_SPLINE_CONTROL_POINT_COUNT,
    );

    // Test if invalid spline will be destroyed:
    auditor.emptyTrashcan();
    expect(spline.isAlive).toBe(false);
  });

  it.each([1, 2, 3, 4])("test auditing knot value count: degree=%s", (degree) => {
    const auditor = freshAuditor();
    const spline = freshSpline();
    const order = degree + 1;
    spline.dxf.degree = degree;
    addNControlPoints(spline, requiredControlPoints(order));
    spline.knots = [1, 2, 3];

    spline.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_SPLINE_KNOT_VALUE_COUNT);

    // Test if invalid spline will be destroyed:
    auditor.emptyTrashcan();
    expect(spline.isAlive).toBe(false);
  });

  it.each([1, 2, 3, 4])("test auditing weight count: degree=%s", (degree) => {
    const auditor = freshAuditor();
    const spline = freshSpline();
    const order = degree + 1;
    spline.dxf.degree = degree;
    const count = requiredControlPoints(order);
    addNControlPoints(spline, count);
    spline.knots = uniformKnotVector(count, order);
    spline.weights = [...Array(count - 1).keys()];

    spline.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_SPLINE_WEIGHT_COUNT);

    // Test if invalid spline will be destroyed:
    auditor.emptyTrashcan();
    expect(spline.isAlive).toBe(false);
  });
});
