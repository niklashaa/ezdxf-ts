// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/point.py — renders the POINT entity's pdmode/pdsize
// styling as virtual LINE and CIRCLE primitives. See CONVENTIONS.md.

import * as factory from "../entities/factory.js";
import type { Point } from "../entities/point.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
// PORT: upstream imports the whole `ezdxf.entities` package (registering every
// entity). Point rendering emits only LINE and CIRCLE, so their modules are
// imported for their `@register_entity` side effects.
import "../entities/line.js";
import "../entities/circle.js";
import { Vec3, UCS, NULLVEC } from "../math/index.js";
import type { UVec } from "../math/index.js";

function radians(deg: number): number {
  return (deg * Math.PI) / 180.0;
}

/**
 * Returns the point graphic as DXF primitives LINE and CIRCLE entities.
 * The dimensionless point is rendered as zero-length line!
 *
 * Check for this condition::
 *
 *     e.dxftype() == 'LINE' and e.dxf.start.isclose(e.dxf.end)
 *
 * if the rendering engine can't handle zero-length lines.
 *
 * @param point DXF POINT entity
 * @param pdsize point size in drawing units
 * @param pdmode point styling mode, see the `Point` class
 */
export function virtualEntities(
  point: Point,
  pdsize = 1,
  pdmode = 0,
): DXFGraphic[] {
  const entities: DXFGraphic[] = [];

  // PORT: upstream reads `point.dxf.location` / `.angle` via attribute access,
  // which falls back to the DXF default when unset; `getDefault` mirrors that
  // (plain `get` would return null for a bare POINT with no location set).
  const center = new Vec3(point.dxf.getDefault("location") as UVec);
  // This is not a real OCS! Defines just the point orientation,
  // location is in WCS!
  const ocs = point.ocs();
  let ucs = new UCS(center, ocs.ux, null, ocs.uz);

  // The point angle is clockwise oriented:
  ucs = ucs.rotateLocalZ(radians(-(point.dxf.getDefault("angle") as number)));

  const gfx = point.graphicProperties();

  const addLineSymmetrical = (offset: Vec3): void => {
    dxfattribs["start"] = ucs.toWcs(offset.negate());
    dxfattribs["end"] = ucs.toWcs(offset);
    entities.push(factory.new("LINE", dxfattribs) as unknown as DXFGraphic);
  };

  const addLine = (s: Vec3, e: Vec3): void => {
    dxfattribs["start"] = ucs.toWcs(s);
    dxfattribs["end"] = ucs.toWcs(e);
    entities.push(factory.new("LINE", dxfattribs) as unknown as DXFGraphic);
  };

  const radius = pdsize * 0.5;
  const hasCircle = Boolean(pdmode & 32);
  const hasSquare = Boolean(pdmode & 64);
  const style = pdmode & 7;

  let dxfattribs: Record<string, unknown> = { ...gfx };
  if (style === 0) {
    // . dimensionless point as zero-length line
    addLineSymmetrical(NULLVEC);
    // style === 1: no point symbol
  } else if (style === 2) {
    // + cross
    addLineSymmetrical(new Vec3(pdsize, 0));
    addLineSymmetrical(new Vec3(0, pdsize));
  } else if (style === 3) {
    // x cross
    addLineSymmetrical(new Vec3(pdsize, pdsize));
    addLineSymmetrical(new Vec3(pdsize, -pdsize));
  } else if (style === 4) {
    // ' tick
    addLine(NULLVEC, new Vec3(0, radius));
  }
  if (hasSquare) {
    const x1 = -radius;
    const x2 = radius;
    const y1 = -radius;
    const y2 = radius;
    addLine(new Vec3(x1, y1), new Vec3(x2, y1));
    addLine(new Vec3(x2, y1), new Vec3(x2, y2));
    addLine(new Vec3(x2, y2), new Vec3(x1, y2));
    addLine(new Vec3(x1, y2), new Vec3(x1, y1));
  }
  if (hasCircle) {
    dxfattribs = { ...gfx };
    if (point.dxf.hasattr("extrusion")) {
      dxfattribs["extrusion"] = ocs.uz;
      dxfattribs["center"] = ocs.fromWcs(center);
    } else {
      dxfattribs["center"] = center;
    }
    dxfattribs["radius"] = radius;
    entities.push(factory.new("CIRCLE", dxfattribs) as unknown as DXFGraphic);
  }

  return entities;
}
