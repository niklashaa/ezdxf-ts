// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_02_dxf_graphics/test_232b_acis_export.py
import { it, expect } from "vitest";
import {
  Body,
  Solid3d,
  Region,
  Surface,
  ExtrudedSurface,
  LoftedSurface,
  RevolvedSurface,
  SweptSurface,
} from "../../src/entities/acis.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { Tags } from "../../src/lldxf/tags.js";
import { DXF2010 } from "../../src/lldxf/const.js";
import type { DrawingLike } from "../../src/entities/factory.js";

const BODY = `0
BODY
5
0
330
0
100
AcDbEntity
8
0
100
AcDbModelerGeometry
70
1
`;

// Structural mock document (only dxfversion is read by the ACIS entities).
const mockDoc = (): DrawingLike =>
  ({ dxfversion: DXF2010 }) as unknown as DrawingLike;

function specialExport(entity: DXFEntity, dxfversion = DXF2010): Tags {
  // These ACIS entities do not contain any ACIS data, which the regular export
  // method does not export.
  const collector = new TagCollector(dxfversion);
  entity.exportBaseClass(collector);
  entity.exportEntity(collector);
  return new Tags(collector.tags);
}

function fullExport(entity: DXFEntity, dxfversion = DXF2010): Tags {
  const collector = new TagCollector(dxfversion);
  entity.exportDxf(collector);
  return new Tags(collector.tags);
}

function tagPairs(tags: readonly { code: number; value: unknown }[]): unknown[][] {
  return tags.map((t) => [t.code, t.value]);
}

it("test registered", async () => {
  const { ENTITY_CLASSES } = await import("../../src/entities/factory.js");
  for (const name of [
    "BODY",
    "3DSOLID",
    "REGION",
    "SURFACE",
    "EXTRUDEDSURFACE",
    "LOFTEDSURFACE",
    "REVOLVEDSURFACE",
    "SWEPTSURFACE",
  ]) {
    expect(ENTITY_CLASSES.has(name)).toBe(true);
  }
});

it("test default init", () => {
  expect(new Body().dxftype()).toBe("BODY");
  expect(new Solid3d().dxftype()).toBe("3DSOLID");
  expect(new Region().dxftype()).toBe("REGION");
  expect(new Surface().dxftype()).toBe("SURFACE");
  expect(new ExtrudedSurface().dxftype()).toBe("EXTRUDEDSURFACE");
  expect(new LoftedSurface().dxftype()).toBe("LOFTEDSURFACE");
  expect(new RevolvedSurface().dxftype()).toBe("REVOLVEDSURFACE");
  expect(new SweptSurface().dxftype()).toBe("SWEPTSURFACE");
});

it("test default new", () => {
  const entity = Body.new({
    handle: "ABBA",
    owner: "0",
    dxfattribs: { color: 7 },
  }) as Body;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(7);
});

it("test load from text", () => {
  const entity = Body.fromText(BODY, mockDoc()) as Body;
  expect(entity.dxf.layer).toBe("0");
  expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
  expect(entity.dxf.version).toBe(1);
});

it("test regular dxf export of empty acis entities", () => {
  const entity = Body.fromText(BODY, mockDoc()) as Body;
  // do not export ACIS entities without content
  expect(fullExport(entity, DXF2010).length).toBe(0);
});

it("test body write dxf", () => {
  const entity = Body.fromText(BODY, mockDoc()) as Body;
  expect(tagPairs(specialExport(entity))).toEqual(
    tagPairs(basicTagsFromText(BODY)),
  );
});

const REGION = `0
REGION
5
0
330
0
100
AcDbEntity
8
0
100
AcDbModelerGeometry
70
1
`;

it("test region write dxf", () => {
  const entity = Region.fromText(REGION, mockDoc()) as Region;
  expect(tagPairs(specialExport(entity))).toEqual(
    tagPairs(basicTagsFromText(REGION)),
  );
});

const SOLID3D = `0
3DSOLID
5
0
330
0
100
AcDbEntity
8
0
100
AcDbModelerGeometry
70
1
100
AcDb3dSolid
350
0
`;

it("test 3dsolid write dxf", () => {
  const entity = Solid3d.fromText(SOLID3D, mockDoc()) as Solid3d;
  expect(tagPairs(specialExport(entity))).toEqual(
    tagPairs(basicTagsFromText(SOLID3D)),
  );
});

const SURFACE = `0
SURFACE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbModelerGeometry
70
1
100
AcDbSurface
71
0
72
0
`;

it("test surface write dxf", () => {
  const entity = Surface.fromText(SURFACE, mockDoc()) as Surface;
  expect(tagPairs(specialExport(entity))).toEqual(
    tagPairs(basicTagsFromText(SURFACE)),
  );
});

