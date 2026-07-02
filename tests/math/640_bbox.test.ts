// Ported from ezdxf/tests/test_06_math/test_640_bbox.py
import { describe, it, expect } from "vitest";
import { Vec2, Vec3 } from "../../src/math/vector.js";
import type { UVec } from "../../src/math/vector.js";
import { BoundingBox, BoundingBox2d } from "../../src/math/bbox.js";

/** Component-wise exact equality against a tuple/vector. */
function eq(v: Vec2 | Vec3, expected: UVec): void {
  expect(v.isEqual(expected)).toBe(true);
}

/** Compare a sequence of vectors component-wise (exact). */
function eqAll(
  actual: readonly (Vec2 | Vec3)[],
  expected: readonly (Vec2 | Vec3)[],
): void {
  expect(actual.length).toBe(expected.length);
  actual.forEach((v, i) => expect(v.isEqual(expected[i]!)).toBe(true));
}

/** itertools.permutations(items, 2): all ordered pairs of distinct positions. */
function permutations2<U>(items: readonly U[]): [U, U][] {
  const out: [U, U][] = [];
  for (let i = 0; i < items.length; i++) {
    for (let j = 0; j < items.length; j++) {
      if (i !== j) {
        out.push([items[i]!, items[j]!]);
      }
    }
  }
  return out;
}

