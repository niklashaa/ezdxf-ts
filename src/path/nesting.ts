// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
// Port of ezdxf/path/nesting.py
//
// Provides "nested Polygon" detection for multiple paths using 2D bounding
// boxes as fast proxy objects. See the upstream module docstring for the
// terminology (exterior / hole / polygon).
import type { BoundingBox } from "../math/index.js";

// PORT: the upstream `SupportsBoundingBox` protocol becomes a structural
// interface. Anything with a `bbox()` method works (e.g. Path).
export interface SupportsBoundingBox {
  bbox(): BoundingBox;
}

// PORT: Python's recursive `Polygon` type alias (Tuple[T, Optional[List[Polygon]]])
// becomes a recursive array type. A nested structure element is either a leaf
// `T` or a nested list.
export type NestedPolygon<T> = T | NestedPolygon<T>[];

interface BoxStruct<T> {
  bbox: BoundingBox;
  path: T;
}

// PORT: a node of the (dynamic) recursive polygon structure is either a boxed
// leaf or a nested list of nodes.
type StructNode<T> = BoxStruct<T> | StructNode<T>[];

/**
 * Returns a recursive polygon structure from iterable `paths`, uses 2D bounding
 * boxes as fast detection objects.
 */
export function makePolygonStructure<T extends SupportsBoundingBox>(
  paths: Iterable<T>,
): NestedPolygon<T>[] {
  function area(item: BoxStruct<T>): number {
    const size = item.bbox.size;
    return size.x * size.y;
  }

  function separate(
    exterior: BoundingBox,
    candidates: BoxStruct<T>[],
  ): [BoxStruct<T>[], BoxStruct<T>[]] {
    const holes: BoxStruct<T>[] = [];
    const outside: BoxStruct<T>[] = [];
    for (const candidate of candidates) {
      // Fast inside check:
      if (exterior.inside(candidate.bbox.center)) {
        holes.push(candidate);
      } else {
        outside.push(candidate);
      }
    }
    return [holes, outside];
  }

  function polygonStructure(startOutside: BoxStruct<T>[]): StructNode<T>[] {
    const polygons: StructNode<T>[] = [];
    let outside = startOutside;
    while (outside.length) {
      const exterior = outside.pop()!; // path with the largest area
      // Get holes inside of exterior and returns the remaining paths outside:
      const [holeBoxes, remaining] = separate(exterior.bbox, outside);
      outside = remaining;
      let holes: StructNode<T>[] = holeBoxes;
      if (holeBoxes.length) {
        // build nested hole structure: the largest hole could contain the
        // smaller holes, and so on ...
        holes = polygonStructure(holeBoxes);
      }
      polygons.push([exterior, ...holes]);
    }
    return polygons;
  }

  function asNestedPaths(polygons: StructNode<T>[]): NestedPolygon<T>[] {
    return polygons.map((polygon) =>
      isBoxStruct<T>(polygon) ? polygon.path : asNestedPaths(polygon),
    );
  }

  const boxedPaths: BoxStruct<T>[] = [];
  for (const path of paths) {
    const bbox = path.bbox();
    if (bbox.hasData) {
      boxedPaths.push({ bbox, path });
    }
  }
  // PORT: Python's list.sort is stable ascending by area; JS sort is stable.
  boxedPaths.sort((a, b) => area(a) - area(b));
  return asNestedPaths(polygonStructure(boxedPaths));
}

function isBoxStruct<T>(value: unknown): value is BoxStruct<T> {
  return (
    typeof value === "object" &&
    value !== null &&
    "bbox" in value &&
    "path" in value
  );
}

/**
 * Flatten the nested polygon structure into two lists: the first contains the
 * paths which should be counter-clockwise oriented, the second the paths which
 * should be clockwise oriented. Paths are not converted to this orientation.
 */
export function windingDeconstruction<T>(
  polygons: NestedPolygon<T>[],
): [T[], T[]] {
  const cwPaths: T[] = [];
  const ccwPaths: T[] = [];

  function deconstruct(polygons_: NestedPolygon<T>[], level: number): void {
    for (const polygon of polygons_) {
      if (Array.isArray(polygon)) {
        deconstruct(polygon, level + 1);
      } else {
        // level 0 is the list of polygons
        // level 1 = ccw, 2 = cw, 3 = ccw, 4 = cw, ...
        (level % 2 ? ccwPaths : cwPaths).push(polygon);
      }
    }
  }

  deconstruct(polygons, 0);
  return [ccwPaths, cwPaths];
}

/** Yield a flat representation of the given nested polygons. */
export function* flattenPolygons<T>(
  polygons: NestedPolygon<T>[],
): IterableIterator<T> {
  for (const polygon of polygons) {
    if (Array.isArray(polygon)) {
      yield* flattenPolygons(polygon);
    } else {
      yield polygon;
    }
  }
}

/** Group separated paths and their inner holes as flat lists. */
export function groupPaths<T extends SupportsBoundingBox>(
  paths: Iterable<T>,
): T[][] {
  const polygons = makePolygonStructure(paths);
  return polygons.map((polygon) => [...flattenPolygons([polygon])]);
}
