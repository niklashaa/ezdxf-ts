// Ported from ezdxf/tests/test_08_addons/test_813_geo_interface.py
//
// Faithful port of the `__geo_interface__` addon tests.
//
// PORT notes:
// - Python compares compiled mappings (coordinates as Vec3) with raw mappings
//   (coordinates as tuples) using `Vec3 == tuple` equality. Here `geoEqual()`
//   reproduces that: coordinate leaves (Vec3 or a 2/3-number array) compare via
//   `Vec3.isclose`, everything else structurally. Tests that assert the exported
//   `__geo_interface__` (plain number arrays, where 2d vs 3d output matters) use
//   strict `toEqual` instead.
// - Python `copy.deepcopy` of the raw fixtures → `structuredClone` (fixtures are
//   plain arrays/objects/strings, no Vec3).
import { describe, it, expect } from "vitest";
import { Vec3, Matrix44, type UVec } from "../../src/math/index.js";
import {
  factory,
  BoundaryPathType,
  type LWPolyline,
  type Point,
  type DXFPolygon,
} from "../../src/entities/index.js";
import { newDoc } from "../../src/filemanagement.js";
import { square, translate } from "../../src/render/forms.js";
import * as geo from "../../src/addons/geo.js";

// --- fixtures (Python tuples → arrays) --------------------------------------

const EXTERIOR = [
  [0, 0],
  [10, 0],
  [10, 10],
  [0, 10],
  [0, 0],
];
const EXTERIOR_Z = [
  [0, 0, 1],
  [10, 0, 1],
  [10, 10, 1],
  [0, 10, 1],
  [0, 0, 1],
];
const HOLE1 = [
  [1, 1],
  [1, 2],
  [2, 2],
  [2, 1],
  [1, 1],
];
const HOLE2 = [
  [3, 3],
  [3, 4],
  [4, 4],
  [4, 3],
  [3, 3],
];

const POINT = { type: "Point", coordinates: [0, 0] };
const POINT_Z = { type: "Point", coordinates: [0, 0, 1] };
const LINE_STRING = { type: "LineString", coordinates: EXTERIOR };
const LINE_STRING_Z = { type: "LineString", coordinates: EXTERIOR_Z };
const POLYGON_0 = { type: "Polygon", coordinates: [EXTERIOR] };
const POLYGON_0_Z = { type: "Polygon", coordinates: [EXTERIOR_Z] };
const POLYGON_1 = { type: "Polygon", coordinates: [EXTERIOR, HOLE1] };
const POLYGON_2 = { type: "Polygon", coordinates: [EXTERIOR, HOLE1, HOLE2] };
const MULTI_POINT = { type: "MultiPoint", coordinates: EXTERIOR };
const MULTI_POINT_Z = { type: "MultiPoint", coordinates: EXTERIOR_Z };
const MULTI_LINE_STRING = {
  type: "MultiLineString",
  coordinates: [EXTERIOR, HOLE1, HOLE2],
};
const MULTI_LINE_STRING_Z = {
  type: "MultiLineString",
  coordinates: [EXTERIOR_Z],
};
const MULTI_POLYGON = {
  type: "MultiPolygon",
  coordinates: [[EXTERIOR], [EXTERIOR, HOLE1], [EXTERIOR, HOLE1, HOLE2]],
};
const MULTI_POLYGON_Z = {
  type: "MultiPolygon",
  coordinates: [[EXTERIOR_Z]],
};

const GEOMETRY_COLLECTION = {
  type: "GeometryCollection",
  geometries: [POINT, LINE_STRING, POLYGON_0],
};
const FEATURE_1 = {
  type: "Feature",
  prop0: "property",
  geometry: LINE_STRING,
};
const FEATURE_2 = {
  type: "Feature",
  prop0: "property",
  geometry: LINE_STRING,
};

const FEATURE_COLLECTION = {
  type: "FeatureCollection",
  features: [FEATURE_1, FEATURE_2],
};

const FEATURE_PROPERTIES = {
  type: "Feature",
  properties: { layer: "GeoJSON" },
  geometry: LINE_STRING,
};

const FEATURE_PROPERTIES_GC = {
  type: "Feature",
  properties: { layer: "GeoJSON" },
  geometry: GEOMETRY_COLLECTION,
};

// --- helpers ----------------------------------------------------------------

/* eslint-disable @typescript-eslint/no-explicit-any */
function isCoord(x: unknown): boolean {
  if (x instanceof Vec3) return true;
  return (
    Array.isArray(x) &&
    (x.length === 2 || x.length === 3) &&
    x.every((n) => typeof n === "number")
  );
}

