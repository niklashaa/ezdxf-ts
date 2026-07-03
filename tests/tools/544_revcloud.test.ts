// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of upstream/tests/test_05_tools/test_544_revcloud.py
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import * as revcloud from "../../src/revcloud.js";

it("create revcloud", () => {
  const pts = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  const lwPoints = revcloud.points(pts, 0.1, { bulge: 0.5 });
  expect(lwPoints.length).toBe(40);
});

describe("too few points raises exception", () => {
  it.each([
    [[]],
    [[[0, 0]]],
    [
      [
        [0, 0],
        [0, 0],
      ],
    ],
    [
      [
        [0, 0],
        [1, 0],
        [0, 0],
      ],
    ],
  ])("case %#", (pts) => {
    expect(() => revcloud.points(pts as number[][], 0.1)).toThrow(Error);
  });
});

it("too small segment length raises exception", () => {
  expect(() =>
    revcloud.points(
      [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
      0,
    ),
  ).toThrow(Error);
});

it("add entity", () => {
  const doc = newDoc();
  const msp = doc.modelspace();
  // counter-clockwise oriented revision cloud:
  let lwp = revcloud.addEntity(
    msp,
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    0.1,
  );

  expect(doc.appids.hasEntry(revcloud.REVCLOUD_PROPS)).toBe(true);
  expect(revcloud.isRevcloud(lwp)).toBe(true);

  // clockwise oriented revision cloud:
  lwp = revcloud.addEntity(
    msp,
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ],
    0.1,
  );
  expect(revcloud.isRevcloud(lwp)).toBe(true);
});
