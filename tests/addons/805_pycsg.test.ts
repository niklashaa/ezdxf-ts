// Ported from ezdxf/tests/test_08_addons/test_805_pycsg.py
//
// PORT notes:
// - Python uses operator overloads on CSG (`*` intersect, `+` union,
//   `-` subtract). TS has no operator overloading → call `.intersect()`,
//   `.union()`, `.subtract()` explicitly.
// - The upstream forms functions take keyword args; the TS ports take
//   positional args in a different order — calls are adapted accordingly
//   (e.g. `cylinder_2p(count=, base_center=, top_center=, radius=)` →
//   `cylinder2p(count, radius, baseCenter, topCenter)`).
// - `Vec3` is imported from ../../src/math (upstream imports it re-exported
//   from pycsg). `BSPNode`/`Polygon` are imported from the pycsg module.
// - These upstream tests only construct results and assert nothing; the port
//   is faithful — they exercise that the operations run without error.
import { describe, it } from "vitest";
import { Vec3 } from "../../src/math/index.js";
import { CSG, BSPNode, Polygon } from "../../src/addons/pycsg.js";
import { cube, sphere, cone2p, cylinder2p } from "../../src/render/forms.js";

describe("pycsg CSG", () => {
  it("cube intersect", () => {
    const a = cube();
    const b = cube().translate(0.5, 0.5);
    const _c = new CSG(a).intersect(new CSG(b));
    void _c;
  });

  it("cube union", () => {
    const a = cube();
    const b = cube().translate(0.5, 0.5);
    const _c = new CSG(a).union(new CSG(b));
    void _c;
  });

  it("cube subtract", () => {
    const a = cube();
    const b = cube().translate(0.5, 0.5);
    const _ = new CSG(a).subtract(new CSG(b));
    void _;
  });

  it("sphere cylinder intersect", () => {
    const a = sphere(8, 4, 0.5).translate(0.5, 0.5, 0.5);
    const b = cylinder2p(16, 0.3, [0, 0, 0], [1, 0, 0]);
    new CSG(a).intersect(new CSG(b));
  });

  it("sphere cylinder union", () => {
    const a = sphere(8, 4, 0.5).translate(0.5, 0.5, 0.5);
    const b = cylinder2p(16, 0.3, [0, 0, 0], [1, 0, 0]);
    new CSG(a).union(new CSG(b));
  });

  it("sphere cylinder subtract", () => {
    const a = sphere(8, 4, 0.5).translate(0.5, 0.5, 0.5);
    const b = cylinder2p(16, 0.3, [0, 0, 0], [1, 0, 0]);
    new CSG(a).subtract(new CSG(b));
  });

  it("bolt", () => {
    const shaft = cylinder2p(32, 0.1, [0, 0, 0], [1, 0, 0]);
    const head = cone2p(16, 0.25, [-0.12, 0, 0], [0.1, 0, 0]);
    const notch1 = cube().translate(-0.1, 0, 0).scale(0.02, 0.2, 0.02);
    const notch2 = cube().translate(-0.1, 0, 0).scale(0.02, 0.02, 0.2);
    const _bolt = new CSG(shaft)
      .union(new CSG(head))
      .subtract(new CSG(notch1))
      .subtract(new CSG(notch2));
    void _bolt;
  });

  it("example simple", () => {
    const v0 = new Vec3(0.0, 0.0, 0.0);
    const v1 = new Vec3(1.0, 0.0, 0.0);
    const v2 = new Vec3(1.0, 1.0, 0.0);
    const p0 = new Polygon([v0, v1, v2]);
    const polygons = [p0];
    const _node = new BSPNode(polygons);
    void _node;
  });

  it("example infiniteRecursion", () => {
    // This polygon is not exactly planar, causing
    // an infinite recursion when building the BSP
    // tree. Because of the last node, polygon is
    // put at the back of the list with respect to
    // its own cutting plane -- it should be classified
    // as co-planar
    const v0 = new Vec3(0.12, -0.24, 1.5);
    const v1 = new Vec3(0.01, 0.0, 1.75);
    const v2 = new Vec3(-0.03, 0.05, 1.79);
    const v3 = new Vec3(-0.13, -0.08, 1.5);
    const p0 = new Polygon([v0, v1, v2, v3]);
    const polygons = [p0];
    const _node = new BSPNode(polygons);
    void _node;
  });
});
