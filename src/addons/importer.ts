// Purpose: Import data from another DXF document
// Copyright (c) 2013-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/addons/importer.py

import * as const_ from "../lldxf/const.js";
import { ARROWS } from "../render/arrows.js";
import {
  type DXFEntity,
  type DXFGraphic,
  Hatch,
  Polyline,
  DimStyle,
  Dimension,
  Viewport,
  Linetype,
  Insert,
} from "../entities/index.js";
import type { Drawing } from "../document.js";
import type { BaseLayout, Layout } from "../layouts/index.js";
import type { Table } from "../sections/table.js";

// PORT: `logging.getLogger("ezdxf")` — no-op, like the other ported modules.
const logger = {
  debug(_msg: string): void {},
  warning(_msg: string): void {},
  error(_msg: string): void {},
};

const IMPORT_TABLES = ["linetypes", "layers", "styles", "dimstyles"];
const IMPORT_ENTITIES = new Set<string>([
  "LINE",
  "POINT",
  "CIRCLE",
  "ARC",
  "TEXT",
  "SOLID",
  "TRACE",
  "3DFACE",
  "SHAPE",
  "POLYLINE",
  "ATTRIB",
  "INSERT",
  "ELLIPSE",
  "MTEXT",
  "LWPOLYLINE",
  "SPLINE",
  "HATCH",
  "MESH",
  "XLINE",
  "RAY",
  "ATTDEF",
  "DIMENSION",
  "LEADER", // dimension style override not supported!
  "VIEWPORT",
]);

/**
 * The `Importer` class is the central element for importing data from other
 * DXF documents.
 *
 * @param source source `Drawing`
 * @param target target `Drawing`
 */
export class Importer {
  source: Drawing;
  target: Drawing;

  used_layers = new Set<string>();
  used_linetypes = new Set<string>();
  used_styles = new Set<string>();
  used_shape_files = new Set<string>(); // style entry without a name!
  used_dimstyles = new Set<string>();
  used_arrows = new Set<string>();
  handle_mapping = new Map<string, string>(); // old_handle: new_handle

  // collects all imported INSERT entities, for later name resolving.
  imported_inserts: DXFEntity[] = [];

  // collects all imported block names and their assigned new name
  imported_blocks = new Map<string, string>();

  private _default_plotstyle_handle: string;
  private _default_material_handle: string;

  constructor(source: Drawing, target: Drawing) {
    this.source = source;
    this.target = target;
    this._default_plotstyle_handle = (
      this.target.plotstyles.at("Normal") as DXFEntity
    ).dxf.handle as string;
    this._default_material_handle = (
      this.target.materials.at("Global") as unknown as DXFEntity
    ).dxf.handle as string;
  }

  /** PORT: `getattr(self.<doc>.tables, name)` for the four importable tables. */
  private _sourceTable(name: string): Table<DXFEntity> {
    return getDocTable(this.source, name);
  }
  private _targetTable(name: string): Table<DXFEntity> {
    return getDocTable(this.target, name);
  }

  /** Register used resources. */
  private _add_used_resources(entity: DXFEntity): void {
    this.used_layers.add(entity.getDxfAttrib("layer", "0") as string);
    this.used_linetypes.add(
      entity.getDxfAttrib("linetype", "BYLAYER") as string,
    );
    if (entity.isSupportedDxfAttrib("style")) {
      this.used_styles.add(entity.getDxfAttrib("style", "Standard") as string);
    }
    if (entity.isSupportedDxfAttrib("dimstyle")) {
      this.used_dimstyles.add(
        entity.getDxfAttrib("dimstyle", "Standard") as string,
      );
    }
  }

