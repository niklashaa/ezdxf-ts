import { Drawing } from "../document.js";
import { type DXFEntity, MText, type Textstyle } from "../entities/index.js";
import type { BlockRecord } from "../entities/index.js";
import { EntitySpace } from "../entitydb.js";
import { BlockLayout } from "../layouts/index.js";
import type { BaseLayout } from "../layouts/index.js";
import { AbstractTagWriter, type TextWriter } from "../lldxf/tagwriter.js";
import type { DXFTag } from "../lldxf/types.js";
import { R12NameTranslator } from "../r12strict.js";
import type { TextstyleTable } from "../sections/table.js";
/**
 * Export and reload a DXF document as DXF version R12.
 *
 * PORT: upstream round-trips through a temporary file; here it round-trips
 * through an in-memory string via `read`.
 */
export declare function convert(doc: Drawing, max_sagitta?: number): Drawing;
/**
 * Write a DXF document as DXF version R12 to a text stream. `max_sagitta`
 * determines the accuracy of the curve flattening for SPLINE and ELLIPSE.
 */
export declare function write(doc: Drawing, stream: TextWriter, max_sagitta?: number): void;
/** PORT: `saveas(doc, filepath)` — no filesystem; use {@link write}/{@link R12Exporter.to_string}. */
export declare function saveas(): never;
/** PORT: `toString(doc)` convenience — the R12 DXF text of `doc`. */
export declare function toString(doc: Drawing, max_sagitta?: number): string;
export declare function get_xpl_block_name(entity: DXFEntity): string;
/**
 * PORT: upstream `R12TagWriter(TagWriter)`. TypeScript's `TagWriter` holds a
 * private, read-only stream and cannot be re-targeted, so this subclasses the
 * abstract base and reimplements the low-level methods, adding the mutable
 * stream (`set_stream`), XDATA skipping, and R12 name sanitizing.
 */
export declare class R12TagWriter extends AbstractTagWriter {
    private _stream;
    skip_xdata: boolean;
    current_entity: string;
    translator: R12NameTranslator;
    constructor(stream: TextWriter);
    set_stream(stream: TextWriter): void;
    writeTag(tag: DXFTag): void;
    writeTag2(code: number, value: unknown): void;
    writeStr(s: string): void;
    sanitize_name(code: number, name: string): string;
}
/**
 * PORT: upstream monkeypatches `tables.styles` with this; keep the same shape
 * (used only for the `export_dxf` call during table export).
 */
export declare class SpecialStyleTable {
    private styles;
    private extra_styles;
    constructor(styles: TextstyleTable, extra_styles: TextstyleTable);
    get_text_styles(): Textstyle[];
    exportDxf(tagwriter: AbstractTagWriter): void;
}
type Exporter = (exporter: R12Exporter, entity: DXFEntity) => void;
export declare class R12Exporter {
    private _doc;
    private _tagwriter;
    max_sagitta: number;
    min_spline_segments: number;
    min_ellipse_segments: number;
    private _extra_doc;
    private _next_block_number;
    exporters: Map<string, Exporter>;
    constructor(doc: Drawing, max_sagitta?: number);
    disable_exporter(entity_type: string): void;
    get doc(): Drawing;
    tagwriter(stream?: TextWriter): R12TagWriter;
    /** Write DXF document to a text stream. */
    write(stream: TextWriter): void;
    /** Export DXF document as string. */
    to_string(): string;
    next_block_name(char: string): string;
    new_block(entity: DXFEntity): BlockLayout;
    export_header_to_string(): string;
    export_tables_to_string(): string;
    export_blocks_to_string(): string;
    discard_extra_block(name: string): void;
    get_extra_blocks(): BlockRecord[];
    explode_mtext(mtext: MText, layout: BaseLayout): void;
    export_layouts_to_string(): string;
    private _export_block_record;
    export_entity_space(space: EntitySpace): void;
    private _write_section_header;
    private _write_endsec;
}
export {};
