// Created: 12.03.2011, 2018 rewritten for pytest
// Copyright (C) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { toencoding, tocodepage } from "../../src/tools/codepage.js";

describe("codepage", () => {
  it("ansi_1250", () => {
    expect(toencoding("ansi_1250")).toBe("cp1250");
  });

  it("default", () => {
    expect(toencoding("xyz")).toBe("cp1252");
  });

  it("tocodepage_1252", () => {
    expect(tocodepage("cp1252")).toBe("ANSI_1252");
  });

  it("tocodepage_936", () => {
    expect(tocodepage("gbk")).toBe("ANSI_936");
  });
});