  private _add_dimstyle_resources(dimstyle: DimStyle): void {
    this.used_styles.add(dimstyle.getDxfAttrib("dimtxsty", "Standard") as string);
    this.used_linetypes.add(
      dimstyle.getDxfAttrib("dimltype", "BYLAYER") as string,
    );
    this.used_linetypes.add(
      dimstyle.getDxfAttrib("dimltex1", "BYLAYER") as string,
    );
    this.used_linetypes.add(
      dimstyle.getDxfAttrib("dimltex2", "BYLAYER") as string,
    );
    this.used_arrows.add(dimstyle.getDxfAttrib("dimblk", "") as string);
    this.used_arrows.add(dimstyle.getDxfAttrib("dimblk1", "") as string);
    this.used_arrows.add(dimstyle.getDxfAttrib("dimblk2", "") as string);
    this.used_arrows.add(dimstyle.getDxfAttrib("dimldrblk", "") as string);
  }

  private _add_linetype_resources(linetype: Linetype): void {
    if (!linetype.patternTags.isComplexType()) {
      return;
    }
    const style_handle = linetype.patternTags.getStyleHandle();
    const style = this.source.entitydb.get(style_handle);
    if (style == null) {
      return;
    }
    if (style.dxf.get("name") === "") {
      // Shape file entries have no name!
      this.used_shape_files.add(style.dxf.get("font") as string);
    } else {
      this.used_styles.add(style.dxf.get("name") as string);
    }
  }

  /**
   * Import DXF tables from the source document into the target document.
   *
   * @param table_names iterable of table names, a single table name, or "*"
   * @param replace `true` to replace existing table entries, else ignore them
   */
  import_tables(
    table_names: string | Iterable<string> = "*",
    replace = false,
  ): void {
    let names: Iterable<string>;
    if (typeof table_names === "string") {
      if (table_names === "*") {
        names = IMPORT_TABLES;
      } else {
        names = [table_names];
      }
    } else {
      names = table_names;
    }
    for (const table_name of names) {
      this.import_table(table_name, "*", replace);
    }
  }

  /**
   * Import specific table entries from the source into the target document.
   *
   * @param name valid names are "layers", "linetypes", "styles", "dimstyles"
   * @param entries iterable of entry names, a single name, or "*" for all
   * @param replace `true` to replace an existing table entry, else ignore it
   * @throws {DXFTypeError} unsupported table type
   */
  import_table(
    name: string,
    entries: string | Iterable<string> = "*",
    replace = false,
  ): void {
    if (!IMPORT_TABLES.includes(name)) {
      throw new const_.DXFTypeError(`Table "${name}" import not supported.`);
    }
    const source_table = this._sourceTable(name);
    const target_table = this._targetTable(name);

    let entryNames: Iterable<string>;
    if (typeof entries === "string") {
      if (entries === "*") {
        entryNames = [...source_table].map((e) => e.dxf.get("name") as string);
      } else {
        entryNames = [entries];
      }
    } else {
      entryNames = entries;
    }
    for (let entry_name of entryNames) {
      let table_entry: DXFEntity;
      try {
        table_entry = source_table.get(entry_name);
      } catch (e) {
        if (e instanceof const_.DXFTableEntryError) {
          logger.warning(
            `Required table entry "${entry_name}" in table f${name} not found.`,
          );
          continue;
        }
        throw e;
      }
      entry_name = table_entry.dxf.get("name") as string;
      if (target_table.hasEntry(entry_name)) {
        if (replace) {
          logger.debug(
            `Replacing already existing entry "${entry_name}" of ${name} table.`,
          );
          target_table.remove(table_entry.dxf.get("name") as string);
        } else {
          logger.debug(
            `Discarding already existing entry "${entry_name}" of ${name} table.`,
          );
          continue;
        }
      }

      if (name === "layers") {
        this.used_linetypes.add(
          table_entry.getDxfAttrib("linetype", "Continuous") as string,
        );
      } else if (name === "dimstyles") {
        this._add_dimstyle_resources(table_entry as DimStyle);
      } else if (name === "linetypes") {
        this._add_linetype_resources(table_entry as Linetype);
      }

      // Duplicate table entry:
      const new_table_entry = this._duplicate_table_entry(table_entry);
      target_table.addEntry(new_table_entry);

      // Register resource handles for mapping:
      this.handle_mapping.set(
        table_entry.dxf.get("handle") as string,
        new_table_entry.dxf.get("handle") as string,
      );
    }
  }

