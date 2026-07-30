import { Matrix44 } from "./math/index.js";
import type { UVec } from "./math/index.js";
import type { DXFEntity } from "./entities/dxfentity.js";
export declare const MIN_SCALING_FACTOR = 1e-12;
export declare enum Error {
    NONE = 0,
    TRANSFORMATION_NOT_SUPPORTED = 1,
    COPY_NOT_SUPPORTED = 2,
    NON_UNIFORM_SCALING_ERROR = 3,
    INSERT_TRANSFORMATION_ERROR = 4,
    VIRTUAL_ENTITY_NOT_SUPPORTED = 5
}
export declare class Entry {
    readonly error: Error;
    readonly message: string;
    readonly entity: DXFEntity;
    constructor(error: Error, message: string, entity: DXFEntity);
}
export declare class Logger implements Iterable<Entry> {
    private _entries;
    /** Returns the error entry at `index`. */
    at(index: number): Entry;
    /** Iterates over all error entries. */
    [Symbol.iterator](): Iterator<Entry>;
    /** Returns the count of error entries. */
    get length(): number;
    add(error: Error, message: string, entity: DXFEntity): void;
    /** Returns all error messages as list of strings. */
    messages(): string[];
    purge(entries: Iterable<Entry>): void;
}
/**
 * Transforms the given `entities` in place by the transformation matrix `m`,
 * non-uniform scaling is supported. Circular arcs are converted into ellipses
 * to perform non-uniform scaling. Errors are logged, not raised.
 */
export declare function inplace(entities: Iterable<DXFEntity>, m: Matrix44): Logger;
/**
 * Copy entities and transform them by matrix `m`. Does not raise; ignores all
 * entities that cannot be copied or transformed. Just copies the input entities
 * if matrix `m` is undefined.
 */
export declare function copies(entities: Iterable<DXFEntity>, m?: Matrix44): [Logger, DXFEntity[]];
/** Translates (moves) `entities` in place by the `offset` vector. */
export declare function translate(entities: Iterable<DXFEntity>, offset: UVec): Logger;
/**
 * Scales `entities` in place by a `factor` in all axes. Scaling factors smaller
 * than `MIN_SCALING_FACTOR` are ignored.
 */
export declare function scaleUniform(entities: Iterable<DXFEntity>, factor: number): Logger;
/**
 * Scales `entities` in place by the factors `sx`, `sy`, `sz`. Scaling factors
 * smaller than `MIN_SCALING_FACTOR` are ignored.
 */
export declare function scale(entities: Iterable<DXFEntity>, sx: number, sy: number, sz: number): Logger;
/** Rotates `entities` in place by `angle` in radians about the x-axis. */
export declare function xRotate(entities: Iterable<DXFEntity>, angle: number): Logger;
/** Rotates `entities` in place by `angle` in radians about the y-axis. */
export declare function yRotate(entities: Iterable<DXFEntity>, angle: number): Logger;
/** Rotates `entities` in place by `angle` in radians about the z-axis. */
export declare function zRotate(entities: Iterable<DXFEntity>, angle: number): Logger;
/**
 * Rotates `entities` in place by `angle` in radians about the rotation axis
 * starting at the origin pointing in `axis` direction.
 */
export declare function axisRotate(entities: Iterable<DXFEntity>, axis: UVec, angle: number): Logger;
/**
 * Apply a transformation by moving an entity into a block and replacing the
 * entity by a block reference with the applied transformation.
 */
export declare function transformEntityByBlockref(entity: DXFEntity, m: Matrix44): boolean;
/**
 * Apply a transformation by moving entities into a block and replacing the
 * entities by a block reference with the applied transformation.
 */
export declare function transformEntitiesByBlockref(entities: Iterable<DXFEntity>, m: Matrix44): BlockLayoutLike | null;
interface BlockLayoutLike {
    name: string;
}
export declare function applyTemporaryTransformations(entities: Iterable<DXFEntity>): void;
export {};
