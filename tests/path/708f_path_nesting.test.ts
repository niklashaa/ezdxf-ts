// Port of upstream/tests/test_07_render/test_708f_path_nesting.py
// Copyright (c) 2020, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { square, translate } from "../../src/render/forms.js";
import { Path } from "../../src/path/path.js";
import * as nesting from "../../src/path/nesting.js";
import { fromVertices } from "../../src/path/converter.js";

const EXTERIOR = [...translate(square(10), [-5, -5])];
const EXT1_PATH = fromVertices(EXTERIOR);
const EXT2_PATH = fromVertices(translate(EXTERIOR, [11, 0]));

const CENTER_HOLE1 = [...translate(square(8), [-4, -4])];
const CH1_PATH = fromVertices(CENTER_HOLE1);

const CENTER_HOLE2 = [...translate(square(6), [-3, -3])];
const CH2_PATH = fromVertices(CENTER_HOLE2);

const LEFT_HOLE = [...translate(square(2.1), [-3, -1])];
const LH_PATH = fromVertices(LEFT_HOLE);

const RIGHT_HOLE = [...translate(square(2.0), [3, -1])];
const RH_PATH = fromVertices(RIGHT_HOLE);

const DETECTION_DATA: Array<[string, Path[], unknown]> = [
  // Each polygon is a list of paths
  ["1 path", [EXT1_PATH], [[EXT1_PATH]]],
  // returns the path sorted by area, and reversed if equal sized
  ["2 separated paths", [EXT1_PATH, EXT2_PATH], [[EXT2_PATH], [EXT1_PATH]]],
  ["1 nested sub-path", [CH1_PATH, EXT1_PATH], [[EXT1_PATH, [CH1_PATH]]]],
  [
    "2 nested sub-path",
    [CH1_PATH, EXT1_PATH, CH2_PATH],
    [[EXT1_PATH, [CH1_PATH, [CH2_PATH]]]],
  ],
  [
    "2 separated sub-paths",
    [RH_PATH, LH_PATH, EXT1_PATH],
    [[EXT1_PATH, [LH_PATH], [RH_PATH]]],
  ],
];

describe("test_fast_bbox_detection", () => {
  it.each(DETECTION_DATA)("%s", (_id, paths, polygons) => {
    expect(nesting.makePolygonStructure(paths)).toEqual(polygons);
  });
});

describe("test_winding_deconstruction", () => {
  const cases: Array<[string, unknown, Path[], Path[]]> = [
    ["1 polygon", [[EXT1_PATH]], [EXT1_PATH], []],
    ["2 polygons", [[EXT1_PATH], [EXT1_PATH]], [EXT1_PATH, EXT1_PATH], []],
    [
      "1 polygon 1 nested sub-polygon",
      [[EXT1_PATH, [CH1_PATH]]],
      [EXT1_PATH],
      [CH1_PATH],
    ],
    [
      "1 polygon 2 nested sub-polygons",
      [[EXT1_PATH, [CH1_PATH, [CH1_PATH]]]],
      [EXT1_PATH, CH1_PATH],
      [CH1_PATH],
    ],
    [
      "1 polygon 2 separated sub-polygons",
      [[EXT1_PATH, [CH1_PATH], [CH1_PATH]]],
      [EXT1_PATH],
      [CH1_PATH, CH1_PATH],
    ],
  ];
  it.each(cases)("%s", (_id, polygons, expCcw, expCw) => {
    const [ccw, cw] = nesting.windingDeconstruction(
      polygons as Parameters<typeof nesting.windingDeconstruction>[0],
    );
    expect(ccw).toEqual(expCcw);
    expect(cw).toEqual(expCw);
  });
});

describe("test_flatten_polygons", () => {
  const cases: Array<[string, unknown, number]> = [
    ["1 polygon", [[EXT1_PATH]], 1],
    ["2 polygons", [[EXT1_PATH], [EXT1_PATH]], 2],
    ["1 polygon 1 nested sub-polygon", [[EXT1_PATH, [CH1_PATH]]], 2],
    [
      "1 polygon 2 nested sub-polygons",
      [[EXT1_PATH, [CH1_PATH, [CH1_PATH]]]],
      3,
    ],
    [
      "1 polygon 2 separated sub-polygons",
      [[EXT1_PATH, [CH1_PATH], [CH1_PATH]]],
      3,
    ],
    [
      "1 polygon 2 separated nested sub-polygons",
      [[EXT1_PATH, [CH1_PATH, [CH2_PATH]], [CH1_PATH, [CH2_PATH]]]],
      5,
    ],
  ];
  it.each(cases)("%s", (_id, polygons, n) => {
    let nlists = 0;
    let npaths = 0;
    for (const path of [
      ...nesting.flattenPolygons(
        polygons as Parameters<typeof nesting.flattenPolygons>[0],
      ),
    ]) {
      if (path instanceof Path) {
        npaths += 1;
      } else if (Array.isArray(path)) {
        nlists += 1;
      } else {
        throw new TypeError("?");
      }
    }
    expect(nlists).toBe(0);
    expect(npaths).toBe(n);
  });
});