  /**
   * Import shape file table entries from the source into the target document.
   * Shape file entries are stored in the styles table but without a name.
   */
  import_shape_files(fonts: Set<string>): void {
    for (const font of fonts) {
      const table_entry = this.source.styles.findShx(font);
      // copy is not necessary, just create a new entry:
      const new_table_entry = this.target.styles.getShx(font);
      if (table_entry) {
        // Register resource handles for mapping:
        this.handle_mapping.set(
          table_entry.dxf.get("handle") as string,
          new_table_entry.dxf.get("handle") as string,
        );
      } else {
        logger.warning(`Required shape file entry "${font}" not found.`);
      }
    }
  }

  private _set_table_entry_dxf_attribs(entity: DXFEntity): void {
    entity.doc = this.target as never;
    if (entity.dxf.hasattr("plotstyle_handle")) {
      entity.dxf.set("plotstyle_handle", this._default_plotstyle_handle);
    }
    if (entity.dxf.hasattr("material_handle")) {
      entity.dxf.set("material_handle", this._default_material_handle);
    }
  }

  private _duplicate_table_entry(entry: DXFEntity): DXFEntity {
    // duplicate table entry
    const new_entry = new_clean_entity(entry);
    // PORT: upstream passes the *original* `entry` here (not `new_entry`) — a
    // quirk preserved for faithful behavior.
    this._set_table_entry_dxf_attribs(entry);

    // create a new handle and add entity to target entity database
    this.target.entitydb.add(new_entry);
    return new_entry;
  }

  /**
   * Imports a single DXF `entity` into `target_layout` or the modelspace of
   * the target document if `target_layout` is not given.
   *
   * @throws {DXFStructureError} `target_layout` is not a layout of the target
   */
  import_entity(entity: DXFEntity, target_layout?: BaseLayout): void {
    const set_dxf_attribs = (e: DXFEntity): void => {
      e.doc = this.target as never;
      // remove invalid resources
      e.dxf.discard("plotstyle_handle");
      e.dxf.discard("material_handle");
      e.dxf.discard("visualstyle_handle");
    };

    let layout: BaseLayout;
    if (target_layout === undefined) {
      layout = this.target.modelspace() as unknown as BaseLayout;
    } else if ((target_layout.doc as unknown as Drawing) !== this.target) {
      throw new const_.DXFStructureError(
        "Target layout has to be a layout or block from the target document.",
      );
    } else {
      layout = target_layout;
    }

    const dxftype = entity.dxftype();
    if (!IMPORT_ENTITIES.has(dxftype)) {
      logger.debug(`Import of ${String(entity)} not supported`);
      return;
    }
    this._add_used_resources(entity);

    let new_entity: DXFGraphic;
    try {
      new_entity = new_clean_entity(entity) as DXFGraphic;
    } catch (e) {
      if (e instanceof const_.DXFTypeError) {
        logger.debug(`Copying for DXF type ${dxftype} not supported.`);
        return;
      }
      throw e;
    }

    set_dxf_attribs(new_entity);
    this.target.entitydb.add(new_entity);
    layout.addEntity(new_entity);

    // additional processing (PORT: `getattr(self, "_import_" + dxftype.lower())`)
    this._dispatchImport(dxftype, new_entity);
  }

  private _dispatchImport(dxftype: string, entity: DXFGraphic): void {
    switch (dxftype) {
      case "INSERT":
        this._import_insert(entity as Insert);
        break;
      case "POLYLINE":
        this._import_polyline(entity as Polyline);
        break;
      case "HATCH":
        this._import_hatch(entity as Hatch);
        break;
      case "VIEWPORT":
        this._import_viewport(entity as Viewport);
        break;
      case "DIMENSION":
        this._import_dimension(entity as Dimension);
        break;
      default:
        break; // PORT: Python `except AttributeError: pass`
    }
  }

