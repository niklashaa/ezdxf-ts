// Ported from ezdxf/tests/test_08_addons/test_816_bin_packing.py
//
// PORT notes:
// - The SMALLER_FIRST / BIGGER_FIRST example tests are fully deterministic
//   (sort + pack, no RNG) and keep their exact expected fill ratios/volumes —
//   they are the correctness oracle for the packing geometry.
// - `shuffle_pack` consumes randomness; a seeded `LCGRandom` is threaded through
//   the packer for determinism, and the assertion stays structural (fill ratio
//   > 0), exactly as upstream.
import { describe, it, expect } from "vitest";
import { expectApprox } from "../helpers.js";
import { LCGRandom, Random } from "../../src/addons/rng.js";
import {
  Packer,
  Box,
  Bin,
  Item,
  FlatItem,
  RotationType,
  PickStrategy,
  shufflePack,
  packItemSubset,
  type AbstractPacker,
} from "../../src/addons/binpacking.js";

type BinSpec = [string, number, number, number, number];

const SMALL_ENVELOPE: BinSpec = ["small-envelope", 11.5, 6.125, 0.25, 10];
const LARGE_ENVELOPE: BinSpec = ["large-envelope", 15.0, 12.0, 0.75, 15];
const SMALL_BOX: BinSpec = ["small-box", 8.625, 5.375, 1.625, 70.0];
const MEDIUM_BOX: BinSpec = ["medium-box", 11.0, 8.5, 5.5, 70.0];
const MEDIUM_BOX2: BinSpec = ["medium-box-2", 13.625, 11.875, 3.375, 70.0];
const LARGE_BOX: BinSpec = ["large-box", 12.0, 12.0, 5.5, 70.0];
const LARGE_BOX2: BinSpec = ["large-box-2", 23.6875, 11.75, 3.0, 70.0];

function makePacker(rng?: Random): Packer {
  const packer = new Packer(rng);
  packer.addItem("50g [powder 1]", 3.937, 1.9685, 1.9685, 1);
  packer.addItem("50g [powder 2]", 3.937, 1.9685, 1.9685, 2);
  packer.addItem("50g [powder 3]", 3.937, 1.9685, 1.9685, 3);
  packer.addItem("250g [powder 4]", 7.874, 3.937, 1.9685, 4);
  packer.addItem("250g [powder 5]", 7.874, 3.937, 1.9685, 5);
  packer.addItem("250g [powder 6]", 7.874, 3.937, 1.9685, 6);
  packer.addItem("250g [powder 7]", 7.874, 3.937, 1.9685, 7);
  packer.addItem("250g [powder 8]", 7.874, 3.937, 1.9685, 8);
  packer.addItem("250g [powder 9]", 7.874, 3.937, 1.9685, 9);
  return packer;
}

function pack(packer: Packer, box: BinSpec, pick: PickStrategy): Bin {
  packer.addBin(...box);
  packer.pack(pick);
  return packer.bins[0]!;
}

it("single bin single item", () => {
  const packer = new Packer();
  const box = packer.addBin("B0", 1, 1, 1);
  packer.addItem("I0", 1, 1, 1, 1);
  packer.pack();
  expect(box.items.length).toBe(1);
  expect(packer.unfittedItems.length).toBe(0);
});

it.each([
  [3, 1, 1],
  [1, 3, 1],
  [1, 1, 3],
])("single bin multiple items (%i x %i x %i)", (w, h, d) => {
  const packer = new Packer();
  const box = packer.addBin("B0", w, h, d);
  for (let index = 0; index < Math.max(w, h, d); index++) {
    packer.addItem(`I${index}`, 1, 1, 1, 1);
  }
  packer.pack();
  expect(box.items.length).toBe(3);
  expect(packer.unfittedItems.length).toBe(0);
});

it("single bin different sized items", () => {
  const packer = new Packer();
  const box = packer.addBin("B0", 3, 3, 1);
  packer.addItem("I0", 1, 1, 1, 1);
  packer.addItem("I1", 2, 1, 1, 1);
  packer.addItem("I2", 3, 1, 1, 1);
  packer.pack();
  expect(box.items.length).toBe(3);
  expect(packer.unfittedItems.length).toBe(0);
});

it("empty packer", () => {
  const packer = new Packer();
  expect(packer.getCapacity()).toBe(0.0);
  expect(packer.getTotalVolume()).toBe(0.0);
  expect(packer.getTotalWeight()).toBe(0.0);
  expect(packer.getFillRatio()).toBe(0.0);
  expect(packer.unfittedItems.length).toBe(0);
});

it("empty box", () => {
  const box = new Box("box", 1, 1, 1);
  expect(box.getCapacity()).toBe(1.0);
  expect(box.getFillRatio()).toBe(0.0);
});

it("cannot create zero sized box", () => {
  expect(() => new Box("box", 0, 2, 3)).toThrow();
  expect(() => new Box("box", 1, 0, 3)).toThrow();
  expect(() => new Box("box", 1, 2, 0)).toThrow();
});

