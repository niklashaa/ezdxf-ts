// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/revcloud.py — revision cloud generator, similar to the REVCLOUD
// command in CAD applications.

import { type UVec, Vec2, hasClockwiseOrientation } from "./math/index.js";
import { LWPolyline } from "./entities/lwpolyline.js";
import type { DXFEntity } from "./entities/dxfentity.js";
import type { BaseLayout } from "./layouts/base.js";
import type { Drawing } from "./document.js";

export const REVCLOUD_PROPS = "RevcloudProps";
export const REQUIRED_BULGE = 0.520567050552;

/**
 * Returns the points for an {@link LWPolyline} entity to render a revision
 * cloud, similar to the REVCLOUD command in CAD applications.
 *
 * @param vertices corner points of a polygon
 * @param segmentLength approximate segment length
 * @param bulge LWPOLYLINE bulge value (required to be recognized as a REVCLOUD)
 * @param startWidth start width of the segment arc
 * @param endWidth end width of the segment arc; CAD applications use
 *   `0.1 * segmentLength` for a calligraphy effect
 */
export function points(
  vertices: Iterable<UVec>,
  segmentLength: number,
  {
    bulge = REQUIRED_BULGE,
    startWidth = 0.0,
    endWidth = 0.0,
  }: { bulge?: number; startWidth?: number; endWidth?: number } = {},
): number[][] {
  if (segmentLength < 1e-6) {
    throw new Error("segment length too small.");
  }
  const verts = toVec2List(vertices);
  const lwPoints: number[][] = [];

  for (let i = 0; i < verts.length - 1; i++) {
    let s = verts[i]!;
    const e = verts[i + 1]!;
    lwPoints.push([s.x, s.y, startWidth, endWidth, bulge]);
    const diff = e.sub(s);
    const length = diff.magnitude;
    if (length <= segmentLength) {
      continue;
    }
    const count = Math.ceil(length / segmentLength);
    const segLength = length / count;
    const offset = diff.normalize(segLength);
    for (let _ = 0; _ < count - 1; _++) {
      s = s.add(offset);
      lwPoints.push([s.x, s.y, startWidth, endWidth, bulge]);
    }
  }
  return lwPoints;
}

/**
 * Adds a revision cloud as an {@link LWPolyline} entity to `layout`, similar to
 * the REVCLOUD command in CAD applications.
 *
 * @param layout target layout
 * @param vertices corner points of a polygon
 * @param segmentLength approximate segment length
 * @param calligraphy `true` for a calligraphy effect
 * @param dxfattribs additional DXF attributes
 */
export function addEntity(
  layout: BaseLayout,
  vertices: Iterable<UVec>,
  segmentLength: number,
  {
    calligraphy = true,
    dxfattribs,
  }: { calligraphy?: boolean; dxfattribs?: Record<string, unknown> } = {},
): LWPolyline {
  const verts = toVec2List(vertices);
  let bulge = REQUIRED_BULGE;
  if (hasClockwiseOrientation(verts)) {
    bulge = -bulge;
  }

  const endWidth = calligraphy ? segmentLength * 0.1 : 0.0;
  const lwPoints = points(verts, segmentLength, { bulge, endWidth });
  const lwp = layout.addLwpolyline(lwPoints, "xyseb", { close: true, dxfattribs });
  lwp.setXdata(REVCLOUD_PROPS, [
    [1070, 0],
    [1040, segmentLength],
  ]);
  const doc = layout.doc as unknown as Drawing | null;
  if (doc !== null && doc !== undefined && !doc.appids.hasEntry(REVCLOUD_PROPS)) {
    doc.appids.add(REVCLOUD_PROPS);
  }
  return lwp;
}

/** Returns `true` when the given entity represents a revision cloud. */
export function isRevcloud(entity: DXFEntity): boolean {
  if (!(entity instanceof LWPolyline)) {
    return false;
  }
  const lwpolyline: LWPolyline = entity;
  if (!lwpolyline.isClosed) {
    return false;
  }
  if (!lwpolyline.hasXdata(REVCLOUD_PROPS)) {
    return false;
  }
  return lwpolyline
    .getPoints("b")
    .every((p) => Math.abs(REQUIRED_BULGE - Math.abs(p[0]!)) < 0.02);
}

function toVec2List(vertices: Iterable<UVec>): Vec2[] {
  const verts: Vec2[] = Vec2.list(vertices);
  if (verts.length < 3) {
    throw new Error("3 or more points required.");
  }
  if (!verts[0]!.isclose(verts[verts.length - 1]!)) {
    verts.push(verts[0]!);
  }
  if (verts.length < 4) {
    throw new Error("3 or more points required.");
  }
  return verts;
}
