// Port of upstream/tests/test_02_dxf_graphics/test_210_polyline_explode.py
// Copyright (c) 2020 Manfred Moitzi
// License: MIT License
//
// PORT: every test in this file exercises `Polyline.virtual_entities()` /
// `Polyline.explode()` (and the polyface `cube().render_polyface()` helper),
// which depend on `ezdxf.render.polyline` / `ezdxf.explode` / `ezdxf.render.forms`
// — none of which are ported yet (phase 5, render/explode). The whole file is
// therefore `it.skip` with this note; unskip once the render/explode layer lands.
import { describe, it } from "vitest";

describe("Polyline virtual_entities / explode (test_210_polyline_explode)", () => {
  it.skip("test_polyline2d_virtual_entities — needs render/explode, phase 5", () => {});
  it.skip("test_virtual_sub_entities_source_tracking — needs render/explode, phase 5", () => {});
  it.skip("test_polyline2d_elevation — needs render/explode, phase 5", () => {});
  it.skip("test_polyline2d_closed — needs render/explode, phase 5", () => {});
  it.skip("test_polyline2d_explode — needs render/explode, phase 5", () => {});
  it.skip("test_polyline3d_virtual_entities — needs render/explode, phase 5", () => {});
  it.skip("test_polyline3d_closed — needs render/explode, phase 5", () => {});
  it.skip("test_polyline3d_explode — needs render/explode, phase 5", () => {});
  it.skip("test_polymesh_virtual_entities — needs render/explode, phase 5", () => {});
  it.skip("test_closed_polymesh — needs render/explode, phase 5", () => {});
  it.skip("test_polyface_virtual_entities — needs render/explode + render.forms.cube, phase 5", () => {});
});
