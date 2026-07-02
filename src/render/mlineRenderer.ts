// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/mline.py — yields the "virtual" DXF primitives (LINE,
// ARC, HATCH) that make up an MLINE entity. Used by the entity
// `virtualEntities()` / `explode()` methods. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `factory.new(dxftype=..., dxfattribs=..., doc=...)` → `factory.new(type,
//   attribs, doc)`.
// * `dict(dxfattribs)` per primitive → object spread `{ ...dxfattribs }` (the
//   inner closures reuse and mutate a shared `attribs` object exactly like
//   upstream — each `factory.new` snapshots it).
// * `itertools.chain(...)` / `reversed(...)` → array concatenation with a
//   reversed copy.
// * `style.elements[i]` → `style.elements.at(i)`; `len(...)` → `.length`.
// Direct module imports (never the entities barrel) — mline.ts imports this
// module for `virtualEntities()`, so importing the barrel here would create an
// ESM circular-init cycle.
import * as factory from "../entities/factory.js";
import { Vec3, OCS } from "../math/index.js";
import type { MLine, MLineStyle } from "../entities/mline.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import type { Hatch } from "../entities/hatch.js";
import type { Line, Arc } from "../entities/index.js";
import type { DrawingLike } from "../entities/factory.js";

// PORT: `logging.getLogger("ezdxf")` — no-op, matching the other ported modules.
const logger = {
  debug(_msg: string): void {},
};

// The MLINE geometry stored in vertices is the final geometry: scaling factor,
// justification and MLineStyle settings are already applied.

function _dxfattribs(mline: MLine): Record<string, unknown> {
  const attribs = mline.graphicProperties();
  // True color value of MLINE is ignored by CAD applications:
  if ("true_color" in attribs) {
    delete attribs["true_color"];
  }
  return attribs;
}

/**
 * Yields 'virtual' parts of MLINE as LINE, ARC and HATCH entities.
 *
 * These entities are located at the original positions, but are not stored in
 * the entity database, have no handle and are not assigned to any layout.
 */
