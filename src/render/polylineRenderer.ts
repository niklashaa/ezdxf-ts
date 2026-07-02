// Copyright (c) 2020-2025, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/polyline.py — yields the "virtual" DXF primitives
// (LINE, ARC, 3DFACE) that make up an LWPOLYLINE or POLYLINE entity. Used by
// the entity `virtual_entities()` / `explode()` methods and by ezdxf.explode.
// See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `factory.new(dxftype=..., dxfattribs=..., doc=...)` → `factory.new(type,
//   attribs, doc)`.
// * `dict(dxfattribs)` per segment → object spread `{ ...dxfattribs }`.
// * `polymesh.get_mesh_vertex_cache()` returns a cache indexed with
//   `mesh[m, n]` in Python; here `cache.get([m, n])`.
// * `int(not x)` boolean-to-int → `Number(!x)`.
// * Python `range(start, stop)` with negative `start` (closed polyline3d) →
//   explicit `for` loop; `%` on non-negative operands matches Python.
// Direct module imports (never the entities barrel) — polyline.ts imports this
// module for `virtual_entities()`, so importing the barrel here would create an
// ESM circular-init cycle.
import * as factory from "../entities/factory.js";
import { VERTEXNAMES } from "../lldxf/const.js";
import { Vec3, bulgeToArc, OCS } from "../math/index.js";
import type { LWPolyline, Polyline, Polymesh } from "../entities/index.js";
import type { Line, Arc } from "../entities/index.js";
import type { Face3d } from "../entities/solid.js";
import type { DrawingLike } from "../entities/factory.js";

/**
 * Yields 'virtual' entities of LWPOLYLINE as LINE or ARC objects.
 *
 * These entities are located at the original positions, but are not stored in
 * the entity database, have no handle and are not assigned to any layout.
 */
export function* virtualLwpolylineEntities(
  lwpolyline: LWPolyline,
): IterableIterator<Line | Arc> {
  console.assert(lwpolyline.dxftype() === "LWPOLYLINE");

  const points = lwpolyline.getPoints("xyb");
  if (points.length < 2) {
    return;
  }

  if (lwpolyline.closed) {
    points.push(points[0]!);
  }

  yield* _virtualPolylineEntities(
    points,
    lwpolyline.dxf.get("elevation") as number,
    lwpolyline.dxf.get("extrusion") as Vec3 | undefined,
    lwpolyline.graphicProperties(),
    lwpolyline.doc ?? null,
  );
}

/**
 * Yields 'virtual' entities of POLYLINE as LINE, ARC or 3DFACE objects.
 *
 * These entities are located at the original positions, but are not stored in
 * the entity database, have no handle and are not assigned to any layout.
 */
export function virtualPolylineEntities(
  polyline: Polyline,
): Iterable<Line | Arc | Face3d> {
  console.assert(polyline.dxftype() === "POLYLINE");
  if (polyline.is2dPolyline) {
    return virtualPolyline2dEntities(polyline);
  } else if (polyline.is3dPolyline) {
    return virtualPolyline3dEntities(polyline);
  } else if (polyline.isPolygonMesh) {
    return virtualPolymeshEntities(polyline);
  } else if (polyline.isPolyFaceMesh) {
    return virtualPolyfaceEntities(polyline);
  }
  return [];
}

/**
 * Yields 'virtual' entities of 2D POLYLINE as LINE or ARC objects.
 */
export function* virtualPolyline2dEntities(
  polyline: Polyline,
): IterableIterator<Line | Arc> {
  console.assert(polyline.dxftype() === "POLYLINE");
  console.assert(polyline.is2dPolyline);
  const vertices = polyline.vertices;
  if (vertices.length < 2) {
    return;
  }

  const points: number[][] = vertices.map((v) => {
    const location = v.dxf.get("location") as Vec3;
    // upstream `v.dxf.bulge` applies the DXFAttr default (0.0) for unset bulges.
    return [location.x, location.y, (v.dxf.get("bulge") as number | undefined) ?? 0];
  });
  if (polyline.isClosed) {
    points.push(points[0]!);
  }

  const elevation = new Vec3(
    (polyline.dxf.get("elevation") as Vec3 | undefined) ?? [0, 0, 0],
  ).z;

  yield* _virtualPolylineEntities(
    points,
    elevation,
    polyline.dxf.get("extrusion") as Vec3 | undefined,
    polyline.graphicProperties(),
    polyline.doc ?? null,
  );
}

