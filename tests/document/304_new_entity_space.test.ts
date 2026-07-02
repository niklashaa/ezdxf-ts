// Port of upstream/tests/test_03_dxf_layouts/test_304_new_entity_space.py
// Copyright (c) 2019-2020, Manfred Moitzi
// License: MIT License
//
// PORT — `Entity` mockup: upstream uses a bare duck-typed object exposing only
// `value` and `is_alive`; EntitySpace touches just `isAlive` here, so the fake
// is cast to `DXFEntity` for the typed container. Python membership/indexing map
// to methods: `e in space` → `[...space].includes(e)`, `space[3]` → `space.at(3)`.

import { describe, it, expect, beforeEach } from "vitest";
import { EntitySpace } from "../../src/entitydb.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

class Entity {
  value: number;
  isAlive = true;
  constructor(value: number) {
    this.value = value;
  }
}

const asEntity = (e: Entity): DXFEntity => e as unknown as DXFEntity;

let space: EntitySpace;
beforeEach(() => {
  space = new EntitySpace([1, 4, 5, 6, 76, -4, 7].map((p) => asEntity(new Entity(p))));
});

describe("EntitySpace", () => {
  it("init", () => {
    expect(new EntitySpace().length).toBe(0);
    expect(space.length).toBe(7);
  });

  it("existence", () => {
    const e = space.at(3);
    expect([...space]).toContain(e);

    expect(space.length).toBe(7);
    (e as unknown as Entity).isAlive = false;
    expect([...space]).not.toContain(e);
    expect(space.length).toBe(7); // still 7 items

    space.purge();
    expect(space.length).toBe(6); // removed dead entities

    const e2 = asEntity(new Entity(1));
    expect([...space]).not.toContain(e2);
  });

  it("remove", () => {
    const e = space.at(3);
    space.remove(e);
    expect([...space]).not.toContain(e);

    space.clear();
    expect(space.length).toBe(0);
  });
});
