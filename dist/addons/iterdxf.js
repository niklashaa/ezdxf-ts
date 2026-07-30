// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/addons/iterdxf.py — iterative reading of huge DXF files.
//
// PORT NOTE — I/O surface
// ----------------------------------------------------------------------------
// Upstream seeks around a *binary, seekable* file on disk and stores byte
// offsets. The browser has no filesystem, so this port takes the whole DXF
// document as an in-memory string and uses the character offsets produced by
// `fileindex.load(content)` (see fileindex.ts PORT note). "Reading `size`
// bytes at `location`" becomes `content.substring(location, location + size)`.
//
// * `opendxf(content)` / `IterDXF` — the seekable path, driven by a file
//   structure index over the content string.
// * `modelspace(content, types?)` — a linear tag scan over the same string.
// * `single_pass_modelspace(content, types?)` — the "not seekable" variant;
//   still a single linear scan here since the input is already fully in memory.
// * `IterDXFWriter` collects exported text into a `StringWriter`; read the
//   result via `getValue()`. `\r\n` line endings match upstream where written
//   explicitly; entity exports use the TagWriter's `\n` endings.
import { DXFStructureError } from "../lldxf/const.js";
import { ExtendedTags } from "../lldxf/extendedtags.js";
import { TagWriter, StringWriter } from "../lldxf/tagwriter.js";
import { asciiTagsLoader, tagCompiler } from "../lldxf/tagger.js";
import * as fileindex from "../lldxf/fileindex.js";
import { load as factoryLoad } from "../entities/factory.js";
import { entity_linker } from "../entities/subentity.js";
const SUPPORTED_TYPES = new Set([
    "ARC",
    "LINE",
    "CIRCLE",
    "ELLIPSE",
    "POINT",
    "LWPOLYLINE",
    "SPLINE",
    "3DFACE",
    "SOLID",
    "TRACE",
    "SHAPE",
    "POLYLINE",
    "VERTEX",
    "SEQEND",
    "MESH",
    "TEXT",
    "MTEXT",
    "HATCH",
    "INSERT",
    "ATTRIB",
    "ATTDEF",
    "RAY",
    "XLINE",
    "DIMENSION",
    "LEADER",
    "IMAGE",
    "WIPEOUT",
    "HELIX",
    "MLINE",
    "MLEADER",
]);
/**
 * Iterator for DXF entities stored in the modelspace.
 *
 * PORT: takes the whole DXF document as a string instead of a seekable file
 * name; `errors` is accepted for API parity but unused (the input is already a
 * decoded string).
 *
 * @throws {DXFStructureError} invalid or incomplete DXF file
 */
export class IterDXF {
    structure;
    sections;
    errors;
    content;
    constructor(content, errors = "surrogateescape") {
        this.content = content;
        const [structure, sections] = this._load_index(content);
        this.structure = structure;
        this.sections = sections;
        this.errors = errors;
        if (!this.sections.has("ENTITIES")) {
            throw new DXFStructureError("ENTITIES section not found.");
        }
        if (this.structure.version > "AC1009" && !this.sections.has("OBJECTS")) {
            throw new DXFStructureError("OBJECTS section not found.");
        }
    }
    _load_index(content) {
        const structure = fileindex.load(content);
        const sections = new Map();
        const new_index = [];
        for (const e of structure.index) {
            if (e.code === 0) {
                new_index.push(e);
            }
            else if (e.code === 2) {
                sections.set(e.value, new_index.length - 1);
            }
            // remove all other tags like handles (code == 5)
        }
        structure.index = new_index;
        return [structure, sections];
    }
    get encoding() {
        return this.structure.encoding;
    }
    get dxfversion() {
        return this.structure.version;
    }
    /**
     * Returns a companion object to export parts from the source DXF into another
     * DXF; the new document has the same HEADER, CLASSES, TABLES, BLOCKS and
     * OBJECTS sections, which guarantees all necessary dependencies are present.
     */
    export() {
        const doc = new IterDXFWriter(this);
        // Copy everything from start of source DXF until the first entity of the
        // ENTITIES section to the new DXF.
        const location = this.structure.index[this.sections.get("ENTITIES") + 1].location;
        const data = this.content.substring(0, location);
        doc.write_data(data);
        return doc;
    }
    copy_objects_section(writer) {
        const start_index = this.sections.get("OBJECTS");
        let end_index;
        try {
            end_index = this.structure.get(0, "ENDSEC", start_index);
        }
        catch {
            throw new DXFStructureError("ENDSEC of OBJECTS section not found.");
        }
        const start_location = this.structure.index[start_index].location;
        const end_location = this.structure.index[end_index + 1].location;
        const data = this.content.substring(start_location, end_location);
        writer.write_data(data);
    }
    /**
     * Returns an iterator for all supported DXF entities in the modelspace.
     * These are regular `DXFGraphic` objects but without a valid document
     * assigned; it is not possible to add them to other documents.
     *
     * @param types DXF types which should be returned, or undefined for all
     */
    *modelspace(types) {
        const linked_entity = entity_linker();
        let queued = null;
        const requested_types = _requested_types(types);
        for (const entity of this.load_entities(this.sections.get("ENTITIES") + 1, requested_types)) {
            if (!linked_entity(entity) &&
                entity.dxf.get("paperspace", 0) === 0) {
                // queue one entity for collecting linked entities: VERTEX, ATTRIB
                if (queued) {
                    yield queued;
                }
                queued = entity;
            }
        }
        if (queued) {
            yield queued;
        }
    }
    *load_entities(start, requested_types) {
        const to_str = (data) => data.replace(/\r\n/g, "\n");
        let index = start;
        let entry = this.structure.index[index];
        while (entry.value !== "ENDSEC") {
            index += 1;
            const next_entry = this.structure.index[index];
            const size = next_entry.location - entry.location;
            const data = this.content.substring(entry.location, entry.location + size);
            if (requested_types.has(entry.value)) {
                const xtags = ExtendedTags.fromText(to_str(data));
                yield factoryLoad(xtags);
            }
            entry = next_entry;
        }
    }
    /** PORT: no filesystem handle to release; kept for API parity. */
    close() { }
}
/**
 * Companion writer for {@link IterDXF.export}. Collects the exported document
 * text; retrieve it with {@link getValue} after {@link close}.
 */