const EXTRUDEDSURFACE = `0
EXTRUDEDSURFACE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbModelerGeometry
70
1
100
AcDbSurface
71
0
72
0
100
AcDbExtrudedSurface
90
18
10
0.0
20
0.0
30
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
40
0.0
40
0.0
40
0.0
40
1.0
42
0.0
43
0.0
44
0.0
45
0.0
48
1.0
49
0.0
46
1.0
46
0.0
46
0.0
46
0.0
46
0.0
46
1.0
46
0.0
46
0.0
46
0.0
46
0.0
46
1.0
46
0.0
46
0.0
46
0.0
46
0.0
46
1.0
47
1.0
47
0.0
47
0.0
47
0.0
47
0.0
47
1.0
47
0.0
47
0.0
47
0.0
47
0.0
47
1.0
47
0.0
47
0.0
47
0.0
47
0.0
47
1.0
290
0
70
0
71
2
292
1
293
0
294
0
295
1
296
0
11
0.0
21
0.0
31
0.0
`;

it("test extruded surface write dxf", () => {
  const entity = ExtrudedSurface.fromText(
    EXTRUDEDSURFACE,
    mockDoc(),
  ) as ExtrudedSurface;
  expect(tagPairs(specialExport(entity))).toEqual(
    tagPairs(basicTagsFromText(EXTRUDEDSURFACE)),
  );
});

const LOFTEDSURFACE = `0
LOFTEDSURFACE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbModelerGeometry
70
1
100
AcDbSurface
71
0
72
0
100
AcDbLoftedSurface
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
40
0.0
40
0.0
40
0.0
40
1.0
70
0
41
0.0
42
0.0
43
0.0
44
0.0
290
0
291
1
292
1
293
1
294
0
295
0
296
0
297
1
`;

it("test lofted surface write dxf", () => {
  const entity = LoftedSurface.fromText(
    LOFTEDSURFACE,
    mockDoc(),
  ) as LoftedSurface;
  expect(tagPairs(specialExport(entity))).toEqual(
    tagPairs(basicTagsFromText(LOFTEDSURFACE)),
  );
});

const REVOLVEDSURFACE = `0
REVOLVEDSURFACE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbModelerGeometry
70
1
100
AcDbSurface
71
0
72
0
100
AcDbRevolvedSurface
90
36
10
0.0
20
0.0
30
0.0
11
0.0
21
0.0
31
1.0
40
0.0
41
0.0
42
1.0
42
0.0
42
0.0
42
0.0
42
0.0
42
1.0
42
0.0
42
0.0
42
0.0
42
0.0
42
1.0
42
0.0
42
0.0
42
0.0
42
0.0
42
1.0
43
0.0
44
0.0
45
0.0
46
0.0
290
0
291
0
`;

it("test revolved surface write dxf", () => {
  const entity = RevolvedSurface.fromText(
    REVOLVEDSURFACE,
    mockDoc(),
  ) as RevolvedSurface;
  expect(tagPairs(specialExport(entity))).toEqual(
    tagPairs(basicTagsFromText(REVOLVEDSURFACE)),
  );
});

const SWEPTSURFACE = `0
SWEPTSURFACE
5
0
330
0
100
AcDbEntity
8
0
100
AcDbModelerGeometry
70
1
100
AcDbSurface
71
0
72
0
100
AcDbSweptSurface
90
36
91
36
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
40
0.0
40
0.0
40
0.0
40
1.0
41
1.0
41
0.0
41
0.0
41
0.0
41
0.0
41
1.0
41
0.0
41
0.0
41
0.0
41
0.0
41
1.0
41
0.0
41
0.0
41
0.0
41
0.0
41
1.0
42
0.0
43
0.0
44
0.0
45
0.0
48
1.0
49
0.0
46
1.0
46
0.0
46
0.0
46
0.0
46
0.0
46
1.0
46
0.0
46
0.0
46
0.0
46
0.0
46
1.0
46
0.0
46
0.0
46
0.0
46
0.0
46
1.0
47
1.0
47
0.0
47
0.0
47
0.0
47
0.0
47
1.0
47
0.0
47
0.0
47
0.0
47
0.0
47
1.0
47
0.0
47
0.0
47
0.0
47
0.0
47
1.0
290
0
70
1
71
2
292
0
293
0
294
1
295
1
296
1
11
0.0
21
0.0
31
0.0
`;

it("test swept surface write dxf", () => {
  const entity = SweptSurface.fromText(
    SWEPTSURFACE,
    mockDoc(),
  ) as SweptSurface;
  expect(tagPairs(specialExport(entity))).toEqual(
    tagPairs(basicTagsFromText(SWEPTSURFACE)),
  );
});
