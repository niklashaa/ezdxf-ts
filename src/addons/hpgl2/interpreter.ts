//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/interpreter.py

import { Vec2, NULLVEC2 } from "./deps.js";
import { RGB } from "./properties.js";
import { Plotter } from "./plotter.js";
import { Command, peDecode } from "./tokenizer.js";

// dispatch table maps a two-letter command name to its handler method key
type Handler = (args: readonly Uint8Array[]) => void;

/**
 * The `Interpreter` is the frontend for the `Plotter` class. The `run` method
 * interprets the low level HPGL commands from the `hpgl2Commands` parser and
 * sends the commands to the virtual plotter device, which sends its output to a
 * low level `Backend` class.
 *
 * Most CAD applications send a very restricted subset of commands to plotters,
 * mostly just polylines and filled polygons.
 *
 * Not implemented commands:
 *  - the whole character group - text is sent as filled polygons or polylines
 *  - configuration group: IN, DF, RO, IW
 *  - polygon group: EA, ER, EW, FA, RR, WG, the rectangle and wedge commands
 *  - line and fill attributes group: LA, RF, SM, SV, TR, UL, WU
 */
export class Interpreter {
  errors: string[] = [];
  notImplementedCommands: Set<string> = new Set();
  private _disabledCommands: Set<string> = new Set();
  plotter: Plotter;
  private _handlers: Record<string, Handler>;

  constructor(plotter: Plotter) {
    this.plotter = plotter;
    this._handlers = {
      FT: (a) => this.cmdFt(a),
      PC: (a) => this.cmdPc(a),
      PW: (a) => this.cmdPw(a),
      SP: (a) => this.cmdSp(a),
      NP: (a) => this.cmdNp(a),
      IP: (a) => this.cmdIp(a),
      IR: (a) => this.cmdIr(a),
      SC: (a) => this.cmdSc(a),
      MC: (a) => this.cmdMc(a),
      PS: (a) => this.cmdPs(a),
      PD: (a) => this.cmdPd(a),
      PU: (a) => this.cmdPu(a),
      PA: (a) => this.cmdPa(a),
      PR: (a) => this.cmdPr(a),
      CI: (a) => this.cmdCi(a),
      AA: (a) => this.cmdAa(a),
      AR: (a) => this.cmdAr(a),
      AT: (a) => this.cmdAt(a),
      RT: (a) => this.cmdRt(a),
      BZ: (a) => this.cmdBz(a),
      BR: (a) => this.cmdBr(a),
      PE: (a) => this.cmdPe(a),
      PM: (a) => this.cmdPm(a),
      FP: (a) => this.cmdFp(a),
      EP: (a) => this.cmdEp(a),
    };
  }

  addError(error: string): void {
    this.errors.push(error);
  }

  /**
   * Interprets the low level HPGL commands from the `hpgl2Commands` parser and
   * sends the commands to the virtual plotter device.
   */
  run(commands: readonly Command[]): void {
    for (const { name, args } of commands) {
      if (this._disabledCommands.has(name)) {
        continue;
      }
      const method = this._handlers[name];
      if (method) {
        method(args);
      } else if (isAsciiLetter(name.charCodeAt(0))) {
        this.notImplementedCommands.add(name);
      }
    }
  }

  /**
   * Disable commands manually, like the scaling command ["SC", "IP", "IR"].
   * This is a feature for experts, because disabling commands which changes the
   * pen location may distort or destroy the plotter output.
   */
  disableCommands(commands: Iterable<string>): void {
    for (const c of commands) {
      this._disabledCommands.add(c);
    }
  }

  // Configure pens, line types, fill types

  /** Set fill type. */
  cmdFt(args: readonly Uint8Array[]): void {
    let fillType = 1;
    let spacing = 0.0;
    let angle = 0.0;
    const values = [...toFloats(args)];
    const argCount = values.length;
    if (argCount > 0) {
      fillType = Math.trunc(values[0]!);
    }
    if (argCount > 1) {
      spacing = values[1]!;
    }
    if (argCount > 2) {
      angle = values[2]!;
    }
    this.plotter.setFillType(fillType, spacing, angle);
  }

