// Copyright (c) 2018-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/r12spline.py — the `R12Spline` addon. DXF R12 has no
// SPLINE entity; a B-spline is stored as a POLYLINE with fit + control-frame
// vertices, which a CAD application can re-render. This is a creation-only
// helper (no reader): it approximates the B-spline and dumps the vertices into
// a 2D POLYLINE. See the module docstring in upstream r12spline.py for the DXF
// flag semantics.
import { BSpline, closedUniformBspline } from "../math/bspline.js";
import { Vec3 } from "../math/vector.js";
import type { UVec } from "../math/vector.js";
import type { UCS } from "../math/ucs.js";
import {
  VTX_SPLINE_VERTEX_CREATED,
  VTX_SPLINE_FRAME_CONTROL_POINT,
} from "../lldxf/const.js";
import { Polyline } from "../entities/polyline.js";
import type { CreatorInterface } from "../graphicsfactory.js";

export class R12Spline {
  control_points: Vec3[];
  degree: number;
  closed: boolean;

  /**
   * @param controlPoints B-spline control frame vertices
   * @param degree degree of B-spline, only 2 and 3 are supported
   * @param closed `true` for a closed curve
   */
  constructor(controlPoints: Iterable<UVec>, degree = 2, closed = true) {
    this.control_points = Vec3.list(controlPoints);
    this.degree = degree;
    this.closed = closed;
  }

  /**
   * Approximate the B-spline by a polyline with `segments` line segments. If
   * `ucs` is given, it transforms the curve into the OCS; the control points
   * are placed in the xy-plane of the UCS.
   *
   * @returns list of OCS vertices as `Vec3`
   */
  approximate(segments = 40, ucs: UCS | null = null): Vec3[] {
    const spline = this.closed
      ? closedUniformBspline(this.control_points, this.degree + 1)
      : new BSpline(this.control_points, this.degree + 1);
    let vertices = [...spline.approximate(segments)];
    if (ucs !== null) {
      vertices = vertices.map((vertex) => ucs.toOcs(vertex));
    }
    return vertices;
  }

  /**
   * Render the B-spline into `layout` as a 2D `Polyline` entity. Use a `ucs`
   * to place the 2D spline in 3D space, see {@link approximate}.
   */
  render(
    layout: CreatorInterface,
    segments = 40,
    ucs: UCS | null = null,
    dxfattribs?: Record<string, unknown>,
  ): Polyline {
    const polyline = layout.addPolyline2d([], null, { dxfattribs });
    let flags = Polyline.SPLINE_FIT_VERTICES_ADDED;
    if (this.closed) {
      flags |= Polyline.CLOSED;
    }
    polyline.dxf.flags = flags;

    let smoothType: number;
    if (this.degree === 2) {
      smoothType = Polyline.QUADRATIC_BSPLINE;
    } else if (this.degree === 3) {
      smoothType = Polyline.CUBIC_BSPLINE;
    } else {
      throw new Error("invalid degree of spline");
    }
    polyline.dxf.smooth_type = smoothType;

    // set OCS extrusion vector
    if (ucs !== null) {
      polyline.dxf.extrusion = ucs.uz;
    }

    // add fit points in OCS
    polyline.appendVertices(this.approximate(segments, ucs), {
      layer: polyline.dxf.layer,
      flags: VTX_SPLINE_VERTEX_CREATED,
    });

    // add control frame points in OCS
    let controlPoints: Vec3[] = this.control_points;
    if (ucs !== null) {
      controlPoints = [...ucs.pointsToOcs(controlPoints)];
      polyline.dxf.elevation = new Vec3(0, 0, controlPoints[0]!.z);
    }
    polyline.appendVertices(controlPoints, {
      layer: polyline.dxf.layer,
      flags: VTX_SPLINE_FRAME_CONTROL_POINT,
    });
    return polyline;
  }
}
