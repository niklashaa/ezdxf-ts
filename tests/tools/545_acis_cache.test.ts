// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_05_tools/test_545_acis_cache.py
//
// PORT: `hash_data` is a portable FNV-based hash (Python's is process-random),
// so the assertions check stability and the empty-string/empty-bytes -> 0
// contract rather than specific hash values. `ezdxf.PYPY` is always false here.
import { describe, it, expect } from "vitest";
import { AcisCache, Body } from "../../src/acis/api.js";
import { CUBE777_SAT_700, CUBE777_SAB_R2013 } from "./acisFixtures.js";

const cubeSat = CUBE777_SAT_700;
const cubeSab = CUBE777_SAB_R2013;

it("test create a new cache", () => {
  const cache = new AcisCache();
  expect(cache.length).toBe(0);
});

it("test get bodies from sat data", () => {
  const cache = new AcisCache();
  const bodies = cache.getBodies(cubeSat);
  expect(bodies.length).toBe(1);
  expect(bodies[0] instanceof Body).toBe(true);
  expect(cache.length).toBe(1);
});

it("test empty data does not create cache entries", () => {
  const cache = new AcisCache();
  const bodies = cache.getBodies([]);
  expect(bodies.length).toBe(0);
  expect(cache.length).toBe(0);
});

it("test get bodies from sab data", () => {
  const cache = new AcisCache();
  const bodies = cache.getBodies(cubeSab);
  expect(bodies.length).toBe(1);
  expect(bodies[0] instanceof Body).toBe(true);
  expect(cache.length).toBe(1);
});

it("test add only unique entries", () => {
  const cache = new AcisCache();
  cache.getBodies(cubeSat);
  cache.getBodies(cubeSat);
  expect(cache.length).toBe(1);
});

const hashData = AcisCache.hashData;

describe("TestHashData", () => {
  it("empty string", () => {
    expect(hashData("")).toBe(0);
  });
  it("string", () => {
    const h = hashData("abc");
    expect(typeof h).toBe("number");
    expect(h).not.toBe(0);
    expect(h).toBe(hashData("abc"));
  });
  it("strings", () => {
    const data = ["abc", "def"];
    const h = hashData(data);
    expect(typeof h).toBe("number");
    expect(h).not.toBe(0);
    expect(h).toBe(hashData(["abc", "def"]));
  });
  it("empty string list", () => {
    const data: string[] = [];
    const h = hashData(data);
    expect(typeof h).toBe("number");
    expect(h).not.toBe(0);
    expect(h).toBe(hashData(data));
  });
  it("empty bytes", () => {
    expect(hashData(new Uint8Array(0))).toBe(0);
  });
  it("bytes", () => {
    const data = new Uint8Array([0x07, 0x08, 0x09]);
    const h = hashData(data);
    expect(typeof h).toBe("number");
    expect(h).not.toBe(0);
    expect(h).toBe(hashData(new Uint8Array([0x07, 0x08, 0x09])));
  });
});
