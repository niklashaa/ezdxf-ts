import { Vec2, Vec3, UCS } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { MeshTransformer } from "./mesh.js";
/**
 * Create polygon vertices for a circle with the given `radius` and approximated
 * by `count` vertices, `elevation` is the z-axis for all vertices.
 */
export declare function circle(count: number, radius?: number, elevation?: number, close?: boolean): IterableIterator<Vec3>;
/**
 * Create polygon vertices for an ellipse with given `rx`/`ry` radii approximated
 * by `count` vertices in counter clockwise orientation.
 */
export declare function ellipse(count: number, rx?: number, ry?: number, startParam?: number, endParam?: number, elevation?: number): IterableIterator<Vec3>;
/**
 * Create polygon vertices for an euler spiral of a given `length` and radius of
 * curvature, always starting at the origin (0, 0).
 */
export declare function eulerSpiral(count: number, length?: number, curvature?: number, elevation?: number): IterableIterator<Vec3>;
/** Returns 4 vertices for a square with a side length of the given `size`. */
export declare function square(size?: number, center?: boolean): [Vec3, Vec3, Vec3, Vec3];
/** Returns 4 vertices for a box with a width of `sx` and a height of `sy`. */
export declare function box(sx?: number, sy?: number, center?: boolean): [Vec3, Vec3, Vec3, Vec3];
/**
 * Returns 3 vertices for an open arrow `<` with a length of the given `size`,
 * `angle` defines the enclosing angle in degrees.
 */
export declare function openArrow(size?: number, angle?: number): [Vec3, Vec3, Vec3];
/**
 * Returns 4 vertices for an arrow with a length of the given `size`, an
 * enclosing `angle` in degrees and a slanted back side defined by angle `beta`.
 */
export declare function arrow2(size?: number, angle?: number, beta?: number): [Vec3, Vec3, Vec3, Vec3];
/** Returns the corner vertices of a regular polygon. */
export declare function ngon(count: number, { length, radius, rotation, elevation, close, }?: {
    length?: number;
    radius?: number;
    rotation?: number;
    elevation?: number;
    close?: boolean;
}): IterableIterator<Vec3>;
/** Returns the corner vertices for a star shape with `count` spikes. */
export declare function star(count: number, r1: number, r2: number, rotation?: number, elevation?: number, close?: boolean): IterableIterator<Vec3>;
/** Returns the corner vertices of a gear shape (cogwheel). */
export declare function gear(count: number, topWidth: number, bottomWidth: number, height: number, outsideRadius: number, elevation?: number, close?: boolean): IterableIterator<Vec3>;
/**
 * Returns the 2D vertices of a polyline created by turtle-graphic like commands.
 */
export declare function turtle(commands: string, start?: Vec2, angle?: number): IterableIterator<Vec2>;
/** Translate `vertices` along `vec`. */
export declare function translate(vertices: Iterable<UVec>, vec?: UVec): IterableIterator<Vec3>;
/** Rotate `vertices` about the z-axis at the origin (0, 0). */
export declare function rotate(vertices: Iterable<UVec>, angle?: number, deg?: boolean): IterableIterator<Vec3>;
/** Scale `vertices` around the origin (0, 0). */
export declare function scale(vertices: Iterable<UVec>, scaling?: readonly [number, number, number]): IterableIterator<Vec3>;
/**
 * Returns list of `Vec3`, where the first vertex is equal to the last vertex.
 */
