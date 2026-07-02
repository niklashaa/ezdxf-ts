// Port of upstream/tests/test_02_dxf_graphics/test_244_large_radial_dimension.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { it, expect, beforeAll } from "vitest";
import { options } from "../../src/options.js";
import { Vec3 } from "../../src/math/index.js";
import { RadialDimensionLarge } from "../../src/entities/dimension.js";
import { DXF2010 } from "../../src/lldxf/const.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";

// PORT: `ezdxf.options.preserve_proxy_graphics()` (both default to true).
beforeAll(() => {
  options.loadProxyGraphics = true;
  options.storeProxyGraphics = true;
});

function dim(): RadialDimensionLarge {
  return RadialDimensionLarge.fromText(LARGE_RADIAL_DIM) as RadialDimensionLarge;
}

it("test load dimension", () => {
  const d = dim();
  expect((d.dxf.defpoint as Vec3).isEqual([46, 54, 0])).toBe(true);
  expect((d.dxf.chord_point as Vec3).isEqual([46, 54, 0])).toBe(true);
  expect((d.dxf.override_center as Vec3).isEqual([47, 53, 0])).toBe(true);
  expect((d.dxf.jog_point as Vec3).isEqual([49, 52, 0])).toBe(true);
  expect(d.dxf.unknown2).toBe(0.0);
});

it("test export dimension", () => {
  const tagwriter = new TagCollector(DXF2010);
  dim().exportDxf(tagwriter);
  const pairs = tagwriter.tags.map((t) => [t.code, t.value]);
  const has = (code: number, value: number): boolean =>
    pairs.some(([c, v]) => c === code && v === value);
  expect(has(10, 46)).toBe(true);
  expect(has(13, 46)).toBe(true);
  expect(has(14, 47)).toBe(true);
  expect(has(15, 49)).toBe(true);
  expect(has(40, 0.0)).toBe(true);
});

const LARGE_RADIAL_DIM = `  0
LARGE_RADIAL_DIMENSION
5
37C
102
{ACAD_REACTORS
330
393
102
}
330
1F
100
AcDbEntity
8
0
100
AcDbDimension
280
0
2
*D15
10
46.0
20
54.0
30
0.0
11
48.0
21
53.0
31
0.0
70
169
71
5
42
3.089400503595107
73
0
74
0
75
0
3
Standard
100
AcDbRadialDimensionLarge
13
46.0
23
54.0
33
0.0
14
47.0
24
53.0
34
0.0
15
49.0
25
52.0
35
0.0
40
0.0
`;