  /** Set pen color as RGB tuple. */
  cmdPc(args: readonly Uint8Array[]): void {
    const values = [...toInts(args)];
    if (values.length === 4) {
      const [index, r, g, b] = values;
      this.plotter.setPenColor(index!, new RGB(r!, g!, b!));
    } else {
      this.addError("invalid arguments for PC command");
    }
  }

  /** Set pen width. */
  cmdPw(args: readonly Uint8Array[]): void {
    const argCount = args.length;
    let width: number;
    if (argCount) {
      width = toFloat(args[0]!, 0.35);
    } else {
      this.addError("invalid arguments for PW command");
      return;
    }
    let index = -1;
    if (argCount > 1) {
      index = toInt(args[1]!, index);
    }
    this.plotter.setPenWidth(index, width);
  }

  /** Select pen. */
  cmdSp(args: readonly Uint8Array[]): void {
    if (args.length) {
      this.plotter.setCurrentPen(toInt(args[0]!, 1));
    }
  }

  /** Set number of pens. */
  cmdNp(args: readonly Uint8Array[]): void {
    if (args.length) {
      this.plotter.setMaxPenCount(toInt(args[0]!, 2));
    }
  }

  /** Set input points p1 and p2 absolute. */
  cmdIp(args: readonly Uint8Array[]): void {
    if (args.length === 0) {
      this.plotter.resetScaling();
      return;
    }
    const points = toPoints(toFloats(args));
    if (points.length > 1) {
      this.plotter.setScalingPoints(points[0]!, points[1]!);
    } else {
      this.addError("invalid arguments for IP command");
    }
  }

  /** Set input points p1 and p2 in percentage of page size. */
  cmdIr(args: readonly Uint8Array[]): void {
    if (args.length === 0) {
      this.plotter.resetScaling();
      return;
    }
    const values = [...toFloats(args)];
    if (values.length === 2) {
      const xp1 = clamp(values[0]!, 0.0, 100.0);
      const yp1 = clamp(values[1]!, 0.0, 100.0);
      this.plotter.setScalingPointsRelative1(xp1 / 100.0, yp1 / 100.0);
    } else if (values.length === 4) {
      const xp1 = clamp(values[0]!, 0.0, 100.0);
      const yp1 = clamp(values[1]!, 0.0, 100.0);
      const xp2 = clamp(values[2]!, 0.0, 100.0);
      const yp2 = clamp(values[3]!, 0.0, 100.0);
      this.plotter.setScalingPointsRelative2(
        xp1 / 100.0,
        yp1 / 100.0,
        xp2 / 100.0,
        yp2 / 100.0,
      );
    } else {
      this.addError("invalid arguments for IP command");
    }
  }

  cmdSc(args: readonly Uint8Array[]): void {
    if (args.length === 0) {
      this.plotter.resetScaling();
      return;
    }
    const values = [...toFloats(args)];
    if (values.length < 4) {
      this.addError("invalid arguments for SC command");
      return;
    }
    let scalingType = 0;
    if (values.length > 4) {
      scalingType = Math.trunc(values[4]!);
    }
    if (scalingType === 1) {
      // isotropic
      let left = 50.0;
      if (values.length > 5) {
        left = clamp(values[5]!, 0.0, 100.0);
      }
      let bottom = 50.0;
      if (values.length > 6) {
        bottom = clamp(values[6]!, 0.0, 100.0);
      }
      this.plotter.setIsotropicScaling(
        values[0]!,
        values[1]!,
        values[2]!,
        values[3]!,
        left,
        bottom,
      );
    } else if (scalingType === 2) {
      // point factor
      this.plotter.setPointFactor(
        new Vec2(values[0]!, values[2]!),
        values[1]!,
        values[3]!,
      );
    } else {
      // anisotropic
      this.plotter.setAnisotropicScaling(values[0]!, values[1]!, values[2]!, values[3]!);
    }
  }