function isPlainObject(x: unknown): x is Record<string, any> {
  return (
    typeof x === "object" &&
    x !== null &&
    !Array.isArray(x) &&
    !(x instanceof Vec3)
  );
}

/** Structural equality treating Vec3 and 2/3-number arrays as equal coordinates. */
function geoEqual(a: any, b: any): boolean {
  if (isCoord(a) && isCoord(b)) {
    return new Vec3(a as UVec).isclose(new Vec3(b as UVec));
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return false;
    return a.every((x, i) => geoEqual(x, b[i]));
  }
  if (isPlainObject(a) && isPlainObject(b)) {
    const ka = Object.keys(a);
    const kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    return ka.every((k) => k in b && geoEqual(a[k], b[k]));
  }
  return Object.is(a, b);
}

function expectGeoEqual(a: any, b: any): void {
  expect(
    geoEqual(a, b),
    `geoEqual failed:\nactual  = ${JSON.stringify(a)}\nexpected= ${JSON.stringify(b)}`,
  ).toBe(true);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

// --- tests ------------------------------------------------------------------

it.each([[[]], [[[0, 0]]], [[[0, 0], [1, 0]]]])(
  "polygon_mapping vertex count error: %j",
  (points) => {
    expect(() => geo.polygonMapping(Vec3.list(points), [])).toThrow();
  },
);

it("map dxf point", () => {
  const point = factory.new("POINT", { location: [0, 0] });
  expectGeoEqual(geo.mapping(point as never), {
    type: "Point",
    coordinates: [0, 0],
  });
});

it("map dxf line", () => {
  const line = factory.new("LINE", { start: [0, 0], end: [1, 0] });
  expectGeoEqual(geo.mapping(line as never), {
    type: "LineString",
    coordinates: [
      [0, 0],
      [1, 0],
    ],
  });
});

it("map polyline", () => {
  const pline = factory.new("POLYLINE") as any;
  pline.appendVertices([
    [0, 0],
    [1, 0],
    [1, 1],
  ]);
  pline.close();
  expectGeoEqual(geo.mapping(pline), {
    type: "Polygon",
    coordinates: [
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 0],
      ],
      [],
    ],
  });
  expectGeoEqual(geo.mapping(pline, undefined, true), {
    type: "LineString",
    coordinates: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
    ],
  });
});

it.each([["HATCH"], ["MPOLYGON"]])("map dxf polygon: %s", (dxftype) => {
  const hatch = factory.new(dxftype, { hatch_style: 0 }) as any;
  hatch.paths.addPolylinePath(EXTERIOR, true, 1); // EXTERNAL
  hatch.paths.addPolylinePath(HOLE1, true, 0); // DEFAULT
  hatch.paths.addPolylinePath(HOLE2, true, 0); // DEFAULT
  const m = geo.mapping(hatch);
  expect(m["type"]).toBe("Polygon");
  const [exterior, holes] = m["coordinates"] as [Vec3[], Vec3[][]];
  expect(exterior.length).toBe(5); // vertices
  expect(holes.length).toBe(2);
  expect(holes[0]!.length).toBe(5); // vertices
  expect(holes[1]!.length).toBe(5); // vertices
});

it("map circle", () => {
  const circle = factory.new("CIRCLE");
  let m = geo.mapping(circle as never);
  expect(m["type"]).toBe("Polygon");
  expect((m["coordinates"][0] as Vec3[]).length).toBe(8);
  m = geo.mapping(circle as never, undefined, true);
  expect(m["type"]).toBe("LineString");
});

it("map arc", () => {
  const arc = factory.new("ARC", { start_angle: 0, end_angle: 90 });
  const m = geo.mapping(arc as never);
  expect(m["type"]).toBe("LineString");
  // PORT: Python `len(m["coordinates"][0])` is the component count of the first
  // vertex (a Vec3, len == 3); mirror by counting iterated components.
  expect([...(m["coordinates"][0] as Vec3)].length).toBeGreaterThan(1);
});

it("arc geo proxy wcs_to_crs", () => {
  const arc = factory.new("ARC", { start_angle: 0, end_angle: 90 });
  const geoProxy = geo.proxy(arc as never);
  geoProxy.wcsToCrs(new Matrix44());
  const gi = geoProxy.__geo_interface__;
  expect((gi["coordinates"][0] as number[]).length).toBeGreaterThan(1);
});

