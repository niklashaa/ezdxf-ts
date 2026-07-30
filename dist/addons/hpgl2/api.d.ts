import { Interpreter } from "./interpreter.js";
import { Player } from "./backend.js";
export { hpgl2Commands } from "./tokenizer.js";
export { Plotter } from "./plotter.js";
export { Interpreter } from "./interpreter.js";
export { Recorder, Player, placementMatrix, Backend } from "./backend.js";
export declare let DEBUG: boolean;
/** Test hook to toggle the module-level DEBUG flag. */
export declare function setDebug(value: boolean): void;
export declare const ENTER_HPGL2_MODE: Uint8Array<ArrayBuffer>;
/** Base exception for the hpgl2 add-on. */
export declare class Hpgl2Error extends Error {
}
/**
 * No HPGL/2 data was found, maybe the "Enter HPGL/2 mode" escape sequence is
 * missing.
 */
export declare class Hpgl2DataNotFound extends Hpgl2Error {
}
/** The HPGL/2 commands do not produce any content. */
export declare class EmptyDrawing extends Hpgl2Error {
}
export declare enum MergeControl {
    NONE = 0,// print order
    LUMINANCE = 1,// sort filled polygons by luminance
    AUTO = 2
}
export declare function printInterpreterLog(interpreter: Interpreter): void;
export declare function recordPlotterOutput(b: Uint8Array, mergeControl: MergeControl): Player;
