//  Copyright (c) 2023-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/transform.py — the transform API: transform whole entity
// collections in place (`inplace`), as virtual copies (`copies`), the
// convenience helpers (`translate`/`scale`/`*_rotate`), and the
// move-into-anonymous-block fallback (`transform_entity_by_blockref`).
// See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * The exported enum is named `Error` (matches upstream `__all__`); it shadows
//   the JS `Error` constructor inside this module, so the global is reached via
//   `globalThis.Error` where needed.
// * Python `except (AttributeError, NotImplementedError)` → a missing
//   `transform` method (AttributeError) is checked up front with a `typeof`
//   guard; the base `DXFGraphic.transform` throws `Error("NotImplementedError")`
//   which is matched by message.
// * `Logger.Entry` (a NamedTuple) → the `Entry` class; `Logger.purge` removes by
//   object identity (splice on `indexOf`), the entries handed to it are the very
//   objects previously added.
// * `apply_temporary_transformations` (not in `__all__`) keeps its behavior via
//   a duck-typed `temporaryTransformation()` check (the ACIS entities that
//   implement it are a phase-6 port).
import { Matrix44, Vec3, NonUniformScalingError, InsertTransformationError, } from "./math/index.js";
import { isGraphicEntity } from "./entities/dxfgfx.js";
import { Circle } from "./entities/circle.js";
import { LWPolyline } from "./entities/lwpolyline.js";
import { Polyline } from "./entities/polyline.js";
import { Ellipse } from "./entities/ellipse.js";
import { default_copy, CopyNotSupported } from "./entities/copy.js";
export const MIN_SCALING_FACTOR = 1e-12;
export var Error;
(function (Error) {
    Error[Error["NONE"] = 0] = "NONE";
    Error[Error["TRANSFORMATION_NOT_SUPPORTED"] = 1] = "TRANSFORMATION_NOT_SUPPORTED";
    Error[Error["COPY_NOT_SUPPORTED"] = 2] = "COPY_NOT_SUPPORTED";
    Error[Error["NON_UNIFORM_SCALING_ERROR"] = 3] = "NON_UNIFORM_SCALING_ERROR";
    Error[Error["INSERT_TRANSFORMATION_ERROR"] = 4] = "INSERT_TRANSFORMATION_ERROR";
    Error[Error["VIRTUAL_ENTITY_NOT_SUPPORTED"] = 5] = "VIRTUAL_ENTITY_NOT_SUPPORTED";
})(Error || (Error = {}));
export class Entry {
    error;
    message;
    entity;
    constructor(error, message, entity) {
        this.error = error;
        this.message = message;
        this.entity = entity;
    }
}
export class Logger {
    _entries = [];
    /** Returns the error entry at `index`. */
    at(index) {
        return this._entries[index];
    }
    /** Iterates over all error entries. */
    [Symbol.iterator]() {
        return this._entries[Symbol.iterator]();
    }
    /** Returns the count of error entries. */
    get length() {
        return this._entries.length;
    }
    add(error, message, entity) {
        this._entries.push(new Entry(error, message, entity));
    }
    /** Returns all error messages as list of strings. */
    messages() {
        return this._entries.map((entry) => entry.message);
    }
    purge(entries) {
        for (const entry of entries) {
            const index = this._entries.indexOf(entry);
            if (index !== -1) {
                this._entries.splice(index, 1);
            }
        }
    }
}
function isNotImplemented(e) {
    return e instanceof globalThis.Error && e.message === "NotImplementedError";
}
function _inplace(entities, m) {
    const log = new Logger();
    for (const entity of entities) {
        if (!entity.isAlive) {
            continue;
        }
        const transformFn = entity.transform;
        if (typeof transformFn !== "function") {
            log.add(Error.TRANSFORMATION_NOT_SUPPORTED, `${entity.toString()} entity does not support transformation`, entity);
            continue;
        }
        try {
            transformFn.call(entity, m);
        }
        catch (e) {
            if (isNotImplemented(e)) {
                log.add(Error.TRANSFORMATION_NOT_SUPPORTED, `${entity.toString()} entity does not support transformation`, entity);
            }
            else if (e instanceof NonUniformScalingError) {
                log.add(Error.NON_UNIFORM_SCALING_ERROR, `${entity.toString()} entity does not support non-uniform scaling`, entity);
            }
            else if (e instanceof InsertTransformationError) {
                log.add(Error.INSERT_TRANSFORMATION_ERROR, `${entity.toString()} entity can not represent a non-orthogonal target coordinate system`, entity);
            }
            else {
                throw e;
            }
        }
    }
    return log;
}
/**
 * Transforms the given `entities` in place by the transformation matrix `m`,
 * non-uniform scaling is supported. Circular arcs are converted into ellipses
 * to perform non-uniform scaling. Errors are logged, not raised.
 */