  cmdMc(args: readonly Uint8Array[]): void {
    let status = 0;
    if (args.length) {
      status = toInt(args[0]!, status);
      this.plotter.setMergeControl(Boolean(status));
    }
  }

  cmdPs(args: readonly Uint8Array[]): void {
    let length = 1189; // A0
    let height = 841;
    const count = args.length;
    if (count) {
      length = toInt(args[0]!, length);
      height = Math.trunc(length * 1.5);
    }
    if (count > 1) {
      height = toInt(args[1]!, height);
    }
    this.plotter.setupPage(length, height);
  }

  // pen movement:

  /** Lower pen down and plot lines. */
  cmdPd(args: readonly Uint8Array[]): void {
    this.plotter.penDown();
    if (args.length) {
      this.plotter.plotPolyline(toPoints(toFloats(args)));
    }
  }

  /** Lift pen up and move pen. */
  cmdPu(args: readonly Uint8Array[]): void {
    this.plotter.penUp();
    if (args.length) {
      this.plotter.plotPolyline(toPoints(toFloats(args)));
    }
  }

  /** Place pen absolute. Plots polylines if pen is down. */
  cmdPa(args: readonly Uint8Array[]): void {
    this.plotter.setAbsoluteMode();
    if (args.length) {
      this.plotter.plotPolyline(toPoints(toFloats(args)));
    }
  }

  /** Place pen relative. Plots polylines if pen is down. */
  cmdPr(args: readonly Uint8Array[]): void {
    this.plotter.setRelativeMode();
    if (args.length) {
      this.plotter.plotPolyline(toPoints(toFloats(args)));
    }
  }

  // plot commands:

  /** Plot full circle. */
  cmdCi(args: readonly Uint8Array[]): void {
    const argCount = args.length;
    if (!argCount) {
      this.addError("invalid arguments for CI command");
      return;
    }
    this.plotter.pushPenState();
    // implicit pen down!
    this.plotter.penDown();
    const radius = toFloat(args[0]!, 1.0);
    let chordAngle = 5.0;
    if (argCount > 1) {
      chordAngle = toFloat(args[1]!, chordAngle);
    }
    this.plotter.plotAbsCircle(radius, chordAngle);
    this.plotter.popPenState();
  }

  /** Plot arc absolute. */
  cmdAa(args: readonly Uint8Array[]): void {
    if (args.length < 3) {
      this.addError("invalid arguments for AR command");
      return;
    }
    Interpreter._arcOut(args, (c, s, ch) => this.plotter.plotAbsArc(c, s, ch));
  }

  /** Plot arc relative. */
  cmdAr(args: readonly Uint8Array[]): void {
    if (args.length < 3) {
      this.addError("invalid arguments for AR command");
      return;
    }
    Interpreter._arcOut(args, (c, s, ch) => this.plotter.plotRelArc(c, s, ch));
  }

  private static _arcOut(
    args: readonly Uint8Array[],
    outputMethod: (center: Vec2, sweepAngle: number, chordAngle: number) => void,
  ): void {
    const argCount = args.length;
    if (argCount < 3) {
      return;
    }
    const x = toFloat(args[0]!);
    const y = toFloat(args[1]!);
    const sweepAngle = toFloat(args[2]!);
    let chordAngle = 5.0;
    if (argCount > 3) {
      chordAngle = toFloat(args[3]!, chordAngle);
    }
    outputMethod(new Vec2(x, y), sweepAngle, chordAngle);
  }

  /** Plot arc absolute from three points. */
  cmdAt(args: readonly Uint8Array[]): void {
    if (args.length < 4) {
      this.addError("invalid arguments for AT command");
      return;
    }
    Interpreter._arc3pOut(args, (i, e, ch) =>
      this.plotter.plotAbsArcThreePoints(i, e, ch),
    );
  }

  /** Plot arc relative from three points. */
  cmdRt(args: readonly Uint8Array[]): void {
    if (args.length < 4) {
      this.addError("invalid arguments for RT command");
      return;
    }
    Interpreter._arc3pOut(args, (i, e, ch) =>
      this.plotter.plotRelArcThreePoints(i, e, ch),
    );
  }

