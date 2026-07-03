// Ported from ezdxf/tests/test_05_tools/test_518_header_guid.py
//
// Covers guid() in src/tools/utils.ts — produces an AutoCAD-style GUID string.
import { it, expect } from "vitest";
import { guid } from "../../src/tools/utils";

const HEX4 = "[0-9A-F]{4}";
const HEX8 = "[0-9A-F]{8}";
const HEX12 = "[0-9A-F]{12}";
// "{XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX}"
const AUTOCAD_PATTERN = new RegExp(
  `^\\{${HEX8}-${HEX4}-${HEX4}-${HEX4}-${HEX12}\\}$`,
);

it("guid string matches autocad pattern", () => {
  expect(AUTOCAD_PATTERN.test(guid())).toBe(true);
});