  private _import_insert(insert: Insert): void {
    this.imported_inserts.push(insert);
    // remove all possible source document dependencies from sub entities
    for (const attrib of insert.attribs) {
      remove_dependencies(attrib as unknown as DXFEntity);
    }
  }

  private _import_polyline(polyline: Polyline): void {
    // remove all possible source document dependencies from sub entities
    for (const vertex of polyline.vertices) {
      remove_dependencies(vertex as unknown as DXFEntity);
    }
  }

  private _import_hatch(hatch: Hatch): void {
    hatch.dxf.discard("associative");
  }

  private _import_viewport(viewport: Viewport): void {
    viewport.dxf.discard("sun_handle");
    viewport.dxf.discard("clipping_boundary_handle");
    viewport.dxf.discard("ucs_handle");
    viewport.dxf.discard("ucs_base_handle");
    viewport.dxf.discard("background_handle");
    viewport.dxf.discard("shade_plot_handle");
    viewport.dxf.discard("visual_style_handle");
    viewport.dxf.discard("ref_vp_object_1");
    viewport.dxf.discard("ref_vp_object_2");
    viewport.dxf.discard("ref_vp_object_3");
    viewport.dxf.discard("ref_vp_object_4");
  }

  private _import_dimension(dimension: Dimension): void {
    if (dimension.virtual_block_content) {
      for (const entity of dimension.virtual_block_content) {
        if (entity instanceof Insert) {
          // import arrow blocks
          this.import_block(entity.dxf.get("name") as string, false);
        }
        this._add_used_resources(entity as unknown as DXFEntity);
      }
    } else {
      logger.error(
        "The required geometry block for DIMENSION is not defined.",
      );
    }
  }

  /**
   * Import all `entities` into `target_layout` or the modelspace of the target
   * document if `target_layout` is not given.
   *
   * @throws {DXFStructureError} `target_layout` is not a layout of the target
   */
  import_entities(
    entities: Iterable<DXFEntity>,
    target_layout?: BaseLayout,
  ): void {
    for (const entity of entities) {
      this.import_entity(entity, target_layout);
    }
  }

  /**
   * Import all entities from the source modelspace into `target_layout` or the
   * modelspace of the target document if `target_layout` is not given.
   *
   * @throws {DXFStructureError} `target_layout` is not a layout of the target
   */
  import_modelspace(target_layout?: BaseLayout): void {
    this.import_entities(
      this.source.modelspace() as unknown as Iterable<DXFEntity>,
      target_layout,
    );
  }

  /**
   * Recreate source paperspace layout `name` in the target document. The
   * layout is renamed if `name` already exists in the target document. Returns
   * the target modelspace for layout name "Model".
   *
   * @throws {DXFKeyError} source layout `name` does not exist
   */
  recreate_source_layout(name: string): Layout {
    const get_target_name = (): string => {
      let tname = name;
      const base_name = name;
      let count = 1;
      while (this.target.layouts.has(tname)) {
        tname = base_name + String(count);
        count += 1;
      }
      return tname;
    };

    const clear = (
      dxfattribs: Record<string, unknown>,
    ): Record<string, unknown> => {
      for (const key of [
        "handle",
        "owner",
        "taborder",
        "shade_plot_handle",
        "block_record_handle",
        "viewport_handle",
        "ucs_handle",
        "base_ucs_handle",
      ]) {
        delete dxfattribs[key];
      }
      return dxfattribs;
    };

    if (name.toLowerCase() === "model") {
      return this.target.modelspace() as unknown as Layout;
    }

    const source_layout = this.source.layouts.get(name); // raises DXFKeyError
    const target_name = get_target_name();
    const dxfattribs = clear(source_layout.dxfLayout.dxfattribs());
    const target_layout = this.target.layouts.new(target_name, dxfattribs);
    return target_layout as unknown as Layout;
  }

