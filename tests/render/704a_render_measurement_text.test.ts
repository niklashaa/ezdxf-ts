// Port of upstream/tests/test_07_render/test_704a_render_measurement_text.py
// Copyright (c) 2024 Manfred Moitzi
// License: MIT License
//
// Exercises the dim_base `Measurement` text machinery (`text_override`,
// dimpost/"<>" substitution) through the full render pipeline on an EZDXF
// DIMSTYLE document created by `newDoc("R2007", { setup: true })`.
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";

type Msp = ReturnType<Drawing["modelspace"]>;
type Renderer = { geometry: { layout: { query(q: string): QueryLike } } };
type QueryLike = { first: { text: string } | null; length: number };

describe("render measurement text", () => {
  // upstream: @pytest.fixture(scope="module") def msp()
  let msp: Msp;
  beforeAll(() => {
    const doc = newDoc("R2007", { setup: true });
    msp = doc.modelspace();
  });

  // test_regular_measurement_text
  it.each(["", "<>"])("regular measurement text [text=%j]", (text) => {
    const dim = msp.addLinearDim([0, 2], [0, 0], [3, 0]);
    dim.set_text(text);

    const block = (dim.render() as unknown as Renderer).geometry.layout;
    const mtext = block.query("MTEXT").first;
    expect(mtext!.text).toBe("300");
  });

  // test_suppress_measurement_text
  it("suppress measurement text", () => {
    const dim = msp.addLinearDim([0, 2], [0, 0], [3, 0]);
    dim.set_text(" ");

    const block = (dim.render() as unknown as Renderer).geometry.layout;
    expect(block.query("MTEXT").length).toBe(0); // no MTEXT entity expected
  });

  // test_override_measurement_text
  it.each([
    ["<>", "300"],
    ["Ø <>", "Ø 300"],
    ["<> cm", "300 cm"],
    ["[ <> ]", "[ 300 ]"],
    ["<> <>", "300 <>"], // only the first "<>" will be replaced
  ])("override measurement text [text=%j]", (text, expected) => {
    const dim = msp.addLinearDim([0, 2], [0, 0], [3, 0]);
    dim.set_text(text);

    const block = (dim.render() as unknown as Renderer).geometry.layout;
    const mtext = block.query("MTEXT").first;
    expect(mtext!.text).toBe(expected);
  });
});