describe("TestBoundingBox", () => {
  it("test_init", () => {
    let bbox = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [10, 10, 10]);

    bbox = new BoundingBox([
      [10, 10, 10],
      [0, 0, 0],
    ]);
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [10, 10, 10]);

    bbox = new BoundingBox([
      [7, -2, 9],
      [-1, 8, -3],
    ]);
    eq(bbox.extmin, [-1, -2, -3]);
    eq(bbox.extmax, [7, 8, 9]);
  });

  it("test_init_none", () => {
    const bbox = new BoundingBox();
    expect(bbox.isEmpty).toBe(true);
    expect(bbox.hasData).toBe(false);

    bbox.extend([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    eq(bbox.size, [10, 10, 10]);
    expect(bbox.isEmpty).toBe(false);
    expect(bbox.hasData).toBe(true);
  });

  it("test_init_empty_list", () => {
    const bbox = new BoundingBox([]);
    expect(bbox.hasData).toBe(false);
  });

  it.each([
    [[]],
    [[[0, 0, 0]]],
    [
      [
        [1, 0, 0],
        [2, 0, 0],
      ],
    ],
    [
      [
        [1, 1, 0],
        [2, 2, 0],
      ],
    ],
    [
      [
        [1, 1, 1],
        [1, 1, 1],
      ],
    ],
  ])("test_is_empty %#", (v) => {
    // Volume is 0.
    expect(new BoundingBox(v as UVec[]).isEmpty).toBe(true);
  });

  it("test_not_is_empty", () => {
    // Volume is not 0.
    expect(
      new BoundingBox([
        [0, 0, 0],
        [-1, -1, -1],
      ]).isEmpty,
    ).toBe(false);
  });

  it("test_init_with_with_empty_list", () => {
    expect(new BoundingBox([]).isEmpty).toBe(true);
  });

  it("test_inside", () => {
    const bbox = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    expect(bbox.inside([0, 0, 0])).toBe(true);
    expect(bbox.inside([-1, 0, 0])).toBe(false);
    expect(bbox.inside([0, -1, 0])).toBe(false);
    expect(bbox.inside([0, 0, -1])).toBe(false);

    expect(bbox.inside([5, 5, 5])).toBe(true);

    expect(bbox.inside([10, 10, 10])).toBe(true);
    expect(bbox.inside([11, 10, 10])).toBe(false);
    expect(bbox.inside([10, 11, 10])).toBe(false);
    expect(bbox.inside([10, 10, 11])).toBe(false);
  });

  it("test_all_inside", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const bbox2 = new BoundingBox([
      [1, 1, 1],
      [9, 9, 9],
    ]);
    const empty = new BoundingBox();
    expect(bbox1.allInside(bbox2)).toBe(true);
    expect(bbox2.allInside(bbox1)).toBe(false);
    expect(bbox1.allInside(empty)).toBe(false);
    expect(empty.allInside(bbox1)).toBe(false);
  });

  it("test_any_inside", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [7, 7, 7],
    ]);
    const bbox2 = new BoundingBox([
      [1, 1, 1],
      [9, 9, 9],
    ]);
    const empty = new BoundingBox();
    expect(bbox1.anyInside(bbox2)).toBe(true);
    expect(bbox2.anyInside(bbox1)).toBe(true);
    expect(bbox1.anyInside(empty)).toBe(false);
    expect(empty.anyInside(bbox1)).toBe(false);
  });

  it("test_has_overlap_accepts_2d_bounding_box", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const bbox2 = new BoundingBox2d([
      [1, 1],
      [9, 9],
    ]); // z-axis are 0
    expect(bbox1.hasOverlap(bbox2)).toBe(true);
  });

  it("test_has_intersection_accepts_2d_bounding_box", () => {
    const bbox1 = new BoundingBox([
      [-1, -1, -1],
      [10, 10, 10],
    ]);
    const bbox2 = new BoundingBox2d([
      [1, 1],
      [9, 9],
    ]); // z-axis are 0
    expect(bbox1.hasIntersection(bbox2)).toBe(true);
  });

  it("test_do_intersect_and_overlap", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const bbox2 = new BoundingBox([
      [1, 1, 1],
      [9, 9, 9],
    ]);
    const bbox3 = new BoundingBox([
      [-1, -1, -1],
      [1.001, 1.001, 1.001],
    ]);
    for (const [a, b] of permutations2([bbox1, bbox2, bbox3])) {
      expect(a.hasIntersection(b)).toBe(true);
      expect(a.hasOverlap(b)).toBe(true);
    }
  });

  it("test_do_not_intersect_or_overlap", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [3, 3, 3],
    ]);
    const bbox2 = new BoundingBox([
      [4, 4, 4],
      [9, 9, 9],
    ]);
    const bbox3 = new BoundingBox([
      [-2, -2, -2],
      [-1, -1, -1],
    ]);
    for (const [a, b] of permutations2([bbox1, bbox2, bbox3])) {
      expect(a.hasIntersection(b)).toBe(false);
      expect(a.hasOverlap(b)).toBe(false);
    }
  });

  it("test_do_not_intersect_or_overlap_empty", () => {
    const bbox = new BoundingBox([
      [0, 0, 0],
      [3, 3, 3],
    ]);
    const empty = new BoundingBox();
    expect(bbox.hasIntersection(empty)).toBe(false);
    expect(bbox.hasOverlap(empty)).toBe(false);
    expect(empty.hasIntersection(bbox)).toBe(false);
    expect(empty.hasOverlap(bbox)).toBe(false);
    expect(empty.hasIntersection(empty)).toBe(false);
    expect(empty.hasOverlap(empty)).toBe(false);
  });

  it("test_crossing_2d_boxes", () => {
    // bboxes do overlap, but do not contain corner points of the other bbox
    const bbox1 = new BoundingBox2d([
      [0, 1],
      [3, 2],
    ]);
    const bbox2 = new BoundingBox2d([
      [1, 0],
      [2, 3],
    ]);
    expect(bbox1.hasIntersection(bbox2)).toBe(true);
    expect(bbox1.hasOverlap(bbox2)).toBe(true);
  });

  it("test_crossing_3d_boxes", () => {
    // bboxes do overlap, but do not contain corner points of the other bbox
    const bbox1 = new BoundingBox([
      [0, 1, 0],
      [3, 2, 1],
    ]);
    const bbox2 = new BoundingBox([
      [1, 0, 0],
      [2, 3, 1],
    ]);
    expect(bbox1.hasIntersection(bbox2)).toBe(true);
    expect(bbox1.hasOverlap(bbox2)).toBe(true);
  });

  it("test_touching_2d_boxes", () => {
    const bbox1 = new BoundingBox2d([
      [0, 0],
      [1, 1],
    ]);
    const bbox2 = new BoundingBox2d([
      [1, 1],
      [2, 2],
    ]);
    const bbox3 = new BoundingBox2d([
      [-1, -1],
      [0, 0],
    ]);
    expect(bbox1.hasIntersection(bbox2)).toBe(false);
    expect(bbox1.hasOverlap(bbox2)).toBe(true);
    expect(bbox2.hasIntersection(bbox1)).toBe(false);
    expect(bbox2.hasOverlap(bbox1)).toBe(true);
    expect(bbox1.hasIntersection(bbox3)).toBe(false);
    expect(bbox1.hasOverlap(bbox3)).toBe(true);
    expect(bbox3.hasIntersection(bbox1)).toBe(false);
    expect(bbox3.hasOverlap(bbox1)).toBe(true);
  });

  it("test_touching_3d_boxes", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [1, 1, 1],
    ]);
    const bbox2 = new BoundingBox([
      [1, 1, 1],
      [2, 2, 2],
    ]);
    const bbox3 = new BoundingBox([
      [-1, -1, -1],
      [0, 0, 0],
    ]);
    expect(bbox1.hasIntersection(bbox2)).toBe(false);
    expect(bbox1.hasOverlap(bbox2)).toBe(true);
    expect(bbox2.hasIntersection(bbox1)).toBe(false);
    expect(bbox2.hasOverlap(bbox1)).toBe(true);
    expect(bbox1.hasIntersection(bbox3)).toBe(false);
    expect(bbox1.hasOverlap(bbox3)).toBe(true);
    expect(bbox3.hasIntersection(bbox1)).toBe(false);
    expect(bbox3.hasOverlap(bbox1)).toBe(true);
  });

  it("test_extend", () => {
    const bbox = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    bbox.extend([[5, 5, 5]]);
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [10, 10, 10]);

    bbox.extend([[15, 16, 17]]);
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [15, 16, 17]);

    bbox.extend([[-15, -16, -17]]);
    eq(bbox.extmin, [-15, -16, -17]);
    eq(bbox.extmax, [15, 16, 17]);
  });

  it("test_extend_by_empty_list", () => {
    const bbox = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    bbox.extend([]);
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [10, 10, 10]);
  });

  it("test_extend_by_bbox", () => {
    const bbox = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const bbox2 = new BoundingBox([
      [5, 5, 5],
      [15, 16, 17],
    ]);
    bbox.extend(bbox2);
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [15, 16, 17]);
  });

  it("test_size", () => {
    const bbox = new BoundingBox([
      [-2, -2, -2],
      [8, 8, 8],
    ]);
    eq(bbox.size, [10, 10, 10]);
  });

  it("test_center", () => {
    const bbox = new BoundingBox([
      [-1, -1, -1],
      [9, 9, 9],
    ]);
    eq(bbox.center, [4, 4, 4]);
  });

  it("test_union_of_two_bounding_boxes", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const bbox2 = new BoundingBox([
      [5, 5, 5],
      [15, 16, 17],
    ]);
    const bbox = bbox1.union(bbox2);
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [15, 16, 17]);
  });

  it("test_union_bbox_with_empty_bbox", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const bbox = bbox1.union(new BoundingBox());
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [10, 10, 10]);
  });

  it("test_union_empty_bbox_with_bbox", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const bbox = new BoundingBox().union(bbox1);
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [10, 10, 10]);
  });

  it("test_union_empty_bounding_boxes", () => {
    const bbox = new BoundingBox().union(new BoundingBox());
    expect(bbox.hasData).toBe(false);
    expect(bbox.isEmpty).toBe(true);
  });

  it("test_union_different_bounding_boxes", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const bbox2 = new BoundingBox2d([
      [5, 5],
      [15, 16],
    ]);
    const bbox = bbox1.union(new BoundingBox(bbox2));
    eq(bbox.extmin, [0, 0, 0]);
    eq(bbox.extmax, [15, 16, 10]);
  });

  it("test_rect_vertices_for_empty_bbox_raises_value_error", () => {
    expect(() => new BoundingBox().rectVertices()).toThrow();
  });

  it("test_cube_vertices_for_empty_bbox_raises_value_error", () => {
    expect(() => new BoundingBox().cubeVertices()).toThrow();
  });

  it("test_rect_vertices_returns_vertices_in_counter_clockwise_order", () => {
    const bbox = new BoundingBox([
      [0, 0, 0],
      [1, 2, 3],
    ]);
    eqAll(
      bbox.rectVertices(),
      Vec2.tuple([
        [0, 0],
        [1, 0],
        [1, 2],
        [0, 2],
      ]),
    );
  });

  it("test_cube_vertices_returns_vertices_in_counter_clockwise_order", () => {
    const bbox = new BoundingBox([
      [0, 0, 0],
      [1, 2, 3],
    ]);
    eqAll(
      bbox.cubeVertices(),
      Vec3.tuple([
        [0, 0, 0], // bottom layer
        [1, 0, 0],
        [1, 2, 0],
        [0, 2, 0],
        [0, 0, 3], // top layer
        [1, 0, 3],
        [1, 2, 3],
        [0, 2, 3],
      ]),
    );
  });

  it("test_contains_other_bounding_box", () => {
    const boxA = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    const boxB = new BoundingBox([
      [1, 1, 1],
      [9, 9, 9],
    ]);
    const boxC = new BoundingBox([
      [1, 1, 1],
      [11, 11, 11],
    ]);
    expect(boxA.contains(boxB)).toBe(true);
    expect(boxA.contains(boxA)).toBe(true); // self contained
    expect(boxB.contains(boxA)).toBe(false);
    expect(boxA.contains(boxC)).toBe(false);
  });

  it("test_growing_empty_bounding_box_does_nothing", () => {
    const box = new BoundingBox();
    box.grow(1);
    expect(box.hasData).toBe(false);
  });

  it("test_grow_bounding_box", () => {
    const box = new BoundingBox([
      [0, 0, 0],
      [1, 1, 1],
    ]);
    box.grow(1);
    expect(box.extmin.isclose([-1, -1, -1])).toBe(true);
    expect(box.extmax.isclose([2, 2, 2])).toBe(true);
  });

  it("test_shrinking_to_zero_or_below_raises_exception", () => {
    const box = new BoundingBox([
      [0, 0, 0],
      [1, 1, 1],
    ]);
    expect(() => box.grow(-0.5)).toThrow();
  });
});

