// Port of upstream/tests/test_00_dxf_low_level_structs/test_005_packed_tags.py
// Copyright (c) 2018-2024 Manfred Moitzi
// License: MIT License
import { it, expect } from "vitest";
import { TagArray, VertexArray } from "../../src/lldxf/packedtags.js";
import { Slice } from "../../src/tools/indexing.js";
import { Tags } from "../../src/lldxf/tags.js";
import { DXFTag } from "../../src/lldxf/types.js";
import { Matrix44, Vec3 } from "../../src/math/index.js";

const numbers = (): number[] => [1, 2, 3, 4];

it("tag array init", () => {
  const array = new TagArray(numbers());
  array.values.forEach((value, index) => {
    expect(value).toBe(numbers()[index]);
  });
});

it("tag array clone", () => {
  const array = new TagArray(numbers());
  const array2 = array.clone();
  array2.values[array2.values.length - 1] = 9999;
  expect(array.values.slice(0, -1)).toEqual(array2.values.slice(0, -1));
  expect(array.values[array.values.length - 1]).not.toBe(
    array2.values[array2.values.length - 1],
  );
});

it("inherited array", () => {
  class FloatArray extends TagArray {
    static override DTYPE = "f";
  }

  const floats = new FloatArray(numbers());
  floats.values.forEach((value, index) => {
    expect(value).toBe(numbers()[index]);
  });
});

// PORT: upstream builds the vertex array from
// `ExtendedTags.from_text(SPLINE).get_subclass("AcDbSpline")`. extendedtags.py
// is not yet ported; VertexArray.from_tags filters by group code 10, so
// compiling the whole SPLINE and collecting the code-10 control points is
// equivalent (SPLINE has no other code-10 tags).
function splineVertices(): VertexArray {
  return VertexArray.fromTags(Tags.fromText(SPLINE), 10);
}

it("vertex array basics", () => {
  const vertices = splineVertices();
  expect(vertices.length).toBe(7);
  const points = [...vertices];
  expect(points.length).toBe(7);
  expect(vertices.at(0)).toEqual([0.0, 0.0, 0.0]);
  expect(vertices.at(1)).toEqual([10.0, 10.0, 10.0]);
  // test negative index
  expect(vertices.at(-1)).toEqual([60.0, 60.0, 60.0]);
  expect(() => vertices.at(-8)).toThrow(RangeError);
  expect(() => vertices.at(8)).toThrow(RangeError);
});

it("vertex array advanced", () => {
  const vertices = splineVertices();
  // append()
  vertices.append([70, 70, 70]);
  expect(vertices.length).toBe(8);
  expect(vertices.at(-1)).toEqual([70.0, 70.0, 70.0]);

  // set vertex
  vertices.setItem(0, [7, 6, 5]);
  expect(vertices.at(0)).toEqual([7, 6, 5]);
  expect(vertices.length).toBe(8);

  // clear()
  vertices.clear();
  expect(vertices.length).toBe(0);

  // extend()
  vertices.extend([
    [0, 0, 0],
    [1, 2, 3],
    [4, 5, 6],
  ]);
  expect(vertices.length).toBe(3);
  expect(vertices.at(0)).toEqual([0, 0, 0]);
  expect(vertices.at(1)).toEqual([1, 2, 3]);
  expect(vertices.at(2)).toEqual([4, 5, 6]);
});

it("vertex array delete", () => {
  const vertices = splineVertices();
  expect(vertices.length).toBe(7);
  expect(vertices.at(0)).toEqual([0, 0, 0]);
  vertices.delItem(0);
  expect(vertices.at(0)).toEqual([10, 10, 10]);
  expect(vertices.length).toBe(6);

  vertices.delItem(1); // (20, 20, 20)
  expect(vertices.at(1)).toEqual([30, 30, 30]);
  expect(vertices.length).toBe(5);
});

