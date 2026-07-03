// Purpose: menger sponge addon for ezdxf
// Copyright (c) 2016-2022 Manfred Moitzi
// License: MIT License
//
// Faithful TypeScript port of ezdxf/src/ezdxf/addons/menger_sponge.py.
import { Vec3, type UVec, type Matrix44, type UCS } from "../math/index.js";
import {
  MeshVertexMerger,
  MeshTransformer,
  MeshBuilder,
  type Face,
  type GenericLayoutType,
} from "../render/mesh.js";

// A cube definition is a (location, length) tuple.
type CubeDefinition = [Vec3, number];

// prettier-ignore
export const allCubesSize3Template: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [1, 1, 0], [2, 1, 0], [0, 2, 0], [1, 2, 0], [2, 2, 0],
  [0, 0, 1], [1, 0, 1], [2, 0, 1], [0, 1, 1], [1, 1, 1], [2, 1, 1], [0, 2, 1], [1, 2, 1], [2, 2, 1],
  [0, 0, 2], [1, 0, 2], [2, 0, 2], [0, 1, 2], [1, 1, 2], [2, 1, 2], [0, 2, 2], [1, 2, 2], [2, 2, 2],
];

// prettier-ignore
export const originalMengerCubes: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [1, 0, 0], [2, 0, 0], [0, 1, 0], [2, 1, 0], [0, 2, 0], [1, 2, 0], [2, 2, 0],
  [0, 0, 1], [2, 0, 1], [0, 2, 1], [2, 2, 1],
  [0, 0, 2], [1, 0, 2], [2, 0, 2], [0, 1, 2], [2, 1, 2], [0, 2, 2], [1, 2, 2], [2, 2, 2],
];

// prettier-ignore
export const mengerV1: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [2, 0, 0], [1, 1, 0], [0, 2, 0], [2, 2, 0],
  [1, 0, 1], [0, 1, 1], [2, 1, 1], [1, 2, 1],
  [0, 0, 2], [2, 0, 2], [1, 1, 2], [0, 2, 2], [2, 2, 2],
];

// prettier-ignore
export const mengerV2: readonly (readonly [number, number, number])[] = [
  [1, 0, 0], [0, 1, 0], [2, 1, 0], [1, 2, 0],
  [0, 0, 1], [2, 0, 1], [1, 1, 1], [0, 2, 1], [2, 2, 1],
  [1, 0, 2], [0, 1, 2], [2, 1, 2], [1, 2, 2],
];

// prettier-ignore
export const jerusalemCube: readonly (readonly [number, number, number])[] = [
  [0, 0, 0], [1, 0, 0], [2, 0, 0], [3, 0, 0], [4, 0, 0], [0, 1, 0], [1, 1, 0], [3, 1, 0], [4, 1, 0], [0, 2, 0],
  [4, 2, 0], [0, 3, 0], [1, 3, 0], [3, 3, 0], [4, 3, 0], [0, 4, 0], [1, 4, 0], [2, 4, 0], [3, 4, 0], [4, 4, 0],
  [0, 0, 1], [1, 0, 1], [3, 0, 1], [4, 0, 1], [0, 1, 1], [1, 1, 1], [3, 1, 1], [4, 1, 1], [0, 3, 1], [1, 3, 1],
  [3, 3, 1], [4, 3, 1], [0, 4, 1], [1, 4, 1], [3, 4, 1], [4, 4, 1], [0, 0, 2], [4, 0, 2], [0, 4, 2], [4, 4, 2],
  [0, 0, 3], [1, 0, 3], [3, 0, 3], [4, 0, 3], [0, 1, 3], [1, 1, 3], [3, 1, 3], [4, 1, 3], [0, 3, 3], [1, 3, 3],
  [3, 3, 3], [4, 3, 3], [0, 4, 3], [1, 4, 3], [3, 4, 3], [4, 4, 3], [0, 0, 4], [1, 0, 4], [2, 0, 4], [3, 0, 4],
  [4, 0, 4], [0, 1, 4], [1, 1, 4], [3, 1, 4], [4, 1, 4], [0, 2, 4], [4, 2, 4], [0, 3, 4], [1, 3, 4], [3, 3, 4],
  [4, 3, 4], [0, 4, 4], [1, 4, 4], [2, 4, 4], [3, 4, 4], [4, 4, 4],
];

export const buildingSchemas: readonly (readonly (readonly [number, number, number])[])[] = [
  originalMengerCubes,
  mengerV1,
  mengerV2,
  jerusalemCube,
];

// subdivide level in order of buildingSchemas
export const cubeSizes: readonly number[] = [3.0, 3.0, 3.0, 5.0];

// 8 corner vertices
// prettier-ignore
const _cubeVertices: readonly (readonly [number, number, number])[] = [
  [0, 0, 0],
  [1, 0, 0],
  [1, 1, 0],
  [0, 1, 0],
  [0, 0, 1],
  [1, 0, 1],
  [1, 1, 1],
  [0, 1, 1],
];

// 6 cube faces
export const cubeFaces: number[][] = [
  [0, 3, 2, 1],
  [4, 5, 6, 7],
  [0, 1, 5, 4],
  [1, 2, 6, 5],
  [3, 7, 6, 2],
  [0, 4, 7, 3],
];

