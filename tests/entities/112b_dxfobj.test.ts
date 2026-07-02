// Port of upstream/tests/test_01_dxf_entities/test_112b_dxfobj.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { DXFObject, is_dxf_object } from "../../src/entities/dxfobj.js";
import { DXFEntity, DXFTagStorage } from "../../src/entities/dxfentity.js";

// PORT: upstream imports `is_graphic_entity` from dxfgfx (ported in a concurrent
// wave). For these fixtures the entity is a DXFTagStorage, so replicate the
// deciding branch locally (mirrors tests/entities/111_unknown_dxf_entity.test.ts).
function isGraphicEntity(e: DXFEntity): boolean {
  return e instanceof DXFTagStorage && e.isGraphicEntity;
}

const XRECORD = `  0
XRECORD
5
0
330
0
100
AcDbXrecord
280
1
`;

function makeEntity(): DXFTagStorage {
  return DXFTagStorage.fromText(XRECORD) as DXFTagStorage;
}

describe("dxfobj", () => {
  it("is dxf object", () => {
    expect(is_dxf_object(new DXFObject())).toBe(true);
  });

  it("wrapped xrecord is a dxf object", () => {
    expect(is_dxf_object(makeEntity())).toBe(true);
  });

  it("wrapped xrecord is not a graphic entity", () => {
    expect(isGraphicEntity(makeEntity())).toBe(false);
  });
});
