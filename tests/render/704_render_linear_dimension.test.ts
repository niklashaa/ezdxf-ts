// Port of upstream/tests/test_07_render/test_704_render_linear_dimension.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
//
// PORT: upstream builds dimensions with `msp.add_linear_dim(...)` and renders
// them via `DimStyleOverride.render()`. Neither `add_linear_dim`
// (graphics-factory, W-F3) nor `DimStyleOverride.get_renderer` (needs the doc
// dimension-renderer wiring, a separate W-F task) is available here, so this
// port replicates exactly what those two do internally:
//   * `addLinearDim` mirrors `GraphicsFactory.add_linear_dim`.
//   * `renderDim` mirrors `DimStyleOverride.render`, but instantiates the
//     concrete `LinearDimension` renderer directly instead of dispatching
//     through `get_renderer`.
//
// PORT: the one/two/limits-tolerance and measurement-text cases in upstream use
// `ezdxf.new("R2007", setup=True)`, which sets up the "EZDXF" DIMSTYLE
// (`dimlfac=100`, `dimdsep="."`, ...). `setup=True` needs
// `ezdxf.tools.standards` (not ported — phase 5), so those cases stay skipped;
// their tolerance/format oracles are already covered directly in
// 704b_dim_base.test.ts. The two cases below use `ezdxf.new()` (no setup) and
// are ported in full.
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { Vec3, type UVec } from "../../src/math/vector.js";
import { UCS } from "../../src/math/ucs.js";
import { DIM_LINEAR, DIM_BLOCK_EXCLUSIVE } from "../../src/lldxf/const.js";
import { DimStyleOverride } from "../../src/entities/dimstyleoverride.js";
import { LinearDimension } from "../../src/render/dimLinear.js";
import { compile_mtext } from "../../src/render/dimBase.js";
import type { Dimension } from "../../src/entities/dimension.js";

// --- test helpers replicating GraphicsFactory.add_linear_dim + DimStyleOverride.render ---

type Msp = ReturnType<Drawing["modelspace"]>;

function safeDimstyle(doc: Drawing, name: string): string {
  return doc.dimstyles.hasEntry(name) ? name : "Standard";
}

function addLinearDim(
  doc: Drawing,
  msp: Msp,
  opts: {
    base: UVec;
    p1: UVec;
    p2: UVec;
    location?: UVec | null;
    text?: string;
    angle?: number;
    dimstyle?: string;
    override?: Record<string, unknown> | null;
  },
): DimStyleOverride {
  const type_ = { dimtype: DIM_LINEAR | DIM_BLOCK_EXCLUSIVE };
  const dimline = msp.newEntity("DIMENSION", type_) as unknown as Dimension;
  const dxfattribs: Record<string, unknown> = {};
  dxfattribs["dimstyle"] = safeDimstyle(doc, opts.dimstyle ?? "EZDXF");
  dxfattribs["defpoint"] = new Vec3(opts.base); // group code 10
  dxfattribs["text"] = String(opts.text ?? "<>");
  dxfattribs["defpoint2"] = new Vec3(opts.p1); // group code 13
  dxfattribs["defpoint3"] = new Vec3(opts.p2); // group code 14
  dxfattribs["angle"] = opts.angle ?? 0;
  dimline.updateDxfAttribs(dxfattribs);

  const override = opts.override
    ? new Map(Object.entries(opts.override))
    : null;
  const style = new DimStyleOverride(dimline, override);
  if (opts.location !== null && opts.location !== undefined) {
    style.set_location(opts.location, false, false);
  }
  return style;
}

// Mirrors DimStyleOverride.render(), but builds the concrete LinearDimension
// renderer directly (get_renderer is not wired yet).
function renderDim(
  doc: Drawing,
  style: DimStyleOverride,
  ucs: UCS | null = null,
  discard = false,
): LinearDimension {
  const renderer = new LinearDimension(style.dimension, ucs, style);
  if (!discard) {
    const block = doc.blocks.newAnonymousBlock("D");
    style.dimension.dxf.geometry = block.name;
    renderer.render(block as never);
  }
  renderer.finalize();
  if (style.dimstyle_attribs.size) {
    style.commit();
  }
  return renderer;
}

// --- tolerance / limits cases: require the EZDXF DIMSTYLE (setup="all") ---

