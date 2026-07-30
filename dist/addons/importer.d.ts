import { type DXFEntity } from "../entities/index.js";
import type { Drawing } from "../document.js";
import type { BaseLayout, Layout } from "../layouts/index.js";
/**
 * The `Importer` class is the central element for importing data from other
 * DXF documents.
 *
 * @param source source `Drawing`
 * @param target target `Drawing`
 */
export declare class Importer {
    source: Drawing;
    target: Drawing;
    used_layers: Set<string>;
    used_linetypes: Set<string>;
    used_styles: Set<string>;
    used_shape_files: Set<string>;
    used_dimstyles: Set<string>;
    used_arrows: Set<string>;
    handle_mapping: Map<string, string>;
    imported_inserts: DXFEntity[];
    imported_blocks: Map<string, string>;
    private _default_plotstyle_handle;
    private _default_material_handle;
    constructor(source: Drawing, target: Drawing);
    /** PORT: `getattr(self.<doc>.tables, name)` for the four importable tables. */
    private _sourceTable;
    private _targetTable;
    /** Register used resources. */
    private _add_used_resources;
    private _add_dimstyle_resources;
    private _add_linetype_resources;
    /**
     * Import DXF tables from the source document into the target document.
     *
     * @param table_names iterable of table names, a single table name, or "*"
     * @param replace `true` to replace existing table entries, else ignore them
     */
    import_tables(table_names?: string | Iterable<string>, replace?: boolean): void;
    /**
     * Import specific table entries from the source into the target document.
     *
     * @param name valid names are "layers", "linetypes", "styles", "dimstyles"
     * @param entries iterable of entry names, a single name, or "*" for all
     * @param replace `true` to replace an existing table entry, else ignore it
     * @throws {DXFTypeError} unsupported table type
     */
    import_table(name: string, entries?: string | Iterable<string>, replace?: boolean): void;
    /**
     * Import shape file table entries from the source into the target document.
     * Shape file entries are stored in the styles table but without a name.
     */
    import_shape_files(fonts: Set<string>): void;
    private _set_table_entry_dxf_attribs;
    private _duplicate_table_entry;
    /**
     * Imports a single DXF `entity` into `target_layout` or the modelspace of
     * the target document if `target_layout` is not given.
     *
     * @throws {DXFStructureError} `target_layout` is not a layout of the target
     */
    import_entity(entity: DXFEntity, target_layout?: BaseLayout): void;
    private _dispatchImport;
    private _import_insert;
    private _import_polyline;
    private _import_hatch;
    private _import_viewport;
    private _import_dimension;
    /**
     * Import all `entities` into `target_layout` or the modelspace of the target
     * document if `target_layout` is not given.
     *
     * @throws {DXFStructureError} `target_layout` is not a layout of the target
     */
    import_entities(entities: Iterable<DXFEntity>, target_layout?: BaseLayout): void;
    /**
     * Import all entities from the source modelspace into `target_layout` or the
     * modelspace of the target document if `target_layout` is not given.
     *
     * @throws {DXFStructureError} `target_layout` is not a layout of the target
     */
    import_modelspace(target_layout?: BaseLayout): void;
    /**
     * Recreate source paperspace layout `name` in the target document. The
     * layout is renamed if `name` already exists in the target document. Returns
     * the target modelspace for layout name "Model".
     *
     * @throws {DXFKeyError} source layout `name` does not exist
     */
    recreate_source_layout(name: string): Layout;
    /**
     * Import paperspace layout `name` into the target document.
     *
     * @throws {DXFKeyError} source paperspace does not exist
     * @throws {DXFTypeError} invalid modelspace import
     */
    import_paperspace_layout(name: string): Layout;
    /**
     * Import all paperspace layouts and their content into the target document.
     * Target layouts are renamed if a layout with the same name already exists.
     * Layouts are imported in original tab order.
     */
    import_paperspace_layouts(): void;
    /**
     * Import all BLOCK definitions from the source document.
     *
     * @param rename rename BLOCK if a BLOCK with the same name already exists
     * @throws {Error} BLOCK in source document not found (defined)
     */
    import_blocks(block_names: Iterable<string>, rename?: boolean): void;
    /**
     * Import one BLOCK definition from the source document.
     *
     * @param rename rename BLOCK if a BLOCK with the same name already exists
     * @returns the (renamed) BLOCK name
     * @throws {Error} BLOCK in source document not found (defined)
     */
    import_block(block_name: string, rename?: boolean): string;
    /**
     * Create or import required arrow blocks, used by the LEADER or the DIMSTYLE
     * entity, which are not imported automatically because they are not used in
     * an anonymous DIMENSION geometry BLOCK.
     */
    private _create_missing_arrows;
    /**
     * Resolve BLOCK names of imported BLOCK reference entities (INSERT).
     *
     * This is required for the case that the name of the imported BLOCK collides
     * with an already existing BLOCK in the target document and the conflict
     * resolving method is "rename".
     */
    private _resolve_inserts;
    /**
     * Import required table entries collected while importing entities into the
     * target document.
     */
    private _import_required_table_entries;
    private _add_required_complex_linetype_resources;
    update_complex_linetypes(): void;
    /**
     * Finalize the import by importing required table entries and BLOCK
     * definitions. Without finalization the target document may be invalid for
     * AutoCAD. Call this method as the last step of the import process.
     */
    finalize(): void;
}
/**
 * Copy `entity` and remove all external dependencies.
 */
export declare function new_clean_entity(entity: DXFEntity, keep_xdata?: boolean): DXFEntity;
/**
 * Remove all external dependencies.
 */
export declare function remove_dependencies(entity: DXFEntity, keep_xdata?: boolean): DXFEntity;