it("vertex array delete slices", () => {
  let vertices = splineVertices();
  vertices.delItem(new Slice(null, 2));
  expect(vertices.length).toBe(5);
  expect(vertices.at(0)).toEqual([20, 20, 20]);

  vertices = splineVertices();
  vertices.delItem(new Slice(null, null, 2));
  expect(vertices.length).toBe(3);
  expect(vertices.at(0)).toEqual([10, 10, 10]);
  expect(vertices.at(1)).toEqual([30, 30, 30]);
  expect(vertices.at(2)).toEqual([50, 50, 50]);
});

it("vertex array insert", () => {
  const vertices = splineVertices();
  expect(vertices.at(0)).toEqual([0, 0, 0]);
  expect(vertices.at(1)).toEqual([10, 10, 10]);
  vertices.insert(1, [-1, -2, -3]);
  expect(vertices.at(0)).toEqual([0, 0, 0]);
  expect(vertices.at(1)).toEqual([-1, -2, -3]);
  expect(vertices.at(2)).toEqual([10, 10, 10]);
  expect(vertices.length).toBe(8);
});

it("vertex array to dxf tags", () => {
  const vertices = splineVertices();
  // PORT: upstream uses `TagCollector.dxftags(vertices)`; tagwriter.py is ported
  // concurrently by another agent. A minimal writer that records write_tag2
  // calls exercises the same VertexArray.exportDxf code path.
  const tags: DXFTag[] = [];
  vertices.exportDxf({
    writeTag2(code: number, value: unknown) {
      tags.push(new DXFTag(code, value));
    },
  });
  expect(tags.length).toBe(7 * 3);
  expect(tags[0]!.isEqual([10, 0.0])).toBe(true);
  expect(tags[3]!.isEqual([10, 10.0])).toBe(true);
  expect(tags[tags.length - 1]!.isEqual([30, 60.0])).toBe(true);
});

// PORT: needs ezdxf.math.UCS, which is part of the math package ported in a
// later phase (not yet available). Ported as a skipped test.
it.skip("vertex array transform by ucs (UCS not yet ported)", () => {
  // const vertices = new VertexArray();
  // vertices.extend([[0, 0, 0], [1, 0, 0], [1, 1, 0]]);
  // const ucs = new UCS({ origin: [0, 0, 1] });
  // vertices.transform(ucs.matrix);
  // expect(new Vec3(0, 0, 1).isclose(vertices.at(0))).toBe(true);
  // expect(new Vec3(1, 0, 1).isclose(vertices.at(1))).toBe(true);
  // expect(new Vec3(1, 1, 1).isclose(vertices.at(2))).toBe(true);
});

it("vertex transform", () => {
  const vertices = new VertexArray();
  vertices.extend([
    [0, 0, 0],
    [1, 0, 0],
    [1, 1, 0],
  ]);
  const m = Matrix44.translate(0, 0, 1);
  vertices.transform(m);
  expect(new Vec3(0, 0, 1).isclose(vertices.at(0))).toBe(true);
  expect(new Vec3(1, 0, 1).isclose(vertices.at(1))).toBe(true);
  expect(new Vec3(1, 1, 1).isclose(vertices.at(2))).toBe(true);
});

const SPLINE = `0
SPLINE
5
697
102
{ACAD_REACTORS
330
6E8
102
}
330
1F
100
AcDbEntity
8
1
370
20
100
AcDbSpline
210
0.0
220
0.0
230
1.0
70
8
71
3
72
11
73
7
74
0
42
0.000000001
43
0.0000000001
40
0.0
40
0.0
40
0.0
40
0.0
40
1.0
40
2.0
40
3.0
40
3.0
40
3.0
40
3.0
40
3.0
10
0.0
20
0.0
30
0.0
10
10.
20
10.
30
10.
10
20.
20
20.
30
20.
10
30.
20
30.
30
30.
10
40.
20
40.
30
40.
10
50.
20
50.
30
50.
10
60.
20
60.
30
60.
`;
