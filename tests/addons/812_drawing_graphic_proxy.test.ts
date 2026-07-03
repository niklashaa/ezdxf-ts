// Port of upstream/tests/test_08_addons/test_812_drawing_graphic_proxy.py
// Copyright (c) 2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
// Side-effect import: registers all entity classes with the factory.
import "../../src/index.js";
import * as factory from "../../src/entities/factory.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { DXFObject } from "../../src/entities/index.js";
import { DXFGraphicProxy } from "../../src/addons/drawing/gfxproxy.js";
import { CopyNotSupported } from "../../src/entities/copy.js";

// PORT: does not support any graphical DXF attributes like layer, linetype ...
class FakeObject extends DXFObject {
  static override DXFTYPE = "FAKE_OBJECT";
}

const ENTITIES = [0, 2, 3];

// PORT: upstream defines two classes exercising the __virtual_entities__
// protocol and the plain virtual_entities() method. In the TS port both
// collapse to a `virtualEntities()` method (see protocols.ts).
class VirtualEntitiesMethod extends DXFObject {
  static override DXFTYPE = "VE_METHOD";
  virtualEntities(): number[] {
    return ENTITIES;
  }
}

class VirtualEntitiesProtocol extends DXFObject {
  static override DXFTYPE = "VE_PROTOCOL";
  virtualEntities(): number[] {
    return ENTITIES;
  }
}

describe("TestDXFGraphicProxy", () => {
  const proxy = () => new DXFGraphicProxy(new FakeObject());

  it("dxf type", () => {
    expect(proxy().dxftype()).toBe("FAKE_OBJECT");
  });

  it("get dxfattribs", () => {
    expect(proxy().dxf.layer).toBe("0"); // expected default layer
  });

  it("setting dxfattribs does not alter wrapped entity", () => {
    const p = proxy();
    p.dxf.layer = "TEST";
    expect(p.dxf.layer).toBe("TEST");
    // wrapped object does not support 'layer'
    expect(p.entity.dxf.hasattr("layer")).toBe(false);
  });

  it("copy raises CopyNotSupported", () => {
    expect(() => proxy().copy()).toThrow(CopyNotSupported);
  });

  it("supports virtual entities protocol", () => {
    const p = proxy();
    expect(typeof p.virtualEntities).toBe("function");
    expect([...p.virtualEntities()].length).toBe(0);
  });

  it("supports virtual entities method of wrapped entity", () => {
    const p = new DXFGraphicProxy(new VirtualEntitiesMethod());
    expect([...p.virtualEntities()]).toEqual(ENTITIES);
  });

  it("supports virtual entities protocol of wrapped entity", () => {
    const p = new DXFGraphicProxy(new VirtualEntitiesProtocol());
    expect([...p.virtualEntities()]).toEqual(ENTITIES);
  });
});

it("support for proxy graphic stored in AcDbEntity", () => {
  const tagStorage = factory.load(ExtendedTags.fromText(DXF_STORAGE));
  expect(tagStorage.dxftype()).toBe("TAG_STORAGE");
  const proxy = new DXFGraphicProxy(tagStorage);
  // reusing data from test suite 252
  const types = [...proxy.virtualEntities()].map((e) => e.dxftype());
  expect(types).toEqual([
    "POLYLINE",
    "POLYLINE",
    "ARC",
    "ARC",
    "POLYLINE",
    "POLYLINE",
  ]);
});

const DXF_STORAGE = `0
TAG_STORAGE
5
FEFE
100
AcDbEntity
8
0
160
728
310
D80200000D0000000C00000010000000050000000C0000000E000000000100000C00000012000000FF7F0000100000002200000000000000000000000C00000010000000050000000C00000012000000000000000C0000000E000000010000006C00000007000000040000008705D40EB308C2404F852AD01EBFC340000000
310
0000000000188DCA03B308C240BF872AD01EA6C34000000000000000003988CA03B33AC240E19617BA1EA6C3400000000000000000A800D40EB33AC240719417BA1EBFC34000000000000000006C000000070000000400000043041686B408C2407A322AD01E11C7400000000000000000B27C1F91B408C2400A302AD01E2A
310
C7400000000000000000D3771F91B43AC2402C3F17BA1E2AC740000000000000000064FF1586B43AC2409C4117BA1E11C74000000000000000006400000004000000A800D40EB33AC240719417BA1EBFC34000000000000000000000000000908A4000000000000000000000000000000000010000000000F0BFD0A43C4F34
310
41DC3EADE1FCFFFFFFEF3F0000000000000000182D4454FB21F93F00000000640000000400000064FF1586B43AC2409C4117BA1E11C74000000000000000000000000000908A4000000000000000000000000000000000010000000000F03FD0A43C4F3441DCBEADE1FCFFFFFFEFBF0000000000000000182D4454FB21F93F
310
000000006C0000000700000004000000A800D40EB33AC240719417BA1EBFC3400000000000000000A36A8A18B33AC2404D9217BA1ED5C340000000000000000038418A18B3E3C340EE9276FE1DD5C34000000000000000003DD7D30EB3E3C340139576FE1DBFC34000000000000000006C000000070000000400000064FF15
310
86B43AC2409C4117BA1E11C740000000000000000069955F7CB43AC240C14317BA1EFBC6400000000000000000FE6B5F7CB4E3C340634476FE1DFBC6400000000000000000F9D51586B4E3C3403E4276FE1D11C7400000000000000000
100
AcDbTagStorage
`;