export class IterDXFWriter {
    out = new StringWriter();
    loader;
    // PORT: upstream reuses one TagWriter and flips `write_handles` to false on
    // the first handle-less entity; the flag then stays false. We recreate the
    // TagWriter per entity (fresh buffer) but persist the flag here.
    write_handles = true;
    constructor(loader) {
        this.loader = loader;
    }
    write_data(data) {
        this.out.write(data);
    }
    /**
     * Write a DXF entity from the source DXF file to the export file.
     *
     * Don't write entities from a different document than the source DXF file:
     * dependencies and resources will not match.
     */
    write(entity) {
        if (entity.dxf.get("handle") == null) {
            // DXF R12 without handles
            this.write_handles = false;
        }
        const text = new StringWriter();
        const entity_writer = new TagWriter(text, this.loader.dxfversion, this.write_handles);
        entity.exportDxf(entity_writer);
        if (entity.dxftype() === "POLYLINE") {
            const polyline = entity;
            for (const vertex of polyline.vertices) {
                vertex.exportDxf(entity_writer);
            }
            polyline.seqend.exportDxf(entity_writer);
        }
        else if (entity.dxftype() === "INSERT") {
            const insert = entity;
            if (insert.attribs_follow) {
                for (const attrib of insert.attribs) {
                    attrib.exportDxf(entity_writer);
                }
                insert.seqend.exportDxf(entity_writer);
            }
        }
        this.out.write(text.getValue());
    }
    /**
     * Finish the exported DXF. Copying of the OBJECTS section happens here, so
     * calling this is required for a valid document.
     */
    close() {
        this.out.write("  0\r\nENDSEC\r\n"); // for ENTITIES section
        if (this.loader.dxfversion > "AC1009") {
            this.loader.copy_objects_section(this);
        }
        this.out.write("  0\r\nEOF\r\n");
    }
    /** PORT: the collected exported document text. */
    getValue() {
        return this.out.getValue();
    }
}
/**
 * Open DXF content for iterating; be sure to pass valid DXF, no DXF structure
 * checks will be applied.
 *
 * @throws {DXFStructureError} invalid or incomplete DXF file
 */
export function opendxf(content, errors = "surrogateescape") {
    return new IterDXF(content, errors);
}
/**
 * Iterate over all modelspace entities as `DXFGraphic` objects of the DXF
 * document given as a string.
 *
 * @param content full DXF document text
 * @param types DXF types which should be returned, or undefined for all
 */
export function* modelspace(content, types) {
    let prev_code = -1;
    let prev_value = "";
    let entities = false;
    const requested_types = _requested_types(types);
    let queued = null;
    let tags = [];
    const linked_entity = entity_linker();
    for (const tag of tagCompiler(asciiTagsLoader(content))) {
        const code = tag.code;
        const value = tag.value;
        if (entities) {
            if (code === 0) {
                if (tags.length && requested_types.has(tags[0].value)) {
                    const entity = factoryLoad(new ExtendedTags(tags));
                    if (!linked_entity(entity) &&
                        entity.dxf.get("paperspace", 0) === 0) {
                        // queue one entity for collecting linked entities: VERTEX, ATTRIB
                        if (queued) {
                            yield queued;
                        }
                        queued = entity;
                    }
                }
                tags = [tag];
            }
            else {
                tags.push(tag);
            }
            if (code === 0 && value === "ENDSEC") {
                if (queued) {
                    yield queued;
                }
                return;
            }
            continue; // if entities - nothing else matters
        }
        else if (code === 2 && prev_code === 0 && prev_value === "SECTION") {
            entities = value === "ENTITIES";
        }
        prev_code = code;
        prev_value = value;
    }
}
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
export function* single_pass_modelspace(content, types) {
    yield* modelspace(content, types);
}
function _requested_types(types) {
    let requested;
    if (types) {
        requested = new Set();
        for (const t of types) {
            if (SUPPORTED_TYPES.has(t)) {
                requested.add(t);
            }
        }
        if (requested.has("POLYLINE")) {
            requested.add("SEQEND");
            requested.add("VERTEX");
        }
        if (requested.has("INSERT")) {
            requested.add("SEQEND");
            requested.add("ATTRIB");
        }
    }
    else {
        requested = new Set(SUPPORTED_TYPES);
    }
    return requested;
}
