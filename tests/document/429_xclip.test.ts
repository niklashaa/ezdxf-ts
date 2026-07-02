// Port of upstream/tests/test_04_dxf_high_level_structs/test_429_xclip.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import * as ezdxf from "../../src/index.js";
import type { Drawing } from "../../src/document.js";
import * as factory from "../../src/entities/factory.js";
import { Dictionary } from "../../src/entities/dictionary.js";
import { XRecord } from "../../src/entities/dxfobj.js";
import * as xclip from "../../src/xclip.js";
import { BoundingBox2d, type Vec2 } from "../../src/math/index.js";
import { RoundtripXRecord } from "../../src/entities/acadXrecRoundtrip.js";
import { DXFValueError } from "../../src/lldxf/const.js";

const TEST_BLK = "TEST_BLK";

// PORT: pytest `doc` fixture is scope="module" — a single shared document.
function makeDoc(): Drawing {
  const doc = ezdxf.new();
  const blk = doc.blocks.new(TEST_BLK);
  blk.addLine([0, 0], [10, 10]);
  return doc;
}
const doc = makeDoc();

function makeClipper(): xclip.XClip {
  const msp = doc.modelspace();
  const insert = msp.addBlockref(TEST_BLK, [10, 10]);
  return new xclip.XClip(insert);
}

it("new clipping path dxf structure", () => {
  const msp = doc.modelspace();
  const insert = msp.addBlockref(TEST_BLK, [10, 10]);
  const clipper = new xclip.XClip(insert);
  clipper.setBlockClippingPath([[-1, -1], [2, 2]]);

  const spatialFilter = clipper.getSpatialFilter();
  expect(spatialFilter).not.toBe(null);
  expect(factory.isBound(spatialFilter!, doc)).toBe(true);

  const acadFilterDict = doc.entitydb.get(spatialFilter!.dxf.owner as string);
  expect(acadFilterDict instanceof Dictionary).toBe(true);
  expect((acadFilterDict as Dictionary).dxf.hard_owned).toBe(1);

  expect((acadFilterDict as Dictionary).get("SPATIAL")).toBe(spatialFilter);

  expect(spatialFilter!.reactors).not.toBe(undefined);
  expect(
    spatialFilter!.reactors!.has((acadFilterDict as Dictionary).dxf.handle as string),
  ).toBe(true);

  const xdict = insert.getExtensionDict();
  expect(xdict.at("ACAD_FILTER")).toBe(acadFilterDict);

  expect(doc.objects.has(spatialFilter!)).toBe(true);
});

it("new clipping path geometry", () => {
  const clipper = makeClipper();
  clipper.setBlockClippingPath([[-2, -1], [2, -1], [0, 2]]);
  const clippingPath = clipper.getBlockClippingPath();

  expect(clippingPath.vertices.length).toBe(3);
  expect(clippingPath.invertedClip.length).toBe(0);
  expect(clippingPath.isInvertedClip).toBe(false);
});

it.each([[[]], [[[0, 0]]]])("invalid clipping path raises exception", (vertices) => {
  const clipper = makeClipper();
  expect(() => clipper.setBlockClippingPath(vertices as number[][])).toThrow(
    DXFValueError,
  );
});

it("rectangular clipping path geometry", () => {
  const clipper = makeClipper();
  clipper.setBlockClippingPath([[-1, 2], [2, -1]]);
  const clippingPath = clipper.getBlockClippingPath();
  // counter-clockwise rectangular boundary path
  const [p0, p1, p2, p3] = clippingPath.vertices as Vec2[];
  expect(p0!.isclose([-1, -1])).toBe(true);
  expect(p1!.isclose([2, -1])).toBe(true);
  expect(p2!.isclose([2, 2])).toBe(true);
  expect(p3!.isclose([-1, 2])).toBe(true);
});

it("new spatial filter parameters", () => {
  const clipper = makeClipper();
  clipper.setBlockClippingPath([[-1, -1], [2, 2]]);
  expect(clipper.isClippingEnabled).toBe(true);
  expect(clipper.hasClippingPath).toBe(true);

  const spatialFilter = clipper.getSpatialFilter()!;
  expect(spatialFilter.dxf.has_front_clipping_plane).toBe(0);
  expect(spatialFilter.dxf.front_clipping_plane_distance).toBe(0.0);
  expect(spatialFilter.dxf.has_back_clipping_plane).toBe(0);
  expect(spatialFilter.dxf.back_clipping_plane_distance).toBe(0.0);
  expect((spatialFilter.dxf.origin as Vec2).isclose([0, 0, 0] as unknown as number[])).toBe(true);
  expect((spatialFilter.dxf.extrusion as Vec2).isclose([0, 0, 1] as unknown as number[])).toBe(true);
});

it("enable clipping without path set", () => {
  const clipper = makeClipper();
  clipper.enableClipping();
  expect(clipper.isClippingEnabled).toBe(false);
  clipper.disableClipping();
  expect(clipper.isClippingEnabled).toBe(false);
});

it("toggle clipping state", () => {
  const clipper = makeClipper();
  clipper.setBlockClippingPath([[0, 0], [1, 1]]);
  expect(clipper.isClippingEnabled).toBe(true); // clipping path is enabled by default

  clipper.disableClipping();
  expect(clipper.isClippingEnabled).toBe(false);

  clipper.enableClipping();
  expect(clipper.isClippingEnabled).toBe(true);
});

