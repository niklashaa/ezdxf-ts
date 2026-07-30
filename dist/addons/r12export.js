// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// Module to export any DXF document as DXF version R12 without modifying the
// source document.
//
// Port of ezdxf/addons/r12export.py
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * I/O: `saveas(doc, filepath)` needs a filesystem (unavailable in the
//   browser). Use `toString(doc)` to get the R12 text, or `write(doc, stream)`
//   with a `TextWriter` collector, or `convert(doc)` to reload as a new
//   `Drawing`.
// * `explode_mtext` depends on the `MTextExplode` add-on (`./mtxpl.js`, ported
//   by a sibling task). `export_hatch` / `export_mpolygon` depend on
//   `DXFPolygon.triangulate` / `renderPatternLines`, which are still phase-5
//   stubs (they throw). Those export paths therefore raise until those
//   dependencies land; the DXF-primitive / LWPOLYLINE / MESH / SPLINE /
//   ELLIPSE / proxy-graphic / virtual-entities paths work today.
import { new as newDoc, read } from "../filemanagement.js";
import * as const_ from "../lldxf/const.js";
import { ProxyGraphic, ProxyGraphicError } from "../proxygraphic.js";
import { renderPolylines2d } from "../path/tools.js";
import { fromHatchOcs } from "../path/converter.js";
import { DXFTagStorage, Insert, Polyline, } from "../entities/index.js";
import { MTextExplode } from "./mtxpl.js";
import { EntitySpace } from "../entitydb.js";
import { VirtualLayout } from "../layouts/index.js";
import { AbstractTagWriter, StringWriter, } from "../lldxf/tagwriter.js";
import { Z_AXIS, Vec3, NULLVEC } from "../math/index.js";
import { R12NameTranslator } from "../r12strict.js";
import { MeshBuilder } from "../render/index.js";
const MAX_SAGITTA = 0.01;
/**
 * Export and reload a DXF document as DXF version R12.
 *
 * PORT: upstream round-trips through a temporary file; here it round-trips
 * through an in-memory string via `read`.
 */
export function convert(doc, max_sagitta = MAX_SAGITTA) {
    const exporter = new R12Exporter(doc, max_sagitta);
    const text = exporter.to_string();
    return read(text);
}
/**
 * Write a DXF document as DXF version R12 to a text stream. `max_sagitta`
 * determines the accuracy of the curve flattening for SPLINE and ELLIPSE.
 */
export function write(doc, stream, max_sagitta = MAX_SAGITTA) {
    const exporter = new R12Exporter(doc, max_sagitta);
    exporter.write(stream);
}
/** PORT: `saveas(doc, filepath)` — no filesystem; use {@link write}/{@link R12Exporter.to_string}. */
export function saveas() {
    throw new Error("PORT: no filesystem in the browser; use write(doc, stream) or " +
        "new R12Exporter(doc).to_string()");
}
/** PORT: `toString(doc)` convenience — the R12 DXF text of `doc`. */
export function toString(doc, max_sagitta = MAX_SAGITTA) {
    return new R12Exporter(doc, max_sagitta).to_string();
}
function spline_to_polyline(spline, max_sagitta, min_segments) {
    const polyline = Polyline.new({
        dxfattribs: {
            layer: spline.dxf.getDefault("layer"),
            linetype: spline.dxf.getDefault("linetype"),
            color: spline.dxf.getDefault("color"),
            flags: const_.POLYLINE_3D_POLYLINE,
        },
    });
    polyline.appendVertices([...spline.flattening(max_sagitta, min_segments)]);
    polyline.newSeqend();
    return polyline;
}
function ellipse_to_polyline(ellipse, max_sagitta, min_segments) {
    const polyline = Polyline.new({
        dxfattribs: {
            layer: ellipse.dxf.getDefault("layer"),
            linetype: ellipse.dxf.getDefault("linetype"),
            color: ellipse.dxf.getDefault("color"),
            flags: const_.POLYLINE_3D_POLYLINE,
        },
    });
    polyline.appendVertices([...ellipse.flattening(max_sagitta, min_segments)]);
    polyline.newSeqend();
    return polyline;
}
function lwpolyline_to_polyline(lwpolyline) {
    const polyline = Polyline.new({
        dxfattribs: {
            layer: lwpolyline.dxf.getDefault("layer"),
            linetype: lwpolyline.dxf.getDefault("linetype"),
            color: lwpolyline.dxf.getDefault("color"),
        },
    });
    polyline.newSeqend();
    polyline.appendFormattedVertices(lwpolyline.getPoints(), "xyseb");
    if (lwpolyline.isClosed) {
        polyline.close();
    }
    if (lwpolyline.dxf.hasattr("const_width")) {
        const width = lwpolyline.dxf.get("const_width");
        polyline.dxf.set("default_start_width", width);
        polyline.dxf.set("default_end_width", width);
    }
    const extrusion = new Vec3(lwpolyline.dxf.getDefault("extrusion"));
    if (!extrusion.isclose(Z_AXIS)) {
        polyline.dxf.set("extrusion", extrusion);
        const elevation = lwpolyline.dxf.getDefault("elevation");
        polyline.dxf.set("elevation", new Vec3(0, 0, elevation));
        // Set z-axis of VERTEX.location to elevation?
    }
    return polyline;
}
function mesh_to_polyface_mesh(mesh) {
    const builder = MeshBuilder.fromMesh(mesh);
    return builder.renderPolyface(new VirtualLayout(), {
        layer: mesh.dxf.getDefault("layer"),
        linetype: mesh.dxf.getDefault("linetype"),
        color: mesh.dxf.getDefault("color"),
    });
}
export function get_xpl_block_name(entity) {
    return `EZDXF_XPL_${entity.dxftype()}_${entity.dxf.get("handle")}`;
}
function export_lwpolyline(exporter, entity) {
    const polyline = lwpolyline_to_polyline(entity);
    if (polyline.vertices.length) {
        polyline.exportDxf(exporter.tagwriter());
    }
}
function export_mesh(exporter, entity) {
    const polyface_mesh = mesh_to_polyface_mesh(entity);
    if (polyface_mesh.vertices.length) {
        polyface_mesh.exportDxf(exporter.tagwriter());
    }
}
function export_spline(exporter, entity) {
    const polyline = spline_to_polyline(entity, exporter.max_sagitta, exporter.min_spline_segments);
    if (polyline.vertices.length) {
        polyline.exportDxf(exporter.tagwriter());
    }
}
function export_ellipse(exporter, entity) {
    const polyline = ellipse_to_polyline(entity, exporter.max_sagitta, exporter.min_ellipse_segments);
    if (polyline.vertices.length) {
        polyline.exportDxf(exporter.tagwriter());
    }
}
function make_insert(name, entity, location = NULLVEC) {
    return Insert.new({
        dxfattribs: {
            name,
            layer: entity.dxf.getDefault("layer"),
            linetype: entity.dxf.getDefault("linetype"),
            color: entity.dxf.getDefault("color"),
            insert: location,
        },
    });
}
function export_proxy_graphic(exporter, entity) {
    const pg = new ProxyGraphic(entity.proxyGraphic);
    let entities;
    try {
        entities = new EntitySpace([...pg.virtualEntities()]);
    }
    catch (e) {
        if (e instanceof ProxyGraphicError) {
            return;
        }
        throw e;
    }
    exporter.export_entity_space(entities);
}
function export_mtext(exporter, entity) {
    const layout = new VirtualLayout();
    exporter.explode_mtext(entity, layout);
    exporter.export_entity_space(layout.entitySpace);
}
function export_virtual_entities(exporter, entity) {
    const layout = new VirtualLayout();
    try {
        for (const e of entity.virtualEntities()) {
            layout.addEntity(e);
        }
    }
    catch {
        return;
    }
    exporter.export_entity_space(layout.entitySpace);
}
function export_pattern_fill(entity, block) {
    const polygon = entity;
    const dxfattribs = {
        layer: entity.dxf.getDefault("layer"),
        color: entity.dxf.getDefault("color"),
    };
    for (const [start, end] of polygon.renderPatternLines()) {
        block.addLine(start, end, dxfattribs);
    }
}
function export_solid_fill(entity, block, max_sagitta, min_segments) {
    const dxfattribs = {
        layer: entity.dxf.getDefault("layer"),
        color: entity.dxf.getDefault("color"),
    };
    const extrusion = new Vec3(entity.dxf.getDefault("extrusion"));
    if (!extrusion.isNull && !extrusion.isclose(Z_AXIS)) {
        dxfattribs["extrusion"] = extrusion;
    }
    // triangulation in OCS coordinates, including elevation and offset values:
    for (const vertices of entity.triangulate(max_sagitta, min_segments)) {
        block.addSolid([...vertices], dxfattribs);
    }
}
function export_hatch(exporter, entity) {
    const hatch = entity;
    // export hatch into an anonymous block
    const block = exporter.new_block(entity);
    const insert = make_insert(block.name, entity);
    insert.exportDxf(exporter.tagwriter());
    if (hatch.hasPatternFill) {
        export_pattern_fill(entity, block);
    }
    else {
        export_solid_fill(entity, block, exporter.max_sagitta, exporter.min_spline_segments);
    }
}
function export_mpolygon(exporter, entity) {
    const mpolygon = entity;
    // export mpolygon into an anonymous block
    const block = exporter.new_block(entity);
    const insert = make_insert(block.name, entity);
    insert.exportDxf(exporter.tagwriter());
    // elevation is the z-axis of the vertices
    renderPolylines2d(block, fromHatchOcs(mpolygon, new Vec3(mpolygon.dxf.getDefault("offset"))), {
        distance: exporter.max_sagitta,
        segments: exporter.min_spline_segments,
        extrusion: new Vec3(mpolygon.dxf.getDefault("extrusion")),
        dxfattribs: {
            layer: entity.dxf.getDefault("layer"),
            linetype: entity.dxf.getDefault("linetype"),
            color: entity.dxf.getDefault("color"),
        },
    });
    if (mpolygon.hasPatternFill) {
        export_pattern_fill(entity, block);
    }
    else {
        export_solid_fill(entity, block, exporter.max_sagitta, exporter.min_spline_segments);
    }
}
function export_acad_table(exporter, entity) {
    const table = entity;
    const location = table.getInsertLocation();
    const block_name = table.getBlockName();
    if (!block_name.startsWith("*T")) {
        return;
    }
    let acdb_entity;
    try {
        acdb_entity = table.xtags.getSubclass("AcDbEntity");
    }
    catch (e) {
        if (e instanceof const_.DXFIndexError) {
            return;
        }
        throw e;
    }
    const layer = acdb_entity.getFirstValue(8, "0");
    const insert = Insert.new({
        dxfattribs: { name: block_name, layer, insert: location },
    });
    insert.exportDxf(exporter.tagwriter());
}
// Possible name tags to translate — see upstream comment block.
const NAME_TAG_CODES = new Set([2, 3, 6, 7, 8, 1001, 1003]);
/** PORT: `TAG_STRING_FORMAT % (code, value)`. */
function r12TagStr(code, value) {
    return `${String(code).padStart(3, " ")}\n${value}\n`;
}
/**
 * PORT: upstream `R12TagWriter(TagWriter)`. TypeScript's `TagWriter` holds a
 * private, read-only stream and cannot be re-targeted, so this subclasses the
 * abstract base and reimplements the low-level methods, adding the mutable
 * stream (`set_stream`), XDATA skipping, and R12 name sanitizing.
 */
export class R12TagWriter extends AbstractTagWriter {
    _stream;
    skip_xdata = false;
    current_entity = "";
    translator = new R12NameTranslator();
    constructor(stream) {
        super();
        this._stream = stream;
        this.dxfversion = const_.DXF12;
        this.writeHandles = false;
    }
    set_stream(stream) {
        this._stream = stream;
    }
    writeTag(tag) {
        const code = tag.code;
        const value = tag.value;
        if (code === 0) {
            this.current_entity = String(value);
        }
        if (code > 999 && this.skip_xdata) {
            return;
        }
        if (NAME_TAG_CODES.has(code)) {
            this._stream.write(r12TagStr(code, this.sanitize_name(code, value)));
        }
        else {
            this._stream.write(tag.dxfstr());
        }
    }
    writeTag2(code, value) {
        if (code > 999 && this.skip_xdata) {
            return;
        }
        if (code === 0) {
            this.current_entity = String(value);
        }
        let v = value;
        if (NAME_TAG_CODES.has(code)) {
            v = this.sanitize_name(code, value);
        }
        this._stream.write(r12TagStr(code, v));
    }
    writeStr(s) {
        this._stream.write(s);
    }
    sanitize_name(code, name) {
        // sanitize group code 3 + 4 — see upstream comment block.
        if (code === 3 && this.current_entity !== "DIMENSION") {
            return name;
        }
        return this.translator.translate(name);
    }
}
/**
 * PORT: upstream monkeypatches `tables.styles` with this; keep the same shape
 * (used only for the `export_dxf` call during table export).
 */
export class SpecialStyleTable {
    styles;
    extra_styles;
    constructor(styles, extra_styles) {
        this.styles = styles;
        this.extra_styles = extra_styles;
    }
    get_text_styles() {
        const entries = [...this.styles.entries.values()];
        for (const [name, extra_style] of this.extra_styles.entries) {
            if (!this.styles.hasEntry(name)) {
                entries.push(extra_style);
            }
        }
        return entries;
    }
    // PORT: named `exportDxf` (not `export_dxf`) because it stands in for a
    // `TextstyleTable` and `TablesSection.exportDxf` calls `styles.exportDxf`.
    exportDxf(tagwriter) {
        const text_styles = this.get_text_styles();
        tagwriter.writeTag2(0, "TABLE");
        tagwriter.writeTag2(2, "STYLE");
        tagwriter.writeTag2(70, text_styles.length);
        for (const style of text_styles) {
            style.exportDxf(tagwriter);
        }
        tagwriter.writeTag2(0, "ENDTAB");
    }
}
const EOF_STR = "0\nEOF\n";
function detect_max_block_number(names) {
    let max_number = 0;
    for (let name of names) {
        name = name.toUpperCase();
        if (!name.startsWith("*")) {
            continue;
        }
        const rest = name.slice(2);
        if (!/^[+-]?[0-9]+$/.test(rest.trim())) {
            continue;
        }
        const number = parseInt(rest, 10);
        max_number = Math.max(max_number, number);
    }
    return max_number + 1;
}
export class R12Exporter {
    _doc;
    _tagwriter;
    max_sagitta;
    min_spline_segments = 4; // flattening SPLINE
    min_ellipse_segments = 8; // flattening ELLIPSE
    _extra_doc;
    _next_block_number;
    exporters;
    constructor(doc, max_sagitta = 0.01) {
        this._doc = doc;
        this._tagwriter = new R12TagWriter(new StringWriter());
        this.max_sagitta = max_sagitta;
        this._extra_doc = newDoc("R12");
        this._next_block_number = detect_max_block_number([...doc.block_records].map((br) => br.dxf.get("name")));
        // Exporters convert newer entity types into DXF R12 types. Newer entity
        // types without an exporter are ignored.
        this.exporters = new Map([
            ["LWPOLYLINE", export_lwpolyline],
            ["MESH", export_mesh],
            ["SPLINE", export_spline],
            ["ELLIPSE", export_ellipse],
            ["MTEXT", export_mtext],
            ["LEADER", export_virtual_entities],
            ["MLEADER", export_virtual_entities],
            ["MULTILEADER", export_virtual_entities],
            ["MLINE", export_virtual_entities],
            ["HATCH", export_hatch],
            ["MPOLYGON", export_mpolygon],
            ["ACAD_TABLE", export_acad_table],
        ]);
    }
    disable_exporter(entity_type) {
        this.exporters.delete(entity_type);
    }
    get doc() {
        return this._doc;
    }
    tagwriter(stream) {
        if (stream !== undefined) {
            this._tagwriter.set_stream(stream);
        }
        return this._tagwriter;
    }
    /** Write DXF document to a text stream. */
    write(stream) {
        stream.write(this.to_string());
    }
    /** Export DXF document as string. */
    to_string() {
        // export layouts before blocks: may create new anonymous blocks
        const entities = this.export_layouts_to_string();
        // export blocks before HEADER and TABLES sections: may create new styles
        const blocks = this.export_blocks_to_string();
        return [
            this.export_header_to_string(),
            this.export_tables_to_string(),
            blocks,
            entities,
            EOF_STR,
        ].join("");
    }
    next_block_name(char) {
        const name = `*${char}${this._next_block_number}`;
        this._next_block_number += 1;
        return name;
    }
    new_block(entity) {
        const name = this.next_block_name("U");
        return this._extra_doc.blocks.new(name, NULLVEC, {
            layer: entity.dxf.get("layer", "0"),
            flags: const_.BLK_ANONYMOUS,
        });
    }
    export_header_to_string() {
        const in_memory_stream = new StringWriter();
        this._doc.header.exportDxf(this.tagwriter(in_memory_stream));
        return in_memory_stream.getValue();
    }
    export_tables_to_string() {
        // DXF R12 does not support XDATA in tables according to Autodesk DWG TrueView
        const in_memory_stream = new StringWriter();
        const tables = this._doc.tables;
        const preserve_table = tables.styles;
        tables.styles = new SpecialStyleTable(this._doc.styles, this._extra_doc.styles);
        const tagwriter = this.tagwriter(in_memory_stream);
        tagwriter.skip_xdata = true;
        tables.exportDxf(tagwriter);
        tables.styles = preserve_table;
        tagwriter.skip_xdata = false;
        return in_memory_stream.getValue();
    }
    export_blocks_to_string() {
        const in_memory_stream = new StringWriter();
        this._tagwriter.set_stream(in_memory_stream);
        this._write_section_header("BLOCKS");
        for (const block_record of this._doc.block_records) {
            if (block_record.isAnyPaperspace &&
                !block_record.isActivePaperspace) {
                continue;
            }
            const name = block_record.dxf.get("name").toLowerCase();
            if (name === "$model_space" || name === "$paper_space") {
                // These block names collide with the translated names of the
                // *Model_Space and *Paper_Space blocks.
                continue;
            }
            this._export_block_record(block_record);
        }
        let extra_blocks = this.get_extra_blocks();
        while (extra_blocks.length) {
            for (const block_record of extra_blocks) {
                this._export_block_record(block_record);
                this.discard_extra_block(block_record.dxf.get("name"));
            }
            // block record export can create further blocks
            extra_blocks = this.get_extra_blocks();
        }
        this._write_endsec();
        return in_memory_stream.getValue();
    }
    discard_extra_block(name) {
        this._extra_doc.block_records.discard(name);
    }
    get_extra_blocks() {
        return [...this._extra_doc.block_records].filter((br) => br.dxf.get("name").startsWith("*U"));
    }
    explode_mtext(mtext, layout) {
        const xpl = new MTextExplode(layout, this._extra_doc);
        try {
            xpl.explode(mtext, false);
        }
        finally {
            xpl.finalize();
        }
    }
    export_layouts_to_string() {
        const in_memory_stream = new StringWriter();
        this._tagwriter.set_stream(in_memory_stream);
        this._write_section_header("ENTITIES");
        this.export_entity_space(this._doc.modelspace().entitySpace);
        this.export_entity_space(this._doc.paperspace().entitySpace);
        this._write_endsec();
        return in_memory_stream.getValue();
    }
    _export_block_record(block_record) {
        const tagwriter = this._tagwriter;
        block_record.block.exportDxf(tagwriter);
        if (!block_record.isAnyLayout) {
            this.export_entity_space(block_record.entitySpace);
        }
        block_record.endblk.exportDxf(tagwriter);
    }
    export_entity_space(space) {
        const tagwriter = this._tagwriter;
        for (const entity of space) {
            const minVer = entity.constructor.MIN_DXF_VERSION_FOR_EXPORT;
            if (minVer > const_.DXF12 || entity instanceof DXFTagStorage) {
                const exporter = this.exporters.get(entity.dxftype());
                if (exporter) {
                    exporter(this, entity);
                    continue;
                }
                if (entity.proxyGraphic) {
                    export_proxy_graphic(this, entity);
                }
            }
            else {
                entity.exportDxf(tagwriter);
            }
        }
    }
    _write_section_header(name) {
        this._tagwriter.writeStr(`  0\nSECTION\n  2\n${name}\n`);
    }
    _write_endsec() {
        this._tagwriter.writeTag2(0, "ENDSEC");
    }
}