it("forced zero sized box", () => {
  const box = new Box("box", 1, 2, 3);
  box.width = 0;
  expect(box.getCapacity()).toBe(0.0);
  expect(box.getFillRatio()).toBe(0.0);
});

describe("TestExampleSmallerFirst", () => {
  const packSmaller = (packer: Packer, box: BinSpec): Bin =>
    pack(packer, box, PickStrategy.SMALLER_FIRST);

  it.each([SMALL_ENVELOPE, LARGE_ENVELOPE, SMALL_BOX])(
    "small bins %s",
    (...box: BinSpec) => {
      const b0 = packSmaller(makePacker(), box);
      expect(b0.items.length).toBe(0);
      expect(b0.getTotalWeight()).toBe(0);
      expect(b0.getTotalVolume()).toBe(0.0);
      expect(b0.getFillRatio()).toBe(0.0);
    },
  );

  it("medium box", () => {
    const b0 = packSmaller(makePacker(), MEDIUM_BOX);
    expect(b0.items.length).toBe(6);
    expect(b0.getTotalWeight()).toBe(21);
    expectApprox(b0.getTotalVolume(), 228.83766732374997);
    expectApprox(b0.getFillRatio(), 0.44499303320126393);
  });

  it("medium box2", () => {
    const b0 = packSmaller(makePacker(), MEDIUM_BOX2);
    expect(b0.items.length).toBe(6);
    expect(b0.getTotalWeight()).toBe(21);
    expectApprox(b0.getTotalVolume(), 228.83766732374997);
    expectApprox(b0.getFillRatio(), 0.4190671376138204);
  });

  it("large box", () => {
    const b0 = packSmaller(makePacker(), LARGE_BOX);
    expect(b0.items.length).toBe(9);
    expect(b0.getTotalWeight()).toBe(45);
    expectApprox(b0.getTotalVolume(), 411.90780118274995);
    expectApprox(b0.getFillRatio(), 0.5200856075539773);
  });

  it("large box2", () => {
    const b0 = packSmaller(makePacker(), LARGE_BOX2);
    expect(b0.items.length).toBe(9);
    expect(b0.getTotalWeight()).toBe(45);
    expectApprox(b0.getTotalVolume(), 411.90780118274995);
    expectApprox(b0.getFillRatio(), 0.4933119870449671);
  });
});

describe("TestExampleBiggerFirst", () => {
  const packBigger = (packer: Packer, box: BinSpec): Bin =>
    pack(packer, box, PickStrategy.BIGGER_FIRST);

  it.each([SMALL_ENVELOPE, LARGE_ENVELOPE, SMALL_BOX])(
    "small bins %s",
    (...box: BinSpec) => {
      const b0 = packBigger(makePacker(), box);
      expect(b0.items.length).toBe(0);
      expect(b0.getTotalWeight()).toBe(0);
      expect(b0.getTotalVolume()).toBe(0.0);
      expect(b0.getFillRatio()).toBe(0.0);
    },
  );

  it("medium box", () => {
    const b0 = packBigger(makePacker(), MEDIUM_BOX);
    expect(b0.items.length).toBe(5);
    expect(b0.getTotalWeight()).toBe(30);
    expectApprox(b0.getTotalVolume(), 305.116889765);
    expectApprox(b0.getFillRatio(), 0.593324044268352);
  });

  it("medium box2", () => {
    const b0 = packBigger(makePacker(), MEDIUM_BOX2);
    expect(b0.items.length).toBe(6);
    expect(b0.getTotalWeight()).toBe(25);
    expectApprox(b0.getTotalVolume(), 274.6052007884999);
    expectApprox(b0.getFillRatio(), 0.5028805651365844);
  });

  it("large box", () => {
    const b0 = packBigger(makePacker(), LARGE_BOX);
    expect(b0.items.length).toBe(9);
    expect(b0.getTotalWeight()).toBe(45);
    expectApprox(b0.getTotalVolume(), 411.90780118274995);
    expectApprox(b0.getFillRatio(), 0.5200856075539773);
  });

  it("large box2", () => {
    const b0 = packBigger(makePacker(), LARGE_BOX2);
    expect(b0.items.length).toBe(9);
    expect(b0.getTotalWeight()).toBe(45);
    expectApprox(b0.getTotalVolume(), 411.90780118274995);
    expectApprox(b0.getFillRatio(), 0.4933119870449671);
  });
});

describe("copy item", () => {
  const items = (): Item[] => [
    new Item([1, 2, 3], 1, 2, 3, 4),
    new FlatItem([1, 2, 3], 1, 2, 4),
  ];
  it.each(items())("copies %s", (item) => {
    expect(item.bbox).not.toBeNull(); // trigger bounding box update
    const item2 = item.copy();
    expect(item.payload).toBe(item2.payload); // same object reference
    expect(item.getDimension()).toEqual(item2.getDimension());
    expect(item.position).toEqual(item2.position);
    expect(item.weight).toBe(item2.weight);
    expect(item.bbox).toBe(item2.bbox);
  });
});