it("discard clipping path", () => {
  const msp = doc.modelspace();
  const insert = msp.addBlockref(TEST_BLK, [10, 10]);
  const clipper = new xclip.XClip(insert);

  clipper.setBlockClippingPath([[0, 0], [1, 1]]);
  const spatialFilter = clipper.getSpatialFilter()!;

  clipper.discardClippingPath();
  expect(clipper.hasClippingPath).toBe(false);
  expect(spatialFilter.isAlive).toBe(false); // destroy SPATIAL_FILTER entity
  expect(insert.hasExtensionDict).toBe(true); // do not discard empty extension dict
  expect(doc.objects.has(spatialFilter)).toBe(false); // removed from objects section
});

it("cleanup base entity", () => {
  const clipper = makeClipper();
  const insert = clipper._insert;
  clipper.setBlockClippingPath([[0, 0], [1, 1]]);

  clipper.cleanup();
  expect(insert.hasExtensionDict).toBe(true); // do not discard non-empty extension dict

  clipper.discardClippingPath();
  expect(insert.hasExtensionDict).toBe(true); // do not discard empty extension dict automatically

  clipper.cleanup();
  expect(insert.hasExtensionDict).toBe(false); // discard empty extension dict
});

it("get wcs clipping path", () => {
  const msp = doc.modelspace();
  const insert = msp.addBlockref(TEST_BLK, [10, 10]);
  const clipper = new xclip.XClip(insert);

  clipper.setBlockClippingPath([[0, 0], [1, 1]]);
  const clippingPath = clipper.getWcsClippingPath();
  const bbox = new BoundingBox2d(clippingPath.vertices);
  expect(bbox.extmin!.isclose([10, 10])).toBe(true);
  expect(bbox.extmax!.isclose([11, 11])).toBe(true);
});

it("set wcs clipping path", () => {
  const msp = doc.modelspace();
  const insert = msp.addBlockref(TEST_BLK, [10, 10]);
  const clipper = new xclip.XClip(insert);

  clipper.setWcsClippingPath([[10, 10], [11, 11]]);
  const clippingPath = clipper.getBlockClippingPath();
  const bbox = new BoundingBox2d(clippingPath.vertices);
  expect(bbox.extmin!.isclose([0, 0])).toBe(true);
  expect(bbox.extmax!.isclose([1, 1])).toBe(true);
});

it("invert clip without clipping path", () => {
  const clipper = makeClipper();
  expect(() =>
    clipper.invertClippingPath(null, { ignoreAcadCompatibility: true }),
  ).toThrow(DXFValueError);
});

// PORT: BLOCKED — auto-detection of the outer boundary calls
// `ezdxf.bbox.extents(block, fast=True)`; the root `ezdxf/bbox.py` module is a
// separate pending task. Un-skip once ported (invertClippingPath with explicit
// extents already works).
it("cannot invert clipping path twice", () => {
  const clipper = makeClipper();
  clipper.setBlockClippingPath([[2, 2], [8, 8]]);
  clipper.invertClippingPath(null, { ignoreAcadCompatibility: true });

  expect(() =>
    clipper.invertClippingPath(null, { ignoreAcadCompatibility: true }),
  ).toThrow(DXFValueError);
});

// PORT: BLOCKED — auto-detection of the outer boundary (see above).
it("invert clipping path properties", () => {
  const clipper = makeClipper();
  clipper.setBlockClippingPath([[2, 2], [8, 8]]);
  clipper.invertClippingPath(null, { ignoreAcadCompatibility: true });

  expect(clipper.isInvertedClip).toBe(true);
  const clippingPath = clipper.getBlockClippingPath();

  expect(clippingPath.isInvertedClip).toBe(true);
  // the inner clipping path - "The Hole"
  let bbox = new BoundingBox2d(clippingPath.invertedClip);
  expect(bbox.extmin!.isclose([2, 2])).toBe(true);
  expect(bbox.extmax!.isclose([8, 8])).toBe(true);

  bbox = new BoundingBox2d(clippingPath.vertices);
  // outer boundary is extents of block content + 10%
  // block content = Line((0, 0), (10, 10))
  expect(bbox.extmin!.isclose([-1, -1])).toBe(true);
  expect(bbox.extmax!.isclose([11, 11])).toBe(true);
});

// PORT: BLOCKED — auto-detection of the outer boundary (see above).
it("invert clipping path dxf structure", () => {
  const clipper = makeClipper();
  clipper.setBlockClippingPath([[2, 2], [8, 8]]);
  clipper.invertClippingPath(null, { ignoreAcadCompatibility: true });

  const spatialFilter = clipper.getSpatialFilter();
  expect(spatialFilter).not.toBe(null);
  const xdict = spatialFilter!.getExtensionDict();
  const xrec = xdict.at("ACAD_XREC_ROUNDTRIP");
  expect(xrec instanceof XRecord).toBe(true);

  const rtr = new RoundtripXRecord(xrec as XRecord);
  expect(rtr.getSection("ACAD_INVERTEDCLIP_ROUNDTRIP").length).toBe(4);
  expect(rtr.getSection("ACAD_INVERTEDCLIP_ROUNDTRIP_COMPARE").length).toBe(11);
});