it.each([
  [{ type: "Point", coordinates: [0, 0] }],
  [{ type: "LineString", coordinates: [[0, 0], [1, 0]] }],
  [{ type: "MultiPoint", coordinates: [[0, 0], [1, 0]] }],
  [
    {
      type: "MultiLineString",
      coordinates: [
        [[0, 0], [1, 0]],
        [[0, 0], [1, 0]],
      ],
    },
  ],
  [{ type: "Feature", geometry: { type: "Point", coordinates: [0, 0] } }],
  [
    {
      type: "GeometryCollection",
      geometries: [{ type: "Point", coordinates: [0, 0] }],
    },
  ],
  [
    {
      type: "FeatureCollection",
      features: [
        { type: "Feature", geometry: { type: "Point", coordinates: [0, 0] } },
      ],
    },
  ],
])("parse types: %j", (entity) => {
  // Parser does basic structure validation and converts all coordinates into
  // Vec3 objects.
  expectGeoEqual(geo.parse(entity), entity);
});

it("parsing type error", () => {
  expect(() => geo.parse({ type: "XXX" })).toThrow(TypeError);
});

it.each([
  [{ type: "Point" }], // no coordinates key
  [{ type: "Point", coordinates: null }], // no coordinates
  [{ type: "Feature" }], // no geometry key
  [{ type: "GeometryCollection" }], // no geometries key
  [{ type: "FeatureCollection" }], // no features key
])("parsing value error: %j", (entity) => {
  expect(() => geo.parse(entity)).toThrow();
});

it("parse polygon without holes", () => {
  const polygon = geo.parse(POLYGON_0);
  expectGeoEqual(polygon["coordinates"], [EXTERIOR, []]);
});

it("parse polygon 1 hole", () => {
  const polygon = geo.parse(POLYGON_1);
  expectGeoEqual(polygon["coordinates"], [EXTERIOR, [HOLE1]]);
});

it("parse polygon 2 holes", () => {
  const polygon = geo.parse(POLYGON_2);
  expectGeoEqual(polygon["coordinates"], [EXTERIOR, [HOLE1, HOLE2]]);
});

it("parse geometry collection", () => {
  const geometryCollection = geo.parse(GEOMETRY_COLLECTION);
  expect(geometryCollection["geometries"].length).toBe(3);
});

it("parse feature", () => {
  const feature = geo.parse(FEATURE_1);
  expectGeoEqual(feature["geometry"], LINE_STRING);
});

it("feature with geometry collection", () => {
  const feature = geo.parse(FEATURE_PROPERTIES_GC);
  const geometryCollection = feature["geometry"];
  expect(geometryCollection["type"]).toBe("GeometryCollection");
  const geometries = geometryCollection["geometries"];
  expect(Array.isArray(geometries)).toBe(true);
});

it("parse feature collection", () => {
  const featureCollection = geo.parse(FEATURE_COLLECTION);
  expect(featureCollection["features"].length).toBe(2);
});

it("iter feature with geometry collection", () => {
  const gp = new geo.GeoProxy(FEATURE_PROPERTIES_GC);
  const entities = [...gp];
  expect(entities.length).toBe(3);
});

it.each([
  [POINT],
  [POINT_Z],
  [LINE_STRING],
  [LINE_STRING_Z],
  [POLYGON_0],
  [POLYGON_0_Z],
  [POLYGON_1],
  [POLYGON_2],
  [GEOMETRY_COLLECTION],
  [FEATURE_1],
  [FEATURE_COLLECTION],
  [MULTI_POINT],
  [MULTI_POINT_Z],
  [MULTI_LINE_STRING],
  [MULTI_LINE_STRING_Z],
  [MULTI_POLYGON],
  [MULTI_POLYGON_Z],
])("geo interface builder: %j", (entity) => {
  expect(geo.GeoProxy.parse(entity).__geo_interface__).toEqual(entity);
});

