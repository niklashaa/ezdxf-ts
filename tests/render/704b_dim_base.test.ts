// ezdxf-ts specific verification of the pure dim_base foundation
// (src/render/dimBase.ts, W-F2 slice 1).
//
// PORT NOTE: the upstream dim_base tests (test_704 / test_704a) all drive the
// concrete `LinearDimension` renderer, which is not ported yet, so they are
// skipped in 704_*.test.ts / 704a_*.test.ts. To keep the ported dim_base logic
// under executing coverage, this suite exercises the pure, renderer-independent
// pieces directly — reproducing the EXACT oracle strings from upstream
// test_704 (compile_mtext for one/two tolerances and limits) via a minimal
// mock `DimStyleOverride`, plus the standalone formatting helpers.
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { ConstructionBox } from "../../src/math/box.js";
import {
  Tolerance,
  TextBox,
  format_text,
  apply_dimpost,
  sign_char,
  compile_mtext,
  visible_arcs,
  type Measurement,
} from "../../src/render/dimBase.js";
import type { DimStyleOverride } from "../../src/entities/dimstyleoverride.js";

// Minimal structural mock of DimStyleOverride: only `get` and
// `get_decimal_separator` are used by `Tolerance`.
function mockStyle(
  overrides: Record<string, unknown>,
  sep = ".",
): DimStyleOverride {
  return {
    get(attr: string, def: unknown = null): unknown {
      return Object.prototype.hasOwnProperty.call(overrides, attr)
        ? overrides[attr]
        : def;
    },
    get_decimal_separator(): string {
      return sep;
    },
  } as unknown as DimStyleOverride;
}

// Minimal Measurement stand-in for compile_mtext (only `.text` is read).
function mockMeasurement(text: string): Measurement {
  return { text } as unknown as Measurement;
}

describe("sign_char", () => {
  it("returns - for negative", () => expect(sign_char(-1)).toBe("-"));
  it("returns + for positive", () => expect(sign_char(1)).toBe("+"));
  it("returns space for zero", () => expect(sign_char(0)).toBe(" "));
});

describe("format_text", () => {
  it("formats with fixed decimal places", () => {
    expect(format_text(100.0, null, 2, 0, ".")).toBe("100.00");
  });
  it("suppresses trailing zeros when dimzin bit 3 set", () => {
    expect(format_text(300.0, null, 2, 8, ".")).toBe("300");
  });
  it("suppresses leading zeros when dimzin bit 2 set", () => {
    expect(format_text(0.5, null, 4, 4, ".")).toBe(".5000");
  });
  it("applies the decimal separator", () => {
    expect(format_text(1.5, null, 2, 0, ",")).toBe("1,50");
  });
  it("rounds to dimrnd", () => {
    expect(format_text(1.23, 0.5, 2, 0, ".")).toBe("1.00");
  });
});

describe("apply_dimpost", () => {
  it("substitutes the first <>", () => {
    expect(apply_dimpost("300", "<> cm")).toBe("300 cm");
    expect(apply_dimpost("300", "Ø <>")).toBe("Ø 300");
  });
  it("throws when the dimpost string has no <>", () => {
    expect(() => apply_dimpost("300", "cm")).toThrow();
  });
});

// Reproduces the three tolerance scenarios asserted by upstream test_704
// (test_linear_dimension_with_one_tolerance / _two_tolerances / _with_limits).
describe("Tolerance + compile_mtext (upstream test_704 oracles)", () => {
  it("one tolerance", () => {
    const style = mockStyle({
      dimlfac: 1,
      dimtol: 1,
      dimtfac: 0.5,
      dimtolj: 0,
      dimtp: 0.01,
      dimtm: 0.01,
    });
    const tol = new Tolerance(style, 1.0, 1.0, 1.0);
    expect(tol.decimal_places).toBe(2);
    expect(tol.text).toBe("±0.01");
    expect(tol.valign).toBe(0);
    expect(compile_mtext(mockMeasurement("100"), tol)).toBe(
      "\\A0;100{\\H0.50x;±0.01}",
    );
  });

  it("two tolerances", () => {
    const style = mockStyle({
      dimlfac: 1,
      dimtol: 1,
      dimtfac: 0.5,
      dimtolj: 1,
      dimtp: 0.02,
      dimtm: 0.03,
    });
    const tol = new Tolerance(style, 1.0, 1.0, 1.0);
    expect(tol.decimal_places).toBe(2);
    expect(tol.text_upper).toBe("+0.02");
    expect(tol.text_lower).toBe("-0.03");
    expect(tol.valign).toBe(1);
    expect(compile_mtext(mockMeasurement("101"), tol)).toBe(
      "\\A1;101{\\H0.50x;\\S+0.02^ -0.03;}",
    );
  });

  it("limits", () => {
    const style = mockStyle({
      dimlfac: 1,
      dimlim: 1,
      dimtfac: 0.5,
      dimtp: 0.02,
      dimtm: 0.03,
    });
    const tol = new Tolerance(style, 1.0, 1.0, 1.0);
    expect(tol.decimal_places).toBe(2);
    // In the real renderer LinearDimension calls update_limits(measurement):
    tol.update_limits(101);
    expect(tol.text_upper).toBe("101.02");
    expect(tol.text_lower).toBe("100.97");
    expect(compile_mtext(mockMeasurement("101"), tol)).toBe(
      "{\\H0.50x;\\S101.02^ 100.97;}",
    );
  });
});

describe("TextBox", () => {
  it("expands width/height by 2x the gaps", () => {
    const box = new TextBox(new Vec2(0, 0), 4, 2, 0, 0.5, 0.25);
    expect(box.width).toBe(5); // 4 + 2*0.5
    expect(box.height).toBe(2.5); // 2 + 2*0.25
  });
  it("defaults to a zero-size box", () => {
    const box = new TextBox();
    expect(box.width).toBe(0);
    expect(box.height).toBe(0);
  });
});

describe("visible_arcs", () => {
  it("returns the whole arc when the box does not intersect it", () => {
    const box = new ConstructionBox(new Vec2(100, 100), 1, 1, 0);
    const result = visible_arcs(new Vec2(0, 0), 10, 0, Math.PI, box);
    expect(result).toHaveLength(1);
    expect(result[0]![0]).toBeCloseTo(0);
    expect(result[0]![1]).toBeCloseTo(Math.PI);
  });
});
