import type { DXFEntity } from "../entities/dxfentity.js";
import type { DXFTag } from "../lldxf/types.js";
/**
 * Returns the source `code` formatted by a code formatter.
 *
 * PORT: upstream shells out to the Python `Black` formatter. No such formatter
 * is bundled here; this always throws.
 */
export declare function black(_code: string, _lineLength?: number, _fast?: boolean): string;
/**
 * Translates DXF entities into TypeScript source code to recreate these
 * entities with ezdxf-ts.
 *
 * @param entities iterable of DXFEntity
 * @param layout variable name of the layout (model space or block)
 * @param ignore iterable of entity types to ignore, like `['IMAGE', 'DIMENSION']`
 */
export declare function entitiesToCode(entities: Iterable<DXFEntity>, layout?: string, ignore?: Iterable<string> | null): Code;
/**
 * Translates a BLOCK into TypeScript source code to recreate the BLOCK with
 * ezdxf-ts.
 */
export declare function blockToCode(block: BlockLayoutLike, drawing?: string, ignore?: Iterable<string> | null): Code;
export declare function tableEntriesToCode(entities: Iterable<DXFEntity>, drawing?: string): Code;
interface BlockLayoutLike extends Iterable<DXFEntity> {
    block: {
        dxfattribs(): Record<string, unknown>;
    } | null;
}
/** Source code container. */
export declare class Code {
    code: string[];
    imports: Set<string>;
    layers: Set<string>;
    styles: Set<string>;
    linetypes: Set<string>;
    dimstyles: Set<string>;
    blocks: Set<string>;
    /** Returns the source code as a single string. */
    codeStr(indent?: number): string;
    toString(): string;
    /** Returns required imports as a single string. */
    importStr(indent?: number): string;
    /** Add import statement, identical import statements are merged together. */
    addImport(statement: string): void;
    /** Add a single source code line without line ending. */
    addLine(code: string, indent?: number): void;
    /** Add multiple source code lines without line ending. */
    addLines(code: Iterable<string>, indent?: number): void;
    /** Add another `Code` object. */
    merge(code: Code, indent?: number): void;
}
export declare function _fmtMapping(mapping: Record<string, unknown>, indent?: number): string[];
export declare function _fmtList(l: Iterable<unknown>, indent?: number): string[];
export declare function _fmtApiCall(funcCall: string, args: Iterable<string>, dxfattribs: Record<string, unknown>): string[];
export declare function _fmtDxfTags(tags: Iterable<DXFTag>, indent?: number): string[];
/**
 * Translates DXF entities into TypeScript source code for recreating the same
 * DXF entity in another model space or block definition.
 */
export declare class SourceCodeGenerator {
    doc: string;
    layout: string;
    code: Code;
    constructor(layout?: string, doc?: string);
    /** Translates one DXF entity into TypeScript source code. */
    translateEntity(entity: DXFEntity): void;
    /** Translates multiple DXF entities into TypeScript source code. */
    translateEntities(entities: Iterable<DXFEntity>, ignore?: Iterable<string> | null): void;
    /** Register used resources like layers, line types, text and dim styles. */
    addUsedResources(dxfattribs: Record<string, unknown>): void;
    addImportStatement(statement: string): void;
    addSourceCodeLine(code: string): void;
    addSourceCodeLines(code: Iterable<string>): void;
    addListSourceCode(values: Iterable<unknown>, prolog?: string, epilog?: string, indent?: number): void;
    addDictSourceCode(mapping: Record<string, unknown>, prolog?: string, epilog?: string, indent?: number): void;
    addTagsSourceCode(tags: Iterable<DXFTag>, prolog?: string, epilog?: string, indent?: number): void;
    /**
     * Returns the source code strings to create a DXF entity via a generic
     * `newEntity()` call.
     */
    genericApiCall(dxftype: string, dxfattribs: Record<string, unknown>, prefix?: string): string[];
    /**
     * Returns the source code strings to create a DXF entity via the specialised
     * API call. PORT: retained for fidelity + the `_fmtApiCall` unit test; the
     * entity translators use `genericApiCall` (see the module header note).
     */
    apiCall(apiCall: string, args: Iterable<string>, dxfattribs: Record<string, unknown>, prefix?: string): string[];
    /** Returns the source code strings to create a new table entity. */
    newTableEntry(dxftype: string, dxfattribs: Record<string, unknown>): string[];
    _line(entity: DXFEntity): void;
    _point(entity: DXFEntity): void;
    _circle(entity: DXFEntity): void;
    _arc(entity: DXFEntity): void;
    _text(entity: DXFEntity): void;
    _solid(entity: DXFEntity): void;
    _trace(entity: DXFEntity): void;
    _3dface(entity: DXFEntity): void;
    _shape(entity: DXFEntity): void;
    _attrib(entity: DXFEntity): void;
    _attdef(entity: DXFEntity): void;
    _ellipse(entity: DXFEntity): void;
    _viewport(entity: DXFEntity): void;
    _insert(entity: DXFEntity): void;
    _mtext(entity: DXFEntity): void;
    _lwpolyline(entity: DXFEntity): void;
    _spline(entity: DXFEntity): void;
    _polyline(entity: DXFEntity): void;
    _leader(entity: DXFEntity): void;
    _dimension(entity: DXFEntity): void;
    _image(entity: DXFEntity): void;
    _wipeout(entity: DXFEntity): void;
    _mesh(entity: DXFEntity): void;
    _hatch(entity: DXFEntity): void;
    _mpolygon(entity: DXFEntity): void;
    _polygon(entity: DXFEntity): void;
    private _emitEdge;
    _layer(layer: DXFEntity): void;
    _ltype(ltype: DXFEntity): void;
    _style(style: DXFEntity): void;
    _dimstyle(dimstyle: DXFEntity): void;
    _appid(appid: DXFEntity): void;
}
export {};
