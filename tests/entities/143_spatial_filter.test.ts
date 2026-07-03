// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
// Port of upstream/tests/test_01_dxf_entities/test_143_spatial_filter.py
import { it, expect } from "vitest";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { SpatialFilter } from "../../src/entities/spatialFilter.js";

function spatialFilterFromText(text: string): SpatialFilter {
  return SpatialFilter.fromText(text) as SpatialFilter;
}

it("setup from tags", () => {
  const spFilter = spatialFilterFromText(SPATIAL_FILTER_0);
  expect(spFilter.boundaryVertices.length).toBe(2);
  expect((spFilter.dxf.extrusion as { isEqual(o: number[]): boolean }).isEqual([0, 0, 1])).toBe(true);
  expect((spFilter.dxf.origin as { isEqual(o: number[]): boolean }).isEqual([0, 0, 0])).toBe(true);
  expect(spFilter.dxf.is_clipping_enabled).toBe(1);
  expect(spFilter.dxf.has_front_clipping_plane).toBe(0);
  expect(spFilter.dxf.front_clipping_plane_distance).toBe(0.0);
  expect(spFilter.dxf.has_back_clipping_plane).toBe(0);
  expect(spFilter.dxf.back_clipping_plane_distance).toBe(0.0);
});

it("loaded transform matrix", () => {
  const spFilter = spatialFilterFromText(SPATIAL_FILTER_0);
  const m = spFilter.transformMatrix;
  expect(m.getRow(0)).toEqual([1, 0, 0, 0]);
  expect(m.getRow(1)).toEqual([0, 1, 0, 0]);
  expect(m.getRow(2)).toEqual([0, 0, 1, 0]);
  expect(m.getRow(3)).toEqual([0, 0, 0, 1]);
});

it("loaded inverse insert matrix", () => {
  const spFilter = spatialFilterFromText(SPATIAL_FILTER_0);
  const m = spFilter.inverseInsertMatrix;
  expect(m.getRow(0)).toEqual([1, 0, 0, 0]);
  expect(m.getRow(1)).toEqual([0, 1, 0, 0]);
  expect(m.getRow(2)).toEqual([0, 0, 1, 0]);
  expect(m.getRow(3)).toEqual([-240.0, -165.0, 0, 1]);
});

it("dxf export", () => {
  const spFilter = spatialFilterFromText(SPATIAL_FILTER_0);
  const tagCollector = new TagCollector();
  spFilter.exportDxf(tagCollector);
  const expectedTags = basicTagsFromText(SPATIAL_FILTER_0);
  // PORT: Python `zip` stops at the shorter sequence.
  const n = Math.min(tagCollector.tags.length, expectedTags.length);
  for (let i = 0; i < n; i++) {
    expect(tagCollector.tags[i]!.isEqual(expectedTags[i]!)).toBe(true);
  }
});

const SPATIAL_FILTER_0 = `  0
SPATIAL_FILTER
  5
A7
102
{ACAD_REACTORS
330
A6
102
}
330
A6
100
AcDbFilter
100
AcDbSpatialFilter
 70
  2
 10
220.2
 20
152.1
 10
270.1
 20
206.8
210
0.0
220
0.0
230
1.0
 11
0.0
 21
0.0
 31
0.0
 71
  1
 72
  0
 73
  0
 40
1.0
 40
0.0
 40
0.0
 40
-240.0
 40
0.0
 40
1.0
 40
0.0
 40
-165.0
 40
0.0
 40
0.0
 40
1.0
 40
0.0
 40
1.0
 40
0.0
 40
0.0
 40
0.0
 40
0.0
 40
1.0
 40
0.0
 40
0.0
 40
0.0
 40
0.0
 40
1.0
 40
0.0
`;
