// Ported from ezdxf/tests/test_06_math/test_606_convexhull.py
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../src/math/vector.js";
import { convexHull2d } from "../../src/math/construct2d.js";

/** Import allplan asc-format point file: returns { name: [x, y, z] }. */
function importAscCoords(text: string): Record<string, [number, number, number]> {
  const points: Record<string, [number, number, number]> = {};
  for (const line of text.split("\n")) {
    const parts = line.trim().split(/\s+/);
    if (parts.length < 5) continue;
    const [name, x, y, z] = parts;
    points[name!] = [Number(x), Number(y), Number(z)];
  }
  return points;
}

/** Set of "x,y" keys — replicates Python `set(Vec2 ...)` value semantics. */
function keySet(vecs: Iterable<Vec2>): Set<string> {
  const s = new Set<string>();
  for (const v of vecs) {
    s.add(`${v.x},${v.y}`);
  }
  return s;
}

function expectSameSet(a: Set<string>, b: Set<string>): void {
  expect([...a].sort()).toEqual([...b].sort());
}

describe("convex hull 2d", () => {
  it("raises for fewer than 3 unique points", () => {
    expect(() => convexHull2d([])).toThrow();
    expect(() => convexHull2d([[0.0, 0.0], [0.0, 0.0]])).toThrow();
    expect(() =>
      convexHull2d([
        [0.0, 0.0],
        [0.0, 0.0],
        [0.0, 0.0],
        [0.0, 0.0],
      ]),
    ).toThrow();
  });

  it("set1", () => {
    const set1 = importAscCoords(cxSet1);
    const expected = keySet(
      ["3", "18", "19", "1", "7", "8", "2", "16", "17"].map(
        (k) => new Vec2(set1[k]!),
      ),
    );
    const hull = keySet(convexHull2d(Object.values(set1)));
    expectSameSet(hull, expected);
  });

  it("set2", () => {
    const set2 = importAscCoords(cxSet2);
    const expected = keySet(
      ["1", "2", "8", "15"].map((k) => new Vec2(set2[k]!)),
    );
    const hull = keySet(convexHull2d(Object.values(set2)));
    expectSameSet(hull, expected);
  });

  it("set3", () => {
    const set3 = importAscCoords(cxSet3);
    const expected = keySet(
      ["1", "7", "13", "19"].map((k) => new Vec2(set3[k]!)),
    );
    const hull = keySet(convexHull2d(Object.values(set3)));
    expectSameSet(hull, expected);
  });
});

// inline data files
const cxSet1 = `                  1      4.000       8.000       0.000      0
                  2      9.000       3.000       0.000      0
                  3      1.000       4.000       0.000      0
                  4      5.000       5.000       0.000      0
                  5      3.000       7.000       0.000      0
                  6      2.000       5.000       0.000      0
                  7      7.000       7.000       0.000      0
                  8      9.000       5.000       0.000      0
                  9      5.000       3.000       0.000      0
                 10      6.000       6.000       0.000      0
                 11      3.000       6.000       0.000      0
                 12      7.000       4.000       0.000      0
                 13      8.000       3.000       0.000      0
                 14      6.000       2.000       0.000      0
                 15      4.000       2.000       0.000      0
                 16      7.000       1.000       0.000      0
                 17      4.000       1.000       0.000      0
                 18      1.000       5.000       0.000      0
                 19      2.000       7.000       0.000      0
`;
const cxSet2 = `                  1     -7.000       1.000       0.000      0
                  2     -7.000       8.000       0.000      0
                  3      4.000       5.000       0.000      0
                  4     -6.128       4.000       0.000      0
                  5     -3.605       6.559       0.000      0
                  6     -3.672       4.781       0.000      0
                  7      1.645       4.680       0.000      0
                  8      5.000       8.000       0.000      0
                  9      1.543       6.356       0.000      0
                 10     -2.335       4.341       0.000      0
                 11     -3.757       2.648       0.000      0
                 12      2.559       2.000       0.000      0
                 13     -2.673       5.442       0.000      0
                 14      3.203       6.627       0.000      0
                 15      5.000       1.000       0.000      0
                 16     -2.910       1.000       0.000      0
                 17     -2.555       8.000       0.000      0
                 18      5.000       5.000       0.000      0
                 19     -7.000       6.000       0.000      0
                 20     -4.841       3.410       0.000      0
                 21     -5.349       6.221       0.000      0
                 22      0.375       4.460       0.000      0
`;
const cxSet3 = `                  1     -8.000       8.000       0.000      0
                  2     -3.244       6.443       0.000      0
                  3      1.646       6.443       0.000      0
                  4     -6.000       8.000       0.000      0
                  5      2.000       8.000       0.000      0
                  6      5.000       8.000       0.000      0
                  7      7.000       8.000       0.000      0
                  8      4.000       6.000       0.000      0
                  9     -2.566       5.406       0.000      0
                 10      1.688       5.406       0.000      0
                 11      3.500       4.500       0.000      0
                 12      1.442       2.442       0.000      0
                 13      0.000       1.000       0.000      0
                 14     -1.936       4.488       0.000      0
                 15      0.383       4.521       0.000      0
                 16      1.445       3.480       0.000      0
                 17     -0.484       2.483       0.000      0
                 18     -1.936       3.632       0.000      0
                 19     -3.429       4.000       0.000      0
                 20     -5.714       6.000       0.000      0
                 21     -7.315       7.401       0.000      0
                 22     -4.915       7.506       0.000      0
                 23     -5.335       6.531       0.000      0
                 24     -2.287       7.452       0.000      0
`;
