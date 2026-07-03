// Copyright (c) 2018-2024 Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_02_dxf_graphics/test_232c_acis_surface.py
import { it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Matrix44 } from "../../src/math/index.js";
import type { Modelspace } from "../../src/layouts/index.js";

const IDENTITY_MATRIX = [...new Matrix44()];
const MATRIX_CHECK = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16];

let msp: Modelspace;
beforeAll(() => {
  msp = newDoc("R2007").modelspace();
});

it("test surface", () => {
  const surface = msp.addSurface();
  expect(surface.dxftype()).toBe("SURFACE");
  // ACIS data is tested in test_body()
  expect(surface.sat.length).toBe(0);
});

it("test extruded surface", () => {
  const surface = msp.addExtrudedSurface();
  expect(surface.dxftype()).toBe("EXTRUDEDSURFACE");
  expect(surface.sat.length).toBe(0);

  expect([...surface.transformation_matrix_extruded_entity]).toEqual(
    IDENTITY_MATRIX,
  );
  expect([...surface.sweep_entity_transformation_matrix]).toEqual(
    IDENTITY_MATRIX,
  );
  expect([...surface.path_entity_transformation_matrix]).toEqual(
    IDENTITY_MATRIX,
  );

  surface.transformation_matrix_extruded_entity = new Matrix44(MATRIX_CHECK);
  expect([...surface.transformation_matrix_extruded_entity]).toEqual(
    MATRIX_CHECK,
  );
});

it("test lofted surface", () => {
  const surface = msp.addLoftedSurface();
  expect(surface.dxftype()).toBe("LOFTEDSURFACE");
  expect(surface.sat.length).toBe(0);
  expect([...surface.transformation_matrix_lofted_entity]).toEqual(
    IDENTITY_MATRIX,
  );
});

it("test swept surface", () => {
  const surface = msp.addSweptSurface();
  expect(surface.dxftype()).toBe("SWEPTSURFACE");
  expect(surface.sat.length).toBe(0);
});

it("test revolved surface", () => {
  const surface = msp.addRevolvedSurface();
  expect(surface.dxftype()).toBe("REVOLVEDSURFACE");
  expect(surface.sat.length).toBe(0);
  expect([...surface.transformation_matrix_revolved_entity]).toEqual(
    IDENTITY_MATRIX,
  );
});
