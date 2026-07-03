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
import { Drawing } from "../document.js";
import {
  type DXFEntity,
  DXFTagStorage,
  Ellipse,
  Hatch,
  Insert,
  LWPolyline,
  MPolygon,
  MText,
  Mesh,
  Polyface,
  Polyline,
  Spline,
  type Textstyle,
  AcadTableBlockContent,
} from "../entities/index.js";
import type { DXFGraphic } from "../entities/index.js";
import type { BlockRecord } from "../entities/index.js";
import { DXFPolygon } from "../entities/polygon.js";
import { MTextExplode } from "./mtxpl.js";
import { EntitySpace } from "../entitydb.js";
import { BlockLayout, VirtualLayout } from "../layouts/index.js";
import type { BaseLayout } from "../layouts/index.js";
import {
  TagWriter,
  AbstractTagWriter,
  StringWriter,
  type TextWriter,
} from "../lldxf/tagwriter.js";
import type { DXFTag } from "../lldxf/types.js";
import { Z_AXIS, Vec3, NULLVEC } from "../math/index.js";
import { R12NameTranslator } from "../r12strict.js";
import { MeshBuilder } from "../render/index.js";
import type { TextstyleTable } from "../sections/table.js";

const MAX_SAGITTA = 0.01;

/**
 * Export and reload a DXF document as DXF version R12.
 *
 * PORT: upstream round-trips through a temporary file; here it round-trips
 * through an in-memory string via `read`.
 */
export function convert(doc: Drawing, max_sagitta: number = MAX_SAGITTA): Drawing {
  const exporter = new R12Exporter(doc, max_sagitta);
  const text = exporter.to_string();
  return read(text);
}

/**
 * Write a DXF document as DXF version R12 to a text stream. `max_sagitta`
 * determines the accuracy of the curve flattening for SPLINE and ELLIPSE.
 */
export function write(
  doc: Drawing,
  stream: TextWriter,
  max_sagitta: number = MAX_SAGITTA,
): void {
  const exporter = new R12Exporter(doc, max_sagitta);
  exporter.write(stream);
}

/** PORT: `saveas(doc, filepath)` — no filesystem; use {@link write}/{@link R12Exporter.to_string}. */
export function saveas(): never {
  throw new Error(
    "PORT: no filesystem in the browser; use write(doc, stream) or " +
      "new R12Exporter(doc).to_string()",
  );
}

/** PORT: `toString(doc)` convenience — the R12 DXF text of `doc`. */
export function toString(doc: Drawing, max_sagitta: number = MAX_SAGITTA): string {
  return new R12Exporter(doc, max_sagitta).to_string();
}

function spline_to_polyline(
  spline: Spline,
  max_sagitta: number,
  min_segments: number,
): Polyline {
  const polyline = Polyline.new({
    dxfattribs: {
      layer: spline.dxf.getDefault("layer"),
      linetype: spline.dxf.getDefault("linetype"),
      color: spline.dxf.getDefault("color"),
      flags: const_.POLYLINE_3D_POLYLINE,
    },
  }) as Polyline;
  polyline.appendVertices([...spline.flattening(max_sagitta, min_segments)]);
  polyline.newSeqend();
  return polyline;
}

function ellipse_to_polyline(
  ellipse: Ellipse,
  max_sagitta: number,
  min_segments: number,
): Polyline {
  const polyline = Polyline.new({
    dxfattribs: {
      layer: ellipse.dxf.getDefault("layer"),
      linetype: ellipse.dxf.getDefault("linetype"),
      color: ellipse.dxf.getDefault("color"),
      flags: const_.POLYLINE_3D_POLYLINE,
    },
  }) as Polyline;
  polyline.appendVertices([...ellipse.flattening(max_sagitta, min_segments)]);
  polyline.newSeqend();
  return polyline;
}

