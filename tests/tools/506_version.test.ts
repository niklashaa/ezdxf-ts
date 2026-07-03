// Ported from ezdxf/tests/test_05_tools/test_506_version.py
//
// Covers src/version.ts (__version__ string + version tuple).
import { it, expect } from "vitest";
import { __version__, version } from "../../src/version";

it("version", () => {
  expect(typeof __version__).toBe("string");
  expect(Array.isArray(version)).toBe(true);
});
