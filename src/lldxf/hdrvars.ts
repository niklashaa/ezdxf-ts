// Copyright (c) 2010-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/hdrvars.py — header variable tag factories. See
// CONVENTIONS.md.

import { DXFVertex, DXFTag, castTagValue } from "./types.js";

export function SingleValue(value: string | number, code = 1): DXFTag {
  return new DXFTag(code, castTagValue(code, value));
}

export function Point2D(value: readonly number[]): DXFVertex {
  return new DXFVertex(10, [value[0]!, value[1]!]);
}

export function Point3D(value: readonly number[]): DXFVertex {
  return new DXFVertex(10, [value[0]!, value[1]!, value[2]!]);
}

/**
 * PORT: upstream `HeaderVarDef` is a `typing.NamedTuple`. Modelled here as a
 * class with named fields; `factory` is any callable and `default` is optional.
 */
export class HeaderVarDef {
  // PORT: `default` is a reserved word in a constructor parameter-property
  // position, so the field is declared explicitly and assigned in the body.
  readonly default: unknown;

  constructor(
    readonly name: string,
    readonly code: number,
    readonly factory: (value: unknown) => unknown,
    readonly mindxf: string,
    readonly maxdxf: string,
    readonly priority: number,
    defaultValue: unknown = null,
  ) {
    this.default = defaultValue;
  }
}