export function virtualEntities(mline: MLine): DXFGraphic[] {
  const entities: DXFGraphic[] = [];
  if (!mline.isAlive || mline.doc === null || mline.vertices.length < 2) {
    return entities;
  }

  const style = mline.style as MLineStyle | null;
  if (style === null) {
    return entities;
  }

  const doc = mline.doc as unknown as DrawingLike;
  const ocs = new OCS(mline.dxf.extrusion as Vec3);
  const elementCount = style.elements.length;
  const closed = mline.isClosed;
  const orderedIndices = style.orderedIndices();
  const bottomIndex = orderedIndices[0]!;
  const topIndex = orderedIndices[orderedIndices.length - 1]!;
  const bottomBorder: Vec3[] = [];
  const topBorder: Vec3[] = [];
  const miterPoints: Vec3[][] = [];

  const filling = (): Hatch => {
    const attribs = _dxfattribs(mline);
    attribs["color"] = style.dxf.fill_color;
    attribs["elevation"] = new Vec3(ocs.fromWcs(bottomBorder[0]!)).replace(0.0, 0.0);
    attribs["extrusion"] = mline.dxf.extrusion;
    const hatch = factory.new("HATCH", attribs, doc) as unknown as Hatch;
    const bulges: number[] = new Array(bottomBorder.length * 2).fill(0.0);
    const points = [
      ...ocs.pointsFromWcs(bottomBorder),
      ...ocs.pointsFromWcs([...topBorder].reverse()),
    ];
    if (!closed) {
      if (style.getFlagState(style.END_ROUND)) {
        bulges[bottomBorder.length - 1] = 1.0;
      }
      if (style.getFlagState(style.START_ROUND)) {
        bulges[bulges.length - 1] = 1.0;
      }
    }
    const n = Math.min(points.length, bulges.length);
    const lwpoints: number[][] = [];
    for (let i = 0; i < n; i++) {
      lwpoints.push([points[i]!.x, points[i]!.y, bulges[i]!]);
    }
    hatch.paths.addPolylinePath(lwpoints, true);
    return hatch;
  };

  const _arcCaps = (
    start: Vec3,
    end: Vec3,
    color1: number,
    color2: number,
  ): Arc[] => {
    const attribs = _dxfattribs(mline);
    const center = start.lerp(end);
    const radius = end.sub(start).magnitude / 2.0;
    const angle = start.sub(center).angleDeg;
    attribs["center"] = center;
    attribs["radius"] = radius;
    attribs["color"] = color1;
    attribs["start_angle"] = angle;
    attribs["end_angle"] = angle + (color1 === color2 ? 180 : 90);
    const arc1 = factory.new("ARC", attribs, doc) as unknown as Arc;
    if (color1 === color2) {
      return [arc1];
    }
    attribs["start_angle"] = angle + 90;
    attribs["end_angle"] = angle + 180;
    attribs["color"] = color2;
    const arc2 = factory.new("ARC", attribs, doc) as unknown as Arc;
    return [arc1, arc2];
  };

  const roundCaps = (
    miterIndex: number,
    startIndex: number,
    endIndex: number,
  ): Arc[] => {
    const color1 = style.elements.at(startIndex).color;
    const color2 = style.elements.at(endIndex).color;
    const mp = miterPoints.at(miterIndex)!;
    const start = ocs.fromWcs(mp[startIndex]!);
    const end = ocs.fromWcs(mp[endIndex]!);
    return _arcCaps(start, end, color1, color2);
  };

  const createMiter = (miter: Vec3[]): Line[] => {
    const lines: Line[] = [];
    const attribs = _dxfattribs(mline);
    const top = miter[topIndex]!;
    const bottom = miter[bottomIndex]!;
    const zero = bottom.lerp(top);
    let element = style.elements.at(topIndex);
    attribs["start"] = top;
    attribs["end"] = zero;
    attribs["color"] = element.color;
    attribs["linetype"] = element.linetype;
    lines.push(factory.new("LINE", attribs, doc) as unknown as Line);
    element = style.elements.at(bottomIndex);
    attribs["start"] = bottom;
    attribs["end"] = zero;
    attribs["color"] = element.color;
    attribs["linetype"] = element.linetype;
    lines.push(factory.new("LINE", attribs, doc) as unknown as Line);
    return lines;
  };

  const startCap = (): DXFGraphic[] => {
    const result: DXFGraphic[] = [];
    if (style.getFlagState(style.START_SQUARE)) {
      result.push(...createMiter(miterPoints[0]!));
    }
    if (style.getFlagState(style.START_ROUND)) {
      result.push(...roundCaps(0, topIndex, bottomIndex));
    }
    if (style.getFlagState(style.START_INNER_ARC) && style.elements.length > 3) {
      const startIndex = orderedIndices[orderedIndices.length - 2]!;
      const endIndex = orderedIndices[1]!;
      result.push(...roundCaps(0, startIndex, endIndex));
    }
    return result;
  };

  const endCap = (): DXFGraphic[] => {
    const result: DXFGraphic[] = [];
    if (style.getFlagState(style.END_SQUARE)) {
      result.push(...createMiter(miterPoints[miterPoints.length - 1]!));
    }
    if (style.getFlagState(style.END_ROUND)) {
      result.push(...roundCaps(-1, bottomIndex, topIndex));
    }
    if (style.getFlagState(style.END_INNER_ARC) && style.elements.length > 3) {
      const startIndex = orderedIndices[1]!;
      const endIndex = orderedIndices[orderedIndices.length - 2]!;
      result.push(...roundCaps(-1, startIndex, endIndex));
    }
    return result;
  };

  const lines = (): Line[] => {
    let prev: Vec3[] | null = null;
    const result: Line[] = [];
    const attribs = _dxfattribs(mline);

    for (const miter of miterPoints) {
      if (prev !== null) {
        let index = 0;
        for (const element of style.elements) {
          attribs["start"] = prev[index]!;
          attribs["end"] = miter[index]!;
          attribs["color"] = element.color;
          attribs["linetype"] = element.linetype;
          result.push(factory.new("LINE", attribs, doc) as unknown as Line);
          index += 1;
        }
      }
      prev = miter;
    }
    return result;
  };

  const displayMiter = (): Line[] => {
    const result: Line[] = [];
    const skip = new Set<number>();
    skip.add(miterPoints.length - 1);
    if (!closed) {
      skip.add(0);
    }
    for (let index = 0; index < miterPoints.length; index++) {
      if (!skip.has(index)) {
        result.push(...createMiter(miterPoints[index]!));
      }
    }
    return result;
  };

  for (const vertex of mline.vertices) {
    const offsets = vertex.line_params;
    if (offsets.length !== elementCount) {
      logger.debug(
        `Invalid line parametrization for vertex ${miterPoints.length} ` +
          `in ${mline.toString()}.`,
      );
      return entities;
    }
    const location = vertex.location;
    const miterDirection = vertex.miter_direction;
    const miter: Vec3[] = [];
    for (const offset of offsets) {
      // PORT: `offset[0]` with IndexError → 0 for an empty param tuple.
      const length = offset.length ? offset[0]! : 0;
      miter.push(location.add(miterDirection.mul(length)));
    }
    miterPoints.push(miter);
    topBorder.push(miter[topIndex]!);
    bottomBorder.push(miter[bottomIndex]!);
  }

  if (closed) {
    miterPoints.push(miterPoints[0]!);
    topBorder.push(topBorder[0]!);
    bottomBorder.push(bottomBorder[0]!);
  }

  if (!closed) {
    entities.push(...startCap());
  }

  entities.push(...lines());

  if (style.getFlagState(style.MITER)) {
    entities.push(...displayMiter());
  }

  if (!closed) {
    entities.push(...endCap());
  }

  if (style.getFlagState(style.FILL)) {
    entities.unshift(filling());
  }

  return entities;
}
