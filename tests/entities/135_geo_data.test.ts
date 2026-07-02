// Port of upstream/tests/test_01_dxf_entities/test_135_geo_data.py
// Copyright (c) 2018 Manfred Moitzi
// License: MIT License
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it, expect } from "vitest";
import * as ezdxf from "../../src/index.js";
import { GeoData, EPSG_3395 } from "../../src/entities/geodata.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import type { DXFTag } from "../../src/lldxf/types.js";
import { Vec2, Vec3, Matrix44 } from "../../src/math/index.js";
import { InvalidGeoDataException } from "../../src/lldxf/const.js";

const GEODATA = `0
GEODATA
5
0
102
{ACAD_REACTORS
330
0
102
}
330
DEAD
100
AcDbGeoData
90
2
330
70
70
2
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
0.0
40
1.0
91
1
41
1.0
92
1
210
0.0
220
0.0
230
1.0
12
0
22
1
95
3
141
1.0
294
0
142
0.0
143
0.0
301
COORDINATE_SYSTEM_DEFINITION
93
0
96
0
`;

function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < expected.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!)).toBe(true);
  }
}

function entity(): GeoData {
  return GeoData.fromText(GEODATA) as GeoData;
}

it("registered", () => {
  expect(ENTITY_CLASSES.has("GEODATA")).toBe(true);
});

it("default init", () => {
  const e = new GeoData();
  expect(e.dxftype()).toBe("GEODATA");
  expect(e.dxf.handle).toBe(null);
  expect(e.dxf.owner).toBe(null);
});

it("default new", () => {
  const e = GeoData.new({ handle: "ABBA", owner: "0", dxfattribs: {} }) as GeoData;
  expect(e.dxf.version).toBe(2);
  expect(e.dxf.block_record_handle).toBe("0");
  expect((e.dxf.design_point as Vec3).isclose([0, 0, 0])).toBe(true);
  expect((e.dxf.reference_point as Vec3).isclose([0, 0, 0])).toBe(true);
  expect((e.dxf.north_direction as Vec2).isclose([0, 1])).toBe(true);
  expect(e.dxf.horizontal_unit_scale).toBe(1);
  expect(e.dxf.vertical_unit_scale).toBe(1);
  expect(e.dxf.horizontal_units).toBe(1);
  expect(e.dxf.vertical_units).toBe(1);
  expect((e.dxf.up_direction as Vec3).isclose([0, 0, 1])).toBe(true);
  expect(e.dxf.scale_estimation_method).toBe(1);
  expect(e.dxf.sea_level_correction).toBe(0);
  expect(e.dxf.user_scale_factor).toBe(1);
  expect(e.dxf.sea_level_elevation).toBe(0);
  expect(e.dxf.coordinate_projection_radius).toBe(0);
  expect(e.dxf.geo_rss_tag).toBe("");
  expect(e.dxf.observation_from_tag).toBe("");
  expect(e.dxf.observation_to_tag).toBe("");
  expect(e.sourceVertices.length).toBe(0);
  expect(e.targetVertices.length).toBe(0);
  expect(e.faces.length).toBe(0);
  expect(e.coordinateSystemDefinition).toBe("");
});

it("load from text", () => {
  const e = entity();
  expect(e.dxf.version).toBe(2);
  expect(e.dxf.block_record_handle).toBe("70");
  expect((e.dxf.design_point as Vec3).isclose([0, 0, 0])).toBe(true);
  expect((e.dxf.reference_point as Vec3).isclose([0, 0, 0])).toBe(true);
  expect((e.dxf.north_direction as Vec2).isclose([0, 1])).toBe(true);
  expect(e.dxf.horizontal_unit_scale).toBe(1);
  expect(e.dxf.vertical_unit_scale).toBe(1);
  expect(e.dxf.horizontal_units).toBe(1);
  expect(e.dxf.vertical_units).toBe(1);
  expect((e.dxf.up_direction as Vec3).isclose([0, 0, 1])).toBe(true);
  expect(e.dxf.scale_estimation_method).toBe(3);
  expect(e.dxf.sea_level_correction).toBe(0);
  expect(e.dxf.user_scale_factor).toBe(1);
  expect(e.dxf.sea_level_elevation).toBe(0);
  expect(e.dxf.coordinate_projection_radius).toBe(0);
  expect(e.dxf.geo_rss_tag).toBe("");
  expect(e.dxf.observation_from_tag).toBe("");
  expect(e.dxf.observation_to_tag).toBe("");
  expect(e.sourceVertices.length).toBe(0);
  expect(e.targetVertices.length).toBe(0);
  expect(e.faces.length).toBe(0);
  expect(e.coordinateSystemDefinition).toBe("COORDINATE_SYSTEM_DEFINITION");
});

it("write dxf", () => {
  const e = GeoData.fromText(GEODATA) as GeoData;
  const collector = new TagCollector();
  e.exportDxf(collector);
  const expected = basicTagsFromText(GEODATA);
  expectTagsEqual(collector.tags, expected);
});

function geodata(): GeoData {
  return GeoData.fromText(GEODATA2) as GeoData;
}