  /**
   * Import paperspace layout `name` into the target document.
   *
   * @throws {DXFKeyError} source paperspace does not exist
   * @throws {DXFTypeError} invalid modelspace import
   */
  import_paperspace_layout(name: string): Layout {
    if (name.toLowerCase() === "model") {
      throw new const_.DXFTypeError(
        "Can not import modelspace, use method import_modelspace().",
      );
    }
    const source_layout = this.source.layouts.get(name);
    const target_layout = this.recreate_source_layout(name);
    this.import_entities(
      source_layout as unknown as Iterable<DXFEntity>,
      target_layout as unknown as BaseLayout,
    );
    return target_layout;
  }

  /**
   * Import all paperspace layouts and their content into the target document.
   * Target layouts are renamed if a layout with the same name already exists.
   * Layouts are imported in original tab order.
   */
  import_paperspace_layouts(): void {
    for (const name of this.source.layouts.namesInTaborder()) {
      if (name.toLowerCase() !== "model") {
        this.import_paperspace_layout(name);
      }
    }
  }

  /**
   * Import all BLOCK definitions from the source document.
   *
   * @param rename rename BLOCK if a BLOCK with the same name already exists
   * @throws {Error} BLOCK in source document not found (defined)
   */
  import_blocks(block_names: Iterable<string>, rename = false): void {
    for (const block_name of block_names) {
      this.import_block(block_name, rename);
    }
  }

  /**
   * Import one BLOCK definition from the source document.
   *
   * @param rename rename BLOCK if a BLOCK with the same name already exists
   * @returns the (renamed) BLOCK name
   * @throws {Error} BLOCK in source document not found (defined)
   */
  import_block(block_name: string, rename = true): string {
    // already imported block?
    const already = this.imported_blocks.get(block_name);
    if (already !== undefined) {
      return already;
    }

    let source_block;
    try {
      source_block = this.source.blocks.getItem(block_name);
    } catch (e) {
      if (e instanceof const_.DXFKeyError) {
        throw new Error(`Source block "${block_name}" not found.`);
      }
      throw e;
    }

    const target_blocks = this.target.blocks;
    if (target_blocks.has(block_name) && rename === false) {
      this.imported_blocks.set(block_name, block_name);
      return block_name;
    }

    const get_new_block_name = (): string => {
      let num = 0;
      let candidate = block_name;
      while (target_blocks.has(candidate)) {
        candidate = block_name + String(num);
        num += 1;
      }
      return candidate;
    };

    const new_block_name = get_new_block_name();
    const block = source_block.block;
    if (block == null) {
      throw new Error("assert block is not None");
    }
    const target_block = target_blocks.new(
      new_block_name,
      block.dxf.get("base_point") as never,
      {
        description: block.dxf.get("description"),
        flags: block.dxf.get("flags"),
        xref_path: block.dxf.get("xref_path"),
      },
    );
    this.import_entities(
      source_block as unknown as Iterable<DXFEntity>,
      target_block as unknown as BaseLayout,
    );
    this.imported_blocks.set(block_name, new_block_name);
    return new_block_name;
  }

  /**
   * Create or import required arrow blocks, used by the LEADER or the DIMSTYLE
   * entity, which are not imported automatically because they are not used in
   * an anonymous DIMENSION geometry BLOCK.
   */
  private _create_missing_arrows(): void {
    this.used_arrows.delete(""); // standard default arrow '' needs no block
    for (const arrow_name of this.used_arrows) {
      if (ARROWS.isAcadArrow(arrow_name)) {
        this.target.acquireArrow(arrow_name);
      } else {
        this.import_block(arrow_name, false);
      }
    }
  }

