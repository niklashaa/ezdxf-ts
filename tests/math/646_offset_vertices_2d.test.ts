// Ported from ezdxf/tests/test_06_math/test_646_offset_vertices_2d.py
import { describe, it, expect } from "vitest";
import { offsetVertices2d } from "../../src/math/offset2d.js";

const PRECISION = 1e-3;

describe("offset_vertices_2d", () => {
  it("0 offset", () => {
    const vertices = [
      [1, 2, 3],
      [5, 2, 3],
    ];
    const result = [...offsetVertices2d(vertices, 0)];
    expect(result[0]!.isEqual([1, 2])).toBe(true);
    expect(result[1]!.isEqual([5, 2])).toBe(true);
  });

  it("2 horiz vertices left offset", () => {
    const vertices = [
      [1, 2],
      [5, 2],
    ];
    const result = [...offsetVertices2d(vertices, 1)];
    expect(result[0]!.isEqual([1, 3])).toBe(true);
    expect(result[1]!.isEqual([5, 3])).toBe(true);
  });

  it("2 horiz vertices right offset", () => {
    const vertices = [
      [1, 2],
      [5, 2],
    ];
    const result = [...offsetVertices2d(vertices, -1)];
    expect(result[0]!.isEqual([1, 1])).toBe(true);
    expect(result[1]!.isEqual([5, 1])).toBe(true);
  });

  it("2 vert vertices left offset", () => {
    const vertices = [
      [1, 2],
      [1, 5],
    ];
    const result = [...offsetVertices2d(vertices, 1)];
    expect(result[0]!.isEqual([0, 2])).toBe(true);
    expect(result[1]!.isEqual([0, 5])).toBe(true);
  });

  it("2 vert vertices right offset", () => {
    const vertices = [
      [1, 2],
      [1, 5],
    ];
    const result = [...offsetVertices2d(vertices, -1)];
    expect(result[0]!.isEqual([2, 2])).toBe(true);
    expect(result[1]!.isEqual([2, 5])).toBe(true);
  });

  it("3 horiz collinear vertices", () => {
    const vertices = [
      [1, 2],
      [5, 2],
      [9, 2],
    ];
    const result = [...offsetVertices2d(vertices, 1)];
    expect(result[0]!.isEqual([1, 3])).toBe(true);
    expect(result[1]!.isEqual([5, 3])).toBe(true);
    expect(result[2]!.isEqual([9, 3])).toBe(true);
  });

  it("3 vert collinear vertices", () => {
    const vertices = [
      [1, 2],
      [1, 5],
      [1, 9],
    ];
    const result = [...offsetVertices2d(vertices, 1)];
    expect(result[0]!.isEqual([0, 2])).toBe(true);
    expect(result[1]!.isEqual([0, 5])).toBe(true);
    expect(result[2]!.isEqual([0, 9])).toBe(true);
  });

  it("3 vertices", () => {
    const vertices = [
      [0, 0],
      [300, 150],
      [450, 50],
    ];
    const result = [...offsetVertices2d(vertices, 10)];
    expect(result[0]!.isclose([-4.4721, 8.9443], 1e-9, PRECISION)).toBe(true);
    expect(result[1]!.isclose([300.7184, 161.5396], 1e-9, PRECISION)).toBe(true);
    expect(result[2]!.isclose([455.547, 58.3205], 1e-9, PRECISION)).toBe(true);
  });

  it("closed square inside", () => {
    const vertices = [
      [0, 0],
      [5, 0],
      [5, 5],
      [0, 5],
    ];
    const result = [...offsetVertices2d(vertices, 1, true)];
    expect(result[0]!.isEqual([1, 1])).toBe(true);
    expect(result[1]!.isEqual([4, 1])).toBe(true);
    expect(result[2]!.isEqual([4, 4])).toBe(true);
    expect(result[3]!.isEqual([1, 4])).toBe(true);
  });

  it("closed triangle inside", () => {
    const vertices = [
      [0, 0],
      [5, 0],
      [2.5, 5],
    ];
    const result = [...offsetVertices2d(vertices, 1, true)];
    expect(result[0]!.isclose([1.618, 1], 1e-9, PRECISION)).toBe(true);
    expect(result[1]!.isclose([3.382, 1], 1e-9, PRECISION)).toBe(true);
    expect(result[2]!.isclose([2.5, 2.7639], 1e-9, PRECISION)).toBe(true);
  });

  it("closed shape with collinear last segment", () => {
    const vertices = [
      [0, 0],
      [5, 0],
      [5, 5],
      [-5, 5],
      [-5, 0],
    ];
    const result = [...offsetVertices2d(vertices, 1, true)];
    expect(result.length).toBe(vertices.length);
    expect(result[0]!.isEqual([0, 1])).toBe(true);
    expect(result[1]!.isEqual([4, 1])).toBe(true);
    expect(result[2]!.isEqual([4, 4])).toBe(true);
    expect(result[3]!.isEqual([-4, 4])).toBe(true);
    expect(result[4]!.isEqual([-4, 1])).toBe(true);
  });

  it("3 horiz collinear vertices closed", () => {
    const vertices = [
      [1, 2],
      [5, 2],
      [9, 2],
    ];
    const result = [...offsetVertices2d(vertices, 1, true)];
    expect(result.length).toBe(vertices.length + 2); // get 2 extra vertices
    // but the first vertex, would be expected as last vertex
    expect(result[0]!.isEqual([1, 1])).toBe(true);
    expect(result[1]!.isEqual([1, 3])).toBe(true);
    expect(result[2]!.isEqual([5, 3])).toBe(true);
    // closing segment: (9, 2) -> (1, 2)
    expect(result[3]!.isEqual([9, 3])).toBe(true);
    expect(result[4]!.isEqual([9, 1])).toBe(true);
  });
});