describe("TestItemTransformation", () => {
  const makeItem = (): Item => {
    const i = new Item("box", 2, 3, 4);
    i.position = [3, 2, 1]; // target location
    return i;
  };

  it("whd rotation", () => {
    const item = makeItem();
    item.rotationType = RotationType.WHD;
    const m = item.getTransformation();
    expect(m.transform([0, 0, 0]).isclose([3, 2, 1])).toBe(true);
  });

  it("hwd rotation", () => {
    const item = makeItem();
    item.rotationType = RotationType.HWD;
    const m = item.getTransformation();
    expect(m.transform([0, 0, 0]).isclose([6, 2, 1])).toBe(true);
  });

  it("hdw rotation", () => {
    const item = makeItem();
    item.rotationType = RotationType.HDW;
    const m = item.getTransformation();
    expect(m.transform([0, 0, 0]).isclose([6, 6, 1])).toBe(true);
  });

  it("dhw rotation", () => {
    const item = makeItem();
    item.rotationType = RotationType.DHW;
    const m = item.getTransformation();
    expect(m.transform([0, 0, 0]).isclose([7, 2, 1])).toBe(true);
  });

  it("dwh rotation", () => {
    const item = makeItem();
    item.rotationType = RotationType.DWH;
    const m = item.getTransformation();
    expect(m.transform([0, 0, 0]).isclose([3, 2, 1])).toBe(true);
  });

  it("wdh rotation", () => {
    const item = makeItem();
    item.rotationType = RotationType.WDH;
    const m = item.getTransformation();
    expect(m.transform([0, 0, 0]).isclose([3, 6, 1])).toBe(true);
  });
});

it("copy box", () => {
  const box = new Box("NAME", 1, 2, 3, 4);
  box.items = [1, 2, 3] as unknown as Item[];
  (box as unknown as { unfitted_items: unknown }).unfitted_items = [4, 5, 6];
  const box2 = box.copy();

  expect(box.name).toBe(box2.name);
  expect(box.width).toBe(box2.width);
  expect(box.height).toBe(box2.height);
  expect(box.maxWeight).toBe(box2.maxWeight);
  expect(box.items).not.toBe(box2.items); // expected shallow copy
});

it("copy packer", () => {
  const packer = makePacker();
  const packer2 = packer.copy();
  expect(packer.bins).not.toBe(packer2.bins); // expected shallow copy
  expect(packer.bins.length).toBe(packer2.bins.length);
  expect(packer.items).not.toBe(packer2.items); // expected shallow copy
  expect(packer.items.length).toBe(packer2.items.length);
});

it("cannot copy packed packer", () => {
  const packer = makePacker();
  packer.pack(PickStrategy.BIGGER_FIRST);
  expect(() => packer.copy()).toThrow(TypeError);
});

it("cannot copy packer with non empty bins", () => {
  const packer = makePacker();
  const box = new Bin(...LARGE_BOX);
  packer.appendBin(box);
  box.items.push(0 as unknown as Item);
  expect(() => packer.copy()).toThrow(TypeError);
});

it("cannot append bins to packed packer", () => {
  const packer = makePacker();
  packer.pack(PickStrategy.BIGGER_FIRST);
  expect(() => packer.appendBin(new Bin(...LARGE_BOX))).toThrow(TypeError);
});

it("cannot append non empty bins", () => {
  const packer = makePacker();
  const box = new Bin(...LARGE_BOX);
  box.items.push(0 as unknown as Item);
  expect(() => packer.appendBin(box)).toThrow(TypeError);
});

it("cannot append items to packed packer", () => {
  const packer = makePacker();
  packer.pack(PickStrategy.BIGGER_FIRST);
  expect(() => packer.appendItem(new Item(0, 0, 0, 0))).toThrow(TypeError);
});

it("random shuffle interface", () => {
  // PORT: seeded LCGRandom threaded through the packer for determinism; the
  // assertion stays structural (fill ratio > 0) like upstream.
  const packer = makePacker(new LCGRandom(42));
  packer.addBin(...LARGE_BOX2);
  const best: AbstractPacker = shufflePack(packer, 2);
  expect(best.getFillRatio()).toBeGreaterThan(0.0);
});

it("random shuffle raises exception for invalid attempts", () => {
  const packer = makePacker();
  expect(() => shufflePack(packer, 0)).toThrow();
});

it("pack item subset", () => {
  const packer = makePacker();
  packer.addBin(...LARGE_BOX);
  packItemSubset(packer, [0, 1, 1, 1]);
  expect(packer.bins[0]!.length).toBe(3);
  expect(packer.getTotalWeight()).toBe(9);
  expect(packer.unfittedItems.length).toBe(6);
});