it.each([
  [
    { type: "MultiPoint", coordinates: [[0, 0], [0, 1, 1]] },
    [
      [0, 0, 0],
      [0, 1, 1],
    ],
  ],
  [
    { type: "LineString", coordinates: [[0, 0], [0, 1, 1]] },
    [
      [0, 0, 0],
      [0, 1, 1],
    ],
  ],
  [
    { type: "MultiLineString", coordinates: [[[0, 0], [0, 1, 1]]] },
    [[[0, 0, 0], [0, 1, 1]]],
  ],
  [
    { type: "Polygon", coordinates: [[[0, 0], [0, 1, 1]]] },
    [[[0, 0, 0], [0, 1, 1]]],
  ],
  [
    { type: "MultiPolygon", coordinates: [[[[0, 0], [0, 1, 1]]]] },
    [[[[0, 0, 0], [0, 1, 1]]]],
  ],
])(
  "geo interface builder given heterogeneous z returns 3d geometry: %j",
  (entity, expectedCoords) => {
    // If a geometry contains at least one non-zero Z component, it is processed
    // as a 3D geometry. The Z components that were not specified are set to 0.
    expect(geo.GeoProxy.parse(entity).__geo_interface__["coordinates"]).toEqual(
      expectedCoords,
    );
  },
);

it("point to dxf entity", () => {
  const point = [...geo.dxfEntities(POINT)][0] as unknown as Point;
  expect(point.dxftype()).toBe("POINT");
  expect((point.dxf.location as Vec3).isEqual([0, 0])).toBe(true);
});

it("line string to dxf entity", () => {
  const res = [...geo.dxfEntities(LINE_STRING)][0] as unknown as LWPolyline;
  expect(res.dxftype()).toBe("LWPOLYLINE");
  expect([...res.vertices()].map((v) => new Vec3(v))).toEqual(
    Vec3.list(EXTERIOR),
  );
});

it.each([
  ["HATCH", 1],
  ["MPOLYGON", 4],
])("polygon without holes to dxf polygon: %s", (dxftype, polygon) => {
  const entity = [
    ...geo.dxfEntities(POLYGON_0, polygon),
  ][0] as unknown as DXFPolygon;
  expect(entity.dxftype()).toBe(dxftype);
  expect(entity.paths.length).toBe(1);
  const p = entity.paths.at(0) as any;
  expect(p.type).toBe(BoundaryPathType.POLYLINE);
  expect(p.vertices.map((v: number[]) => new Vec3(v))).toEqual(
    Vec3.list(EXTERIOR),
  );
});

it.each([
  ["HATCH", 1],
  ["MPOLYGON", 4],
])("polygon with holes to dxf polygon: %s", (dxftype, polygon) => {
  const entity = [
    ...geo.dxfEntities(POLYGON_2, polygon),
  ][0] as unknown as DXFPolygon;
  expect(entity.dxftype()).toBe(dxftype);
  expect(entity.paths.length).toBe(3);
  let p = entity.paths.at(1) as any;
  expect(p.type).toBe(BoundaryPathType.POLYLINE);
  expect(p.vertices.map((v: number[]) => new Vec3(v))).toEqual(
    Vec3.list(HOLE1),
  );
  p = entity.paths.at(2) as any;
  expect(p.type).toBe(BoundaryPathType.POLYLINE);
  expect(p.vertices.map((v: number[]) => new Vec3(v))).toEqual(
    Vec3.list(HOLE2),
  );
});

it("mpolygon supports fill and border color", () => {
  const attribs = { color: 2, fill_color: 3 };
  const mpolygon = [
    ...geo.dxfEntities(POLYGON_2, 4, attribs),
  ][0] as unknown as DXFPolygon;
  expect(mpolygon.dxftype()).toBe("MPOLYGON");
  expect(mpolygon.dxf.color).toBe(2);
  expect((mpolygon.dxf as any).fill_color).toBe(3);
});

it("geometry collection to dxf entities", () => {
  const collection = [...geo.dxfEntities(GEOMETRY_COLLECTION)];
  expect(collection.length).toBe(3);
});

it("feature to dxf entities", () => {
  const entities = [...geo.dxfEntities(FEATURE_1)];
  expect(entities[0]!.dxftype()).toBe("LWPOLYLINE");
});

it("feature collection to dxf entities", () => {
  const collection = [...geo.dxfEntities(FEATURE_COLLECTION)];
  expect(collection.length).toBe(2);
  expect(collection[0]!.dxftype()).toBe("LWPOLYLINE");
});

it("dxf entities post process properties", () => {
  const entities = [
    ...geo.dxfEntities(FEATURE_PROPERTIES, undefined, undefined, {
      postProcess: geo.assignLayers,
    }),
  ];
  const polyline = entities[0]!;
  expect(polyline.dxf.layer).toBe("GeoJSON");
});

it("dxf entities from geometry collection post process properties", () => {
  const entities = [
    ...geo.dxfEntities(FEATURE_PROPERTIES_GC, undefined, undefined, {
      postProcess: geo.assignLayers,
    }),
  ];
  expect(entities.length).toBe(3);
  for (const e of entities) {
    expect(e.dxf.layer).toBe("GeoJSON");
  }
});

