// Port of upstream/tests/test_04_dxf_high_level_structs/test_428_r12_name_translator.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeEach } from "vitest";
import { R12NameTranslator } from "../../src/r12strict.js";

const ASCII_UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const ASCII_LOWERCASE = "abcdefghijklmnopqrstuvwxyz";
const ASCII_LETTERS = ASCII_UPPERCASE + ASCII_LOWERCASE;
const DIGITS = "0123456789";

describe("R12NameTranslator", () => {
  let tr: R12NameTranslator;
  beforeEach(() => {
    tr = new R12NameTranslator();
  });

  it("translate empty string", () => {
    expect(tr.translate("")).toBe("");
    expect(tr.translate("")).toBe("");
    expect(tr.usedR12Names.size).toBe(1);
    expect(tr.translatedNames.size).toBe(1);
  });

  it("translate uppercase letters", () => {
    expect(tr.translate(ASCII_UPPERCASE)).toBe(ASCII_UPPERCASE);
  });

  it("translate lowercase letters", () => {
    expect(tr.translate(ASCII_LOWERCASE)).toBe(ASCII_UPPERCASE);
  });

  it("translate digits", () => {
    expect(tr.translate(DIGITS)).toBe(DIGITS);
  });

  it("translate special chars", () => {
    expect(tr.translate("$_-")).toBe("$_-");
  });

  it("asterix is allowed as first letter", () => {
    expect(tr.translate("*Active")).toBe("*ACTIVE");
  });

  it("translate punctuation (not supported)", () => {
    expect(tr.translate(".,;:!?\\/*")).toBe("_________");
  });

  it("translation spaces (not supported)", () => {
    expect(tr.translate("  ")).toBe("__");
  });

  it("translate invalid chars to underscores", () => {
    expect(tr.translate("+abc;")).toBe("_ABC_");
  });

  it("get same translations for same names", () => {
    expect(tr.translate("+abc;")).toBe("_ABC_");
    expect(tr.translate("+abc;")).toBe("_ABC_");
    expect(tr.usedR12Names.size).toBe(1);
    expect(tr.translatedNames.size).toBe(1);
  });

  it("unique names for same r12 translations", () => {
    expect(tr.translate("+abc")).toBe("_ABC");
    expect(tr.translate("#abc")).toBe("_ABC0"); // basic translation is also _ABC
  });

  it("names case insensitive", () => {
    expect(tr.translate("Continuous")).toBe("CONTINUOUS");
    expect(tr.translate("CONTINUOUS")).toBe("CONTINUOUS");
    expect(tr.usedR12Names.size).toBe(1);
    expect(tr.translatedNames.size).toBe(1);
  });

  it("limit length of long names", () => {
    const name = ASCII_LETTERS + DIGITS;
    expect(tr.translate(name).length).toBe(31);
  });

  it("translate long names", () => {
    const name0 = ASCII_LETTERS + DIGITS;
    const name1 = name0 + "#";
    expect(tr.translate(name0)).not.toBe(tr.translate(name1));
    expect(tr.translate(name0)).toBe(tr.translate(name0));
    expect(tr.translate(name1)).toBe(tr.translate(name1));
    expect(tr.usedR12Names.size).toBe(2);
    expect(tr.translatedNames.size).toBe(2);
  });
});
