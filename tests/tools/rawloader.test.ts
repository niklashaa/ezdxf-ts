// Hand-written test — upstream ezdxf/tools/rawloader.py has NO upstream test
// suite; this exercises the ported string-input adaptation of `rawStructureLoader`
// / `getTagLoader` (the disk-based upstream API is not portable to the browser).
import { describe, it, expect } from "vitest";
import { rawStructureLoader, getTagLoader } from "../../src/tools/rawloader.js";

const DXF = `0
SECTION
2
HEADER
9
$ACADVER
1
AC1027
0
ENDSEC
0
SECTION
2
ENTITIES
999
a comment
0
LINE
8
0
0
ENDSEC
0
EOF
`;

describe("rawloader", () => {
  it("loads the raw structure as a SectionDict keyed by section name", () => {
    const sections = rawStructureLoader(DXF);
    expect(sections.has("HEADER")).toBe(true);
    expect(sections.has("ENTITIES")).toBe(true);
  });

  it("keeps tags in raw (int code, str value) form and skips comments", () => {
    const tags = getTagLoader(DXF);
    // comment (999) is skipped
    expect(tags.some((t) => t.code === 999)).toBe(false);
    // structure tag present, group code is an integer
    const first = tags[0]!;
    expect(first.code).toBe(0);
    expect(first.value).toBe("SECTION");
    // a header value stays a raw string, it is not compiled to a typed value
    const acadver = tags.find((t) => t.code === 1)!;
    expect(typeof acadver.value).toBe("string");
    expect(acadver.value).toBe("AC1027");
  });

  it("throws on non-DXF input", () => {
    expect(() => getTagLoader("not a dxf file at all")).toThrow();
  });
});
