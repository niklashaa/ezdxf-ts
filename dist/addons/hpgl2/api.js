//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/api.py
//
// DRAWING-BACKEND COUPLING (PORT note)
// ------------------------------------
// Upstream `api.py` also exposes `to_dxf`, `to_svg`, `to_pdf`, `to_pixmap`.
// Those exporters are thin two-pass drivers: pass 1 is `recordPlotterOutput`
// (fully ported below, standalone), pass 2 replays the recorded `Player` onto a
// backend of the *drawing* add-on via `xplayer.hpgl2ToDrawing` — i.e. they need
// `ezdxf.addons.drawing.{dxf,svg,pymupdf,layout}` backends. That add-on lives in
// `src/addons/drawing/` and is owned by a concurrent porting agent; it is not a
// dependency of the HPGL/2 parser/interpreter core. Once the drawing add-on
// lands, the exporters wire up as:
//   pass1 -> recordPlotterOutput() -> Player
//   place -> placementMatrix / layout.placementMatrix; player.transform(m)
//   pass2 -> xplayer.hpgl2ToDrawing(player, <DrawingBackend>, bgColor)
// The `Player` produced here already exposes everything pass 2 needs
// (`recordings()`, `bbox()`, `transform()`, `sortFilledPaths()`), so no changes
// to this module are required to add them.
import { hpgl2Commands } from "./tokenizer.js";
import { Plotter } from "./plotter.js";
import { Interpreter } from "./interpreter.js";
import { Recorder } from "./backend.js";
// Re-export the public surface of the add-on (mirrors upstream `api` namespace).
export { hpgl2Commands } from "./tokenizer.js";
export { Plotter } from "./plotter.js";
export { Interpreter } from "./interpreter.js";
export { Recorder, Player, placementMatrix, Backend } from "./backend.js";
export let DEBUG = false;
/** Test hook to toggle the module-level DEBUG flag. */
export function setDebug(value) {
    DEBUG = value;
}
export const ENTER_HPGL2_MODE = Uint8Array.from([0x25, 0x31, 0x42]); // b"%1B"
/** Base exception for the hpgl2 add-on. */
export class Hpgl2Error extends Error {
}
/**
 * No HPGL/2 data was found, maybe the "Enter HPGL/2 mode" escape sequence is
 * missing.
 */
export class Hpgl2DataNotFound extends Hpgl2Error {
}
/** The HPGL/2 commands do not produce any content. */
export class EmptyDrawing extends Hpgl2Error {
}
export var MergeControl;
(function (MergeControl) {
    MergeControl[MergeControl["NONE"] = 0] = "NONE";
    MergeControl[MergeControl["LUMINANCE"] = 1] = "LUMINANCE";
    MergeControl[MergeControl["AUTO"] = 2] = "AUTO";
})(MergeControl || (MergeControl = {}));
export function printInterpreterLog(interpreter) {
    console.log("HPGL/2 interpreter log:");
    console.log(`unsupported commands: ${[...interpreter.notImplementedCommands].join(", ")}`);
    if (interpreter.errors.length) {
        console.log("parsing errors:");
        for (const err of interpreter.errors) {
            console.log(err);
        }
    }
}
export function recordPlotterOutput(b, mergeControl) {
    const commands = hpgl2Commands(b);
    if (commands.length === 0) {
        console.log("HPGL2 data not found.");
        throw new Hpgl2DataNotFound();
    }
    const recorder = new Recorder();
    const plotter = new Plotter(recorder);
    const interpreter = new Interpreter(plotter);
    interpreter.run(commands);
    if (DEBUG) {
        printInterpreterLog(interpreter);
    }
    const player = recorder.player();
    const bbox = player.bbox();
    if (!bbox.hasData) {
        throw new EmptyDrawing();
    }
    if (mergeControl === MergeControl.AUTO) {
        if (plotter.hasMergeControl) {
            mergeControl = MergeControl.LUMINANCE;
        }
    }
    if (mergeControl === MergeControl.LUMINANCE) {
        if (DEBUG) {
            console.log("merge control on: sorting filled polygons by luminance");
        }
        player.sortFilledPaths();
    }
    return player;
}