describe("TestBoundingBox2d", () => {
  it("test_init", () => {
    let bbox = new BoundingBox2d([
      [0, 0],
      [10, 10],
    ]);
    eq(bbox.extmin, [0, 0]);
    eq(bbox.extmax, [10, 10]);

    bbox = new BoundingBox2d([
      [7, -2],
      [-1, 8],
    ]);
    eq(bbox.extmin, [-1, -2]);
    eq(bbox.extmax, [7, 8]);
  });

  it("test_init_with_with_empty_list", () => {
    expect(new BoundingBox2d([]).isEmpty).toBe(true);
  });

  it("test_init_none", () => {
    const bbox = new BoundingBox2d();
    expect(bbox.hasData).toBe(false);
    bbox.extend([
      [0, 0],
      [10, 10],
    ]);
    eq(bbox.size, [10, 10]);
    expect(bbox.hasData).toBe(true);
  });

  it.each([
    [[]],
    [[[0, 0]]],
    [
      [
        [1, 0],
        [2, 0],
      ],
    ],
    [
      [
        [0, 1],
        [0, 2],
      ],
    ],
    [
      [
        [1, 1],
        [1, 1],
      ],
    ],
  ])("test_is_empty %#", (v) => {
    // Area is 0.
    expect(new BoundingBox2d(v as UVec[]).isEmpty).toBe(true);
  });

  it("test_not_is_empty", () => {
    // Area is not 0.
    expect(
      new BoundingBox2d([
        [0, 0],
        [-1, -1],
      ]).isEmpty,
    ).toBe(false);
  });

  it("test_inside", () => {
    const bbox = new BoundingBox2d([
      [0, 0],
      [10, 10],
    ]);
    expect(bbox.inside([0, 0])).toBe(true);
    expect(bbox.inside([-1, 0])).toBe(false);
    expect(bbox.inside([0, -1])).toBe(false);

    expect(bbox.inside([5, 5])).toBe(true);

    expect(bbox.inside([10, 10])).toBe(true);
    expect(bbox.inside([11, 10])).toBe(false);
    expect(bbox.inside([10, 11])).toBe(false);
  });

  it("test_extend", () => {
    const bbox = new BoundingBox2d([
      [0, 0],
      [10, 10],
    ]);
    bbox.extend([[5, 5]]);
    eq(bbox.extmin, [0, 0]);
    eq(bbox.extmax, [10, 10]);

    bbox.extend([[15, 16]]);
    eq(bbox.extmin, [0, 0]);
    eq(bbox.extmax, [15, 16]);

    bbox.extend([[-15, -16]]);
    eq(bbox.extmin, [-15, -16]);
    eq(bbox.extmax, [15, 16]);
  });

  it("test_size", () => {
    const bbox = new BoundingBox2d([
      [-2, -2],
      [8, 8],
    ]);
    eq(bbox.size, [10, 10]);
  });

  it("test_center", () => {
    const bbox = new BoundingBox2d([
      [-1, -1],
      [9, 9],
    ]);
    eq(bbox.center, [4, 4]);
  });

  it("test_rect_vertices_for_empty_bbox_raises_value_error", () => {
    expect(() => new BoundingBox2d().rectVertices()).toThrow();
  });

  it("test_rect_vertices_returns_vertices_in_counter_clockwise_order", () => {
    const bbox = new BoundingBox2d([
      [0, 0, 0],
      [1, 2, 3],
    ]);
    eqAll(
      bbox.rectVertices(),
      Vec2.tuple([
        [0, 0],
        [1, 0],
        [1, 2],
        [0, 2],
      ]),
    );
  });

  it("test_contains_other_bounding_box", () => {
    const boxA = new BoundingBox2d([
      [0, 0],
      [10, 10],
    ]);
    const boxB = new BoundingBox2d([
      [1, 1],
      [9, 9],
    ]);
    const boxC = new BoundingBox2d([
      [1, 1],
      [11, 11],
    ]);
    expect(boxA.contains(boxB)).toBe(true);
    expect(boxA.contains(boxA)).toBe(true); // self contained!
    expect(boxB.contains(boxA)).toBe(false);
    expect(boxA.contains(boxC)).toBe(false);
  });

  it("test_2d_box_contains_3d_box", () => {
    // casting is required since v1.2 for valid type-checking
    const boxA = new BoundingBox2d([
      [0, 0],
      [10, 10],
    ]); // this is flat-land, z-axis does not exist
    const boxB = new BoundingBox([
      [1, 1, 1],
      [9, 9, 9],
    ]);
    expect(boxA.contains(new BoundingBox2d(boxB))).toBe(true); // z-axis should be ignored
  });

  it("test_3d_box_contains_2d_box", () => {
    // casting is required since v1.2 for valid type-checking
    const boxA = new BoundingBox2d([
      [1, 1],
      [9, 9],
    ]); // lives in the xy-plane, z-axis is 0
    const boxB = new BoundingBox([
      [0, 0, 0],
      [10, 10, 10],
    ]);
    expect(boxB.contains(new BoundingBox(boxA))).toBe(true); // xy-plane is included
    const boxC = new BoundingBox([
      [0, 0, 1],
      [10, 10, 10],
    ]);
    expect(boxC.contains(new BoundingBox(boxA))).toBe(false); // xy-plane is not included
  });

  it("test_grow_bounding_box", () => {
    const box = new BoundingBox2d([
      [0, 0],
      [1, 1],
    ]);
    box.grow(1);
    expect(box.extmin.isclose([-1, -1])).toBe(true);
    expect(box.extmax.isclose([2, 2])).toBe(true);
  });

  it("test_has_overlap_accepts_3d_bounding_box", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 10],
      [10, 10, 10],
    ]); // z-axis are ignored
    const bbox2 = new BoundingBox2d([
      [1, 1],
      [9, 9],
    ]);
    expect(bbox2.hasOverlap(bbox1)).toBe(true);
  });

  it("test_has_intersection_accepts_3d_bounding_box", () => {
    const bbox1 = new BoundingBox([
      [0, 0, 10],
      [10, 10, 10],
    ]); // z-axis are ignored
    const bbox2 = new BoundingBox2d([
      [1, 1],
      [9, 9],
    ]);
    expect(bbox2.hasIntersection(bbox1)).toBe(true);
  });
});

