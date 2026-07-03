// Purpose: create sierpinski pyramid geometry
// Copyright (c) 2016-2022 Manfred Moitzi
// License: MIT License
//
// Faithful TypeScript port of ezdxf/src/ezdxf/addons/sierpinski_pyramid.py.
import { Vec3, type UVec, type Matrix44, type UCS } from "../math/index.js";
import {
  MeshVertexMerger,
  MeshTransformer,
  type Face,
  type GenericLayoutType,
} from "../render/mesh.js";

// A pyramid definition is a (location, length) tuple.
type PyramidDefinition = [Vec3, number];

export const HEIGHT4 = 1.0 / Math.sqrt(2.0); // pyramid4 height (* length)
export const HEIGHT3 = Math.sqrt(6.0) / 3.0; // pyramid3 height (* length)

export const DY1_FACTOR = Math.tan(Math.PI / 6.0) / 2.0; // inner circle radius
export const DY2_FACTOR = 0.5 / Math.cos(Math.PI / 6.0); // outer circle radius

// PORT: keep upstream's exact (misspelled) class name `SierpinskyPyramid`.
export class SierpinskyPyramid {
  /**
   * Args:
   *   location: location of base center as (x, y, z) tuple
   *   length: side length
   *   level: subdivide level
   *   sides: sides of base geometry
   */
  sides: number;
  pyramidDefinitions: PyramidDefinition[];

  constructor(
    location: UVec = [0.0, 0.0, 0.0],
    length = 1.0,
    level = 1,
    sides = 4,
  ) {
    this.sides = sides;
    this.pyramidDefinitions = sierpinskyPyramid({
      location,
      length,
      level,
      sides,
    });
  }

  /** Yields the pyramid vertices as list of {@link Vec3}. */
  *vertices(): IterableIterator<Vec3[]> {
    for (const [location, length] of this.pyramidDefinitions) {
      yield this._calcVertices(location, length);
    }
  }

  [Symbol.iterator](): IterableIterator<Vec3[]> {
    return this.vertices();
  }

  /**
   * Calculates the pyramid vertices.
   *
   * Args:
   *   location: location of the pyramid as center point of the base
   *   length: pyramid side length
   */
  _calcVertices(location: UVec, length: number): Vec3[] {
    const len2 = length / 2.0;
    const { x, y, z } = new Vec3(location);
    if (this.sides === 4) {
      return [
        new Vec3(x - len2, y - len2, z),
        new Vec3(x + len2, y - len2, z),
        new Vec3(x + len2, y + len2, z),
        new Vec3(x - len2, y + len2, z),
        new Vec3(x, y, z + length * HEIGHT4),
      ];
    } else if (this.sides === 3) {
      const dy1 = length * DY1_FACTOR;
      const dy2 = length * DY2_FACTOR;
      return [
        new Vec3(x - len2, y - dy1, z),
        new Vec3(x + len2, y - dy1, z),
        new Vec3(x, y + dy2, z),
        new Vec3(x, y, z + length * HEIGHT3),
      ];
    } else {
      throw new Error("sides has to be 3 or 4.");
    }
  }

  /**
   * Returns list of pyramid faces. All pyramid vertices have the same
   * order, so one faces list fits them all.
   */
  faces(): Face[] {
    if (this.sides === 4) {
      return [
        [3, 2, 1, 0],
        [0, 1, 4],
        [1, 2, 4],
        [2, 3, 4],
        [3, 0, 4],
      ];
    } else if (this.sides === 3) {
      return [
        [2, 1, 0],
        [0, 1, 3],
        [1, 2, 3],
        [2, 0, 3],
      ];
    } else {
      throw new Error("sides has to be 3 or 4.");
    }
  }

  /**
   * Renders the sierpinsky pyramid into layout, set `merge` to ``true``
   * for rendering the whole sierpinsky pyramid into one MESH entity, set
   * `merge` to ``false`` for individual pyramids as MESH entities.
   */
  render(
    layout: GenericLayoutType,
    merge = false,
    dxfattribs?: Record<string, unknown>,
    matrix?: Matrix44,
    ucs?: UCS,
  ): void {
    if (merge) {
      const mesh = this.mesh();
      mesh.renderMesh(layout, dxfattribs, matrix, ucs);
    } else {
      for (const pyramid of this.pyramids()) {
        pyramid.renderMesh(layout, dxfattribs, matrix, ucs);
      }
    }
  }

