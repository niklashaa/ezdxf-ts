import { type TextWriter } from "../lldxf/tagwriter.js";
import type { Drawing } from "../document.js";
/**
 * Exports the specified DXF R12 `doc`, which should contain content conforming
 * to the ASTM-D6673-10 standard, into a `stream` object in a special way so
 * that Gerber Technology applications can parse it by their low-quality DXF
 * parser.
 *
 * PORT: `export_file(doc, filename)` needs a filesystem (unavailable in the
 * browser); use {@link exportStream} with a {@link TextWriter} (e.g.
 * `StringWriter`) instead, then persist the collected text yourself. The
 * upstream `errors="dxfreplace"` ascii encoding is a file-write concern and
 * does not apply to the in-memory string collector.
 */
export declare function exportStream(doc: Drawing, stream: TextWriter): void;
