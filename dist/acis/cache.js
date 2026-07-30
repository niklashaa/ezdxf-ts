// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/acis/cache.py — caches ACIS bodies created from SAT/SAB data.
//
// PORT: Python `hash()` of strings is process-randomized and not portable. The
// cache only needs a stable, low-collision hash keyed by content, so `hashData`
// uses an FNV-1a variant; empty string / empty bytes hash to 0 (matching
// CPython), and the empty tuple hashes to a fixed non-zero constant (like
// CPython's `hash(())`), which the upstream tests assert.
import { load } from "./entities.js";
import { Body as DxfBody } from "../entities/acis.js";
const NO_BODIES = [];
// FNV-1a 32-bit offset basis / prime.
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;
// A fixed non-zero stand-in for CPython's hash(()).
const EMPTY_TUPLE_HASH = 0x345678;
function fnvBytes(bytes, seed = FNV_OFFSET) {
    let h = seed >>> 0;
    for (let i = 0; i < bytes.length; i++) {
        h ^= bytes[i];
        h = Math.imul(h, FNV_PRIME) >>> 0;
    }
    return h >>> 0;
}
function fnvStr(s, seed = FNV_OFFSET) {
    return fnvBytes(new TextEncoder().encode(s), seed);
}
function isEmpty(data) {
    if (typeof data === "string")
        return data.length === 0;
    if (data instanceof Uint8Array)
        return data.length === 0;
    return data.length === 0;
}
export class AcisCache {
    _entries = new Map();
    hits = 0;
    misses = 0;
    static hashData(data) {
        if (typeof data === "string") {
            if (data.length === 0)
                return 0;
            return fnvStr(data);
        }
        if (data instanceof Uint8Array) {
            if (data.length === 0)
                return 0;
            return fnvBytes(data);
        }
        // readonly string[] (Python list/tuple)
        if (data.length === 0) {
            return EMPTY_TUPLE_HASH;
        }
        // Fold element hashes with a per-element separator to keep the tuple
        // boundaries significant.
        let h = FNV_OFFSET;
        for (const s of data) {
            h = fnvStr(s, h);
            h = (Math.imul(h, FNV_PRIME) ^ 0x2c) >>> 0;
        }
        return h >>> 0;
    }
    get length() {
        return this._entries.size;
    }
    getBodies(data) {
        if (isEmpty(data)) {
            return NO_BODIES;
        }
        const hashValue = AcisCache.hashData(data);
        const bodies = this._entries.get(hashValue);
        if (bodies !== undefined) {
            this.hits += 1;
            return bodies;
        }
        this.misses += 1;
        const loaded = load(data);
        this._entries.set(hashValue, loaded);
        return loaded;
    }
    fromDxfEntity(entity) {
        if (!(entity instanceof DxfBody)) {
            return NO_BODIES;
        }
        return this.getBodies(entity.acisData);
    }
}
