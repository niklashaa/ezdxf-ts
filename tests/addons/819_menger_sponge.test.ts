//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//
// Ported from ezdxf/tests/test_08_addons/test_819_menger_sponge.py
import { describe, it, expect, beforeAll } from "vitest";
import { MengerSponge } from "../../src/addons/menger_sponge.js";
import type { MeshTransformer } from "../../src/render/mesh.js";

describe("MengerSponge", () => {
  // pytest.fixture(scope="module") -> build once for the module
  let mesh: MeshTransformer;
  beforeAll(() => {
    mesh = new MengerSponge().mesh();
  });

  it("euler characteristic for menger sponge", () => {
    // The euler characteristic does not work for non-convex meshes.
    const diag = mesh.diagnose();
    expect(diag.eulerCharacteristic).toBe(-8);
  });

  it("edge balance for menger sponge", () => {
    // The isEdgeBalanceBroken property is not reliable for concave meshes
    // each edge connects two faces
    const diag = mesh.diagnose();
    expect(diag.isEdgeBalanceBroken).toBe(false);
  });

  it("menger sponge is non manifold", () => {
    const diag = mesh.diagnose();
    expect(diag.isManifold).toBe(true);
  });

  it("menger sponge face count", () => {
    expect(mesh.faces.length).toBe(72);
  });

  it("menger sponge edge count", () => {
    expect(mesh.vertices.length).toBe(64);
  });
});