function* _virtualPolylineEntities(
  points: number[][],
  elevation: number,
  extrusion: Vec3 | undefined,
  dxfattribs: Record<string, unknown>,
  doc: DrawingLike | null,
): IterableIterator<Line | Arc> {
  const ocs = extrusion ? new OCS(extrusion) : new OCS();
  let prevPoint: Vec3 | null = null;
  let prevBulge = 0.0;

  for (const [x, y, bulge] of points) {
    const point = new Vec3(x!, y!, elevation);
    if (prevPoint === null) {
      prevPoint = point;
      prevBulge = bulge!;
      continue;
    }

    const attribs: Record<string, unknown> = { ...dxfattribs };
    if (prevBulge !== 0.0) {
      const [center, startAngle, endAngle, radius] = bulgeToArc(
        prevPoint,
        point,
        prevBulge,
      );
      if (radius > 0) {
        attribs["center"] = new Vec3(center.x, center.y, elevation);
        attribs["radius"] = radius;
        attribs["start_angle"] = (startAngle * 180) / Math.PI;
        attribs["end_angle"] = (endAngle * 180) / Math.PI;
        if (extrusion) {
          attribs["extrusion"] = extrusion;
        }
        yield factory.new("ARC", attribs, doc) as unknown as Arc;
      }
    } else {
      attribs["start"] = ocs.toWcs(prevPoint);
      attribs["end"] = ocs.toWcs(point);
      yield factory.new("LINE", attribs, doc) as unknown as Line;
    }
    prevPoint = point;
    prevBulge = bulge!;
  }
}

/**
 * Yields 'virtual' entities of 3D POLYLINE as LINE objects.
 */
export function* virtualPolyline3dEntities(
  polyline: Polyline,
): IterableIterator<Line> {
  console.assert(polyline.dxftype() === "POLYLINE");
  console.assert(polyline.is3dPolyline);
  const vertices = polyline.vertices;
  if (vertices.length < 2) {
    return;
  }
  const doc = polyline.doc ?? null;
  const dxfattribs = polyline.graphicProperties();
  const start = polyline.isClosed ? -1 : 0;
  for (let index = start; index < vertices.length - 1; index++) {
    const from = index < 0 ? vertices[vertices.length - 1]! : vertices[index]!;
    dxfattribs["start"] = from.dxf.get("location");
    dxfattribs["end"] = vertices[index + 1]!.dxf.get("location");
    yield factory.new("LINE", dxfattribs, doc) as unknown as Line;
  }
}

/**
 * Yields 'virtual' entities of POLYMESH as 3DFACE objects.
 */
export function* virtualPolymeshEntities(
  polyline: Polyline,
): IterableIterator<Face3d> {
  const polymesh = polyline as Polymesh;
  console.assert(polymesh.dxftype() === "POLYLINE");
  console.assert(polymesh.isPolygonMesh);

  const doc = polymesh.doc ?? null;
  const mesh = polymesh.getMeshVertexCache();
  const dxfattribs = polymesh.graphicProperties();
  const mCount = polymesh.dxf.get("m_count") as number;
  const nCount = polymesh.dxf.get("n_count") as number;
  const mRange = mCount - Number(!polymesh.isMClosed);
  const nRange = nCount - Number(!polymesh.isNClosed);

  for (let m = 0; m < mRange; m++) {
    for (let n = 0; n < nRange; n++) {
      const nextM = (m + 1) % mCount;
      const nextN = (n + 1) % nCount;

      dxfattribs["vtx0"] = mesh.get([m, n]);
      dxfattribs["vtx1"] = mesh.get([nextM, n]);
      dxfattribs["vtx2"] = mesh.get([nextM, nextN]);
      dxfattribs["vtx3"] = mesh.get([m, nextN]);
      yield factory.new("3DFACE", dxfattribs, doc) as unknown as Face3d;
    }
  }
}

/**
 * Yields 'virtual' entities of POLYFACE as 3DFACE objects.
 */
export function* virtualPolyfaceEntities(
  polyline: Polyline,
): IterableIterator<Face3d> {
  console.assert(polyline.dxftype() === "POLYLINE");
  console.assert(polyline.isPolyFaceMesh);

  const doc = polyline.doc ?? null;
  const vertices = polyline.vertices;
  const baseAttribs = polyline.graphicProperties();

  const faceRecords = vertices.filter((v) => v.isFaceRecord);
  for (const face of faceRecords) {
    // check if vtx0, vtx1 and vtx2 exist
    for (const name of VERTEXNAMES.slice(0, -1)) {
      if (!face.dxf.hasattr(name)) {
        // skipped face with less than 3 vertices (logged as info upstream)
        continue;
      }
    }

    const face3dAttribs: Record<string, unknown> = { ...baseAttribs };
    Object.assign(face3dAttribs, face.graphicProperties());
    let invisible = 0;
    let pos = 1;
    for (const name of VERTEXNAMES) {
      if (!face.dxf.hasattr(name)) {
        continue;
      }
      let index = face.dxf.get(name) as number;
      // vertex indices are 1-based, negative indices indicate invisible edges
      if (index < 0) {
        index = Math.abs(index);
        invisible += pos;
      }
      // list `vertices` is 0-based
      face3dAttribs[name] = vertices[index - 1]!.dxf.get("location");
      // vertex index bit encoded: 1=0b0001, 2=0b0010, 3=0b0100, 4=0b1000
      pos <<= 1;
    }

    if (!("vtx3" in face3dAttribs)) {
      // A triangle face ends with two identical vertices vtx2 and vtx3.
      // This is a requirement defined by AutoCAD.
      face3dAttribs["vtx3"] = face3dAttribs["vtx2"];
    }

    face3dAttribs["invisible"] = invisible;
    yield factory.new("3DFACE", face3dAttribs, doc) as unknown as Face3d;
  }
}