describe("render linear dimension", () => {
  // upstream: @pytest.fixture(scope="module") def dwg() -> ezdxf.new("R2007", setup=True)
  let dwg: Drawing;
  beforeAll(() => {
    dwg = newDoc("R2007", { setup: "all" });
  });

  // test_linear_dimension_with_one_tolerance
  it("linear dimension with one tolerance", () => {
    const msp = dwg.modelspace();
    const dimline = msp.addLinearDim([0, 10], [0, 0], [100, 0]);
    const override = {
      dimlfac: 1,
      dimtol: 1,
      dimtfac: 0.5,
      dimtolj: 0,
      dimtp: 0.01,
      dimtm: 0.01,
    };
    const style = new DimStyleOverride(
      dimline.dimension,
      new Map(Object.entries(override)),
    );
    const renderer = new LinearDimension(dimline.dimension, null, style);
    expect(renderer.measurement.text).toBe("100");
    expect(renderer.measurement.decimal_separator).toBe(".");
    expect(renderer.tol.decimal_places).toBe(2); // default value
    expect(renderer.tol.text).toBe("±0.01");
    expect(renderer.tol.valign).toBe(0);
    expect(compile_mtext(renderer.measurement, renderer.tol)).toBe(
      "\\A0;100{\\H0.50x;±0.01}",
    );
  });

  // test_linear_dimension_with_two_tolerances
  it("linear dimension with two tolerances", () => {
    const msp = dwg.modelspace();
    const dimline = msp.addLinearDim([0, 10], [0, 0], [101, 0]);
    const override = {
      dimlfac: 1,
      dimtol: 1,
      dimtfac: 0.5,
      dimtolj: 1,
      dimtp: 0.02,
      dimtm: 0.03,
    };
    const style = new DimStyleOverride(
      dimline.dimension,
      new Map(Object.entries(override)),
    );
    const renderer = new LinearDimension(dimline.dimension, null, style);
    expect(renderer.measurement.text).toBe("101");
    expect(renderer.measurement.decimal_separator).toBe(".");
    expect(renderer.tol.decimal_places).toBe(2); // default value
    expect(renderer.tol.text_upper).toBe("+0.02");
    expect(renderer.tol.text_lower).toBe("-0.03");
    expect(renderer.tol.valign).toBe(1);
    expect(compile_mtext(renderer.measurement, renderer.tol)).toBe(
      "\\A1;101{\\H0.50x;\\S+0.02^ -0.03;}",
    );
  });

  // test_linear_dimension_with_limits
  it("linear dimension with limits", () => {
    const msp = dwg.modelspace();
    const dimline = msp.addLinearDim([0, 10], [0, 0], [101, 0]);
    const override = {
      dimlfac: 1,
      dimlim: 1,
      dimtfac: 0.5,
      dimtp: 0.02,
      dimtm: 0.03,
    };
    const style = new DimStyleOverride(
      dimline.dimension,
      new Map(Object.entries(override)),
    );
    const renderer = new LinearDimension(dimline.dimension, null, style);
    expect(renderer.measurement.text).toBe("101");
    expect(renderer.measurement.decimal_separator).toBe(".");
    expect(renderer.tol.decimal_places).toBe(2); // default value
    expect(renderer.tol.text_upper).toBe("101.02");
    expect(renderer.tol.text_lower).toBe("100.97");
    expect(compile_mtext(renderer.measurement, renderer.tol)).toBe(
      "{\\H0.50x;\\S101.02^ 100.97;}",
    );
  });

  // test_dimension_insert_attribute_translates_the_block_content
  it("dimension insert attribute translates the block content", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const style = addLinearDim(doc, msp, {
      base: [0, 10],
      p1: [0, 0],
      p2: [100, 0],
    });
    renderDim(doc, style);
    const dim = style.dimension;
    const blk = dim.get_geometry_block() as Iterable<{
      dxftype(): string;
      dxf: { location: Vec3 };
    }>;

    const blkPoints = [...blk].filter((e) => e.dxftype() === "POINT");

    // without the insert attribute, the virtual points should be located at
    // the original location:
    let virtualPoints = [...dim.virtualEntities()].filter(
      (e) => e.dxftype() === "POINT",
    ) as unknown as Array<{ dxf: { location: Vec3 } }>;
    for (let i = 0; i < blkPoints.length; i++) {
      expect(
        virtualPoints[i]!.dxf.location.isclose(blkPoints[i]!.dxf.location),
      ).toBe(true);
    }

    // set an insertion point for this dimension ...
    const INSERT = new Vec3(10, 10, 0);
    dim.dxf.insert = new Vec3(INSERT);
    virtualPoints = [...dim.virtualEntities()].filter(
      (e) => e.dxftype() === "POINT",
    ) as unknown as Array<{ dxf: { location: Vec3 } }>;

    // ... and the virtual points should be translated by the insert vector
    for (let i = 0; i < blkPoints.length; i++) {
      expect(
        virtualPoints[i]!.dxf.location
          .sub(blkPoints[i]!.dxf.location)
          .isclose(INSERT),
      ).toBe(true);
    }
  });

  // test_override_all_colors[1] / [7]
  it.each([1, 7])("override all colors [color=%i]", (color) => {
    const doc = newDoc();
    const msp = doc.modelspace();
    const styleOverride = {
      dimclrt: color,
      dimclrd: color,
      dimclre: color,
    };
    const style = addLinearDim(doc, msp, {
      base: [0, 10],
      p1: [0, 0],
      p2: [100, 0],
      override: styleOverride,
    });
    const dim_renderer = renderDim(doc, style);
    const dimension = dim_renderer.dimension;
    const blk = dimension.get_geometry_block() as Iterable<{
      dxftype(): string;
      dxf: { color: number };
    }>;
    for (const entity of blk) {
      if (entity.dxftype() === "POINT") {
        continue;
      }
      expect(entity.dxf.color).toBe(color);
    }
  });
});