function lwpolyline_to_polyline(lwpolyline: LWPolyline): Polyline {
  const polyline = Polyline.new({
    dxfattribs: {
      layer: lwpolyline.dxf.getDefault("layer"),
      linetype: lwpolyline.dxf.getDefault("linetype"),
      color: lwpolyline.dxf.getDefault("color"),
    },
  }) as Polyline;
  polyline.newSeqend();
  polyline.appendFormattedVertices(lwpolyline.getPoints(), "xyseb");
  if (lwpolyline.isClosed) {
    polyline.close();
  }
  if (lwpolyline.dxf.hasattr("const_width")) {
    const width = lwpolyline.dxf.get("const_width") as number;
    polyline.dxf.set("default_start_width", width);
    polyline.dxf.set("default_end_width", width);
  }
  const extrusion = new Vec3(lwpolyline.dxf.getDefault("extrusion") as never);
  if (!extrusion.isclose(Z_AXIS)) {
    polyline.dxf.set("extrusion", extrusion);
    const elevation = lwpolyline.dxf.getDefault("elevation") as number;
    polyline.dxf.set("elevation", new Vec3(0, 0, elevation));
    // Set z-axis of VERTEX.location to elevation?
  }
  return polyline;
}

function mesh_to_polyface_mesh(mesh: Mesh): Polyface {
  const builder = MeshBuilder.fromMesh(mesh);
  return builder.renderPolyface(new VirtualLayout() as never, {
    layer: mesh.dxf.getDefault("layer"),
    linetype: mesh.dxf.getDefault("linetype"),
    color: mesh.dxf.getDefault("color"),
  }) as unknown as Polyface;
}

export function get_xpl_block_name(entity: DXFEntity): string {
  return `EZDXF_XPL_${entity.dxftype()}_${entity.dxf.get("handle")}`;
}

function export_lwpolyline(exporter: R12Exporter, entity: DXFEntity): void {
  const polyline = lwpolyline_to_polyline(entity as LWPolyline);
  if (polyline.vertices.length) {
    polyline.exportDxf(exporter.tagwriter());
  }
}

function export_mesh(exporter: R12Exporter, entity: DXFEntity): void {
  const polyface_mesh = mesh_to_polyface_mesh(entity as Mesh);
  if (polyface_mesh.vertices.length) {
    polyface_mesh.exportDxf(exporter.tagwriter());
  }
}

function export_spline(exporter: R12Exporter, entity: DXFEntity): void {
  const polyline = spline_to_polyline(
    entity as Spline,
    exporter.max_sagitta,
    exporter.min_spline_segments,
  );
  if (polyline.vertices.length) {
    polyline.exportDxf(exporter.tagwriter());
  }
}

function export_ellipse(exporter: R12Exporter, entity: DXFEntity): void {
  const polyline = ellipse_to_polyline(
    entity as Ellipse,
    exporter.max_sagitta,
    exporter.min_ellipse_segments,
  );
  if (polyline.vertices.length) {
    polyline.exportDxf(exporter.tagwriter());
  }
}

function make_insert(
  name: string,
  entity: DXFEntity,
  location: Vec3 = NULLVEC,
): Insert {
  return Insert.new({
    dxfattribs: {
      name,
      layer: entity.dxf.getDefault("layer"),
      linetype: entity.dxf.getDefault("linetype"),
      color: entity.dxf.getDefault("color"),
      insert: location,
    },
  }) as Insert;
}

function export_proxy_graphic(exporter: R12Exporter, entity: DXFEntity): void {
  const pg = new ProxyGraphic(entity.proxyGraphic!);
  let entities: EntitySpace;
  try {
    entities = new EntitySpace([...pg.virtualEntities()] as never);
  } catch (e) {
    if (e instanceof ProxyGraphicError) {
      return;
    }
    throw e;
  }
  exporter.export_entity_space(entities);
}

function export_mtext(exporter: R12Exporter, entity: DXFEntity): void {
  const layout = new VirtualLayout();
  exporter.explode_mtext(entity as MText, layout as unknown as BaseLayout);
  exporter.export_entity_space(layout.entitySpace);
}

function export_virtual_entities(
  exporter: R12Exporter,
  entity: DXFEntity,
): void {
  const layout = new VirtualLayout();
  try {
    for (const e of (
      entity as unknown as { virtualEntities(): Iterable<DXFGraphic> }
    ).virtualEntities()) {
      layout.addEntity(e);
    }
  } catch {
    return;
  }
  exporter.export_entity_space(layout.entitySpace);
}