it("geodata dxf attributes", () => {
  const g = geodata();
  expect(g.dxf.handle).toBe("F658");
  expect(g.hasReactors()).toBe(true);
  expect(g.dxf.version).toBe(3);
  expect(g.dxf.block_record_handle).toBe("70");
  expect((g.dxf.design_point as Vec3).isclose([-7000, -1000, 0])).toBe(true);
  expect((g.dxf.reference_point as Vec3).isclose([14, 48, 0])).toBe(true);
  expect((g.dxf.north_direction as Vec2).isclose([0.13, 0.99])).toBe(true);
  expect(g.dxf.horizontal_unit_scale).toBe(1.0);
  expect(g.dxf.vertical_unit_scale).toBe(1.0);
  expect(g.dxf.horizontal_units).toBe(6);
  expect(g.dxf.vertical_units).toBe(6);
  expect((g.dxf.up_direction as Vec3).isclose([0, 0, 1])).toBe(true);
  expect(g.dxf.scale_estimation_method).toBe(3);
  expect(g.dxf.sea_level_correction).toBe(0);
  expect(g.dxf.user_scale_factor).toBe(1);
  expect(g.dxf.sea_level_elevation).toBe(0);
  expect(g.dxf.coordinate_projection_radius).toBe(0);
  expect(g.dxf.geo_rss_tag).toBe("DUMMY_TAG");
  expect(g.dxf.observation_from_tag).toBe("DUMMY_OFT");
  expect(g.dxf.observation_to_tag).toBe("DUMMY_OTT");
  expect(g.sourceVertices.length).toBe(4);
});

it("geodata get mesh data", () => {
  const g = geodata();
  expect(g.sourceVertices.length).toBe(4);
  expect(g.targetVertices.length).toBe(4);
  expect(g.faces.length).toBe(0);
});

it("geodata delete and extend mesh data", () => {
  const g = geodata();
  g.sourceVertices.clear();
  g.targetVertices.clear();
  expect(g.sourceVertices.length).toBe(0);
  expect(g.targetVertices.length).toBe(0);
  g.sourceVertices.extend([[1, 1], [2, 2], [3, 3]]);
  g.targetVertices.extend([[1, 1], [2, 2], [3, 3]]);
  expect(g.sourceVertices.length).toBe(3);
  expect(g.targetVertices.length).toBe(3);
});

it("geodata set mesh data", () => {
  const g = geodata();
  const sourceVertices = [[1, 1], [2, 2], [3, 3]];
  const targetVertices = [[4, 4], [5, 5], [6, 6]];
  g.sourceVertices.set(sourceVertices);
  g.targetVertices.set(targetVertices);
  // faces is a standard array
  g.faces.push([0, 1, 2]);
  expect(g.sourceVertices.length).toBe(3);
  expect(g.targetVertices.length).toBe(3);
  expect(g.faces.length).toBe(1);
});

const TEST_TEXT = `Lorem ipsum dolor sit amet, consetetur sadipscing elitr, sed diam nonumy eirmod tempor invidunt ut labore et dolore
magna aliquyam erat, sed diam voluptua. At vero eos et accusam et justo duo dolores et ea rebum. Stet clita kasd
gubergren, no sea takimata sanctus est Lorem ipsum dolor sit amet. Lorem ipsum dolor sit amet, consetetur sadipscing
elitr, sed diam nonumy eirmod tempor invidunt ut labore et dolore magna aliquyam erat, sed diam voluptua. At vero
eos et accusam et justo duo dolores et ea rebum. Stet clita kasd gubergren, no sea takimata sanctus est Lorem ipsum
dolor sit amet.
`;

it("geodata coordinate system definition", () => {
  const g = geodata();
  expect(g.coordinateSystemDefinition).toBe("Text0Text1");

  g.coordinateSystemDefinition = TEST_TEXT;
  const collector = new TagCollector();
  g.exportCoordinateSystemDefinition(collector);
  const tags = collector.tags;
  expect(tags.length).toBe(3);
  expect(tags[0]!.code).toBe(303);
  // \n converted to ^J
  expect((tags[0]!.value as string).includes("^J")).toBe(true);
  expect(tags[1]!.code).toBe(303);
  expect(tags[2]!.code).toBe(301);
});

it("create new geo data for model space", () => {
  const doc = ezdxf.new("R2010");
  const msp = doc.modelspace();
  expect(msp.getGeodata()).toBe(null);
  const g = msp.newGeodata();
  expect((g as GeoData).dxftype()).toBe("GEODATA");
});

const GEODATA2 = `  0
GEODATA
5
F658
102
{ACAD_REACTORS
330
803A
102
}
330
803A
100
AcDbGeoData
90
3
330
70
70
2
10
-7000
20
-1000
30
0.0
11
14.
21
48.
31
0.0
40
1.0
91
6
41
1.0
92
6
210
0.0
220
0.0
230
1.0
12
0.13
22
0.99
95
3
141
1.0
294
0
142
0.0
143
0.0
303
Text0
301
Text1
302
DUMMY_TAG
305
DUMMY_OFT
306
DUMMY_OTT
307

93
4
13
-596044.3104449062
23
-1966225.111236282
14
17.66571737167506
24
42.00025909173485
13
1403002.41871386
23
-1966225.111236282
14
41.46357474182291
24
40.89934076070281
13
1403002.41871386
23
-339583.1428681399
14
46.99412402090528
24
55.00032933828663
13
-596044.3104449062
23
-337956.5008997718
14
15.23395535970868
24
56.52797613716202
96
0
`;

