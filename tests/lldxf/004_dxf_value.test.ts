// Port of upstream/tests/test_00_dxf_low_level_structs/test_004_dxf_value.py
// Copyright (c) 2011-2019, Manfred Moitzi
// License: MIT License
import { describe, it } from "vitest";

// PORT: this file tests `HeaderVar` from ezdxf.sections.header, a different
// module (sections/header.py) not part of this port scope (types.py). Ported
// when the header section lands.
describe.skip(
  "DXFValue / HeaderVar (depends on sections/header.py — out of types.py scope)",
  () => {
    it("single value code", () => {});
    it("single value value", () => {});
    it("single value str", () => {});
    it("not ispoint", () => {});
    it("ispoint", () => {});
    it("point 2coords", () => {});
    it("point 3coords", () => {});
    it("point str", () => {});
  },
);