describe("Test2DIntersection", () => {
  it("test_accept_3d_box", () => {
    const b1 = new BoundingBox2d([
      [1, 1],
      [9, 9],
    ]);
    const b2 = new BoundingBox([
      [0, 0, 10],
      [10, 10, 10],
    ]); // z-axis are ignored
    const b = b1.intersection(b2);
    expect(b.size.isclose([8, 8])).toBe(true);
  });

  it("test_empty_box_intersection", () => {
    const b = new BoundingBox2d().intersection(new BoundingBox2d());
    expect(b.isEmpty).toBe(true);
  });

  it("test_no_intersection", () => {
    const b1 = new BoundingBox2d([
      [0, 0],
      [1, 1],
    ]);
    const b2 = new BoundingBox2d([
      [2, 2],
      [3, 3],
    ]);
    const b = b1.intersection(b2);
    expect(b.isEmpty).toBe(true);
  });

  it("test_touches_at_one_corner", () => {
    const b1 = new BoundingBox2d([
      [0, 0],
      [1, 1],
    ]);
    const b2 = new BoundingBox2d([
      [1, 1],
      [2, 2],
    ]);
    const b = b1.intersection(b2);
    expect(b.isEmpty).toBe(true);
  });

  it("test_half_intersection", () => {
    const b1 = new BoundingBox2d([
      [0, 0],
      [2, 2],
    ]);
    const b2 = new BoundingBox2d([
      [1, 1],
      [3, 3],
    ]);
    const b = b1.intersection(b2);
    expect(b.size.isclose([1, 1])).toBe(true);
    expect(b.extmin.isclose([1, 1])).toBe(true);
    expect(b.extmax.isclose([2, 2])).toBe(true);
  });

  it.each([
    [
      [
        [0, 0],
        [2, 2],
      ],
      [
        [1, 1],
        [3, 3],
      ],
    ],
    [
      [
        [-1, -1],
        [1, 1],
      ],
      [
        [0, 0],
        [2, 2],
      ],
    ],
    [
      [
        [-2, -2],
        [0, 0],
      ],
      [
        [-3, -3],
        [-1, -1],
      ],
    ],
  ])("test_multiple_intersections %#", (v1, v2) => {
    const b1 = new BoundingBox2d(v1 as UVec[]);
    const b2 = new BoundingBox2d(v2 as UVec[]);
    const b = b1.intersection(b2);
    expect(b.size.isclose([1, 1])).toBe(true);
  });

  it("test_full_intersection", () => {
    const b1 = new BoundingBox2d([
      [0, 0],
      [2, 2],
    ]);
    const b = b1.intersection(b1);
    expect(b.size.isclose([2, 2])).toBe(true);
    expect(b.extmin.isclose([0, 0])).toBe(true);
    expect(b.extmax.isclose([2, 2])).toBe(true);
  });

  it("test_smaller_inside_bigger_intersection", () => {
    const b1 = new BoundingBox2d([
      [0, 0],
      [3, 3],
    ]);
    const b2 = new BoundingBox2d([
      [1, 1],
      [2, 2],
    ]);
    const b = b1.intersection(b2);
    expect(b.size.isclose([1, 1])).toBe(true);
    expect(b.extmin.isclose([1, 1])).toBe(true);
    expect(b.extmax.isclose([2, 2])).toBe(true);
  });

  it("test_intersection_box_without_an_area_is_empty", () => {
    const b1 = new BoundingBox2d([
      [0, 0],
      [0, 3],
    ]); // has no area
    const b2 = new BoundingBox2d([
      [-1, 1],
      [1, 1],
    ]); // has no area

    const b = b1.intersection(b2);
    expect(b.isEmpty).toBe(true); // intersection has no area
  });
});