export function inplace(entities, m) {
    const log = _inplace(entities, m);
    const errors = [];
    for (const entry of log) {
        if (entry.error !== Error.NON_UNIFORM_SCALING_ERROR) {
            continue;
        }
        const entity = entry.entity;
        if (entity.isVirtual) {
            errors.push(entry);
            log.add(Error.VIRTUAL_ENTITY_NOT_SUPPORTED, `non-uniform scaling is not supported for virtual entity ${entity.toString()}`, entity);
            continue;
        }
        if (entity instanceof Circle) {
            // CIRCLE, ARC
            errors.push(entry);
            const ellipse = entity.toEllipse(true);
            ellipse.transform(m);
        }
        else if (entity instanceof LWPolyline || entity instanceof Polyline) {
            // has bulges (circular arcs)
            errors.push(entry);
            for (let subEntity of entity.explode()) {
                if (subEntity instanceof Circle) {
                    subEntity = subEntity.toEllipse();
                }
                subEntity.transform(m);
            }
        }
        // else: NON_UNIFORM_SCALING_ERROR stays unchanged
    }
    log.purge(errors);
    return log;
}
/**
 * Copy entities and transform them by matrix `m`. Does not raise; ignores all
 * entities that cannot be copied or transformed. Just copies the input entities
 * if matrix `m` is undefined.
 */
export function copies(entities, m) {
    const log = new Logger();
    let clones = _copyEntities(entities, log);
    if (m instanceof Matrix44) {
        clones = _transformClones(clones, m, log);
    }
    return [log, clones];
}
function _copyEntities(entities, log) {
    const clones = [];
    for (const entity of entities) {
        if (!entity.isAlive) {
            continue;
        }
        try {
            const clone = entity.copy(default_copy);
            clones.push(clone);
        }
        catch (e) {
            if (e instanceof CopyNotSupported) {
                log.add(Error.COPY_NOT_SUPPORTED, `${entity.toString()} entity does not support copy`, entity);
            }
            else {
                throw e;
            }
        }
    }
    return clones;
}
// Sentinel used to mirror upstream `_scale_non_uniform` raising `TypeError` for
// an entity type it can not scale non-uniformly.
class ScaleTypeError extends globalThis.Error {
}
function _transformClones(clones, m, log) {
    const entities = [];
    for (const entity of clones) {
        try {
            entity.transform(m);
        }
        catch (e) {
            if (isNotImplemented(e) || typeof entity.transform !== "function") {
                log.add(Error.TRANSFORMATION_NOT_SUPPORTED, `${entity.toString()} entity does not support transformation`, entity);
                continue;
            }
            else if (e instanceof InsertTransformationError) {
                log.add(Error.INSERT_TRANSFORMATION_ERROR, `${entity.toString()} entity can not represent a non-orthogonal target coordinate system`, entity);
                continue;
            }
            else if (e instanceof NonUniformScalingError) {
                try {
                    for (const sub of _scaleNonUniform(entity, m)) {
                        entities.push(sub);
                    }
                }
                catch (te) {
                    if (te instanceof ScaleTypeError) {
                        log.add(Error.NON_UNIFORM_SCALING_ERROR, `${entity.toString()} entity does not support non-uniform scaling`, entity);
                    }
                    else {
                        throw te;
                    }
                }
                continue;
            }
            else {
                throw e;
            }
        }
        entities.push(entity);
    }
    return entities;
}
function* _scaleNonUniform(entity, m) {
    if (entity instanceof Circle) {
        const subEntity = Ellipse.fromArc(entity);
        subEntity.transform(m);
        yield subEntity;
    }
    else if (entity instanceof LWPolyline || entity instanceof Polyline) {
        for (let subEntity of entity.virtualEntities()) {
            if (subEntity instanceof Circle) {
                subEntity = Ellipse.fromArc(subEntity);
            }
            subEntity.transform(m);
            yield subEntity;
        }
    }
    else {
        throw new ScaleTypeError();
    }
}
/** Translates (moves) `entities` in place by the `offset` vector. */
export function translate(entities, offset) {
    const v = new Vec3(offset);
    if (!v.isNull) {
        return _inplace(entities, Matrix44.translate(v.x, v.y, v.z));
    }
    return new Logger();
}
/**
 * Scales `entities` in place by a `factor` in all axes. Scaling factors smaller
 * than `MIN_SCALING_FACTOR` are ignored.
 */
