// PORT: stub — real port in phase 5 (ezdxf/query.py).
//
// Minimal `EntityQuery` result container: stores the entity list and is
// iterable, enough to type `explode()` / query-returning signatures. The query
// string parser, attribute selection, and set operations land in phase 5.

// PORT: provisional — the real `DXFEntity` lands with dxfentity.ts (phase 3).
type DXFEntity = unknown;

export class EntityQuery implements Iterable<DXFEntity> {
  entities: DXFEntity[];

  constructor(entities?: Iterable<DXFEntity> | null, _query: string = "*") {
    this.entities = entities == null ? [] : [...entities];
  }

  get length(): number {
    return this.entities.length;
  }

  [Symbol.iterator](): IterableIterator<DXFEntity> {
    return this.entities[Symbol.iterator]();
  }
}