export declare function closePolygon(vertices: Iterable<Vec3>, relTol?: number, absTol?: number): Vec3[];
/** Yields the vertices of a helix. */
export declare function helix(radius: number, pitch: number, turns: number, resolution?: number, ccw?: boolean): IterableIterator<Vec3>;
export declare const cubeFaces: number[][];
/** Create a cube as {@link MeshTransformer} object. */
export declare function cube(center?: boolean): MeshTransformer;
/** Extrude a `profile` polygon along a `path` polyline. */
export declare function extrude(profile: Iterable<UVec>, path: Iterable<UVec>, close?: boolean, caps?: boolean): MeshTransformer;
declare function partialPathFactors(path: readonly Vec3[]): number[];
declare function divridePathIntoSteps(path: readonly Vec3[], maxStepSize: number): Vec3[];
export { divridePathIntoSteps as _divide_path_into_steps };
export { partialPathFactors as _partial_path_factors };
/** Extrude a `profile` along a `path`, with optional scale and twist. */
export declare function extrudeTwistScale(profile: Iterable<UVec>, path: Iterable<UVec>, { twist, scale, stepSize, close, caps, quads, }?: {
    twist?: number;
    scale?: number;
    stepSize?: number;
    close?: boolean;
    caps?: boolean;
    quads?: boolean;
}): MeshTransformer;
/** Create a cylinder as {@link MeshTransformer} object. */
export declare function cylinder(count?: number, radius?: number, topRadius?: number, topCenter?: UVec, { caps }?: {
    caps?: boolean;
}): MeshTransformer;
/** Creates a cylinder from two points. */
export declare function cylinder2p(count?: number, radius?: number, baseCenter?: UVec, topCenter?: UVec, { caps }?: {
    caps?: boolean;
}): MeshTransformer;
/** Returns a {@link MeshTransformer} from linear connected `profiles`. */
export declare function fromProfilesLinear(profiles: readonly (readonly Vec3[])[], { close, quads, caps, }?: {
    close?: boolean;
    quads?: boolean;
    caps?: boolean;
}): MeshTransformer;
/** B-spline interpolation, vertices are fit points for the spline definition. */
export declare function splineInterpolation(vertices: Iterable<UVec>, degree?: number, method?: string, subdivide?: number): Vec3[];
/** Profile interpolation by cubic B-spline interpolation. */
export declare function splineInterpolatedProfiles(profiles: readonly (readonly Vec3[])[], subdivide?: number): IterableIterator<Vec3[]>;
/** Returns a {@link MeshTransformer} by spline interpolation between profiles. */
export declare function fromProfilesSpline(profiles: readonly (readonly Vec3[])[], subdivide?: number, { close, quads, caps, }?: {
    close?: boolean;
    quads?: boolean;
    caps?: boolean;
}): MeshTransformer;
/** Create a cone as {@link MeshTransformer} object. */
export declare function cone(count?: number, radius?: number, apex?: UVec, { caps }?: {
    caps?: boolean;
}): MeshTransformer;
/** Create a cone from two points. */
export declare function cone2p(count?: number, radius?: number, baseCenter?: UVec, apex?: UVec, { caps }?: {
    caps?: boolean;
}): MeshTransformer;
/** Returns a {@link MeshTransformer} created by rotating a `profile`. */
export declare function rotationForm(count: number, profile: Iterable<UVec>, angle?: number, axis?: UVec, { caps }?: {
    caps?: boolean;
}): MeshTransformer;
/** Create a sphere as {@link MeshTransformer} object. */
export declare function sphere(count?: number, stacks?: number, radius?: number, { quads }?: {
    quads?: boolean;
}): MeshTransformer;
/** Create a torus as {@link MeshTransformer} object. */
export declare function torus(majorCount?: number, minorCount?: number, majorRadius?: number, minorRadius?: number, startAngle?: number, endAngle?: number, { caps }?: {
    caps?: boolean;
}): MeshTransformer;
export declare function connectionFaces(startProfile: readonly Vec3[], endProfile: readonly Vec3[], quad: boolean): IterableIterator<readonly Vec3[]>;
/**
 * Returns a reference frame as UCS from the given heading and the WCS z-axis as
 * reference "up" direction.
 */
export declare function referenceFrameZ(heading: Vec3, origin?: Vec3): UCS;
/** Reference frame calculation if heading vector is parallel to the WCS Z_AXIS. */
export declare function referenceFrameExt(frame: UCS, origin?: Vec3): UCS;
declare function intersectionProfiles(startProfiles: readonly (readonly Vec3[])[], endProfiles: readonly (readonly Vec3[])[]): (readonly Vec3[])[];
export { intersectionProfiles as _intersection_profiles };
/** Returns the following reference frame next to the current reference `frame`. */
export declare function makeNextReferenceFrame(frame: UCS, heading: Vec3, origin: Vec3): UCS;
/** Returns the intermediate profiles of sweeping a profile along a 3D path. */
export declare function sweepProfile(profile: Iterable<UVec>, sweepingPath: Iterable<UVec>): (readonly Vec3[])[];
export declare function debugSweepProfiles(profile: Iterable<UVec>, sweepingPath: Iterable<UVec>, close?: boolean): (readonly Vec3[])[];
/** Returns the mesh from sweeping a profile along a 3D path. */
export declare function sweep(profile: Iterable<UVec>, sweepingPath: Iterable<UVec>, { close, quads, caps, }?: {
    close?: boolean;
    quads?: boolean;
    caps?: boolean;
}): MeshTransformer;
