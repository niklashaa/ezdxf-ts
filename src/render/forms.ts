// Copyright (c) 2018-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/forms.py
import {
  Vec2,
  Vec3,
  Matrix44,
  globalBsplineInterpolation,
  EulerSpiral,
  arcAngleSpanRad,
  NULLVEC,
  Z_AXIS,
  X_AXIS,
  UCS,
  intersectionRayRay3d,
  ZeroDivisionError,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import { isClose, pyMod } from "../python.js";
import { MeshVertexMerger, MeshTransformer } from "./mesh.js";

const TAU = 2 * Math.PI;

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Create polygon vertices for a circle with the given `radius` and approximated
 * by `count` vertices, `elevation` is the z-axis for all vertices.
 */
export function* circle(
  count: number,
  radius = 1,
  elevation = 0,
  close = false,
): IterableIterator<Vec3> {
  radius = Number(radius);
  const delta = TAU / count;
  let alpha = 0.0;
  for (let index = 0; index < count; index++) {
    const x = Math.cos(alpha) * radius;
    const y = Math.sin(alpha) * radius;
    yield new Vec3(x, y, elevation);
    alpha += delta;
  }
  if (close) {
    yield new Vec3(radius, 0, elevation);
  }
}

/**
 * Create polygon vertices for an ellipse with given `rx`/`ry` radii approximated
 * by `count` vertices in counter clockwise orientation.
 */
export function* ellipse(
  count: number,
  rx = 1,
  ry = 1,
  startParam = 0,
  endParam = TAU,
  elevation = 0,
): IterableIterator<Vec3> {
  rx = Number(rx);
  ry = Number(ry);
  startParam = Number(startParam);
  endParam = Number(endParam);
  count = Math.trunc(count);
  const delta = (endParam - startParam) / (count - 1);
  for (let param = 0; param < count; param++) {
    const alpha = startParam + param * delta;
    yield new Vec3(Math.cos(alpha) * rx, Math.sin(alpha) * ry, elevation);
  }
}

/**
 * Create polygon vertices for an euler spiral of a given `length` and radius of
 * curvature, always starting at the origin (0, 0).
 */
export function* eulerSpiral(
  count: number,
  length = 1,
  curvature = 1,
  elevation = 0,
): IterableIterator<Vec3> {
  const spiral = new EulerSpiral(curvature);
  for (const vertex of spiral.approximate(length, count - 1)) {
    yield vertex.replace(undefined, undefined, elevation);
  }
}

/** Returns 4 vertices for a square with a side length of the given `size`. */
export function square(
  size = 1.0,
  center = false,
): [Vec3, Vec3, Vec3, Vec3] {
  if (center) {
    const a = size / 2.0;
    return [new Vec3(-a, -a), new Vec3(a, -a), new Vec3(a, a), new Vec3(-a, a)];
  } else {
    return [new Vec3(0, 0), new Vec3(size, 0), new Vec3(size, size), new Vec3(0, size)];
  }
}

/** Returns 4 vertices for a box with a width of `sx` and a height of `sy`. */
export function box(
  sx = 1.0,
  sy = 1.0,
  center = false,
): [Vec3, Vec3, Vec3, Vec3] {
  if (center) {
    const a = sx / 2.0;
    const b = sy / 2.0;
    return [new Vec3(-a, -b), new Vec3(a, -b), new Vec3(a, b), new Vec3(-a, b)];
  } else {
    return [new Vec3(0, 0), new Vec3(sx, 0), new Vec3(sx, sy), new Vec3(0, sy)];
  }
}

/**
 * Returns 3 vertices for an open arrow `<` with a length of the given `size`,
 * `angle` defines the enclosing angle in degrees.
 */
export function openArrow(size = 1.0, angle = 30.0): [Vec3, Vec3, Vec3] {
  const h = Math.sin(radians(angle / 2.0)) * size;
  return [new Vec3(-size, h), new Vec3(0, 0), new Vec3(-size, -h)];
}

/**
 * Returns 4 vertices for an arrow with a length of the given `size`, an
 * enclosing `angle` in degrees and a slanted back side defined by angle `beta`.
 */
export function arrow2(
  size = 1.0,
  angle = 30.0,
  beta = 45.0,
): [Vec3, Vec3, Vec3, Vec3] {
  const h = Math.sin(radians(angle / 2.0)) * size;
  const backStep = Math.tan(radians(beta)) * h;
  return [
    new Vec3(-size, h),
    new Vec3(0, 0),
    new Vec3(-size, -h),
    new Vec3(-size + backStep, 0),
  ];
}

/** Returns the corner vertices of a regular polygon. */
export function* ngon(
  count: number,
  {
    length,
    radius,
    rotation = 0.0,
    elevation = 0.0,
    close = false,
  }: {
    length?: number;
    radius?: number;
    rotation?: number;
    elevation?: number;
    close?: boolean;
  } = {},
): IterableIterator<Vec3> {
  if (count < 3) {
    throw new Error("Argument `count` has to be greater than 2.");
  }
  let r: number;
  if (length !== undefined) {
    if (length <= 0.0) {
      throw new Error("Argument `length` has to be greater than 0.");
    }
    r = length / 2.0 / Math.sin(Math.PI / count);
  } else if (radius !== undefined) {
    if (radius <= 0.0) {
      throw new Error("Argument `radius` has to be greater than 0.");
    }
    r = radius;
  } else {
    throw new Error("Argument `length` or `radius` required.");
  }

  const delta = TAU / count;
  let angle = rotation;
  let first: Vec3 | null = null;
  for (let i = 0; i < count; i++) {
    const v = new Vec3(r * Math.cos(angle), r * Math.sin(angle), elevation);
    if (first === null) {
      first = v;
    }
    yield v;
    angle += delta;
  }
  if (close && first !== null) {
    yield first;
  }
}

/** Returns the corner vertices for a star shape with `count` spikes. */
export function* star(
  count: number,
  r1: number,
  r2: number,
  rotation = 0.0,
  elevation = 0.0,
  close = false,
): IterableIterator<Vec3> {
  if (count < 3) {
    throw new Error("Argument `count` has to be greater than 2.");
  }
  if (r1 <= 0.0) {
    throw new Error("Argument `r1` has to be greater than 0.");
  }
  if (r2 <= 0.0) {
    throw new Error("Argument `r2` has to be greater than 0.");
  }

  const corners1 = [
    ...ngon(count, { radius: r1, rotation, elevation, close: false }),
  ];
  const corners2 = [
    ...ngon(count, {
      radius: r2,
      rotation: Math.PI / count + rotation,
      elevation,
      close: false,
    }),
  ];
  let first: Vec3 | null = null;
  const n = Math.min(corners1.length, corners2.length);
  for (let i = 0; i < n; i++) {
    const s1 = corners1[i]!;
    const s2 = corners2[i]!;
    if (first === null) {
      first = s1;
    }
    yield s1;
    yield s2;
  }
  if (close && first !== null) {
    yield first;
  }
}

const GEAR_TOP_START = 0;
const GEAR_TOP_END = 1;
const GEAR_BOTTOM_START = 2;
const GEAR_BOTTOM_END = 3;

/** Returns the corner vertices of a gear shape (cogwheel). */
export function* gear(
  count: number,
  topWidth: number,
  bottomWidth: number,
  height: number,
  outsideRadius: number,
  elevation = 0,
  close = false,
): IterableIterator<Vec3> {
  if (count < 3) {
    throw new Error("Argument `count` has to be greater than 2.");
  }
  if (outsideRadius <= 0.0) {
    throw new Error("Argument `radius` has to be greater than 0.");
  }
  if (topWidth <= 0.0) {
    throw new Error("Argument `width` has to be greater than 0.");
  }
  if (bottomWidth <= 0.0) {
    throw new Error("Argument `width` has to be greater than 0.");
  }
  if (height <= 0.0) {
    throw new Error("Argument `height` has to be greater than 0.");
  }
  if (height >= outsideRadius) {
    throw new Error("Argument `height` has to be smaller than `radius`");
  }

  const baseRadius = outsideRadius - height;
  const alphaTop = Math.asin(topWidth / 2.0 / outsideRadius); // angle at tooth top
  const alphaBottom = Math.asin(bottomWidth / 2.0 / baseRadius); // angle at tooth bottom
  const alphaDifference = (alphaBottom - alphaTop) / 2.0;
  const beta = (TAU - count * alphaBottom) / count;
  let angle = -alphaTop / 2.0; // center of first tooth is in x-axis direction
  let state = GEAR_TOP_START;
  let first: Vec3 | null = null;
  for (let i = 0; i < 4 * count; i++) {
    let radius: number;
    if (state === GEAR_TOP_START || state === GEAR_TOP_END) {
      radius = outsideRadius;
    } else {
      radius = baseRadius;
    }
    const v = new Vec3(radius * Math.cos(angle), radius * Math.sin(angle), elevation);

    if (state === GEAR_TOP_START) {
      angle += alphaTop;
    } else if (state === GEAR_TOP_END) {
      angle += alphaDifference;
    } else if (state === GEAR_BOTTOM_START) {
      angle += beta;
    } else if (state === GEAR_BOTTOM_END) {
      angle += alphaDifference;
    }

    if (first === null) {
      first = v;
    }
    yield v;

    state += 1;
    if (state > GEAR_BOTTOM_END) {
      state = GEAR_TOP_START;
    }
  }
  if (close && first !== null) {
    yield first;
  }
}

/**
 * Returns the 2D vertices of a polyline created by turtle-graphic like commands.
 */
export function* turtle(
  commands: string,
  start: Vec2 = new Vec2(0, 0),
  angle = 0,
): IterableIterator<Vec2> {
  let cursor = start;
  yield cursor;
  for (let cmd of commands.split(" ")) {
    cmd = cmd.trim();
    if (cmd[0] === "l") {
      if (cmd.length === 1) {
        angle += 90;
      } else {
        angle += Number(cmd.slice(1));
      }
    } else if (cmd[0] === "r") {
      if (cmd.length === 1) {
        angle -= 90;
      } else {
        angle -= Number(cmd.slice(1));
      }
    } else if (cmd[0] === "@") {
      const [x, y] = cmd.slice(1).split(",");
      cursor = cursor.add(new Vec2(Number(x), Number(y)));
      yield cursor;
    } else {
      cursor = cursor.add(Vec2.fromDegAngle(angle, Number(cmd)));
      yield cursor;
    }
  }
}

/** Translate `vertices` along `vec`. */
export function* translate(
  vertices: Iterable<UVec>,
  vec: UVec = [0, 0, 0],
): IterableIterator<Vec3> {
  const _vec = new Vec3(vec);
  for (const p of vertices) {
    yield _vec.add(p);
  }
}

/** Rotate `vertices` about the z-axis at the origin (0, 0). */
export function rotate(
  vertices: Iterable<UVec>,
  angle = 0.0,
  deg = true,
): IterableIterator<Vec3> {
  if (deg) {
    return (function* () {
      for (const v of vertices) {
        yield new Vec3(v).rotateDeg(angle);
      }
    })();
  } else {
    return (function* () {
      for (const v of vertices) {
        yield new Vec3(v).rotate(angle);
      }
    })();
  }
}

/** Scale `vertices` around the origin (0, 0). */
export function* scale(
  vertices: Iterable<UVec>,
  scaling: readonly [number, number, number] = [1.0, 1.0, 1.0],
): IterableIterator<Vec3> {
  const [sx, sy, sz] = scaling;
  for (const v of Vec3.generate(vertices)) {
    yield new Vec3(v.x * sx, v.y * sy, v.z * sz);
  }
}

/**
 * Returns list of `Vec3`, where the first vertex is equal to the last vertex.
 */
export function closePolygon(
  vertices: Iterable<Vec3>,
  relTol = 1e-9,
  absTol = 1e-12,
): Vec3[] {
  const polygon: Vec3[] = [...vertices];
  if (!polygon[0]!.isclose(polygon[polygon.length - 1]!, relTol, absTol)) {
    polygon.push(polygon[0]!);
  }
  return polygon;
}

/** Yields the vertices of a helix. */
export function* helix(
  radius: number,
  pitch: number,
  turns: number,
  resolution = 16,
  ccw = true,
): IterableIterator<Vec3> {
  let step = 1.0 / Math.max(resolution, 1);
  if (!ccw) {
    step = -step;
  }
  const totalStepCount = Math.trunc(turns / Math.abs(step));
  for (let index = 0; index < totalStepCount + 1; index++) {
    const t = step * index;
    const angle = t * TAU;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    yield new Vec3(x, y, Math.abs(t) * pitch);
  }
}

// 8 corner vertices
const _cubeVertices: Vec3[] = [
  new Vec3(0, 0, 0),
  new Vec3(1, 0, 0),
  new Vec3(1, 1, 0),
  new Vec3(0, 1, 0),
  new Vec3(0, 0, 1),
  new Vec3(1, 0, 1),
  new Vec3(1, 1, 1),
  new Vec3(0, 1, 1),
];

// 8 corner vertices, 'mass' center in (0, 0, 0)
const _cube0Vertices: Vec3[] = [
  new Vec3(-0.5, -0.5, -0.5),
  new Vec3(+0.5, -0.5, -0.5),
  new Vec3(+0.5, +0.5, -0.5),
  new Vec3(-0.5, +0.5, -0.5),
  new Vec3(-0.5, -0.5, +0.5),
  new Vec3(+0.5, -0.5, +0.5),
  new Vec3(+0.5, +0.5, +0.5),
  new Vec3(-0.5, +0.5, +0.5),
];

// 6 cube faces
export const cubeFaces: number[][] = [
  [0, 3, 2, 1], // bottom, normal = -Z
  [1, 2, 6, 5], // right, normal = +X
  [3, 7, 6, 2], // back, normal = +Y
  [0, 4, 7, 3], // left, normal = -X
  [0, 1, 5, 4], // front, normal = -Y
  [4, 5, 6, 7], // top, normal = +Z
];

/** Create a cube as {@link MeshTransformer} object. */
export function cube(center = true): MeshTransformer {
  const mesh = new MeshTransformer();
  const vertices = center ? _cube0Vertices : _cubeVertices;
  mesh.addMesh(vertices, cubeFaces);
  return mesh;
}

/** Extrude a `profile` polygon along a `path` polyline. */
export function extrude(
  profile: Iterable<UVec>,
  path: Iterable<UVec>,
  close = true,
  caps = false,
): MeshTransformer {
  const mesh = new MeshVertexMerger();
  let sweepingProfile = Vec3.list(profile);
  if (close) {
    sweepingProfile = closePolygon(sweepingProfile);
  }

  const extrusionPath = Vec3.list(path);
  if (caps) {
    mesh.addFace([...sweepingProfile.slice(0, -1)].reverse());
  }
  let startPoint = extrusionPath[0]!;
  for (const targetPoint of extrusionPath.slice(1)) {
    const translationVector = targetPoint.sub(startPoint);
    const targetProfile = sweepingProfile.map((vec) => vec.add(translationVector));
    for (const face of quadConnectionFaces(sweepingProfile, targetProfile)) {
      mesh.addFace(face);
    }
    sweepingProfile = targetProfile;
    startPoint = targetPoint;
  }
  if (caps) {
    mesh.addFace(sweepingProfile.slice(0, -1));
  }
  return MeshTransformer.fromBuilder(mesh);
}

function partialPathFactors(path: readonly Vec3[]): number[] {
  const partialLengths: number[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    partialLengths.push(path[i]!.distance(path[i + 1]!));
  }
  const totalLength = partialLengths.reduce((a, b) => a + b, 0);
  const factors = [0.0];
  let partialSum = 0.0;
  for (const pl of partialLengths) {
    partialSum += pl;
    factors.push(partialSum / totalLength);
  }
  return factors;
}

function divridePathIntoSteps(
  path: readonly Vec3[],
  maxStepSize: number,
): Vec3[] {
  const newPath: Vec3[] = [path[0]!];
  for (let i = 0; i < path.length - 1; i++) {
    const v0Start = path[i]!;
    const v1 = path[i + 1]!;
    const segmentVec = v1.sub(v0Start);
    const length = segmentVec.magnitude;
    let v0 = v0Start;
    if (length > maxStepSize) {
      const parts = Math.ceil(length / maxStepSize);
      const step = segmentVec.mul(1.0 / parts);
      for (let j = 0; j < parts - 1; j++) {
        v0 = v0.add(step);
        newPath.push(v0);
      }
    }
    newPath.push(v1);
  }
  return newPath;
}

// PORT: exported under the upstream (mis)typed private names for the ported
// tests (`forms._divide_path_into_steps`, `forms._partial_path_factors`).
export { divridePathIntoSteps as _divide_path_into_steps };
export { partialPathFactors as _partial_path_factors };

/** Extrude a `profile` along a `path`, with optional scale and twist. */
export function extrudeTwistScale(
  profile: Iterable<UVec>,
  path: Iterable<UVec>,
  {
    twist = 0.0,
    scale = 1.0,
    stepSize = 1.0,
    close = true,
    caps = false,
    quads = true,
  }: {
    twist?: number;
    scale?: number;
    stepSize?: number;
    close?: boolean;
    caps?: boolean;
    quads?: boolean;
  } = {},
): MeshTransformer {
  let startPoint: Vec3;
  let targetPoint: Vec3;

  const matrix = (fac: number): Matrix44 => {
    const currentScale = 1.0 + (scale - 1.0) * fac;
    const currentRotation = twist * fac;
    const translation = targetPoint.sub(startPoint);
    const scaleCosA = currentScale * Math.cos(currentRotation);
    const scaleSinA = currentScale * Math.sin(currentRotation);
    // prettier-ignore
    return new Matrix44([
      scaleCosA, scaleSinA, 0.0, 0.0,
      -scaleSinA, scaleCosA, 0.0, 0.0,
      0.0, 0.0, currentScale, 0.0,
      translation.x, translation.y, translation.z, 1.0,
    ]);
  };

  const mesh = new MeshVertexMerger();
  let sweepingProfile = Vec3.list(profile);
  if (close) {
    sweepingProfile = closePolygon(sweepingProfile);
  }
  if (caps) {
    mesh.addFace([...sweepingProfile.slice(0, -1)].reverse());
  }
  // create extrusion path with intermediate points
  let extrusionPath = Vec3.list(path);
  if (stepSize !== 0.0) {
    extrusionPath = divridePathIntoSteps(extrusionPath, stepSize);
  }
  // create progress factors for each step along the extrusion path
  const factors = partialPathFactors(extrusionPath);
  startPoint = extrusionPath[0]!;
  let prevProfile = sweepingProfile;
  const faceGenerator = quads ? quadConnectionFaces : triConnectionFaces;
  for (let i = 1; i < extrusionPath.length; i++) {
    targetPoint = extrusionPath[i]!;
    const factor = factors[i]!;
    const targetProfile = [...matrix(factor).transformVertices(sweepingProfile)];
    for (const face of faceGenerator(prevProfile, targetProfile)) {
      mesh.addFace(face);
    }
    prevProfile = targetProfile;
  }
  if (caps) {
    mesh.addFace(prevProfile.slice(0, -1));
  }
  return MeshTransformer.fromBuilder(mesh);
}

/** Create a cylinder as {@link MeshTransformer} object. */
export function cylinder(
  count = 16,
  radius = 1.0,
  topRadius?: number,
  topCenter: UVec = [0, 0, 1],
  { caps = true }: { caps?: boolean } = {},
): MeshTransformer {
  if (topRadius === undefined) {
    topRadius = radius;
  }

  if (isClose(topRadius, 0.0)) {
    // pyramid/cone
    return cone(count, radius, topCenter);
  }

  const baseProfile = [...circle(count, radius, 0, true)];
  const topProfile = [...translate(circle(count, topRadius, 0, true), topCenter)];
  return fromProfilesLinear([baseProfile, topProfile], {
    close: false,
    quads: true,
    caps,
  });
}

/** Creates a cylinder from two points. */
export function cylinder2p(
  count = 16,
  radius = 1,
  baseCenter: UVec = [0, 0, 0],
  topCenter: UVec = [0, 0, 1],
  { caps = true }: { caps?: boolean } = {},
): MeshTransformer {
  const origin = new Vec3(baseCenter);
  const heading = new Vec3(topCenter).sub(origin);
  if (heading.isNull) {
    throw new Error(
      "cylinder orientation cannot be detected (base center == top center)",
    );
  }
  const mesh = cylinder(count, radius, undefined, [0, 0, heading.magnitude], {
    caps,
  });
  let ucs: UCS;
  try {
    ucs = new UCS(origin, null, Z_AXIS.cross(heading), heading);
  } catch (e) {
    if (e instanceof ZeroDivisionError) {
      // heading vector is parallel to the z-axis
      ucs = new UCS(origin, X_AXIS, null, heading);
    } else {
      throw e;
    }
  }
  mesh.transform(ucs.matrix);
  return mesh;
}

/** Returns a {@link MeshTransformer} from linear connected `profiles`. */
export function fromProfilesLinear(
  profiles: readonly (readonly Vec3[])[],
  {
    close = true,
    quads = true,
    caps = false,
  }: { close?: boolean; quads?: boolean; caps?: boolean } = {},
): MeshTransformer {
  const mesh = new MeshVertexMerger();
  let profs: (readonly Vec3[])[] = [...profiles];
  if (close) {
    profs = profs.map((p) => closePolygon(p));
  }
  if (caps) {
    mesh.addFace([...profs[0]!].reverse()); // for correct outside pointing normals
  }
  const faceGenerator = quads ? quadConnectionFaces : triConnectionFaces;
  for (let i = 0; i < profs.length - 1; i++) {
    for (const face of faceGenerator(profs[i]!, profs[i + 1]!)) {
      mesh.addFace(face);
    }
  }
  if (caps) {
    mesh.addFace(profs[profs.length - 1]!);
  }
  return MeshTransformer.fromBuilder(mesh);
}

/** B-spline interpolation, vertices are fit points for the spline definition. */
export function splineInterpolation(
  vertices: Iterable<UVec>,
  degree = 3,
  method = "chord",
  subdivide = 4,
): Vec3[] {
  const verts = [...vertices];
  const spline = globalBsplineInterpolation(verts, degree, undefined, method);
  return [...spline.approximate((verts.length - 1) * subdivide)];
}

/** Profile interpolation by cubic B-spline interpolation. */
export function* splineInterpolatedProfiles(
  profiles: readonly (readonly Vec3[])[],
  subdivide = 4,
): IterableIterator<Vec3[]> {
  const distinctCounts = new Set(profiles.map((p) => p.length));
  if (distinctCounts.size !== 1) {
    throw new Error("All profiles have to have the same vertex count");
  }

  const vertexCount = profiles[0]!.length;
  // interpolated spline vertices, where profile vertices are fit points
  const edges: Vec3[][] = [];
  for (let index = 0; index < vertexCount; index++) {
    const edgeVertices = profiles.map((p) => p[index]!);
    edges.push(splineInterpolation(edgeVertices, 3, "chord", subdivide));
  }

  const profileCount = edges[0]!.length;
  for (let profileIndex = 0; profileIndex < profileCount; profileIndex++) {
    yield edges.map((edge) => edge[profileIndex]!);
  }
}

/** Returns a {@link MeshTransformer} by spline interpolation between profiles. */
export function fromProfilesSpline(
  profiles: readonly (readonly Vec3[])[],
  subdivide = 4,
  {
    close = true,
    quads = true,
    caps = false,
  }: { close?: boolean; quads?: boolean; caps?: boolean } = {},
): MeshTransformer {
  let profs: (readonly Vec3[])[];
  if (profiles.length > 3) {
    profs = [...splineInterpolatedProfiles(profiles, subdivide)];
  } else {
    throw new Error("Spline interpolation requires at least 4 profiles");
  }
  return fromProfilesLinear(profs, { close, quads, caps });
}

/** Create a cone as {@link MeshTransformer} object. */
export function cone(
  count = 16,
  radius = 1.0,
  apex: UVec = [0, 0, 1],
  { caps = true }: { caps?: boolean } = {},
): MeshTransformer {
  const mesh = new MeshVertexMerger();
  const baseCircle = [...circle(count, radius, 0, true)];
  for (let i = 0; i < baseCircle.length - 1; i++) {
    mesh.addFace([baseCircle[i]!, baseCircle[i + 1]!, new Vec3(apex)]);
  }
  if (caps) {
    // reversed for correct outside pointing normals
    mesh.addFace([...baseCircle].reverse());
  }
  return MeshTransformer.fromBuilder(mesh);
}

/** Create a cone from two points. */
export function cone2p(
  count = 16,
  radius = 1.0,
  baseCenter: UVec = [0, 0, 0],
  apex: UVec = [0, 0, 1],
  { caps = true }: { caps?: boolean } = {},
): MeshTransformer {
  const origin = new Vec3(baseCenter);
  const heading = new Vec3(apex).sub(origin);
  if (heading.isNull) {
    throw new Error("the cone orientation cannot be detected (base center == apex)");
  }

  const mesh = cone(count, radius, [0, 0, heading.magnitude], { caps });
  let ucs: UCS;
  try {
    ucs = new UCS(origin, null, Z_AXIS.cross(heading), heading);
  } catch (e) {
    if (e instanceof ZeroDivisionError) {
      // heading vector is parallel to the z-axis
      ucs = new UCS(origin, X_AXIS, null, heading);
    } else {
      throw e;
    }
  }
  mesh.transform(ucs.matrix);
  return mesh;
}

/** Returns a {@link MeshTransformer} created by rotating a `profile`. */
export function rotationForm(
  count: number,
  profile: Iterable<UVec>,
  angle: number = TAU,
  axis: UVec = [1, 0, 0],
  { caps = false }: { caps?: boolean } = {},
): MeshTransformer {
  if (count < 3) {
    throw new Error("count >= 2");
  }
  const delta = Number(angle) / count;
  const m = Matrix44.axisRotate(new Vec3(axis), delta);
  let profileVecs = [...profile].map((p) => new Vec3(p));
  const profiles: Vec3[][] = [profileVecs];
  for (let i = 0; i < Math.trunc(count); i++) {
    profileVecs = [...m.transformVertices(profileVecs)];
    profiles.push(profileVecs);
  }
  const mesh = fromProfilesLinear(profiles, {
    close: false,
    quads: true,
    caps,
  });
  return mesh;
}

/** Create a sphere as {@link MeshTransformer} object. */
export function sphere(
  count = 16,
  stacks = 8,
  radius = 1,
  { quads = true }: { quads?: boolean } = {},
): MeshTransformer {
  radius = Number(radius);
  const slices = Math.trunc(count);
  const stacks2 = Math.trunc(stacks / 2); // stacks from -stack/2 to +stack/2
  const deltaTheta = TAU / slices;
  const deltaPhi = Math.PI / stacks;
  const mesh = new MeshVertexMerger();

  const radiusOfStack = (stack: number): number =>
    radius * Math.cos(deltaPhi * stack);

  const vertex = (slice: number, r: number, z: number): Vec3 => {
    const actualTheta = deltaTheta * slice;
    return new Vec3(Math.cos(actualTheta) * r, Math.sin(actualTheta) * r, z);
  };

  const capTriangles = (stack: number, top = false): void => {
    const z = Math.sin(stack * deltaPhi) * radius;
    const capVertex = top ? new Vec3(0, 0, radius) : new Vec3(0, 0, -radius);
    const r1 = radiusOfStack(stack);
    for (let slice = 0; slice < slices; slice++) {
      const v1 = vertex(slice, r1, z);
      const v2 = vertex(slice + 1, r1, z);
      if (top) {
        mesh.addFace([v1, v2, capVertex]);
      } else {
        mesh.addFace([capVertex, v2, v1]);
      }
    }
  };

  // bottom triangle faces
  capTriangles(-stacks2 + 1, false);

  // add body faces
  for (let actualStack = -stacks2 + 1; actualStack < stacks2 - 1; actualStack++) {
    const nextStack = actualStack + 1;
    const r1 = radiusOfStack(actualStack);
    const r2 = radiusOfStack(nextStack);
    const z1 = Math.sin(deltaPhi * actualStack) * radius;
    const z2 = Math.sin(deltaPhi * nextStack) * radius;
    for (let i = 0; i < slices; i++) {
      const v1 = vertex(i, r1, z1);
      const v2 = vertex(i + 1, r1, z1);
      const v3 = vertex(i + 1, r2, z2);
      const v4 = vertex(i, r2, z2);
      if (quads) {
        mesh.addFace([v1, v2, v3, v4]);
      } else {
        const center = vertex(
          i + 0.5,
          radiusOfStack(actualStack + 0.5),
          Math.sin(deltaPhi * (actualStack + 0.5)) * radius,
        );
        mesh.addFace([v1, v2, center]);
        mesh.addFace([v2, v3, center]);
        mesh.addFace([v3, v4, center]);
        mesh.addFace([v4, v1, center]);
      }
    }
  }

  // top triangle faces
  capTriangles(stacks2 - 1, true);

  return MeshTransformer.fromBuilder(mesh);
}

/** Create a torus as {@link MeshTransformer} object. */
export function torus(
  majorCount = 16,
  minorCount = 8,
  majorRadius = 1.0,
  minorRadius = 0.1,
  startAngle = 0.0,
  endAngle = TAU,
  { caps = true }: { caps?: boolean } = {},
): MeshTransformer {
  if (majorCount < 1) {
    throw new Error("major_count < 1");
  }
  if (minorCount < 3) {
    throw new Error("minor_count < 3");
  }
  majorRadius = Math.abs(Number(majorRadius));
  minorRadius = Math.abs(Number(minorRadius));
  if (majorRadius < 1e-9) {
    throw new Error("major_radius is 0");
  }
  if (minorRadius < 1e-9) {
    throw new Error("minor_radius is 0");
  }
  if (minorRadius >= majorRadius) {
    throw new Error("minor_radius >= major_radius");
  }
  startAngle = pyMod(Number(startAngle), TAU);
  if (endAngle !== TAU) {
    endAngle = pyMod(Number(endAngle), TAU);
  }
  const angleSpan = arcAngleSpanRad(startAngle, endAngle);
  const closedTorus = isClose(angleSpan, TAU);
  const stepAngle = angleSpan / majorCount;
  let circleProfile: Vec3[] = [
    ...translate(circle(minorCount, minorRadius, 0, true), new Vec3(majorRadius, 0, 0)),
  ].map((v) => new Vec3(v.x, 0, v.y));
  // required for outwards pointing normals:
  circleProfile.reverse();
  if (startAngle > 1e-9) {
    circleProfile = circleProfile.map((v) => v.rotate(startAngle));
  }
  const mesh = new MeshVertexMerger();
  let startProfile = circleProfile;
  let endProfile = circleProfile.map((v) => v.rotate(stepAngle));

  if (!closedTorus && caps) {
    // add start cap
    mesh.addFace([...startProfile].reverse());
  }

  for (let i = 0; i < majorCount; i++) {
    for (const face of quadConnectionFaces(startProfile, endProfile)) {
      mesh.addFace(face);
    }
    startProfile = endProfile;
    endProfile = endProfile.map((v) => v.rotate(stepAngle));
  }

  if (!closedTorus && caps) {
    // add end cap; end_profile is rotated to the next profile!
    mesh.addFace(startProfile);
  }

  return MeshTransformer.fromBuilder(mesh);
}

export function* connectionFaces(
  startProfile: readonly Vec3[],
  endProfile: readonly Vec3[],
  quad: boolean,
): IterableIterator<readonly Vec3[]> {
  if (startProfile.length !== endProfile.length) {
    throw new Error("profiles differ in vertex count");
  }
  if (quad) {
    yield* quadConnectionFaces(startProfile, endProfile);
  } else {
    yield* triConnectionFaces(startProfile, endProfile);
  }
}

function* quadConnectionFaces(
  startProfile: readonly Vec3[],
  endProfile: readonly Vec3[],
): IterableIterator<readonly Vec3[]> {
  let v0Prev = startProfile[0]!;
  let v1Prev = endProfile[0]!;
  const n = Math.min(startProfile.length, endProfile.length);
  for (let i = 1; i < n; i++) {
    const v0 = startProfile[i]!;
    const v1 = endProfile[i]!;
    yield [v0Prev, v0, v1, v1Prev];
    v0Prev = v0;
    v1Prev = v1;
  }
}

function* triConnectionFaces(
  startProfile: readonly Vec3[],
  endProfile: readonly Vec3[],
): IterableIterator<readonly Vec3[]> {
  let v0Prev = startProfile[0]!;
  let v1Prev = endProfile[0]!;
  const n = Math.min(startProfile.length, endProfile.length);
  for (let i = 1; i < n; i++) {
    const v0 = startProfile[i]!;
    const v1 = endProfile[i]!;
    yield [v1, v1Prev, v0Prev];
    yield [v0Prev, v0, v1];
    v0Prev = v0;
    v1Prev = v1;
  }
}

/**
 * Returns a reference frame as UCS from the given heading and the WCS z-axis as
 * reference "up" direction.
 */
export function referenceFrameZ(heading: Vec3, origin: Vec3 = NULLVEC): UCS {
  return new UCS(origin, null, Z_AXIS.cross(heading), heading);
}

/** Reference frame calculation if heading vector is parallel to the WCS Z_AXIS. */
export function referenceFrameExt(frame: UCS, origin: Vec3 = NULLVEC): UCS {
  try {
    // preserve x-axis
    return new UCS(origin, null, Z_AXIS.cross(frame.ux), Z_AXIS);
  } catch (e) {
    if (e instanceof ZeroDivisionError) {
      // preserve y-axis
      return new UCS(origin, frame.uy.cross(Z_AXIS), null, Z_AXIS);
    }
    throw e;
  }
}

function* intersectRays(
  prevRays: readonly (readonly Vec3[])[],
  nextRays: readonly (readonly Vec3[])[],
): IterableIterator<Vec3> {
  const n = Math.min(prevRays.length, nextRays.length);
  for (let i = 0; i < n; i++) {
    const ray1 = prevRays[i]!;
    const ray2 = nextRays[i]!;
    const ip = intersectionRayRay3d(ray1, ray2);
    const count = ip.length;
    if (count === 1) {
      // exact intersection
      yield ip[0]!;
    } else if (count === 2) {
      // imprecise intersection
      yield ip[0]!.lerp(ip[1]!);
    } else {
      // parallel rays
      yield ray1[ray1.length - 1]!.lerp(ray2[0]!);
    }
  }
}

function intersectionProfiles(
  startProfiles: readonly (readonly Vec3[])[],
  endProfiles: readonly (readonly Vec3[])[],
): (readonly Vec3[])[] {
  const profiles: (readonly Vec3[])[] = [startProfiles[0]!];
  const rays: (readonly Vec3[])[][] = [];
  const n = Math.min(startProfiles.length, endProfiles.length);
  for (let i = 0; i < n; i++) {
    const p0 = startProfiles[i]!;
    const p1 = endProfiles[i]!;
    const rayList: (readonly Vec3[])[] = [];
    const m = Math.min(p0.length, p1.length);
    for (let j = 0; j < m; j++) {
      rayList.push([p0[j]!, p1[j]!]);
    }
    rays.push(rayList);
  }
  for (let i = 0; i < rays.length - 1; i++) {
    profiles.push([...intersectRays(rays[i]!, rays[i + 1]!)]);
  }
  profiles.push(endProfiles[endProfiles.length - 1]!);
  return profiles;
}

// PORT: exported under the upstream private name for the ported test
// `forms._intersection_profiles`.
export { intersectionProfiles as _intersection_profiles };

/** Returns the following reference frame next to the current reference `frame`. */
export function makeNextReferenceFrame(
  frame: UCS,
  heading: Vec3,
  origin: Vec3,
): UCS {
  try {
    let nextFrame = referenceFrameZ(heading, origin);
    // reverse y-axis if the next frame y-axis has opposite orientation to the
    // previous frame y-axis:
    if (nextFrame.uy.dot(frame.uy) < 0) {
      nextFrame = new UCS(origin, null, nextFrame.uy.negate(), nextFrame.uz);
    }
    return nextFrame;
  } catch (e) {
    if (e instanceof ZeroDivisionError) {
      // heading vector is parallel to the Z_AXIS
      return referenceFrameExt(frame, origin);
    }
    throw e;
  }
}

function makeSweepStartAndEndProfiles(
  profile: Iterable<UVec>,
  sweepingPath: Iterable<UVec>,
  nextRefFrame: (frame: UCS, heading: Vec3, origin: Vec3) => UCS,
): [Vec3[][], Vec3[][]] {
  const spath = Vec3.list(sweepingPath);
  const referenceProfile = Vec3.list(profile);
  const startProfiles: Vec3[][] = [];
  const endProfiles: Vec3[][] = [];
  let refFrame = new UCS();
  for (let i = 0; i < spath.length - 1; i++) {
    const origin = spath[i]!;
    const target = spath[i + 1]!;
    const heading = target.sub(origin);
    refFrame = nextRefFrame(refFrame, heading, origin);
    const startProfile = [...refFrame.pointsToWcs(referenceProfile)];
    startProfiles.push(startProfile);
    endProfiles.push(startProfile.map((v) => v.add(heading)));
  }
  return [startProfiles, endProfiles];
}

/** Returns the intermediate profiles of sweeping a profile along a 3D path. */
export function sweepProfile(
  profile: Iterable<UVec>,
  sweepingPath: Iterable<UVec>,
): (readonly Vec3[])[] {
  const [start, end] = makeSweepStartAndEndProfiles(
    profile,
    sweepingPath,
    makeNextReferenceFrame,
  );
  return intersectionProfiles(start, end);
}

export function debugSweepProfiles(
  profile: Iterable<UVec>,
  sweepingPath: Iterable<UVec>,
  close = true,
): (readonly Vec3[])[] {
  let prof: Iterable<UVec> = profile;
  if (close) {
    prof = closePolygon(Vec3.list(profile));
  }
  const profiles: (readonly Vec3[])[] = [];
  const [starts, ends] = makeSweepStartAndEndProfiles(
    prof,
    sweepingPath,
    makeNextReferenceFrame,
  );
  const n = Math.min(starts.length, ends.length);
  for (let i = 0; i < n; i++) {
    profiles.push(starts[i]!);
    profiles.push(ends[i]!);
  }
  return profiles;
}

/** Returns the mesh from sweeping a profile along a 3D path. */
export function sweep(
  profile: Iterable<UVec>,
  sweepingPath: Iterable<UVec>,
  {
    close = true,
    quads = true,
    caps = true,
  }: { close?: boolean; quads?: boolean; caps?: boolean } = {},
): MeshTransformer {
  const profiles = sweepProfile(profile, sweepingPath);
  return fromProfilesLinear(profiles, { close, quads, caps });
}