export class MengerSponge {
  /**
   * Args:
   *   location: location of lower left corner as (x, y, z) tuple
   *   length: side length
   *   level: subdivide level
   *   kind: type of menger sponge
   *
   * === ===========================
   * 0   Original Menger Sponge
   * 1   Variant XOX
   * 2   Variant OXO
   * 3   Jerusalem Cube
   * === ===========================
   */
  cubeDefinitions: CubeDefinition[];

  constructor(
    location: UVec = [0.0, 0.0, 0.0],
    length = 1.0,
    level = 1,
    kind = 0,
  ) {
    this.cubeDefinitions = _mengerSponge({ location, length, level, kind });
  }

  /** Yields the cube vertices as list of (x, y, z) tuples. */
  *vertices(): IterableIterator<Vec3[]> {
    for (const [location, length] of this.cubeDefinitions) {
      const { x, y, z } = location;
      yield _cubeVertices.map(
        ([xf, yf, zf]) =>
          new Vec3(x + xf * length, y + yf * length, z + zf * length),
      );
    }
  }

  [Symbol.iterator](): IterableIterator<Vec3[]> {
    return this.vertices();
  }

  /**
   * Returns list of cube faces. All cube vertices have the same order, so
   * one faces list fits them all.
   */
  static faces(): number[][] {
    return cubeFaces;
  }

  /**
   * Renders the menger sponge into layout, set `merge` to ``true`` for
   * rendering the whole menger sponge into one MESH entity, set `merge` to
   * ``false`` for rendering the individual cubes of the menger sponge as
   * MESH entities.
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
      for (const cube of this.cubes()) {
        cube.renderMesh(layout, dxfattribs, matrix, ucs);
      }
    }
  }

  /**
   * Yields all cubes of the menger sponge as individual
   * {@link MeshTransformer} objects.
   */
  *cubes(): IterableIterator<MeshTransformer> {
    const faces = MengerSponge.faces();
    for (const vertices of this) {
      const mesh = new MeshVertexMerger();
      mesh.addMesh(vertices, faces);
      yield MeshTransformer.fromBuilder(mesh);
    }
  }

  /** Returns geometry as one {@link MeshTransformer} object. */
  mesh(): MeshTransformer {
    const faces = MengerSponge.faces();
    const mesh = new MeshVertexMerger();
    for (const vertices of this) {
      mesh.addMesh(vertices, faces);
    }
    return removeDuplicateInnerFaces(mesh);
  }
}

export function removeDuplicateInnerFaces(mesh: MeshBuilder): MeshTransformer {
  const newMesh = new MeshTransformer();
  newMesh.vertices = mesh.vertices;
  newMesh.faces = [...manifoldFaces(mesh.faces)];
  return newMesh;
}

export function* manifoldFaces(faces: Face[]): IterableIterator<Face> {
  const ledger = new Map<string, Face[]>();
  for (const face of faces) {
    const key = JSON.stringify([...face].sort((a, b) => a - b));
    const existing = ledger.get(key);
    if (existing !== undefined) {
      existing.push(face);
    } else {
      ledger.set(key, [face]);
    }
  }
  for (const group of ledger.values()) {
    if (group.length === 1) {
      yield group[0]!;
    }
  }
}

/**
 * Divides a cube in sub-cubes and keeps only cubes determined by the
 * building schema.
 *
 * All sides are parallel to x-, y- and z-axis, location is a (x, y, z) tuple
 * and represents the coordinates of the lower left corner (nearest to the axis
 * origin) of the cube, length is the side-length of the cube.
 */
function _subdivide(
  location: UVec = [0.0, 0.0, 0.0],
  length = 1.0,
  kind = 0,
): CubeDefinition[] {
  const { x: initX, y: initY, z: initZ } = new Vec3(location);
  const stepSize = length / cubeSizes[kind]!;
  const remainingCubes = buildingSchemas[kind]!;

  const subLocation = (indices: readonly [number, number, number]): Vec3 => {
    const [x, y, z] = indices;
    return new Vec3(
      initX + x * stepSize,
      initY + y * stepSize,
      initZ + z * stepSize,
    );
  };

  return remainingCubes.map(
    (indices): CubeDefinition => [subLocation(indices), stepSize],
  );
}

/**
 * Builds a menger sponge for given level.
 */
export function _mengerSponge({
  location = [0.0, 0.0, 0.0],
  length = 1.0,
  level = 1,
  kind = 0,
}: {
  location?: UVec;
  length?: number;
  level?: number;
  kind?: number;
} = {}): CubeDefinition[] {
  kind = Math.trunc(kind);
  if (![0, 1, 2, 3].includes(kind)) {
    throw new Error("kind has to be 0, 1, 2 or 3.");
  }
  level = Math.trunc(level);
  if (level < 1) {
    throw new Error("level has to be 1 or bigger.");
  }
  let cubes = _subdivide(location, length, kind);
  for (let i = 0; i < level - 1; i++) {
    const nextLevelCubes: CubeDefinition[] = [];
    for (const [loc, len] of cubes) {
      nextLevelCubes.push(..._subdivide(loc, len, kind));
    }
    cubes = nextLevelCubes;
  }
  return cubes;
}
