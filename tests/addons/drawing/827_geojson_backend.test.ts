// Port of upstream/tests/test_08_addons/test_827_geojson_backend.py
// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../../src/math/index.js";
import { Path } from "../../../src/path/index.js";
import { BkPoints2d, BkPath2d } from "../../../src/addons/drawing/backend.js";
import { BackendProperties } from "../../../src/addons/drawing/properties.js";
import { json } from "../../../src/addons/drawing/index.js";

it("properties", () => {
  const backend = new json.GeoJSONBackend();
  const properties = new BackendProperties("#ff0000", 0.25, "One");
  backend.drawPoint(new Vec2(13, 17), properties);
  const result = backend.getJsonData();
  expect(result.type).toBe("FeatureCollection");
  const point = result.features[0];
  expect(point.type).toBe("Feature");
  expect(point.properties.color).toBe("#ff0000");
  expect(point.properties["stroke-width"]).toBe(0.25);
  expect(point.properties.layer).toBe("One");
  expect(point.geometry).toEqual({ type: "Point", coordinates: [13, 17] });
});

describe("TestGeoJSONBackendNoProperties", () => {
  const noProperties = () => ({});
  const makeBackend = () => new json.GeoJSONBackend(noProperties);
  const properties = () => new BackendProperties("#ff0000", 0.25, "One");

  it("draw point", () => {
    const backend = makeBackend();
    backend.drawPoint(new Vec2(13, 17), properties());
    const result = backend.getJsonData();
    expect(result.type).toBe("GeometryCollection");
    const point = result.geometries[0];
    expect(point.type).toBe("Point");
    expect(point.coordinates).toEqual([13, 17]);
  });

  it("draw solid lines", () => {
    const backend = makeBackend();
    backend.drawSolidLines(
      [
        [new Vec2(0, 0), new Vec2(1, 0)],
        [new Vec2(2, 0), new Vec2(3, 0)],
        [new Vec2(4, 0), new Vec2(5, 0)],
      ],
      properties(),
    );
    const result = backend.getJsonData();
    const lines = result.geometries[0];
    expect(lines.type).toBe("MultiLineString");
    expect(lines.coordinates).toEqual([
      [[0, 0], [1, 0]],
      [[2, 0], [3, 0]],
      [[4, 0], [5, 0]],
    ]);
  });

  it("draw path", () => {
    const backend = makeBackend();
    const p = new Path([2, 2]);
    p.lineTo([4, 2]);
    p.curve3To([8, 2], [6, 3]);
    p.curve4To([11, 2], [9, 3], [10, 3]);

    backend.drawPath(new BkPath2d(p), properties());
    const result = backend.getJsonData();
    const jsonPath = result.geometries[0];
    expect(jsonPath.type).toBe("LineString");
    const coordinates = jsonPath.coordinates;
    expect(coordinates[0]).toEqual([2, 2]);
    expect(coordinates[coordinates.length - 1]).toEqual([11, 2]);
  });

  it("draw filled polygon", () => {
    const backend = makeBackend();
    const polygon = new BkPoints2d(
      Vec2.list([
        [0, 0],
        [2, 0],
        [1, 1],
      ]),
    );
    backend.drawFilledPolygon(polygon, properties());
    const result = backend.getJsonData();
    const jsonPolygon = result.geometries[0];
    expect(jsonPolygon.type).toBe("Polygon");
    expect(jsonPolygon.coordinates).toEqual([
      [[0, 0], [2, 0], [1, 1], [0, 0]],
    ]);
  });
});
