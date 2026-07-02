// Port of upstream/tests/test_02_dxf_graphics/test_250_virtual_boundary_path_entities.py
//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
//
// PORT: the whole file exercises `ezdxf.explode.virtual_boundary_path_entities`,
// which converts HATCH boundary edges into virtual ARC/ELLIPSE/LINE/SPLINE
// entities. The `ezdxf.explode` module is not ported yet (phase 5), so every
// test is skipped with this reason. The upstream fixture `all_edge_types_hatch`
// (from conftest.py) is also not reproduced here.
import { describe, it } from "vitest";

describe.skip("TestVirtualEntitiesFromEdgePath (needs ezdxf.explode, phase 5)", () => {
  it("test returns one path", () => {});
  it("test path has six entities", () => {});
  it("test expected entity types", () => {});
  it("test arc 0 parameters", () => {});
  it("test ellipse 1 parameters", () => {});
  it("test line parameters", () => {});
  it("test ellipse 3 parameters", () => {});
  it("test arc 4 parameters", () => {});
  it("test spline parameters", () => {});
  it("test spline control points", () => {});
  it("test spline knots", () => {});
});

describe.skip("TestSpatialTransformation (needs ezdxf.explode, phase 5)", () => {
  it("test wcs line", () => {});
  it("test wcs spline", () => {});
  it("test ocs clockwise arc", () => {});
  it("test ocs counter clockwise arc", () => {});
  it("test wcs clockwise ellipse", () => {});
  it("test wcs counter clockwise ellipse", () => {});
});
