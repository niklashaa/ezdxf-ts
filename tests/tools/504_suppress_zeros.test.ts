// Ported from ezdxf/tests/test_05_tools/test_504_suppress_zeros.py
//
// Covers suppressZeros in src/tools/utils.ts.
import { it, expect } from "vitest";
import { suppressZeros } from "../../src/tools/utils";

it("leading zeros", () => {
  expect(suppressZeros("0")).toBe("0");
  expect(suppressZeros("0.", true, true)).toBe("0");
  expect(suppressZeros("0.0", true, true)).toBe("0");
  expect(suppressZeros(".0", true, true)).toBe("0");
  expect(suppressZeros("-.0", true, true)).toBe("0");
  expect(suppressZeros("+.0", true, true)).toBe("0");

  expect(suppressZeros("0.0", false, true)).toBe("0");
  expect(suppressZeros("0.1", false, true)).toBe("0.1");
  expect(suppressZeros("1.0", false, true)).toBe("1");
  expect(suppressZeros("1.0000", false, true)).toBe("1");
  expect(suppressZeros("-1.", false, true)).toBe("-1");

  expect(suppressZeros("0.10", true, false)).toBe(".10");
  expect(suppressZeros("-0.10", true, false)).toBe("-.10");
  expect(suppressZeros("+000.10", true, false)).toBe("+.10");
});

it("trim trailing zeros for integers", () => {
  expect(suppressZeros("0", false, true)).toBe("0");
  expect(suppressZeros("1", false, true)).toBe("1");
  expect(suppressZeros("-1", false, true)).toBe("-1");
  expect(suppressZeros("10", false, true)).toBe("10");
  expect(suppressZeros("-10", false, true)).toBe("-10");
});
