//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/abstract.py — the unified low-level query/build interface
// shared by the SAT (text) and SAB (binary) formats.

import { NULL_PTR_NAME, MIN_EXPORT_VERSION } from "./const.js";
import { AcisHeader } from "./hdr.js";
import type { Vec3 } from "../math/vector.js";
import type { AcisEntity } from "./entities.js";

/** Unified query interface for SAT and SAB data. */
export abstract class AbstractEntity {
  name!: string;
  id = -1;

  toString(): string {
    return `${this.name}`;
  }

  /** Returns ``true`` if this entity is the ``NULL_PTR`` entity. */
  get isNullPtr(): boolean {
    return this.name === NULL_PTR_NAME;
  }
}

/**
 * Data loading interface to create high level AcisEntity data from low level
 * AbstractEntity representation.
 */
export abstract class DataLoader {
  version: number = MIN_EXPORT_VERSION;

  abstract hasData(): boolean;

  /**
   * There are sometimes additional int values in SAB files which are not
   * present in SAT files, maybe reference counters e.g. vertex, coedge.
   */
  abstract readInt(skipSat?: number): number;

  abstract readDouble(): number;

  abstract readInterval(): number;

  abstract readVec3(): [number, number, number];

  abstract readBool(trueStr: string, falseStr: string): boolean;

  abstract readStr(): string;

  abstract readPtr(): AbstractEntity;

  abstract readTransform(): number[];
}

export abstract class DataExporter {
  version: number = MIN_EXPORT_VERSION;

  /**
   * There are sometimes additional int values in SAB files which are not
   * present in SAT files, maybe reference counters e.g. vertex, coedge.
   */
  abstract writeInt(value: number, skipSat?: boolean): void;

  abstract writeDouble(value: number): void;

  abstract writeInterval(value: number): void;

  abstract writeLocVec3(value: Vec3): void;

  abstract writeDirVec3(value: Vec3): void;

  abstract writeBool(value: boolean, trueStr: string, falseStr: string): void;

  abstract writeStr(value: string): void;

  abstract writeLiteralStr(value: string): void;

  abstract writePtr(entity: AcisEntity): void;

  abstract writeTransform(data: string[]): void;
}

export abstract class AbstractBuilder<T extends AbstractEntity> {
  header!: AcisHeader;
  bodies!: T[];
  entities!: T[];

  reorderRecords(): void {
    if (this.entities.length === 0) {
      return;
    }
    const header: T[] = [];
    const entities: T[] = [];
    for (const e of this.entities) {
      if (e.name === "body") {
        header.push(e);
      } else if (e.name === "asmheader") {
        header.unshift(e); // has to be the first record
      } else {
        entities.push(e);
      }
    }
    this.entities = header.concat(entities);
  }

  resetIds(start = 0): void {
    let num = start;
    for (const entity of this.entities) {
      entity.id = num;
      num += 1;
    }
  }

  clearIds(): void {
    for (const entity of this.entities) {
      entity.id = -1;
    }
  }
}

export abstract class EntityExporter<T extends AbstractEntity> {
  header: AcisHeader;
  version: number;
  // PORT: Python keys `_exported_entities` by `id(entity)`; a Map keyed by the
  // entity object itself preserves the same object-identity semantics and
  // insertion order (used by export_records()).
  protected _exportedEntities: Map<AcisEntity, T> = new Map();

  constructor(header: AcisHeader) {
    this.header = header;
    this.version = header.version;
    if (this.header.hasAsmHeader) {
      this.export(this.header.asmHeader());
    }
  }

  exportRecords(): T[] {
    return [...this._exportedEntities.values()];
  }

  abstract makeRecord(entity: AcisEntity): T;

  abstract makeDataExporter(record: T): DataExporter;

  getRecord(entity: AcisEntity): T {
    // assert not entity.is_none
    return this._exportedEntities.get(entity)!;
  }

  export(entity: AcisEntity): void {
    if (entity.isNone) {
      throw new TypeError("invalid NONE_REF entity given");
    }
    this._makeAllRecords(entity);
    this._exportData(entity);
  }

  private _hasRecord(entity: AcisEntity): boolean {
    return this._exportedEntities.has(entity);
  }

  private _addRecord(entity: AcisEntity, record: T): void {
    this._exportedEntities.set(entity, record);
  }

  private _makeAllRecords(entity: AcisEntity): void {
    const add = (e: AcisEntity): boolean => {
      if (!e.isNone && !this._hasRecord(e)) {
        this._addRecord(e, this.makeRecord(e));
        return true;
      }
      return false;
    };

    const entities: AcisEntity[] = [entity];
    while (entities.length) {
      const nextEntity = entities.shift()!;
      add(nextEntity);
      for (const subEntity of nextEntity.entities()) {
        if (add(subEntity)) {
          entities.push(subEntity);
        }
      }
    }
  }

  private _exportData(entity: AcisEntity): void {
    const done = new Set<AcisEntity>();
    const exportRecord = (e: AcisEntity): boolean => {
      if (!done.has(e)) {
        done.add(e);
        const record = this.getRecord(e);
        if (!e.attributes.isNone) {
          // record.attributes on the low-level SatEntity/SabEntity
          (record as unknown as { attributes: T }).attributes = this.getRecord(
            e.attributes,
          );
        }
        e.export(this.makeDataExporter(record));
        return true;
      }
      return false;
    };

    const entities: AcisEntity[] = [entity];
    while (entities.length) {
      const nextEntity = entities.shift()!;
      exportRecord(nextEntity);
      for (const subEntity of nextEntity.entities()) {
        if (exportRecord(subEntity)) {
          entities.push(subEntity);
        }
      }
    }
  }
}
