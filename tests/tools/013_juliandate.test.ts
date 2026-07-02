// Port of upstream/tests/test_00_dxf_low_level_structs/test_013_juliandate.py
// Copyright (C) 2011-2019, Manfred Moitzi
// License: MIT License
//
// Python naive `datetime(...)` -> `new Date(Date.UTC(...))` (juliandate.ts reads
// UTC fields). Month args are 0-based in Date.UTC.
import { describe, it, expect } from "vitest";
import { juliandate, calendardate } from "../../src/tools/juliandate.js";
import { expectApprox } from "../helpers.js";

describe("JulianDate", () => {
  it("1582_10_15", () => {
    expectApprox(juliandate(new Date(Date.UTC(1582, 9, 15))), 2299161.0);
  });

  it("1990_01_01", () => {
    expectApprox(juliandate(new Date(Date.UTC(1990, 0, 1))), 2447893.0);
  });

  it("2000_01_01", () => {
    expectApprox(juliandate(new Date(Date.UTC(2000, 0, 1))), 2451545.0);
  });

  it("2011_03_21", () => {
    expectApprox(
      juliandate(new Date(Date.UTC(2011, 2, 21, 18, 0, 0))),
      2455642.75,
    );
  });

  it("1999_12_31", () => {
    expectApprox(
      juliandate(new Date(Date.UTC(1999, 11, 31, 21, 58, 35))),
      2451544.91568287,
    );
  });
});

describe("CalendarDate", () => {
  it("1999_12_31", () => {
    const check = new Date(Date.UTC(1999, 11, 31, 21, 58, 35));
    expect(calendardate(2451544.91568288).getTime()).toBe(check.getTime());
  });

  it("2011_03_21", () => {
    const check = new Date(Date.UTC(2011, 2, 21, 18, 0, 0));
    expect(calendardate(2455642.75).getTime()).toBe(check.getTime());
  });
});