function export_pattern_fill(entity: DXFEntity, block: BlockLayout): void {
  const polygon = entity as DXFPolygon;
  const dxfattribs = {
    layer: entity.dxf.getDefault("layer"),
    color: entity.dxf.getDefault("color"),
  };
  for (const [start, end] of polygon.renderPatternLines()) {
    block.addLine(start, end, { dxfattribs });
  }
}

function export_solid_fill(
  entity: DXFPolygon,
  block: BlockLayout,
  max_sagitta: number,
  min_segments: number,
): void {
  const dxfattribs: Record<string, unknown> = {
    layer: entity.dxf.getDefault("layer"),
    color: entity.dxf.getDefault("color"),
  };

  const extrusion = new Vec3(entity.dxf.getDefault("extrusion") as never);
  if (!extrusion.isNull && !extrusion.isclose(Z_AXIS)) {
    dxfattribs["extrusion"] = extrusion;
  }

  // triangulation in OCS coordinates, including elevation and offset values:
  for (const vertices of entity.triangulate(max_sagitta, min_segments)) {
    block.addSolid([...vertices], { dxfattribs });
  }
}

function export_hatch(exporter: R12Exporter, entity: DXFEntity): void {
  const hatch = entity as Hatch;
  // export hatch into an anonymous block
  const block = exporter.new_block(entity);
  const insert = make_insert(block.name, entity);
  insert.exportDxf(exporter.tagwriter());

  if (hatch.hasPatternFill) {
    export_pattern_fill(entity, block);
  } else {
    export_solid_fill(
      entity as unknown as DXFPolygon,
      block,
      exporter.max_sagitta,
      exporter.min_spline_segments,
    );
  }
}

function export_mpolygon(exporter: R12Exporter, entity: DXFEntity): void {
  const mpolygon = entity as MPolygon;
  // export mpolygon into an anonymous block
  const block = exporter.new_block(entity);
  const insert = make_insert(block.name, entity);
  insert.exportDxf(exporter.tagwriter());

  // elevation is the z-axis of the vertices
  renderPolylines2d(
    block as never,
    fromHatchOcs(
      mpolygon as never,
      new Vec3(mpolygon.dxf.getDefault("offset") as never),
    ),
    {
      distance: exporter.max_sagitta,
      segments: exporter.min_spline_segments,
      extrusion: new Vec3(mpolygon.dxf.getDefault("extrusion") as never),
      dxfattribs: {
        layer: entity.dxf.getDefault("layer"),
        linetype: entity.dxf.getDefault("linetype"),
        color: entity.dxf.getDefault("color"),
      },
    },
  );
  if (mpolygon.hasPatternFill) {
    export_pattern_fill(entity, block);
  } else {
    export_solid_fill(
      entity as unknown as DXFPolygon,
      block,
      exporter.max_sagitta,
      exporter.min_spline_segments,
    );
  }
}

function export_acad_table(exporter: R12Exporter, entity: DXFEntity): void {
  const table = entity as AcadTableBlockContent;
  const location = table.getInsertLocation();
  const block_name = table.getBlockName();
  if (!block_name.startsWith("*T")) {
    return;
  }
  let acdb_entity;
  try {
    acdb_entity = table.xtags.getSubclass("AcDbEntity");
  } catch (e) {
    if (e instanceof const_.DXFIndexError) {
      return;
    }
    throw e;
  }
  const layer = acdb_entity.getFirstValue(8, "0") as string;
  const insert = Insert.new({
    dxfattribs: { name: block_name, layer, insert: location },
  }) as Insert;
  insert.exportDxf(exporter.tagwriter());
}

// Possible name tags to translate — see upstream comment block.
const NAME_TAG_CODES = new Set<number>([2, 3, 6, 7, 8, 1001, 1003]);

/** PORT: `TAG_STRING_FORMAT % (code, value)`. */
function r12TagStr(code: number, value: unknown): string {
  return `${String(code).padStart(3, " ")}\n${value}\n`;
}

