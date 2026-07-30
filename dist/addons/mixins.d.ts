/**
 * Mixin giving subscript access to an object's own attributes.
 *
 * PORT: Python's `__getitem__`/`__setitem__`/`__contains__` map to
 * {@link getItem}/{@link setItem}/{@link contains}. Unlike a plain JS object,
 * these only touch attributes that already exist (they never create new ones)
 * and raise on unknown keys, exactly like the upstream `hasattr` guard. Native
 * bracket access (`obj["attr"]`) also works in JS for real properties, but only
 * these methods reproduce the "existing attributes only" + KeyError semantics.
 */
export declare class SubscriptAttributes {
    getItem(item: string): unknown;
    setItem(key: string, value: unknown): void;
    contains(item: string): boolean;
}