describe("Test3DIntersection", () => {
  it("test_accept_3d_box", () => {
    const b1 = new BoundingBox([
      [0, 0, -1],
      [10, 10, 10],
    ]);
    const b2 = new BoundingBox2d([
      [1, 1],
      [9, 9],
    ]); // z-axis is 0
    const b = b1.intersection(b2);
    expect(b.isEmpty).toBe(true); // has no volume!
  });

  it("test_empty_box_intersection", () => {
    const b = new BoundingBox().intersection(new BoundingBox());
    expect(b.isEmpty).toBe(true);
  });

  it("test_no_intersection", () => {
    const b1 = new BoundingBox([
      [0, 0, 0],
      [1, 1, 1],
    ]);
    const b2 = new BoundingBox([
      [2, 2, 2],
      [3, 3, 3],
    ]);
    const b = b1.intersection(b2);
    expect(b.isEmpty).toBe(true);
  });

  it("test_touches_at_one_corner", () => {
    const b1 = new BoundingBox([
      [0, 0, 0],
      [1, 1, 1],
    ]);
    const b2 = new BoundingBox([
      [1, 1, 1],
      [2, 2, 2],
    ]);
    const b = b1.intersection(b2);
    expect(b.isEmpty).toBe(true);
  });

  it("test_half_intersection", () => {
    const b1 = new BoundingBox([
      [0, 0, 0],
      [2, 2, 2],
    ]);
    const b2 = new BoundingBox([
      [1, 1, 1],
      [3, 3, 3],
    ]);
    const b = b1.intersection(b2);
    expect(b.size.isclose([1, 1, 1])).toBe(true);
    expect(b.extmin.isclose([1, 1, 1])).toBe(true);
    expect(b.extmax.isclose([2, 2, 2])).toBe(true);
  });

  it.each([
    [
      [
        [0, 0, 0],
        [2, 2, 2],
      ],
      [
        [1, 1, 1],
        [3, 3, 3],
      ],
    ],
    [
      [
        [-1, -1, -1],
        [1, 1, 1],
      ],
      [
        [0, 0, 0],
        [2, 2, 2],
      ],
    ],
    [
      [
        [-2, -2, -2],
        [0, 0, 0],
      ],
      [
        [-3, -3, -3],
        [-1, -1, -1],
      ],
    ],
  ])("test_multiple_intersections %#", (v1, v2) => {
    const b1 = new BoundingBox(v1 as UVec[]);
    const b2 = new BoundingBox(v2 as UVec[]);
    const b = b1.intersection(b2);
    expect(b.size.isclose([1, 1, 1])).toBe(true);
  });

  it("test_full_intersection", () => {
    const b1 = new BoundingBox([
      [0, 0, 0],
      [2, 2, 2],
    ]);
    const b = b1.intersection(b1);
    expect(b.size.isclose([2, 2, 2])).toBe(true);
    expect(b.extmin.isclose([0, 0, 0])).toBe(true);
    expect(b.extmax.isclose([2, 2, 2])).toBe(true);
  });

  it("test_smaller_inside_bigger_intersection", () => {
    const b1 = new BoundingBox([
      [0, 0, 0],
      [3, 3, 3],
    ]);
    const b2 = new BoundingBox([
      [1, 1, 1],
      [2, 2, 2],
    ]);
    const b = b1.intersection(b2);
    expect(b.size.isclose([1, 1, 1])).toBe(true);
    expect(b.extmin.isclose([1, 1, 1])).toBe(true);
    expect(b.extmax.isclose([2, 2, 2])).toBe(true);
  });

  it("test_intersection_box_without_a_volume_is_empty", () => {
    // PORT: upstream uses BoundingBox2d here (with 3-tuples); the 2D
    // intersection of two zero-area boxes is empty, matching the assertion.
    const b1 = new BoundingBox2d([
      [0, 0, 0],
      [0, 3, 0],
    ]); // has no volume
    const b2 = new BoundingBox2d([
      [-1, 1, 0],
      [1, 1, 0],
    ]); // has no volume
    const b = b1.intersection(b2);
    expect(b.isEmpty).toBe(true); // intersection has no volume
  });
});
