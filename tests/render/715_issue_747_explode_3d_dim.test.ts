// Port of upstream/tests/test_07_render/test_715_issue_747_explode_3d_dim.py
// Copyright (c) 2022, Manfred Moitzi
// License: MIT License
//
// Exercises the standards `setup=True` path together with the curved-dimension
// (EZ_CURVED) render pipeline in a rotated UCS, then explodes the DIMENSION and
// checks the transformed geometry of the exploded parts.
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { UCS } from "../../src/math/ucs.js";
import { Vec3 } from "../../src/math/vector.js";
import { expectApprox } from "../helpers.js";

type Vec = { isclose(other: Vec3 | readonly number[]): boolean };
type GfxDxf = {
  extrusion: Vec;
  insert: Vec;
  center: Vec;
  radius: number;
  start_angle: number;
  end_angle: number;
  text_direction: Vec;
  start: Vec;
  end: Vec;
};
type Gfx = { dxf: GfxDxf };

// Run example "examples/render/explode_3d_dimension.py" to create the DXF files
// for a visual comparison.
const EXPECTED_EXT = new Vec3(0.0, -0.7071067811865476, 0.7071067811865476);

describe("issue 747 explode 3d dim", () => {
  // upstream: @pytest.fixture(scope="module") def msp()
  let msp: ReturnType<
    ReturnType<typeof newDoc>["modelspace"]
  >;
  beforeAll(() => {
    const doc = newDoc(undefined, { setup: true });
    msp = doc.modelspace();
    const base = new Vec3(0, 5);
    const p1 = new Vec3(-4, 3);
    const p2 = new Vec3(-1, 0);
    const p4 = new Vec3(4, 3);
    const p3 = new Vec3(1, 0);
    const ucs = new UCS([5, 7, -3]).rotateLocalX((45 * Math.PI) / 180);
    const dim = msp.addAngularDim2l(base, [p1, p2], [p3, p4], {
      dimstyle: "EZ_CURVED",
    });
    dim.render(ucs);
    dim.dimension.explode();
  });

  it("exploded arrow blocks", () => {
    const [b1, b2] = [...msp.query("INSERT")] as unknown as Gfx[];
    expect(EXPECTED_EXT.isclose(b1!.dxf.extrusion as unknown as Vec3)).toBe(true);
    expect(EXPECTED_EXT.isclose(b2!.dxf.extrusion as unknown as Vec3)).toBe(true);
    expect(
      b1!.dxf.insert.isclose([
        9.242640687119284, 6.0710678118654755, -7.071067811865476,
      ]),
    ).toBe(true);
    expect(
      b2!.dxf.insert.isclose([
        0.7573593128807152, 6.0710678118654755, -7.071067811865476,
      ]),
    ).toBe(true);
  });

  it("exploded arc", () => {
    const arc = [...msp.query("ARC")][0] as unknown as Gfx;
    expect(EXPECTED_EXT.isclose(arc.dxf.extrusion as unknown as Vec3)).toBe(true);
    expect(
      arc.dxf.center.isclose([5.0, 1.8284271247461898, -7.071067811865476]),
    ).toBe(true);
    expectApprox(arc.dxf.radius, 6.0);
    expectApprox(arc.dxf.start_angle, 47.38732414637843);
    expectApprox(arc.dxf.end_angle, 132.61267585362157);
  });

  it("exploded mtext", () => {
    const mtext = [...msp.query("MTEXT")][0] as unknown as Gfx;
    expect(EXPECTED_EXT.isclose(mtext.dxf.extrusion as unknown as Vec3)).toBe(
      true,
    );
    expect(
      mtext.dxf.insert.isclose([5.0, 10.694632931699713, 0.6946329316997115]),
    ).toBe(true);
    expect(mtext.dxf.text_direction.isclose([1.0, 0, 0])).toBe(true);
  });

  it("exploded extension line 1", () => {
    const [ext1] = [...msp.query("LINE")] as unknown as Gfx[];
    expect(
      ext1!.dxf.start.isclose([
        9.08838834764832, 9.183820343559644, -0.8161796564403581,
      ]),
    ).toBe(true);
    expect(
      ext1!.dxf.end.isclose([
        9.507805730064241, 9.480393218813454, -0.5196067811865479,
      ]),
    ).toBe(true);
  });

  it("exploded extension line 2", () => {
    const lines = [...msp.query("LINE")] as unknown as Gfx[];
    const ext2 = lines[1]!;
    expect(
      ext2.dxf.start.isclose([
        0.9116116523516817, 9.183820343559644, -0.8161796564403581,
      ]),
    ).toBe(true);
    expect(
      ext2.dxf.end.isclose([
        0.49219426993575954, 9.480393218813454, -0.5196067811865479,
      ]),
    ).toBe(true);
  });
});