  /**
   * Resolve BLOCK names of imported BLOCK reference entities (INSERT).
   *
   * This is required for the case that the name of the imported BLOCK collides
   * with an already existing BLOCK in the target document and the conflict
   * resolving method is "rename".
   */
  private _resolve_inserts(): void {
    while (this.imported_inserts.length) {
      const inserts = [...this.imported_inserts];
      // clear imported inserts, block import may append additional inserts
      this.imported_inserts = [];
      for (const insert of inserts) {
        const block_name = this.import_block(insert.dxf.get("name") as string);
        insert.dxf.set("name", block_name);
      }
    }
  }

  /**
   * Import required table entries collected while importing entities into the
   * target document.
   */
  private _import_required_table_entries(): void {
    // 1. dimstyles import adds additional required linetype and style
    // resources and required arrows
    if (this.used_dimstyles.size) {
      this.import_table("dimstyles", this.used_dimstyles);
    }
    // 2. layers import adds additional required linetype resources
    if (this.used_layers.size) {
      this.import_table("layers", this.used_layers);
    }
    // 3. complex linetypes adds additional required style resources
    if (this.used_linetypes.size) {
      this.import_table("linetypes", this.used_linetypes);
    }
    // 4. Text styles do not add additional required resources
    if (this.used_styles.size) {
      this.import_table("styles", this.used_styles);
    }
    // 5. Shape files are text style entries without a name
    if (this.used_shape_files.size) {
      this.import_shape_files(this.used_shape_files);
    }
    // 6. Update text style handles of imported complex linetypes:
    this.update_complex_linetypes();
  }

  private _add_required_complex_linetype_resources(): void {
    for (const ltype_name of this.used_linetypes) {
      let ltype: Linetype;
      try {
        ltype = this.source.linetypes.get(ltype_name);
      } catch (e) {
        if (e instanceof const_.DXFTableEntryError) {
          continue;
        }
        throw e;
      }
      this._add_linetype_resources(ltype);
    }
  }

  update_complex_linetypes(): void {
    const std_handle = this.target.styles.get("STANDARD").dxf.get(
      "handle",
    ) as string;
    for (const linetype of this.target.linetypes) {
      if (linetype.patternTags.isComplexType()) {
        const old_handle = linetype.patternTags.getStyleHandle();
        const new_handle = this.handle_mapping.get(old_handle) ?? std_handle;
        linetype.patternTags.setStyleHandle(new_handle);
      }
    }
  }

  /**
   * Finalize the import by importing required table entries and BLOCK
   * definitions. Without finalization the target document may be invalid for
   * AutoCAD. Call this method as the last step of the import process.
   */
  finalize(): void {
    this._resolve_inserts();
    this._add_required_complex_linetype_resources();
    this._import_required_table_entries();
    this._create_missing_arrows();
  }
}

function getDocTable(doc: Drawing, name: string): Table<DXFEntity> {
  switch (name) {
    case "linetypes":
      return doc.linetypes as unknown as Table<DXFEntity>;
    case "layers":
      return doc.layers as unknown as Table<DXFEntity>;
    case "styles":
      return doc.styles as unknown as Table<DXFEntity>;
    case "dimstyles":
      return doc.dimstyles as unknown as Table<DXFEntity>;
    default:
      throw new const_.DXFTypeError(`Table "${name}" import not supported.`);
  }
}

/**
 * Copy `entity` and remove all external dependencies.
 */
export function new_clean_entity(
  entity: DXFEntity,
  keep_xdata = false,
): DXFEntity {
  const new_entity = entity.copy();
  new_entity.doc = null;
  return remove_dependencies(new_entity, keep_xdata);
}

/**
 * Remove all external dependencies.
 */
export function remove_dependencies(
  entity: DXFEntity,
  keep_xdata = false,
): DXFEntity {
  entity.appdata = undefined;
  entity.reactors = undefined;
  entity.extensionDict = undefined;
  if (!keep_xdata) {
    entity.xdata = undefined;
  }
  return entity;
}