it.each([
  [[15, 47], [1669792.36, 5910809.62]],
  [[-15, 47], [-1669792.36, 5910809.62]],
  [[15, -47], [1669792.36, -5910809.62]],
  [[-15, -47], [-1669792.36, -5910809.62]],
  [[0, 0], [0, 0]],
])("common WGS84 projection: %j", (deg, coords) => {
  const projected = geo.wgs84_4326_to_3395(new Vec3(deg));
  expect(projected.round(2).isclose(coords)).toBe(true);
  // inverse projection
  expect(geo.wgs84_3395_to_4326(projected).isclose(deg)).toBe(true);
});

function validate(p: geo.GeoProxy): boolean {
  return p.geotype === "Point";
}

it.each([
  [POINT, "Point"],
  [LINE_STRING, undefined],
  [POLYGON_0, undefined],
  [MULTI_POINT, "MultiPoint"],
  [MULTI_LINE_STRING, undefined],
  [MULTI_POLYGON, undefined],
  [FEATURE_1, undefined],
])("filter function single entity: %j", (entity, type_) => {
  const p = new geo.GeoProxy(structuredClone(entity));
  p.filter(validate);
  expect(p.geotype).toBe(type_);
});

it("filter function geometry collection", () => {
  let p = new geo.GeoProxy(structuredClone(GEOMETRY_COLLECTION));
  p.filter(validate);
  expect(p.geotype).toBe("GeometryCollection");
  expect(p.root["geometries"]).toEqual([POINT]);

  const gc2: any = structuredClone(GEOMETRY_COLLECTION);
  gc2.geometries = [LINE_STRING, POLYGON_0];
  p = new geo.GeoProxy(gc2);
  p.filter(validate);
  expect(p.geotype).toBeUndefined();
});

it("filter function feature collection", () => {
  const fc1: any = structuredClone(FEATURE_COLLECTION);
  const pointFeature: any = structuredClone(FEATURE_1);
  pointFeature.geometry = POINT;
  fc1.features.push(pointFeature);
  let p = new geo.GeoProxy(fc1);
  p.filter(validate);
  expect(p.geotype).toBe("FeatureCollection");
  expect(p.root["features"]).toEqual([pointFeature]);

  p = new geo.GeoProxy(structuredClone(FEATURE_COLLECTION));
  p.filter(validate);
  expect(p.geotype).toBeUndefined();
});

it("polygon from hatch hole in hole", () => {
  const hatch = factory.new("HATCH") as any;
  const paths = hatch.paths;
  paths.addPolylinePath(square(10), true, 1);
  paths.addPolylinePath([...translate(square(8), [1, 1])], true, 0);
  paths.addPolylinePath([...translate(square(6), [2, 2])], true, 0);
  let mapping = geo.proxy(hatch).__geo_interface__;
  expect(mapping["type"]).toBe("Polygon");
  expect(mapping["coordinates"].length).toBe(2); // inner hole should be removed

  mapping = geo.proxy(hatch, undefined, true).__geo_interface__;
  expect(mapping["type"]).toBe("MultiLineString");
  expect(mapping["coordinates"].length).toBe(3); // inner hole should not be removed
});

it("three polygons from one hatch", () => {
  const hatch = factory.new("HATCH") as any;
  const paths = hatch.paths;
  paths.addPolylinePath(square(1), true, 1);
  paths.addPolylinePath([...translate(square(1), [3, 1])], true, 1);
  paths.addPolylinePath([...translate(square(1), [6, 2])], true, 1);
  const mapping = geo.proxy(hatch).__geo_interface__;
  expect(mapping["type"]).toBe("MultiPolygon");
  expect(mapping["coordinates"].length).toBe(3);
});

describe.each([
  ["less-than-half-of-flattening-distance", 0.04999999],
  ["half-of-flattening-distance", 0.05],
  ["more-than-half-of-flattening-distance", 0.05000001],
])("from dxf entities given arc returns linestring: %s", (_id, radius) => {
  it("returns LineString", () => {
    const drawing = newDoc();
    const msp = drawing.modelspace();
    const arc = msp.addArc([0, 0, 0], radius, 0, 90);
    const proxy = geo.GeoProxy.fromDxfEntities(
      arc as never,
      geo.MAX_FLATTENING_DISTANCE,
    );
    expect(proxy.__geo_interface__["type"]).toBe("LineString");
  });
});