  private static _arc3pOut(
    args: readonly Uint8Array[],
    outputMethod: (inter: Vec2, end: Vec2, chordAngle: number) => void,
  ): void {
    const argCount = args.length;
    if (argCount < 4) {
      return;
    }
    const points = toPoints(toFloats(args));
    if (points.length < 2) {
      return;
    }
    let chordAngle = 5.0;
    if (argCount > 4) {
      chordAngle = toFloat(args[4]!, chordAngle);
    }
    // PORT: upstream catches ZeroDivisionError from collinear 3-point arcs;
    // ConstructionCircle.from3p throws for collinear points, swallow it here.
    try {
      outputMethod(points[0]!, points[1]!, chordAngle);
    } catch {
      // pass
    }
  }

  /** Plot cubic Bezier curves with absolute user coordinates. */
  cmdBz(args: readonly Uint8Array[]): void {
    Interpreter._bezierOut(args, (c1, c2, e) =>
      this.plotter.plotAbsCubicBezier(c1, c2, e),
    );
  }

  /** Plot cubic Bezier curves with relative user coordinates. */
  cmdBr(args: readonly Uint8Array[]): void {
    Interpreter._bezierOut(args, (c1, c2, e) =>
      this.plotter.plotRelCubicBezier(c1, c2, e),
    );
  }

  private static _bezierOut(
    args: readonly Uint8Array[],
    outputMethod: (ctrl1: Vec2, ctrl2: Vec2, end: Vec2) => void,
  ): void {
    let kind = 0;
    let ctrl1 = NULLVEC2;
    let ctrl2 = NULLVEC2;
    for (const point of toPoints(toFloats(args))) {
      if (kind === 0) {
        ctrl1 = point;
      } else if (kind === 1) {
        ctrl2 = point;
      } else if (kind === 2) {
        const end = point;
        outputMethod(ctrl1, ctrl2, end);
      }
      kind = (kind + 1) % 3;
    }
  }

  /** Plot Polyline Encoded. */
  cmdPe(args: readonly Uint8Array[]): void {
    let data: Uint8Array;
    if (args.length) {
      data = args[0]!;
    } else {
      this.addError("invalid arguments for PE command");
      return;
    }

    const plotter = this.plotter;
    // The last pen up/down state remains after leaving the PE command.
    let penDown = true;
    // Ignores and preserves the current absolute/relative mode of the plotter.
    let absolute = false;
    let fracBinBits = 0;
    let base = 64;
    let index = 0;
    const length = data.length;
    let pointQueue: Vec2[] = [];

    while (index < length) {
      const char = data[index]!;
      if (char === 58 || char === 60 || char === 62 || char === 61 || char === 55) {
        // b":<>=7"
        index += 1;
        if (char === 58) {
          // ":" - select pen
          let values: number[];
          [values, index] = peDecode(data, 0, base, index);
          plotter.setCurrentPen(Math.trunc(values[0]!));
          if (values.length > 1) {
            pointQueue.push(...toPoints(values.slice(1)));
          }
        } else if (char === 60) {
          // "<" - pen up and goto coordinates
          penDown = false;
        } else if (char === 62) {
          // ">" - fractional data
          let values: number[];
          [values, index] = peDecode(data, 0, base, index);
          fracBinBits = Math.trunc(values[0]!);
          if (values.length > 1) {
            pointQueue.push(...toPoints(values.slice(1)));
          }
        } else if (char === 61) {
          // "=" - next coordinates are absolute
          absolute = true;
        } else if (char === 55) {
          // "7" - 7-bit mode
          base = 32;
        }
      } else {
        let values: number[];
        [values, index] = peDecode(data, fracBinBits, base, index);
        pointQueue.push(...toPoints(values));
      }

      if (pointQueue.length) {
        plotter.penDown();
        if (absolute) {
          // next point is absolute: make relative
          pointQueue[0] = pointQueue[0]!.sub(plotter.userLocation);
        }
        if (!penDown) {
          const target = pointQueue.shift()!;
          plotter.moveToRel(target);
          if (!pointQueue.length) {
            // last point in queue
            plotter.penUp();
          }
        }
        if (pointQueue.length) {
          plotter.plotRelPolyline(pointQueue);
          pointQueue = [];
        }
        penDown = true;
        absolute = false;
      }
    }
  }

