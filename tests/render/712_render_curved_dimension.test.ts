// Port of upstream/tests/test_07_render/test_712_render_curved_dimension.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
//
// PORT: upstream builds the DIMENSION entities with `msp.add_angular_dim_cra`
// (graphics-factory, W-F3) on a `ezdxf.new(setup=True)` document (the standards
// module, W-?, is not ported and `newDoc({setup:true})` throws). Both are
// replicated inline here per the upstream sources:
//   * `add_angular_dim_cra` → `add_angular_dim_3p` construction
//     (graphicsfactory.py) — produces an ANGULAR_3P (dimtype 5) DIMENSION.
//   * the "EZ_CURVED" dimension style — the subset of
//     `tools/standards.setup_dimstyles`/`setup_dimstyle` attributes that this
//     module's geometry depends on (EZ_M_100_H25_CM base + EZ_CURVED overrides:
//     dimtxt/dimasz/dimgap/dimexe/dimexo = 0.25/0.25/0.1/0.375/0.125,
//     dimtad=1, dimaunit=0, dimazin=2, dimarcsym=2, dimtmove=2).
// No graphicsfactory or standards code is edited; the construction lives in the
// test helpers below.
import { describe, it, expect } from "vitest";
import { newDoc } from "../../src/filemanagement.js";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import { arcAngleSpanDeg } from "../../src/math/construct.js";
import {
  DIM_ANGULAR_3P,
  DIM_BLOCK_EXCLUSIVE,
} from "../../src/lldxf/const.js";
import { DimStyleOverride } from "../../src/entities/dimstyleoverride.js";
import type { Dimension } from "../../src/entities/dimension.js";
import {
  detect_closer_defpoint,
  _CurvedDimensionLine,
} from "../../src/render/dimCurved.js";

// --- inline "EZ_CURVED" dimension style setup (see PORT note) --------------
interface AnyDoc {
  dimstyles: { new: (name: string) => { dxf: Record<string, unknown> } };
  modelspace(): AnyMsp;
}
interface AnyMsp {
  newEntity(type_: string, dxfattribs: Record<string, unknown>): Dimension;
}

function setupEzCurved(doc: AnyDoc): void {
  const ds = doc.dimstyles.new("EZ_CURVED");
  // EZ_M_100_H25_CM base (setup_dimstyle) values used by the renderer:
  ds.dxf.dimtxt = 0.25; // text height
  ds.dxf.dimgap = 0.1; // gap text/dimension line (dimtxt * 0.4)
  ds.dxf.dimexe = 0.375; // extension above (dimtxt * 1.5)
  ds.dxf.dimexo = 0.125; // extension offset (dimtxt / 2)
  ds.dxf.dimtmove = 2; // move text freely without leader
  ds.dxf.dimdec = 2;
  ds.dxf.dimadec = 2;
  // EZ_CURVED overrides:
  ds.dxf.dimasz = 0.25; // arrow size
  ds.dxf.dimtad = 1; // text above dimension line
  ds.dxf.dimaunit = 0; // decimal degrees
  ds.dxf.dimazin = 2; // suppress trailing zeros in angular dimensions
  ds.dxf.dimarcsym = 2; // disable arc symbol
}

// Inline replica of graphicsfactory.add_angular_dim_cra → add_angular_dim_3p.
function addAngularDimCra(
  msp: AnyMsp,
  center: Vec3,
  radius: number,
  start_angle: number,
  end_angle: number,
  distance: number,
  override: Record<string, unknown> | null = null,
): DimStyleOverride {
  const sa = start_angle;
  const ea = end_angle;
  const center_ = new Vec3(center);
  // ca = (sa + ea) / 2 is not correct: e.g. 30, -30 is 0 but should be 180
  const center_angle = sa + arcAngleSpanDeg(sa, ea) / 2.0;
  const base = center_.add(
    Vec3.fromDegAngle(center_angle).mul(radius + distance),
  );
  const p1 = center_.add(Vec3.fromDegAngle(sa).mul(radius));
  const p2 = center_.add(Vec3.fromDegAngle(ea).mul(radius));
  const dimline = msp.newEntity("DIMENSION", {
    dimtype: DIM_ANGULAR_3P | DIM_BLOCK_EXCLUSIVE,
  });
  dimline.updateDxfAttribs({
    dimstyle: "EZ_CURVED",
    text: "<>",
    defpoint: new Vec3(base),
    defpoint2: new Vec3(p1),
    defpoint3: new Vec3(p2),
    defpoint4: new Vec3(center_),
  });
  return new DimStyleOverride(
    dimline,
    override ? new Map(Object.entries(override)) : null,
  );
}

function makeDoc(): AnyDoc {
  const doc = newDoc() as unknown as AnyDoc;
  setupEzCurved(doc);
  return doc;
}