/**
 * PORT: upstream `R12TagWriter(TagWriter)`. TypeScript's `TagWriter` holds a
 * private, read-only stream and cannot be re-targeted, so this subclasses the
 * abstract base and reimplements the low-level methods, adding the mutable
 * stream (`set_stream`), XDATA skipping, and R12 name sanitizing.
 */
export class R12TagWriter extends AbstractTagWriter {
  private _stream: TextWriter;
  skip_xdata = false;
  current_entity = "";
  translator = new R12NameTranslator();

  constructor(stream: TextWriter) {
    super();
    this._stream = stream;
    this.dxfversion = const_.DXF12;
    this.writeHandles = false;
  }

  set_stream(stream: TextWriter): void {
    this._stream = stream;
  }

  writeTag(tag: DXFTag): void {
    const code = tag.code;
    const value = tag.value;
    if (code === 0) {
      this.current_entity = String(value);
    }
    if (code > 999 && this.skip_xdata) {
      return;
    }
    if (NAME_TAG_CODES.has(code)) {
      this._stream.write(r12TagStr(code, this.sanitize_name(code, value as string)));
    } else {
      this._stream.write(tag.dxfstr());
    }
  }

  writeTag2(code: number, value: unknown): void {
    if (code > 999 && this.skip_xdata) {
      return;
    }
    if (code === 0) {
      this.current_entity = String(value);
    }
    let v = value;
    if (NAME_TAG_CODES.has(code)) {
      v = this.sanitize_name(code, value as string);
    }
    this._stream.write(r12TagStr(code, v));
  }

  writeStr(s: string): void {
    this._stream.write(s);
  }

