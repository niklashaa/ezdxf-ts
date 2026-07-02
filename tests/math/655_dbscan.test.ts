// Ported from ezdxf/tests/test_06_math/test_655_dbscan.py
//
// PORT: upstream uses `ezdxf.render.forms.cube().scale_uniform().translate()`.
// A centered unit cube has the 8 `_cube0_vertices`; make_cluster scales and
// translates them, inlined here.
import { describe, it, expect } from "vitest";
import { Vec3 } from "../../src/math/vector.js";
import { dbscan } from "../../src/math/clustering.js";

// upstream ezdxf.render.forms._cube0_vertices (center=True)
const CUBE0_VERTICES: Vec3[] = [
  new Vec3(-0.5, -0.5, -0.5),
  new Vec3(+0.5, -0.5, -0.5),
  new Vec3(+0.5, +0.5, -0.5),
  new Vec3(-0.5, +0.5, -0.5),
  new Vec3(-0.5, -0.5, +0.5),
  new Vec3(+0.5, -0.5, +0.5),
  new Vec3(+0.5, +0.5, +0.5),
  new Vec3(-0.5, +0.5, +0.5),
];

function makeCluster(
  size: number,
  dx: number,
  dy: number,
  dz: number,
): Vec3[] {
  return CUBE0_VERTICES.map((v) => v.mul(size).add(new Vec3(dx, dy, dz)));
}

/** Vec3 lexicographic comparison (mirrors Vec3.__lt__). */
function vecCmp(a: Vec3, b: Vec3): number {
  const av = [...a];
  const bv = [...b];
  for (let i = 0; i < av.length; i++) {
    if (av[i]! !== bv[i]!) return av[i]! < bv[i]! ? -1 : 1;
  }
  return 0;
}

/** List-of-vectors lexicographic comparison (mirrors Python list.sort). */
function clusterCmp(a: Vec3[], b: Vec3[]): number {
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) {
    const c = vecCmp(a[i]!, b[i]!);
    if (c !== 0) return c;
  }
  return a.length - b.length;
}

function vecSet(points: Vec3[]): Set<string> {
  return new Set(points.map((p) => [...p].join(",")));
}

function sameVecSet(a: Vec3[], b: Vec3[]): boolean {
  const sa = vecSet(a);
  const sb = vecSet(b);
  if (sa.size !== sb.size) return false;
  for (const k of sa) if (!sb.has(k)) return false;
  return true;
}

it("test two simple cluster", () => {
  const c1 = makeCluster(1, 0, 0, 0);
  const c2 = makeCluster(1.5, 5, 0, 0);
  const points = [...c1, ...c2];
  const cluster = dbscan(points, { radius: 2 });
  expect(cluster.length).toBe(2);
  cluster.sort(clusterCmp as (a: unknown, b: unknown) => number);
  expect(sameVecSet(cluster[0]! as Vec3[], c1)).toBe(true);
  expect(sameVecSet(cluster[1]! as Vec3[], c2)).toBe(true);
});

it("test cluster noise", () => {
  const cluster = dbscan(makeCluster(10, 0, 0, 0), { radius: 2 });
  expect(cluster.length).toBe(8); // all noise
});
