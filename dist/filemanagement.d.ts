import { Drawing, decodeBase64 } from "./document.js";
/**
 * Create a new `Drawing` from scratch. `dxfversion` can be the official DXF
 * version name ("AC1009") or the AutoCAD release name ("R12").
 *
 * @param dxfversion DXF version specifier, default "AC1027" (R2013)
 * @param opts.setup default styles/linetypes — `false` for none (default);
 *   `true`/`"all"` sets up everything, or pass a topic list (see `setupDrawing`)
 * @param opts.units document and modelspace units, default 6 (meters)
 */
export declare function newDoc(dxfversion?: string, opts?: {
    setup?: boolean | string | readonly string[];
    units?: number;
}): Drawing;
export { newDoc as new };
/**
 * Read a DXF document from a DXF text string. (PORT: replaces `read(stream)`.)
 *
 * @throws {DXFStructureError} for invalid or corrupted DXF structures
 */
export declare function read(text: string): Drawing;
/**
 * Read a DXF document from binary DXF data (a `Uint8Array`).
 *
 * @throws {DXFStructureError} for invalid or corrupted DXF structures
 */
export declare function readBinary(data: Uint8Array): Drawing;
/**
 * PORT: `readfile(filename)` — the browser has no filesystem. Read the file
 * contents yourself and pass the text to `read` or the bytes to `readBinary`.
 */
export declare function readfile(): never;
export { decodeBase64 };
