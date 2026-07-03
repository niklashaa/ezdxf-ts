// Copyright (c) 2019-2026 Manfred Moitzi
// License: MIT License
//
// Wiring module: injects the hatch-pattern-rendering and triangulation
// implementations onto DXFPolygon (see ./polygon.ts `_registerPolygonRender`).
// These implementations transitively import `path/converter` — which imports
// every entity — so they cannot be imported statically from the core, early
// initialized polygon.ts module without reordering ESM init and breaking
// unrelated lldxf initialization. ./index.ts imports this module LAST, once all
// entities and the lldxf / path / render modules are ready.
import { Vec3 } from "../math/index.js";
import { DXFPolygon, _registerPolygonRender } from "./polygon.js";
import { fromHatchBoundaryPath } from "../path/converter.js";
import { triangulate as triangulatePaths } from "../path/tools.js";
import { hatchEntity, HatchingError } from "../render/hatching.js";

function* triangulate(
  polygon: DXFPolygon,
  maxSagitta: number,
  minSegments: number,
): IterableIterator<readonly Vec3[]> {
  let elevation = new Vec3(polygon.dxf.elevation);
  if (polygon.dxf.hasattr("offset")) {
    // MPOLYGON
    elevation = elevation.add(new Vec3(polygon.dxf.offset)); // offset in OCS?
  }
  const boundaryPaths = [...polygon.paths].map((p) => fromHatchBoundaryPath(p));
  for (const vertices of triangulatePaths(
    boundaryPaths,
    maxSagitta,
    minSegments,
  )) {
    yield vertices.map((v) => elevation.add(v));
  }
}

function* renderPatternLines(
  polygon: DXFPolygon,
): IterableIterator<readonly [Vec3, Vec3]> {
  if (polygon.hasPatternFill) {
    try {
      yield* hatchEntity(polygon);
    } catch (e) {
      if (e instanceof HatchingError) {
        return;
      }
      throw e;
    }
  }
}

_registerPolygonRender({ triangulate, renderPatternLines });
