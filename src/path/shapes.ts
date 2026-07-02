// Copyright (c) 2021-2024, Manfred Moitzi
// License: MIT License
// Port of ezdxf/path/shapes.py
import {
  cubicBezierArcParameters,
  Matrix44,
  basicTransformation,
  Vec3,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import * as forms from "../render/forms.js";
import { Path } from "./path.js";
import * as converter from "./converter.js";

/**
 * Returns a unit circle as a `Path` object, with the center at (0, 0, 0) and
 * the radius of 1 drawing unit.
 *
 * The arc spans from the start- to the end angle in counter-clockwise
 * orientation. The end angle has to be greater than the start angle and the
 * angle span has to be greater than 0.
 *
 * @param startAngle start angle in radians
 * @param endAngle end angle in radians (endAngle > startAngle!)
 * @param segments count of Bézier-curve segments, default is one segment for
 *   each arc quarter (π/2)
 * @param transform transformation Matrix applied to the unit circle
 */
export function unitCircle(
  startAngle = 0,
  endAngle = 2 * Math.PI,
  segments = 1,
  transform: Matrix44 | null = null,
): Path {
  const path = new Path();
  let startFlag = true;
  for (const [start, ctrl1, ctrl2, end] of cubicBezierArcParameters(
    startAngle,
    endAngle,
    segments,
  )) {
    if (startFlag) {
      path.start = start;
      startFlag = false;
    }
    path.curve4To(end, ctrl1, ctrl2);
  }
  if (transform === null) {
    return path;
  }
  return path.transform(transform);
}

/**
 * Returns a wedge as a `Path` object, with the center at (0, 0, 0) and the
 * radius of 1 drawing unit.
 *
 * The arc spans from the start- to the end angle in counter-clockwise
 * orientation. The end angle has to be greater than the start angle and the
 * angle span has to be greater than 0.
 */
export function wedge(
  startAngle: number,
  endAngle: number,
  segments = 1,
  transform: Matrix44 | null = null,
): Path {
  const path = new Path();
  let startFlag = true;
  for (const [start, ctrl1, ctrl2, end] of cubicBezierArcParameters(
    startAngle,
    endAngle,
    segments,
  )) {
    if (startFlag) {
      path.lineTo(start);
      startFlag = false;
    }
    path.curve4To(end, ctrl1, ctrl2);
  }
  path.lineTo([0, 0, 0]);
  if (transform === null) {
    return path;
  }
  return path.transform(transform);
}

/**
 * Returns the transformation matrix to transform a unit circle into an
 * arbitrary circular- or elliptic arc.
 *
 * @param center curve center in WCS
 * @param radius radius of the major axis in drawing units
 * @param ratio ratio of minor axis to major axis
 * @param rotation rotation angle about the z-axis in radians
 */
export function ellipticTransformation(
  center: UVec = [0, 0, 0],
  radius = 1,
  ratio = 1,
  rotation = 0,
): Matrix44 {
  if (radius < 1e-6) {
    throw new Error(`invalid radius: ${radius}`);
  }
  if (ratio < 1e-6) {
    throw new Error(`invalid ratio: ${ratio}`);
  }
  const scaleX = radius;
  const scaleY = radius * ratio;
  return basicTransformation(center, [scaleX, scaleY, 1], rotation);
}

/**
 * Returns a closed rectangle as a `Path` object, with the center at (0, 0, 0)
 * and the given `width` and `height` in drawing units.
 */
export function rect(
  width = 1,
  height = 1,
  transform: Matrix44 | null = null,
): Path {
  if (width < 1e-9) {
    throw new Error(`invalid width: ${width}`);
  }
  if (height < 1e-9) {
    throw new Error(`invalid height: ${height}`);
  }

  const w2 = width / 2.0;
  const h2 = height / 2.0;
  const path = converter.fromVertices(
    [
      [w2, h2],
      [-w2, h2],
      [-w2, -h2],
      [w2, -h2],
    ],
    true,
  );
  if (transform === null) {
    return path;
  }
  return path.transform(transform);
}

/**
 * Returns a regular polygon as a `Path` object, with the center at (0, 0, 0).
 * The polygon size is determined by the edge `length` or the circum `radius`
 * argument. If both are given `length` has higher priority. Default size is a
 * `radius` of 1. The ngon starts with the first vertex on the x-axis!
 */
export function ngon(
  count: number,
  length: number | null = null,
  radius = 1.0,
  transform: Matrix44 | null = null,
): Path {
  let vertices: Iterable<Vec3> = forms.ngon(count, {
    length: length === null ? undefined : length,
    radius,
  });
  if (transform !== null) {
    vertices = transform.transformVertices(vertices);
  }
  return converter.fromVertices(vertices, true);
}

/**
 * Returns a star shape as a `Path` object, with the center at (0, 0, 0).
 *
 * Argument `count` defines the count of star spikes, `r1` defines the radius of
 * the "outer" vertices and `r2` defines the radius of the "inner" vertices, but
 * this does not mean that `r1` has to be greater than `r2`. The star shape
 * starts with the first vertex on the x-axis!
 */
export function star(
  count: number,
  r1: number,
  r2: number,
  transform: Matrix44 | null = null,
): Path {
  let vertices: Iterable<Vec3> = forms.star(count, r1, r2);
  if (transform !== null) {
    vertices = transform.transformVertices(vertices);
  }
  return converter.fromVertices(vertices, true);
}

/**
 * Returns a gear (cogwheel) shape as a `Path` object, with the center at
 * (0, 0, 0).
 *
 * Warning: this function does not create correct gears for mechanical
 * engineering!
 */
export function gear(
  count: number,
  topWidth: number,
  bottomWidth: number,
  height: number,
  outsideRadius: number,
  transform: Matrix44 | null = null,
): Path {
  let vertices: Iterable<Vec3> = forms.gear(
    count,
    topWidth,
    bottomWidth,
    height,
    outsideRadius,
  );
  if (transform !== null) {
    vertices = transform.transformVertices(vertices);
  }
  return converter.fromVertices(vertices, true);
}

/**
 * Returns a helix as a `Path` object. The center of the helix is always
 * (0, 0, 0), a positive `pitch` value creates a helix along the +z-axis, a
 * negative value along the -z-axis.
 *
 * @param radius helix radius
 * @param pitch the height of one complete helix turn
 * @param turns count of turns
 * @param ccw creates a counter-clockwise turning (right-handed) helix if `true`
 * @param segments cubic Bezier segments per turn
 */
export function helix(
  radius: number,
  pitch: number,
  turns: number,
  ccw = true,
  segments = 4,
): Path {
  // Source of algorithm: https://www.arc.id.au/HelixDrawing.html
  const rx = radius;
  let ry = radius;
  if (!ccw) {
    ry = -ry;
  }
  const p = pitch / (2 * Math.PI);

  function* bezierCtrlPoints(
    b: number,
    angle: number,
    segs: number,
  ): IterableIterator<[Vec3, Vec3, Vec3]> {
    let zz = 0.0;
    const zStep = (angle / segs) * p;
    const zStep2 = zStep * 0.5;
    for (const [, v1, v2, v3] of cubicBezierArcParameters(0, angle, segs)) {
      yield [
        new Vec3(v1.x * rx, v1.y * ry, zz + zStep2 - b),
        new Vec3(v2.x * rx, v2.y * ry, zz + zStep2 + b),
        new Vec3(v3.x * rx, v3.y * ry, zz + zStep),
      ];
      zz += zStep;
    }
  }

  function paramB(alpha: number): number {
    const cosA = Math.cos(alpha);
    const b1 = (1.0 - cosA) * (3.0 - cosA) * alpha * p;
    const b2 = Math.sin(alpha) * (4.0 - cosA) * Math.tan(alpha);
    return b1 / b2;
  }

  const path = new Path([radius, 0, 0]);

  let b = paramB(Math.PI / segments);
  const fullTurns = Math.floor(turns);
  if (fullTurns > 0) {
    const curveParams = [...bezierCtrlPoints(b, 2 * Math.PI, segments)];
    for (let i = 0; i < fullTurns; i++) {
      const z = new Vec3(0, 0, path.end.z);
      for (const [v1, v2, v3] of curveParams) {
        path.curve4To(z.add(v3), z.add(v1), z.add(v2));
      }
    }
  }

  const reminder = turns - fullTurns;
  if (reminder > 1e-6) {
    segments = Math.ceil(reminder * 4);
    b = paramB((reminder * Math.PI) / segments);
    const z = new Vec3(0, 0, path.end.z);
    for (const [v1, v2, v3] of bezierCtrlPoints(
      b,
      2 * Math.PI * reminder,
      segments,
    )) {
      path.curve4To(z.add(v3), z.add(v1), z.add(v2));
    }
  }

  return path;
}
