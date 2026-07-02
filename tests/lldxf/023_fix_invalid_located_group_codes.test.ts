// Port of upstream/tests/test_00_dxf_low_level_structs/test_023_fix_invalid_located_group_codes.py
// Copyright (c) Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { LWPolyline } from "../../src/entities/lwpolyline.js";

const LWPOLYLINE = `  0
LWPOLYLINE
  5
20000
  8
Offline
 62
3
100
AcDbEntity
100
AcDbPolyline
 70
0
 90
2
 10
1
 20
2
 10
1
 20
3
`;

it("test fix invalid located acdb entity group codes", () => {
  const polyline = LWPolyline.fromText(LWPOLYLINE) as LWPolyline;

  expect(polyline.dxf.layer).toBe("Offline");
  expect(polyline.dxf.color).toBe(3);
});
