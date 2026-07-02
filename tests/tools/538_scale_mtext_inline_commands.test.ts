// Ported from ezdxf/tests/test_05_tools/test_538_scale_mtext_inline_commands.py
import { describe, it, expect } from "vitest";
import { scaleMtextInlineCommands } from "../../src/tools/text.js";

describe.each([
  String.raw`word \H100; word`,
  String.raw`word \H100 word`,
  String.raw`\H100; word`,
  String.raw`\H100 word`,
  String.raw`word \H100;`,
  String.raw`word \H100`,
  String.raw`\H100;`,
  String.raw`\H100`,
  String.raw`\H100.000`,
])("scale absolute height commands (%s)", (text) => {
  it("scales to 200", () => {
    const result = scaleMtextInlineCommands(text, 2.0);
    expect(result).toContain("\\H200");
  });
});

describe.each([
  String.raw`word \H100; word`,
  String.raw`word \H100 word`,
  String.raw`\H100; word`,
  String.raw`\H100 word`,
  String.raw`word \H100;`,
  String.raw`word \H100`,
  String.raw`\H100;`,
  String.raw`\H100`,
])("scaling preserves content structure (%s)", (text) => {
  it("matches text with 1 -> 2", () => {
    const expected = text.replaceAll("1", "2");
    const result = scaleMtextInlineCommands(text, 2.0);
    expect(result).toBe(expected);
  });
});

describe.each([
  String.raw`word \H100x; word`,
  String.raw`word \H100x word`,
  String.raw`\H100x; word`,
  String.raw`\H100x word`,
  String.raw`word \H100x;`,
  String.raw`word \H100x`,
  String.raw`\H100x;`,
  String.raw`\H100x`,
  String.raw`\H100.000x`,
])("does not scale relative height commands (%s)", (text) => {
  it("is unchanged", () => {
    expect(scaleMtextInlineCommands(text, 2.0)).toBe(text);
  });
});

describe.each([
  String.raw`word \H; word`,
  String.raw`word \H word`,
  String.raw`word \H0 word`,
  String.raw`word \H0; word`,
  String.raw`\H; word`,
  String.raw`\H word`,
  String.raw`\H0 word`,
  String.raw`\H0; word`,
  String.raw`word \H;`,
  String.raw`word \H`,
  String.raw`word \H0`,
  String.raw`word \H0;`,
])("invalid constructs are preserved (%s)", (text) => {
  it("is unchanged (garbage in, garbage out)", () => {
    expect(scaleMtextInlineCommands(text, 2.0)).toBe(text);
  });
});

it("negative factor", () => {
  expect(scaleMtextInlineCommands("\\H100; word", -2.0)).toBe("\\H200; word");
});

it("empty content", () => {
  expect(scaleMtextInlineCommands("", 2.0)).toBe("");
});