// PORT: reads the real georeferenced sample via node fs (browser `readfile`
// throws in this port); skips silently if the upstream fixture is absent.
const georefFile = fileURLToPath(
  new URL(
    "../../upstream/tests/test_01_dxf_entities/houses_of_parliament_georeferenced.dxf",
    import.meta.url,
  ),
);

describe.skipIf(!existsSync(georefFile))("interpreting geodata", () => {
  it("interpreting geodata", () => {
    const doc = ezdxf.read(readFileSync(georefFile, "utf-8"));
    const g = doc.modelspace().getGeodata() as unknown as GeoData;

    expect(g.decodedUnits()).toEqual(["in", "in"]); // inches

    const coordinateSystemDefinition = g.coordinateSystemDefinition;
    g.coordinateSystemDefinition = "";
    expect(() => g.getCrs()).toThrow(InvalidGeoDataException);
    g.coordinateSystemDefinition = coordinateSystemDefinition;

    expect(g.getCrs()).toEqual([27700, true]);

    // the outline of the Houses of Parliament in London
    const expectedGeoPoints = [
      [530207.5677217417, 179366.7895852687],
      [530304.7243275082, 179354.44795162012],
      [530337.0722795193, 179620.5081263125],
      [530285.502052045, 179626.77810356658],
      [530288.2604343889, 179649.46565077276],
      [530260.6778594478, 179652.81917713786],
      [530256.9625486559, 179629.5648430319],
      [530266.9241695277, 179627.97328950214],
      [530259.8925073204, 179577.1375901363],
      [530179.7793595218, 179598.3848030573],
      [530174.8000936891, 179519.37903558338],
      [530189.905505017, 179515.41460442453],
      [530184.6203071928, 179495.27676273056],
      [530217.9628916974, 179486.52596620753],
      [530223.1861964873, 179485.42147930583],
      [530207.5677217417, 179366.7895852687],
    ];
    const expectedTransformation = new Matrix44(
      [0.02154042164237322, -0.013459949311523403, 0.0, 0.0],
      [0.013459949311523403, 0.02154042164237322, 0.0, 0.0],
      [0.0, 0.0, 1.0, 0.0],
      [529635.6280343985, 179575.4070305015, 0.0, 1.0],
    );

    const [transformation, epsg] = g.getCrsTransformation();
    expect(epsg).toBe(27700);
    const actualValues = [...transformation];
    const expectedValues = [...expectedTransformation];
    for (let i = 0; i < expectedValues.length; i++) {
      expect(isCloseNum(actualValues[i]!, expectedValues[i]!)).toBe(true);
    }

    const entity = [...doc.modelspace().query("LWPOLYLINE")][0] as unknown as {
      transform(m: Matrix44): { getPoints(format: string): number[][] };
    };
    const georeferencedEntity = entity.transform(transformation);
    const transformedPoints = georeferencedEntity.getPoints("xy");
    expect(transformedPoints.length).toBe(expectedGeoPoints.length);
    for (let i = 0; i < expectedGeoPoints.length; i++) {
      expect(new Vec3(transformedPoints[i]!).isclose(new Vec3(expectedGeoPoints[i]!))).toBe(true);
    }
  });
});

it("setup local grid epsg 3395", () => {
  const doc = ezdxf.new("R2010", { units: 5 }); // cm
  const msp = doc.modelspace();
  const g = msp.newGeodata() as unknown as GeoData;
  g.setupLocalGrid({
    designPoint: [0, 0, 0],
    referencePoint: [1718030, 5921664, 0], // Graz
  });
  expect(g.coordinateSystemDefinition).toBe(EPSG_3395);
  expect((g.dxf.design_point as Vec3).isclose([0, 0, 0])).toBe(true);
  expect((g.dxf.reference_point as Vec3).isclose([1718030, 5921664, 0])).toBe(true);
  expect(g.dxf.coordinate_type).toBe(GeoData.LOCAL_GRID);
  expect(g.dxf.horizontal_units).toBe(5);
  expect(g.dxf.horizontal_unit_scale).toBe(0.01);
  expect(g.dxf.vertical_units).toBe(5);
  expect(g.dxf.vertical_unit_scale).toBe(0.01);
  expect((g.dxf.north_direction as Vec2).isclose([0, 1])).toBe(true);
  expect((g.dxf.up_direction as Vec3).isclose([0, 0, 1])).toBe(true);
  expect(g.dxf.scale_estimation_method).toBe(GeoData.NONE);
});

// PORT: `math.isclose` default (rel_tol=1e-9).
function isCloseNum(a: number, b: number, relTol = 1e-9, absTol = 0): boolean {
  if (a === b) return true;
  return Math.abs(a - b) <= Math.max(relTol * Math.max(Math.abs(a), Math.abs(b)), absTol);
}
