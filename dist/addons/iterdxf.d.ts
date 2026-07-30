import * as fileindex from "../lldxf/fileindex.js";
import type { DXFGraphic } from "../entities/index.js";
/**
 * Iterator for DXF entities stored in the modelspace.
 *
 * PORT: takes the whole DXF document as a string instead of a seekable file
 * name; `errors` is accepted for API parity but unused (the input is already a
 * decoded string).
 *
 * @throws {DXFStructureError} invalid or incomplete DXF file
 */
export declare class IterDXF {
    structure: fileindex.FileStructure;
    sections: Map<string, number>;
    errors: string;
    private readonly content;
    constructor(content: string, errors?: string);
    private _load_index;
    get encoding(): string;
    get dxfversion(): string;
    /**
     * Returns a companion object to export parts from the source DXF into another
     * DXF; the new document has the same HEADER, CLASSES, TABLES, BLOCKS and
     * OBJECTS sections, which guarantees all necessary dependencies are present.
     */
    export(): IterDXFWriter;
    copy_objects_section(writer: IterDXFWriter): void;
    /**
     * Returns an iterator for all supported DXF entities in the modelspace.
     * These are regular `DXFGraphic` objects but without a valid document
     * assigned; it is not possible to add them to other documents.
     *
     * @param types DXF types which should be returned, or undefined for all
     */
    modelspace(types?: Iterable<string>): IterableIterator<DXFGraphic>;
    load_entities(start: number, requested_types: Set<string>): IterableIterator<DXFGraphic>;
    /** PORT: no filesystem handle to release; kept for API parity. */
    close(): void;
}
/**
 * Companion writer for {@link IterDXF.export}. Collects the exported document
 * text; retrieve it with {@link getValue} after {@link close}.
 */
export declare class IterDXFWriter {
    private readonly out;
    private readonly loader;
    private write_handles;
    constructor(loader: IterDXF);
    write_data(data: string): void;
    /**
     * Write a DXF entity from the source DXF file to the export file.
     *
     * Don't write entities from a different document than the source DXF file:
     * dependencies and resources will not match.
     */
    write(entity: DXFGraphic): void;
    /**
     * Finish the exported DXF. Copying of the OBJECTS section happens here, so
     * calling this is required for a valid document.
     */
    close(): void;
    /** PORT: the collected exported document text. */
    getValue(): string;
}
/**
 * Open DXF content for iterating; be sure to pass valid DXF, no DXF structure
 * checks will be applied.
 *
 * @throws {DXFStructureError} invalid or incomplete DXF file
 */
export declare function opendxf(content: string, errors?: string): IterDXF;
/**
 * Iterate over all modelspace entities as `DXFGraphic` objects of the DXF
 * document given as a string.
 *
 * @param content full DXF document text
 * @param types DXF types which should be returned, or undefined for all
 */
export declare function modelspace(content: string, types?: Iterable<string>): IterableIterator<DXFGraphic>;
/**
 * Iterate over all modelspace entities as `DXFGraphic` objects in a single
 * pass over the DXF document string.
 *
 * PORT: upstream reads a *not seekable* binary stream; here the input is
 * already fully in memory, so this is a single linear tag scan like
 * {@link modelspace}. Header encoding detection is unnecessary for a decoded
 * string input.
 *
 * @throws {DXFStructureError} invalid or incomplete DXF file
 */
export declare function single_pass_modelspace(content: string, types?: Iterable<string>): IterableIterator<DXFGraphic>;
