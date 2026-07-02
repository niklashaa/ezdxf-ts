//  Copyright (c) 2021, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_04_dxf_high_level_structs/test_417_bbox.py
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { VirtualLayout } from "../../src/layouts/base.js";
import * as bbox from "../../src/bboxRoot.js";
import * as disassemble from "../../src/disassemble.js";
import { square, translate } from "../../src/render/forms.js";
import type { DXFEntity } from "../../src/entities/index.js";
import { expectApprox } from "../helpers.js";

function points1(): VirtualLayout {
  const lay = new VirtualLayout();
  lay.addPoint([-1, -2, -3]);
  lay.addPoint([4, 5, 6]);
  return lay;
}

function entitiesOf(lay: VirtualLayout): DXFEntity[] {
  return [...(lay as unknown as Iterable<DXFEntity>)];
}

function expectVec(actual: Iterable<number>, expected: number[]): void {
  const a = [...actual];
  for (let i = 0; i < expected.length; i++) {
    expect(a[i]).toBe(expected[i]);
  }
}

it("extend", () => {
  const box = bbox.extents(points1() as never);
  expectVec(box.extmin, [-1, -2, -3]);
  expectVec(box.extmax, [4, 5, 6]);
});

it("line", () => {
  const lay = new VirtualLayout();
  lay.addLine([0, 0], [10, 0]);
  lay.addLine([0, 1], [10, 1]);
  const box = bbox.extents(lay as never);
  expectVec(box.extmin, [0, 0, 0]);
  expectVec(box.extmax, [10, 1, 0]);
});

function solidEntities(): VirtualLayout {
  const lay = new VirtualLayout();
  lay.addSolid([...translate(square(1), [-10, -10])]);
  lay.addSolid([...translate(square(1), [10, 10])]);
  return lay;
}

function solidBlockrefs(): {
  msp: unknown;
  entities(): DXFEntity[];
} {
  const doc = newDoc();
  const blk = doc.blocks.new("Solid");
  blk.addSolid(square(1));
  const msp = doc.modelspace();
  msp.addBlockref("Solid", [-10, -10]);
  msp.addBlockref("Solid", [10, 10]);
  return { msp, entities: () => [...(msp as unknown as Iterable<DXFEntity>)] };
}

it("empty cache", () => {
  expect(new bbox.Cache().hasData).toBe(false);
});

describe("multi boxes", () => {
  const funcs: [string, typeof bbox.multiFlat][] = [
    ["multi_flat", bbox.multiFlat],
    ["multi_recursive", bbox.multiRecursive],
  ];
  for (const [fname, func] of funcs) {
    it(`entities via ${fname}`, () => {
      const box = [...func(entitiesOf(solidEntities()) as never)];
      expectVec(box[0]!.extmin, [-10, -10]);
      expectVec(box[0]!.extmax, [-9, -9]);
      expectVec(box[1]!.extmin, [10, 10]);
      expectVec(box[1]!.extmax, [11, 11]);
    });
    it(`blockrefs via ${fname}`, () => {
      const box = [...func(solidBlockrefs().entities() as never)];
      expectVec(box[0]!.extmin, [-10, -10]);
      expectVec(box[0]!.extmax, [-9, -9]);
      expectVec(box[1]!.extmin, [10, 10]);
      expectVec(box[1]!.extmax, [11, 11]);
    });
  }
});

it("cache usage without handles", () => {
  // Entities in VirtualLayouts have no handles:
  const p1 = points1();
  const cache = new bbox.Cache();
  for (let i = 0; i < 10; i++) {
    bbox.extents(p1 as never, { cache });
  }
  expect(cache.hits).toBe(0);
});

it("cache usage with uuids", () => {
  // Entities in VirtualLayouts have no handles:
  const p1 = points1();
  const cache = new bbox.Cache(true);
  for (let i = 0; i < 10; i++) {
    bbox.extents(p1 as never, { cache });
  }
  expect(cache.hits).toBe(18);
});

