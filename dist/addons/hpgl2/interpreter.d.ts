import { Plotter } from "./plotter.js";
import { Command } from "./tokenizer.js";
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
export declare class Interpreter {
    errors: string[];
    notImplementedCommands: Set<string>;
    private _disabledCommands;
    plotter: Plotter;
    private _handlers;
    constructor(plotter: Plotter);
    addError(error: string): void;
    /**
     * Interprets the low level HPGL commands from the `hpgl2Commands` parser and
     * sends the commands to the virtual plotter device.
     */
    run(commands: readonly Command[]): void;
    /**
     * Disable commands manually, like the scaling command ["SC", "IP", "IR"].
     * This is a feature for experts, because disabling commands which changes the
     * pen location may distort or destroy the plotter output.
     */
    disableCommands(commands: Iterable<string>): void;
    /** Set fill type. */
    cmdFt(args: readonly Uint8Array[]): void;
    /** Set pen color as RGB tuple. */
    cmdPc(args: readonly Uint8Array[]): void;
    /** Set pen width. */
    cmdPw(args: readonly Uint8Array[]): void;
    /** Select pen. */
    cmdSp(args: readonly Uint8Array[]): void;
    /** Set number of pens. */
    cmdNp(args: readonly Uint8Array[]): void;
    /** Set input points p1 and p2 absolute. */
    cmdIp(args: readonly Uint8Array[]): void;
    /** Set input points p1 and p2 in percentage of page size. */
    cmdIr(args: readonly Uint8Array[]): void;
    cmdSc(args: readonly Uint8Array[]): void;
    cmdMc(args: readonly Uint8Array[]): void;
    cmdPs(args: readonly Uint8Array[]): void;
    /** Lower pen down and plot lines. */
    cmdPd(args: readonly Uint8Array[]): void;
    /** Lift pen up and move pen. */
    cmdPu(args: readonly Uint8Array[]): void;
    /** Place pen absolute. Plots polylines if pen is down. */
    cmdPa(args: readonly Uint8Array[]): void;
    /** Place pen relative. Plots polylines if pen is down. */
    cmdPr(args: readonly Uint8Array[]): void;
    /** Plot full circle. */
    cmdCi(args: readonly Uint8Array[]): void;
    /** Plot arc absolute. */
    cmdAa(args: readonly Uint8Array[]): void;
    /** Plot arc relative. */
    cmdAr(args: readonly Uint8Array[]): void;
    private static _arcOut;
    /** Plot arc absolute from three points. */
    cmdAt(args: readonly Uint8Array[]): void;
    /** Plot arc relative from three points. */
    cmdRt(args: readonly Uint8Array[]): void;
    private static _arc3pOut;
    /** Plot cubic Bezier curves with absolute user coordinates. */
    cmdBz(args: readonly Uint8Array[]): void;
    /** Plot cubic Bezier curves with relative user coordinates. */
    cmdBr(args: readonly Uint8Array[]): void;
    private static _bezierOut;
    /** Plot Polyline Encoded. */
    cmdPe(args: readonly Uint8Array[]): void;
    /** Enter/Exit polygon mode. */
    cmdPm(args: readonly Uint8Array[]): void;
    /** Plot filled polygon. */
    cmdFp(args: readonly Uint8Array[]): void;
    /** Plot edged polygon. */
    cmdEp(_args: readonly Uint8Array[]): void;
}
