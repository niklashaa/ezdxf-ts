//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/__init__.py (which only carries the
// plot-unit reference comment; the public surface is re-exported here).
//
// 1 plot unit (plu) = 0.025mm; 40 plu = 1mm; 1016 plu = 1 inch; 3.39 plu = 1 dot @300 dpi

export * as api from "./api.js";
export * from "./tokenizer.js";
export { Plotter, arcAngles, sweepingAngle } from "./plotter.js";
export { Interpreter } from "./interpreter.js";
export {
  Backend,
  Recorder,
  Player,
  DataRecord,
  RecordType,
  placementMatrix,
} from "./backend.js";
export { PolygonBuffer } from "./polygonBuffer.js";
export { Page, INCH_TO_PLU, MM_TO_PLU } from "./page.js";
export {
  Properties,
  Pen,
  FillType,
  FillMethod,
  RGB,
  RGB_NONE,
  RGB_BLACK,
  RGB_WHITE,
  LIGHT_GREY,
} from "./properties.js";