// ---------------------------------------------------------------------------
describe("detect_closer_defpoint", () => {
  // (direction, offset) pairs for the "p1 is closer" cases:
  const p1Cases: Array<[string, Vec2, Vec2]> = [
    ["(+x)", new Vec2(1, 0), new Vec2(0, 0)],
    ["(+y)", new Vec2(0, 1), new Vec2(1, -1)],
    ["(-x)", new Vec2(-1, 0), new Vec2(-2, 3)],
    ["(-y)", new Vec2(0, -1), new Vec2(2, -4)],
    ["angled", new Vec2(2, -1), new Vec2(20, 45)],
  ];
  const p1Bases = [0, 0.5, 1.0, 1.5, 2.0, -0.5, -1.0, -100.0];

  it.each(p1Cases)(
    "p1 is closer to base %s",
    (_id, d, offset) => {
      for (const base of p1Bases) {
        // By equality p1 is preferred over p2! Shift by an arbitrary offset.
        const p1 = d.mul(1).add(offset);
        const p2 = d.mul(3).add(offset);
        const b = d.mul(base).add(offset);
        expect(detect_closer_defpoint(d, b, p1, p2)).toBe(p1);
      }
    },
  );

  const p2Cases: Array<[string, Vec2, Vec2]> = [
    ["(+x)", new Vec2(1, 0), new Vec2(0, -1)],
    ["(+y)", new Vec2(0, 1), new Vec2(2, -2)],
    ["(-x)", new Vec2(-1, 0), new Vec2(2, 5)],
    ["(-y)", new Vec2(0, -1), new Vec2(1, 0)],
    ["angled", new Vec2(2, -1), new Vec2(20, 45)],
  ];
  const p2Bases = [2.5, 3.0, 4.0, 100.0];

  it.each(p2Cases)(
    "p2 is closer to base %s",
    (_id, d, offset) => {
      for (const base of p2Bases) {
        const p1 = d.mul(1).add(offset);
        const p2 = d.mul(3).add(offset);
        const b = d.mul(base).add(offset);
        expect(detect_closer_defpoint(d, b, p1, p2)).toBe(p2);
      }
    },
  );
});

// Vertical centered measurement text should hide the part of the dimension
// line beneath the text. This creates two arcs instead of one.
describe("dimension line divided by measurement text", () => {
  it.each([
    [60, 120],
    [300, 240], // passes 0
    [240, 300],
    [300, 30], // passes 0
  ])("start=%i end=%i", (s, e) => {
    const doc = makeDoc();
    const msp = doc.modelspace();
    const dim = addAngularDimCra(msp, new Vec3(0, 0, 0), 5, s, e, 2, {
      dimtad: 0, // vertical centered text
    });
    dim.render();
    const block = dim.dimension.get_geometry_block() as {
      query(q: string): Iterable<{ dxf: { start_angle: number; end_angle: number } }>;
    };
    const arcs = [...block.query("ARC")];
    expect(arcs.length).toBe(2);
    const sumSpans = arcs.reduce(
      (acc, arc) => acc + arcAngleSpanDeg(arc.dxf.start_angle, arc.dxf.end_angle),
      0,
    );
    // sum of visual arcs should be smaller than the full arc
    expect(sumSpans).toBeLessThan(arcAngleSpanDeg(s, e));
  });
});

function* measureFixedAngle(
  msp: AnyMsp,
  angle: number,
): Generator<DimStyleOverride> {
  const x_dist = 15;
  const radius = 3;
  const distance = 1;
  const delta = angle / 2.0;
  for (const [dimtad, y_dist] of [
    [0, 0],
    [1, 20],
    [4, 40],
  ]) {
    for (let count = 0; count < 8; count++) {
      const center = new Vec2(x_dist * count, y_dist);
      const main_angle = 45.0 * count;
      const start_angle = main_angle - delta;
      const end_angle = main_angle + delta;
      yield addAngularDimCra(
        msp,
        new Vec3(center),
        radius,
        start_angle,
        end_angle,
        distance,
        { dimtad },
      );
    }
  }
}

it("text and arrows fit between extension lines", () => {
  // There is enough space between extension lines to place text and arrows.
  const doc = makeDoc();
  for (const dim of measureFixedAngle(doc.modelspace(), 20)) {
    const render_obj = dim.render();
    expect(render_obj).toBeInstanceOf(_CurvedDimensionLine);
    const r = render_obj as _CurvedDimensionLine;
    expect(r.arrows_outside).toBe(false);
    expect(r.measurement.is_wide_text).toBe(false);
    expect(r.measurement.text_is_outside).toBe(false);
  }
});

describe("has outside text and arrows", () => {
  // The space between extension lines is too narrow to place text and arrows.
  it.each([3, 6])("angle=%i", (angle) => {
    const doc = makeDoc();
    for (const dim of measureFixedAngle(doc.modelspace(), angle)) {
      const render_obj = dim.render();
      expect(render_obj).toBeInstanceOf(_CurvedDimensionLine);
      const r = render_obj as _CurvedDimensionLine;
      expect(r.arrows_outside).toBe(true);
      expect(r.measurement.text_is_outside).toBe(true);
      expect(r.measurement.is_wide_text).toBe(true);
    }
  });
});

it("has outside text and arrows but not a wide text", () => {
  // The space between extension lines is too narrow to place text and arrows,
  // but the text alone has enough space.
  const doc = makeDoc();
  for (const dim of measureFixedAngle(doc.modelspace(), 9)) {
    const render_obj = dim.render();
    expect(render_obj).toBeInstanceOf(_CurvedDimensionLine);
    const r = render_obj as _CurvedDimensionLine;
    expect(r.arrows_outside).toBe(true);
    expect(r.measurement.text_is_outside).toBe(true);
    expect(r.measurement.is_wide_text).toBe(false);
  }
});

it("fixed length extension lines", () => {
  const doc = makeDoc();
  const msp = doc.modelspace();
  const dim = addAngularDimCra(msp, new Vec3(0, 0, 0), 5, 0, 90, 2, {
    dimfxlon: 1, // use fixed length extension lines
    dimexe: 0.7, // length "above" the dimension line
    dimfxl: 0.5, // length "below" the dimension line
  });
  dim.render();
  const block = dim.dimension.get_geometry_block() as {
    query(q: string): Iterable<{ dxf: { start: Vec3; end: Vec3 } }>;
  };
  // only the extension lines are LINE entities:
  for (const line of block.query("LINE")) {
    const length = line.dxf.start.distance(line.dxf.end);
    expect(length).toBeCloseTo(0.5 + 0.7);
  }
});