  sanitize_name(code: number, name: string): string {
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
  constructor(
    private styles: TextstyleTable,
    private extra_styles: TextstyleTable,
  ) {}

  get_text_styles(): Textstyle[] {
    const entries = [...this.styles.entries.values()] as Textstyle[];
    for (const [name, extra_style] of this.extra_styles.entries) {
      if (!this.styles.hasEntry(name)) {
        entries.push(extra_style as Textstyle);
      }
    }
    return entries;
  }

  // PORT: named `exportDxf` (not `export_dxf`) because it stands in for a
  // `TextstyleTable` and `TablesSection.exportDxf` calls `styles.exportDxf`.
  exportDxf(tagwriter: AbstractTagWriter): void {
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

function detect_max_block_number(names: string[]): number {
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

type Exporter = (exporter: R12Exporter, entity: DXFEntity) => void;

export class R12Exporter {
  private _doc: Drawing;
  private _tagwriter: R12TagWriter;
  max_sagitta: number;
  min_spline_segments = 4; // flattening SPLINE
  min_ellipse_segments = 8; // flattening ELLIPSE
  private _extra_doc: Drawing;
  private _next_block_number: number;
  exporters: Map<string, Exporter>;

  constructor(doc: Drawing, max_sagitta = 0.01) {
    this._doc = doc;
    this._tagwriter = new R12TagWriter(new StringWriter());
    this.max_sagitta = max_sagitta;
    this._extra_doc = newDoc("R12");
    this._next_block_number = detect_max_block_number(
      [...doc.block_records].map((br) => br.dxf.get("name") as string),
    );
    // Exporters convert newer entity types into DXF R12 types. Newer entity
    // types without an exporter are ignored.
    this.exporters = new Map<string, Exporter>([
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

  disable_exporter(entity_type: string): void {
    this.exporters.delete(entity_type);
  }

  get doc(): Drawing {
    return this._doc;
  }

  tagwriter(stream?: TextWriter): R12TagWriter {
    if (stream !== undefined) {
      this._tagwriter.set_stream(stream);
    }
    return this._tagwriter;
  }

  /** Write DXF document to a text stream. */
  write(stream: TextWriter): void {
    stream.write(this.to_string());
  }

  /** Export DXF document as string. */
  to_string(): string {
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

  next_block_name(char: string): string {
    const name = `*${char}${this._next_block_number}`;
    this._next_block_number += 1;
    return name;
  }

  new_block(entity: DXFEntity): BlockLayout {
    const name = this.next_block_name("U");
    return this._extra_doc.blocks.new(name, NULLVEC, {
      layer: entity.dxf.get("layer", "0"),
      flags: const_.BLK_ANONYMOUS,
    });
  }

  export_header_to_string(): string {
    const in_memory_stream = new StringWriter();
    this._doc.header.exportDxf(this.tagwriter(in_memory_stream));
    return in_memory_stream.getValue();
  }

  export_tables_to_string(): string {
    // DXF R12 does not support XDATA in tables according to Autodesk DWG TrueView
    const in_memory_stream = new StringWriter();
    const tables = this._doc.tables;
    const preserve_table = tables.styles;
    tables.styles = new SpecialStyleTable(
      this._doc.styles,
      this._extra_doc.styles,
    ) as unknown as TextstyleTable;

    const tagwriter = this.tagwriter(in_memory_stream);
    tagwriter.skip_xdata = true;
    tables.exportDxf(tagwriter);
    tables.styles = preserve_table;
    tagwriter.skip_xdata = false;
    return in_memory_stream.getValue();
  }

  export_blocks_to_string(): string {
    const in_memory_stream = new StringWriter();
    this._tagwriter.set_stream(in_memory_stream);

    this._write_section_header("BLOCKS");
    for (const block_record of this._doc.block_records) {
      if (
        block_record.isAnyPaperspace &&
        !block_record.isActivePaperspace
      ) {
        continue;
      }
      const name = (block_record.dxf.get("name") as string).toLowerCase();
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
        this.discard_extra_block(block_record.dxf.get("name") as string);
      }
      // block record export can create further blocks
      extra_blocks = this.get_extra_blocks();
    }

    this._write_endsec();
    return in_memory_stream.getValue();
  }

  discard_extra_block(name: string): void {
    this._extra_doc.block_records.discard(name);
  }

  get_extra_blocks(): BlockRecord[] {
    return [...this._extra_doc.block_records].filter((br) =>
      (br.dxf.get("name") as string).startsWith("*U"),
    );
  }

  explode_mtext(mtext: MText, layout: BaseLayout): void {
    const xpl = new MTextExplode(layout, this._extra_doc);
    try {
      xpl.explode(mtext, false);
    } finally {
      xpl.finalize();
    }
  }

  export_layouts_to_string(): string {
    const in_memory_stream = new StringWriter();
    this._tagwriter.set_stream(in_memory_stream);

    this._write_section_header("ENTITIES");
    this.export_entity_space(this._doc.modelspace().entitySpace);
    this.export_entity_space(this._doc.paperspace().entitySpace);
    this._write_endsec();
    return in_memory_stream.getValue();
  }

  private _export_block_record(block_record: BlockRecord): void {
    const tagwriter = this._tagwriter;
    block_record.block!.exportDxf(tagwriter);
    if (!block_record.isAnyLayout) {
      this.export_entity_space(block_record.entitySpace);
    }
    block_record.endblk!.exportDxf(tagwriter);
  }

  export_entity_space(space: EntitySpace): void {
    const tagwriter = this._tagwriter;
    for (const entity of space) {
      const minVer = (
        entity.constructor as unknown as { MIN_DXF_VERSION_FOR_EXPORT: string }
      ).MIN_DXF_VERSION_FOR_EXPORT;
      if (minVer > const_.DXF12 || entity instanceof DXFTagStorage) {
        const exporter = this.exporters.get(entity.dxftype());
        if (exporter) {
          exporter(this, entity as unknown as DXFEntity);
          continue;
        }
        if ((entity as DXFEntity).proxyGraphic) {
          export_proxy_graphic(this, entity as unknown as DXFEntity);
        }
      } else {
        (entity as unknown as DXFGraphic).exportDxf(tagwriter);
      }
    }
  }

  private _write_section_header(name: string): void {
    this._tagwriter.writeStr(`  0\nSECTION\n  2\n${name}\n`);
  }

  private _write_endsec(): void {
    this._tagwriter.writeTag2(0, "ENDSEC");
  }
}
