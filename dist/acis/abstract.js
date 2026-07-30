//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/abstract.py — the unified low-level query/build interface
// shared by the SAT (text) and SAB (binary) formats.
import { NULL_PTR_NAME, MIN_EXPORT_VERSION } from "./const.js";
/** Unified query interface for SAT and SAB data. */
export class AbstractEntity {
    name;
    id = -1;
    toString() {
        return `${this.name}`;
    }
    /** Returns ``true`` if this entity is the ``NULL_PTR`` entity. */
    get isNullPtr() {
        return this.name === NULL_PTR_NAME;
    }
}
/**
 * Data loading interface to create high level AcisEntity data from low level
 * AbstractEntity representation.
 */
export class DataLoader {
    version = MIN_EXPORT_VERSION;
}
export class DataExporter {
    version = MIN_EXPORT_VERSION;
}
export class AbstractBuilder {
    header;
    bodies;
    entities;
    reorderRecords() {
        if (this.entities.length === 0) {
            return;
        }
        const header = [];
        const entities = [];
        for (const e of this.entities) {
            if (e.name === "body") {
                header.push(e);
            }
            else if (e.name === "asmheader") {
                header.unshift(e); // has to be the first record
            }
            else {
                entities.push(e);
            }
        }
        this.entities = header.concat(entities);
    }
    resetIds(start = 0) {
        let num = start;
        for (const entity of this.entities) {
            entity.id = num;
            num += 1;
        }
    }
    clearIds() {
        for (const entity of this.entities) {
            entity.id = -1;
        }
    }
}
export class EntityExporter {
    header;
    version;
    // PORT: Python keys `_exported_entities` by `id(entity)`; a Map keyed by the
    // entity object itself preserves the same object-identity semantics and
    // insertion order (used by export_records()).
    _exportedEntities = new Map();
    constructor(header) {
        this.header = header;
        this.version = header.version;
        if (this.header.hasAsmHeader) {
            this.export(this.header.asmHeader());
        }
    }
    exportRecords() {
        return [...this._exportedEntities.values()];
    }
    getRecord(entity) {
        // assert not entity.is_none
        return this._exportedEntities.get(entity);
    }
    export(entity) {
        if (entity.isNone) {
            throw new TypeError("invalid NONE_REF entity given");
        }
        this._makeAllRecords(entity);
        this._exportData(entity);
    }
    _hasRecord(entity) {
        return this._exportedEntities.has(entity);
    }
    _addRecord(entity, record) {
        this._exportedEntities.set(entity, record);
    }
    _makeAllRecords(entity) {
        const add = (e) => {
            if (!e.isNone && !this._hasRecord(e)) {
                this._addRecord(e, this.makeRecord(e));
                return true;
            }
            return false;
        };
        const entities = [entity];
        while (entities.length) {
            const nextEntity = entities.shift();
            add(nextEntity);
            for (const subEntity of nextEntity.entities()) {
                if (add(subEntity)) {
                    entities.push(subEntity);
                }
            }
        }
    }
    _exportData(entity) {
        const done = new Set();
        const exportRecord = (e) => {
            if (!done.has(e)) {
                done.add(e);
                const record = this.getRecord(e);
                if (!e.attributes.isNone) {
                    // record.attributes on the low-level SatEntity/SabEntity
                    record.attributes = this.getRecord(e.attributes);
                }
                e.export(this.makeDataExporter(record));
                return true;
            }
            return false;
        };
        const entities = [entity];
        while (entities.length) {
            const nextEntity = entities.shift();
            exportRecord(nextEntity);
            for (const subEntity of nextEntity.entities()) {
                if (exportRecord(subEntity)) {
                    entities.push(subEntity);
                }
            }
        }
    }
}