  // polygon mode:

  /** Enter/Exit polygon mode. */
  cmdPm(args: readonly Uint8Array[]): void {
    let status = 0;
    if (args.length) {
      status = toInt(args[0]!, status);
    }
    if (status === 2) {
      this.plotter.exitPolygonMode();
    } else {
      this.plotter.enterPolygonMode(status);
    }
  }

  /** Plot filled polygon. */
  cmdFp(args: readonly Uint8Array[]): void {
    let fillMethod = 0;
    if (args.length) {
      fillMethod = oneOf(toInt(args[0]!, fillMethod), [0, 1]);
    }
    this.plotter.fillPolygon(fillMethod);
  }

  /** Plot edged polygon. */
  cmdEp(_args: readonly Uint8Array[]): void {
    this.plotter.edgePolygon();
  }
}

// --- argument parsing helpers ----------------------------------------------
//
// PORT: Python `float(bytes)` / `int(bytes)` ASCII-decode the byte string and
// parse it, raising ValueError on malformed input (which the callers catch).
// `pyFloat` / `pyInt` mirror that: they return `null` for input Python would
// reject, so the iterators skip it and the `to_*` defaults kick in.

function* toFloats(args: Iterable<Uint8Array>): IterableIterator<number> {
  for (const arg of args) {
    const v = pyFloat(arg);
    if (v !== null) {
      yield v;
    }
  }
}

function* toInts(args: Iterable<Uint8Array>): IterableIterator<number> {
  for (const arg of args) {
    const v = pyInt(arg);
    if (v !== null) {
      yield v;
    }
  }
}

function toPoints(values: Iterable<number>): Vec2[] {
  const points: Vec2[] = [];
  let appendPoint = false;
  let buffer = 0.0;
  for (const value of values) {
    if (appendPoint) {
      points.push(new Vec2(buffer, value));
      appendPoint = false;
    } else {
      buffer = value;
      appendPoint = true;
    }
  }
  return points;
}

function toFloat(s: Uint8Array, defaultValue = 0.0): number {
  const v = pyFloat(s);
  return v === null ? defaultValue : v;
}

function toInt(s: Uint8Array, defaultValue = 0): number {
  const v = pyInt(s);
  return v === null ? defaultValue : v;
}

function clamp(v: number, vMin: number, vMax: number): number {
  return Math.max(Math.min(vMax, v), vMin);
}

function oneOf(value: number, choice: readonly number[]): number {
  if (choice.includes(value)) {
    return value;
  }
  return choice[0]!;
}

function decodeAscii(b: Uint8Array): string {
  let s = "";
  for (const c of b) {
    s += String.fromCharCode(c);
  }
  return s;
}

const FLOAT_RE = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/;
const INT_RE = /^[+-]?\d+$/;

/** Mirror of Python `float(bytes)`; returns `null` where Python raises ValueError. */
function pyFloat(b: Uint8Array): number | null {
  const s = decodeAscii(b).trim();
  if (s.length === 0) {
    return null;
  }
  const lower = s.replace(/^[+-]/, "");
  if (lower === "inf" || lower === "infinity") {
    return s[0] === "-" ? -Infinity : Infinity;
  }
  if (lower === "nan") {
    return NaN;
  }
  if (!FLOAT_RE.test(s)) {
    return null;
  }
  return Number(s);
}

/** Mirror of Python `int(bytes)` base 10; returns `null` where Python raises ValueError. */
function pyInt(b: Uint8Array): number | null {
  const s = decodeAscii(b).trim();
  if (!INT_RE.test(s)) {
    return null;
  }
  return parseInt(s, 10);
}

function isAsciiLetter(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}