  /**
   * Yields all pyramids of the sierpinsky pyramid as individual
   * {@link MeshTransformer} objects.
   */
  *pyramids(): IterableIterator<MeshTransformer> {
    const faces = this.faces();
    for (const vertices of this) {
      const mesh = new MeshTransformer();
      mesh.addMesh(vertices, faces);
      yield mesh;
    }
  }

  /** Returns geometry as one {@link MeshTransformer} object. */
  mesh(): MeshTransformer {
    const faces = this.faces();
    const mesh = new MeshVertexMerger();
    for (const vertices of this) {
      mesh.addMesh(vertices, faces);
    }
    return MeshTransformer.fromBuilder(mesh);
  }
}

/**
 * Build a Sierpinski pyramid.
 *
 * Args:
 *   location: base center point of the pyramid
 *   length: base length of the pyramid
 *   level: recursive building levels, has to 1 or bigger
 *   sides: 3 or 4 sided pyramids supported
 */
export function sierpinskyPyramid({
  location = [0.0, 0.0, 0.0],
  length = 1.0,
  level = 1,
  sides = 4,
}: {
  location?: UVec;
  length?: number;
  level?: number;
  sides?: number;
} = {}): PyramidDefinition[] {
  const loc = new Vec3(location);
  level = Math.trunc(level);
  if (level < 1) {
    throw new Error("level has to be 1 or bigger.");
  }
  let pyramids = _sierpinskyPyramid(loc, length, sides);
  for (let i = 0; i < level - 1; i++) {
    const nextLevelPyramids: PyramidDefinition[] = [];
    for (const [l, len] of pyramids) {
      nextLevelPyramids.push(..._sierpinskyPyramid(l, len, sides));
    }
    pyramids = nextLevelPyramids;
  }
  return pyramids;
}

function _sierpinskyPyramid(
  location: Vec3,
  length = 1.0,
  sides = 4,
): PyramidDefinition[] {
  if (sides === 3) {
    return sierpinskyPyramid3(location, length);
  } else if (sides === 4) {
    return sierpinskyPyramid4(location, length);
  } else {
    throw new Error("sides has to be 3 or 4.");
  }
}

/**
 * Build a 4-sided Sierpinski pyramid. Pyramid height = length of the base
 * square!
 *
 * Args:
 *   location: base center point of the pyramid
 *   length: base length of the pyramid
 */
export function sierpinskyPyramid4(
  location: Vec3,
  length = 1.0,
): PyramidDefinition[] {
  const len2 = length / 2;
  const len4 = length / 4;
  const { x, y, z } = location;
  return [
    [new Vec3(x - len4, y - len4, z), len2],
    [new Vec3(x + len4, y - len4, z), len2],
    [new Vec3(x - len4, y + len4, z), len2],
    [new Vec3(x + len4, y + len4, z), len2],
    [new Vec3(x, y, z + len2 * HEIGHT4), len2],
  ];
}

/**
 * Build a 3-sided Sierpinski pyramid (tetraeder).
 *
 * Args:
 *   location: base center point of the pyramid
 *   length: base length of the pyramid
 */
export function sierpinskyPyramid3(
  location: Vec3,
  length = 1.0,
): PyramidDefinition[] {
  const dy1 = length * DY1_FACTOR * 0.5;
  const dy2 = length * DY2_FACTOR * 0.5;
  const len2 = length / 2;
  const len4 = length / 4;
  const { x, y, z } = location;
  return [
    [new Vec3(x - len4, y - dy1, z), len2],
    [new Vec3(x + len4, y - dy1, z), len2],
    [new Vec3(x, y + dy2, z), len2],
    [new Vec3(x, y, z + len2 * HEIGHT3), len2],
  ];
}
