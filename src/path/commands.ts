// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
// Port of ezdxf/path/commands.py
import type { Vec2, Vec3 } from "../math/index.js";

// PORT: Python NamedTuples LineTo/MoveTo/Curve3To/Curve4To become small classes
// with a `type` getter. Path always stores Vec3, so `end`/`ctrl` are Vec3 here
// even though upstream annotates them as `Vec2 | Vec3`.

export enum Command {
  LINE_TO = 1, // (LINE_TO, end vertex)
  CURVE3_TO = 2, // (CURVE3_TO, end vertex, ctrl) quadratic bezier
  CURVE4_TO = 3, // (CURVE4_TO, end vertex, ctrl1, ctrl2) cubic bezier
  MOVE_TO = 4, // (MOVE_TO, end vertex), creates a gap and starts a sub-path
}

export class LineTo {
  constructor(readonly end: Vec2 | Vec3) {}
  get type(): Command {
    return Command.LINE_TO;
  }
}

export class MoveTo {
  constructor(readonly end: Vec2 | Vec3) {}
  get type(): Command {
    return Command.MOVE_TO;
  }
}

export class Curve3To {
  constructor(
    readonly end: Vec2 | Vec3,
    readonly ctrl: Vec2 | Vec3,
  ) {}
  get type(): Command {
    return Command.CURVE3_TO;
  }
}

export class Curve4To {
  constructor(
    readonly end: Vec2 | Vec3,
    readonly ctrl1: Vec2 | Vec3,
    readonly ctrl2: Vec2 | Vec3,
  ) {}
  get type(): Command {
    return Command.CURVE4_TO;
  }
}

export const AnyCurve = [Command.CURVE3_TO, Command.CURVE4_TO] as const;
export type PathElement = LineTo | Curve3To | Curve4To | MoveTo;
