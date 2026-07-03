// Copyright (c) 2011, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/addons/mixins.py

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
export class SubscriptAttributes {
  // PORT: Python `__getitem__` — returns `getattr(self, item)` or raises KeyError.
  getItem(item: string): unknown {
    if (item in this) {
      return (this as Record<string, unknown>)[item];
    }
    throw new Error(item); // PORT: Python KeyError(item)
  }

  // PORT: Python `__setitem__` — sets an existing attribute or raises KeyError.
  setItem(key: string, value: unknown): void {
    if (key in this) {
      (this as Record<string, unknown>)[key] = value;
    } else {
      throw new Error(key); // PORT: Python KeyError(key)
    }
  }

  // PORT: Python `__contains__`.
  contains(item: string): boolean {
    return item in this;
  }
}
