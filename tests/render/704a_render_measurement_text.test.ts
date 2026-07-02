// Port of upstream/tests/test_07_render/test_704a_render_measurement_text.py
// Copyright (c) 2024 Manfred Moitzi
// License: MIT License
//
// PORT: these tests exercise the dim_base `Measurement` text machinery
// (`text_override`, dimpost/"<>" substitution) through the full render pipeline.
// The concrete `LinearDimension` renderer is now ported (W-F2 slice 2), but the
// expected measurement text ("300" for a 3-unit span) relies on the "EZDXF"
// DIMSTYLE (`dimlfac=100`, `dimdsep="."`) created by `ezdxf.new("R2007",
// setup=True)`. `setup=True` needs `ezdxf.tools.standards` (not ported — phase
// 5), so these stay skipped. The pure `text_override`/dimpost logic is covered
// by 704b_dim_base.test.ts (`apply_dimpost`, `format_text`).
import { describe, it } from "vitest";

const NEEDS =
  "needs EZDXF DIMSTYLE from setup=True (ezdxf.tools.standards, phase 5)";

describe("render measurement text", () => {
  it.skip(`regular measurement text [text=""] — ${NEEDS}`, () => {});
  it.skip(`regular measurement text [text="<>"] — ${NEEDS}`, () => {});
  it.skip(`suppress measurement text — ${NEEDS}`, () => {});
  it.skip(`override measurement text — ${NEEDS}`, () => {});
});