describe("cache usage for flat multi boxes", () => {
  const mspSolids = solidBlockrefs();
  const funcs: [string, (e: never, o?: never) => Iterable<unknown>][] = [
    ["multi_flat", bbox.multiFlat as never],
    ["extents", ((e: never, o: never) => [bbox.extents(e, o)]) as never],
  ];
  for (const [fname, func] of funcs) {
    it(fname, () => {
      const cache = new bbox.Cache();
      for (let i = 0; i < 10; i++) {
        [...func(mspSolids.entities() as never, { cache } as never)];
      }
      // This works because flat processing has not to yield bounding boxes for
      // sub entities, caching top level bounding boxes works well.
      expect(cache.misses).toBe(2 + 2); // first 2xINSERT, 2xSOLID in INSERT
      expect(cache.hits).toBe(9 * 2); // 9 x 2xINSERT
    });
  }
});

it("cache usage for recreation on the fly", () => {
  const mspSolids = solidBlockrefs();
  const cache = new bbox.Cache(true);
  for (let i = 0; i < 10; i++) {
    [...bbox.multiRecursive(mspSolids.entities() as never, { cache })];
  }
  // This does not work well, because recursive processing has to yield the
  // bounding boxes for all sub entities. These sub entities are created on the
  // fly for every call and do not have a handle and always get a new UUID.
  // The INSERT entity, which has a handle, gets no own bounding box and is
  // therefore not cached.
  expect(cache.misses).toBe(20);
  expect(cache.hits).toBe(0);
});

describe("cache usage for reused virtual entities", () => {
  const mspSolids = solidBlockrefs();
  const funcs: [string, (e: never, o?: never) => Iterable<unknown>][] = [
    ["multi_flat", bbox.multiFlat as never],
    ["extents", ((e: never, o: never) => [bbox.extents(e, o)]) as never],
    ["multi_recursive", bbox.multiRecursive as never],
  ];
  for (const [fname, func] of funcs) {
    it(fname, () => {
      const cache = new bbox.Cache();
      // Create flat entity structure by yourself, so that virtual entities are
      // only created once:
      const entities = [
        ...disassemble.recursiveDecompose(mspSolids.entities() as never),
      ];
      for (let i = 0; i < 10; i++) {
        [...func(entities as never, { cache } as never)];
      }
      expect([20, 40]).toContain(cache.misses);
      expect(cache.hits).toBe(0);
    });
  }
});

describe("cache usage with uuids for reused virtual entities", () => {
  const mspSolids = solidBlockrefs();
  const funcs: [string, (e: never, o?: never) => Iterable<unknown>][] = [
    ["multi_flat", bbox.multiFlat as never],
    ["extents", ((e: never, o: never) => [bbox.extents(e, o)]) as never],
    ["multi_recursive", bbox.multiRecursive as never],
  ];
  for (const [fname, func] of funcs) {
    it(fname, () => {
      const cache = new bbox.Cache(true);
      const entities = [
        ...disassemble.recursiveDecompose(mspSolids.entities() as never),
      ];
      for (let i = 0; i < 10; i++) {
        [...func(entities as never, { cache } as never)];
      }
      expect([2, 4]).toContain(cache.misses);
      expect(cache.hits).toBe(18);
    });
  }
});

function circleLayout(): VirtualLayout {
  const lay = new VirtualLayout();
  lay.addCircle([0, 0], 100);
  return lay;
}

it("fast bounding box calculation", () => {
  const box = bbox.extents(circleLayout() as never, { fast: true });
  expectVec(box.extmin, [-100, -100]);
  expectVec(box.extmax, [100, 100]);
});

it("precise bounding box calculation", () => {
  const box = bbox.extents(circleLayout() as never, { fast: false });
  expectVec(box.extmin, [-100, -100]);
  expectVec(box.extmax, [100, 100]);
});

// referenced to silence unused import in some configs
void expectApprox;
