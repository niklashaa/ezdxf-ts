// Copyright (c) 2010-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/hdrvars.py — header variable tag factories. See
// CONVENTIONS.md.
import { DXFVertex, DXFTag, castTagValue } from "./types.js";
export function SingleValue(value, code = 1) {
    return new DXFTag(code, castTagValue(code, value));
}
export function Point2D(value) {
    // PORT: upstream indexes `value[0], value[1]`; a too-short sequence raises
    // Python IndexError → RangeError here (HeaderSection.__setitem__ maps it to
    // DXFValueError). JS array indexing would otherwise yield `undefined`.
    // Materialise first so a Vec2/Vec3 (iterable but not index-subscriptable in
    // TS, unlike upstream's subscriptable Vec) is accepted like a plain sequence.
    const arr = Array.from(value);
    if (arr.length < 2)
        throw new RangeError("tuple index out of range");
    return new DXFVertex(10, [arr[0], arr[1]]);
}
export function Point3D(value) {
    // PORT: upstream indexes `value[0], value[1], value[2]`; see Point2D note.
    const arr = Array.from(value);
    if (arr.length < 3)
        throw new RangeError("tuple index out of range");
    return new DXFVertex(10, [arr[0], arr[1], arr[2]]);
}
/**
 * PORT: upstream `HeaderVarDef` is a `typing.NamedTuple`. Modelled here as a
 * class with named fields; `factory` is any callable and `default` is optional.
 */
export class HeaderVarDef {
    name;
    code;
    factory;
    mindxf;
    maxdxf;
    priority;
    // PORT: `default` is a reserved word in a constructor parameter-property
    // position, so the field is declared explicitly and assigned in the body.
    default;
    constructor(name, code, factory, mindxf, maxdxf, priority, defaultValue = null) {
        this.name = name;
        this.code = code;
        this.factory = factory;
        this.mindxf = mindxf;
        this.maxdxf = maxdxf;
        this.priority = priority;
        this.default = defaultValue;
    }
}
