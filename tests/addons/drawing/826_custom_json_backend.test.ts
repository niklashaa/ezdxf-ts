// Port of upstream/tests/test_08_addons/test_826_custom_json_backend.py
// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../../src/math/index.js";
import { Path } from "../../../src/path/index.js";
import { BkPoints2d, BkPath2d } from "../../../src/addons/drawing/backend.js";
import { BackendProperties } from "../../../src/addons/drawing/properties.js";
import { json } from "../../../src/addons/drawing/index.js";

describe("TestCustomJSONBackend", () => {
  const properties = () =>
    new BackendProperties("#ff0000", 0.25, "One");

  it("draw point", () => {
    const backend = new json.CustomJSONBackend();
    backend.drawPoint(new Vec2(13, 17), properties());
    const result = backend.getJsonData();
    const point = result[0];
    expect(point.type).toBe("point");
    expect(point.properties.color).toBe("#ff0000");
    expect(point.properties["stroke-width"]).toBe(0.25);
    expect(point.properties.layer).toBe("One");
    expect(point.geometry).toEqual([13, 17]);
  });

  it("draw solid lines", () => {
    const backend = new json.CustomJSONBackend();
    backend.drawSolidLines(
      [
        [new Vec2(0, 0), new Vec2(1, 0)],
        [new Vec2(2, 0), new Vec2(3, 0)],
        [new Vec2(4, 0), new Vec2(5, 0)],
      ],
      properties(),
    );
    const result = backend.getJsonData();
    const lines = result[0];
    expect(lines.type).toBe("lines");
    expect(lines.geometry).toEqual([
      [0, 0, 1, 0],
      [2, 0, 3, 0],
      [4, 0, 5, 0],
    ]);
  });

  it("draw path", () => {
    const backend = new json.CustomJSONBackend();
    const p = new Path([2, 2]);
    p.lineTo([4, 2]);
    p.curve3To([8, 2], [6, 3]);
    p.curve4To([11, 2], [9, 3], [10, 3]);

    backend.drawPath(new BkPath2d(p), properties());
    const result = backend.getJsonData();
    const jsonPath = result[0];
    expect(jsonPath.type).toBe("path");
    expect(jsonPath.geometry).toEqual([
      ["M", 2, 2],
      ["L", 4, 2],
      ["Q", 6, 3, 8, 2],
      ["C", 9, 3, 10, 3, 11, 2],
    ]);
  });

  it("draw filled polygon", () => {
    const backend = new json.CustomJSONBackend();
    const polygon = new BkPoints2d(
      Vec2.list([
        [0, 0],
        [2, 0],
        [1, 1],
      ]),
    );
    backend.drawFilledPolygon(polygon, properties());
    const result = backend.getJsonData();
    const jsonPolygon = result[0];
    expect(jsonPolygon.type).toBe("filled-polygon");
    expect(jsonPolygon.geometry).toEqual([
      [0, 0],
      [2, 0],
      [1, 1],
      [0, 0],
    ]);
  });

  it("json str", () => {
    const backend = new json.CustomJSONBackend();
    backend.drawPoint(new Vec2(13, 17), properties());
    const result = backend.getString({ indent: 4 });
    expect(result).toBe(`[
    {
        "type": "point",
        "properties": {
            "color": "#ff0000",
            "stroke-width": 0.25,
            "layer": "One"
        },
        "geometry": [
            13.0,
            17.0
        ]
    }
]`);
  });
});