export function scaleUniform(entities, factor) {
    const f = factor;
    if (Math.abs(f) > MIN_SCALING_FACTOR) {
        return _inplace(entities, Matrix44.scale(f, f, f));
    }
    return new Logger();
}
/**
 * Scales `entities` in place by the factors `sx`, `sy`, `sz`. Scaling factors
 * smaller than `MIN_SCALING_FACTOR` are ignored.
 */
export function scale(entities, sx, sy, sz) {
    const safe = (f) => Math.abs(f) > MIN_SCALING_FACTOR ? f : 1.0;
    return inplace(entities, Matrix44.scale(safe(sx), safe(sy), safe(sz)));
}
/** Rotates `entities` in place by `angle` in radians about the x-axis. */
export function xRotate(entities, angle) {
    if (angle) {
        return _inplace(entities, Matrix44.xRotate(angle));
    }
    return new Logger();
}
/** Rotates `entities` in place by `angle` in radians about the y-axis. */
export function yRotate(entities, angle) {
    if (angle) {
        return _inplace(entities, Matrix44.yRotate(angle));
    }
    return new Logger();
}
/** Rotates `entities` in place by `angle` in radians about the z-axis. */
export function zRotate(entities, angle) {
    if (angle) {
        return _inplace(entities, Matrix44.zRotate(angle));
    }
    return new Logger();
}
/**
 * Rotates `entities` in place by `angle` in radians about the rotation axis
 * starting at the origin pointing in `axis` direction.
 */
export function axisRotate(entities, axis, angle) {
    if (!angle) {
        return new Logger();
    }
    const v = new Vec3(axis);
    if (!v.isNull) {
        return _inplace(entities, Matrix44.axisRotate(v, angle));
    }
    return new Logger();
}
/**
 * Apply a transformation by moving an entity into a block and replacing the
 * entity by a block reference with the applied transformation.
 */
export function transformEntityByBlockref(entity, m) {
    return _transformByBlockref([entity], m) !== null;
}
/**
 * Apply a transformation by moving entities into a block and replacing the
 * entities by a block reference with the applied transformation.
 */
export function transformEntitiesByBlockref(entities, m) {
    return _transformByBlockref([...entities], m);
}
function _transformByBlockref(entities, m) {
    if (entities.length === 0) {
        return null;
    }
    const firstEntity = entities[0];
    if (!isGraphicEntity(firstEntity)) {
        return null;
    }
    const doc = firstEntity.doc;
    if (doc == null) {
        return null;
    }
    const layout = firstEntity.getLayout();
    if (layout == null) {
        return null;
    }
    const block = doc.blocks.newAnonymousBlock();
    const insert = layout.addBlockref(block.name, [0, 0, 0]);
    try {
        insert.transform(m);
    }
    catch (e) {
        if (e instanceof InsertTransformationError) {
            // cannot apply invalid transformation
            layout.deleteEntity(insert);
            doc.blocks.deleteBlock(block.name, { safe: false });
            return null;
        }
        throw e;
    }
    for (const e of entities) {
        if (isGraphicEntity(e)) {
            layout.moveToLayout(e, block);
        }
    }
    return block;
}
export function applyTemporaryTransformations(entities) {
    for (const entity of entities) {
        if (typeof entity
            .temporaryTransformation === "function") {
            const tt = entity.temporaryTransformation();
            tt.applyTransformation(entity);
        }
    }
}
