import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { DXFTag } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
import { Vec3, Matrix44, OCS, UCS } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { RGB } from "../colors.js";
import type { Auditor } from "../audit.js";
import type { DrawingLike } from "./factory.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { XData } from "./xdata.js";
import type { CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_mtext: DefSubclass;
export declare const acdb_mtext_group_codes: ReadonlyMap<number, string | string[]>;
export declare enum ColumnType {
    NONE = 0,
    STATIC = 1,
    DYNAMIC = 2
}
/** PORT: structural surface of a `Drawing` reached by column loading. */
interface ColumnDrawingLike {
    dxfversion: string;
    entitydb: {
        get(handle: string): DXFEntity | undefined;
    } | null;
}
/**
 * The column count is not stored explicit in the columns definition for
 * DXF versions R2018+.
 *
 * If column_type is DYNAMIC and auto_height is True the column count is defined
 * by the content. The exact calculation of the column count requires an
 * accurate rendering of the MTEXT content like AutoCAD does!
 *
 * If the column count is not defined, ezdxf tries to calculate the column count
 * from total_width, width and gutter_width, if these attributes are set
 * properly.
 */
export declare class MTextColumns {
    column_type: ColumnType;
    count: number;
    auto_height: boolean;
    reversed_column_flow: boolean;
    defined_height: number;
    width: number;
    gutter_width: number;
    total_width: number;
    total_height: number;
    linked_handles: string[] | null;
    linked_columns: MText[];
    heights: number[];
    deepCopy(): MTextColumns;
    shallowCopy(): MTextColumns;
    static newStaticColumns(count: number, width: number, gutterWidth: number, height: number): MTextColumns;
    static newDynamicAutoHeightColumns(count: number, width: number, gutterWidth: number, height: number): MTextColumns;
    static newDynamicManualHeightColumns(width: number, gutterWidth: number, heights: Iterable<number>): MTextColumns;
    updateTotalWidth(): void;
    updateTotalHeight(): void;
    get hasDynamicAutoHeight(): boolean;
    get hasDynamicManualHeight(): boolean;
    linkColumns(doc: ColumnDrawingLike): void;
    transform(m: Matrix44, hscale?: number, vscale?: number): void;
    acadMtextColumnInfoXdata(): Tags;
    acadMtextColumnsXdata(): Tags;
    /** Returns a list of all linked MTEXT handles. */
    mtextHandles(): string[];
    acadMtextDefinedHeightXdata(): Tags;
}
export declare function loadColumnsFromEmbeddedObject(dxf: DXFNamespace, embeddedObj: Tags): MTextColumns;
export declare function loadMtextColumnInfo(tags: Tags): MTextColumns | null;
export declare function loadMtextLinkedColumnHandles(tags: Tags): string[];
export declare function loadMtextDefinedHeight(tags: Tags): number;
export declare function loadColumnsFromXdata(dxf: DXFNamespace, xdata: XData): MTextColumns | null;
export declare function extractMtextTextFrameHandles(xdata: XData): string[];
/** DXF MTEXT entity */
export declare class MText extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    text: string;
    private _columns;
    /**
     * Getter for virtual Mtext.dxf.text attribute.
     *
     * The MText content is stored in multiple tags (1, 3, 3, ...) and cannot be
     * supported as a simple DXF tag. The virtual MText.dxf.text attribute adds
     * compatibility to other text based entities: TEXT, ATTRIB, ATTDEF
     */
    _getText(): string;
    /** Setter for virtual Mtext.dxf.text attribute. */
    _setText(value: unknown): void;
    /** Returns a copy of the column configuration. */
    get columns(): MTextColumns | null;
    get hasColumns(): boolean;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    postLoadHook(doc: DrawingLike): (() => void) | null;
    /**
     * Pre requirement check and pre-processing for export.
     *
     * Returns False if MTEXT should not be exported at all. (internal API)
     */
    preprocessExport(tagwriter: AbstractTagWriter): boolean;
    exportDxf(tagwriter: AbstractTagWriter): void;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    loadMtextContent(tags: Tags): IterableIterator<DXFTag>;
    exportEmbeddedObject(tagwriter: AbstractTagWriter): void;
    exportLinkedEntities(tagwriter: AbstractTagWriter): void;
    syncCommonAttribsOfLinkedColumns(): void;
    setColumnXdata(): void;
    setLinkedColumnsXdata(): void;
    /** Returns the text rotation in degrees. */
    getRotation(): number;
    /**
     * Sets the attribute `rotation` to `angle` (in degrees) and deletes
     * `dxf.text_direction` if present.
     */
    setRotation(angle: number): MText;
    /**
     * Sets the attributes `dxf.insert`, `dxf.rotation` and
     * `dxf.attachment_point`, `null` for `rotation` or `attachment_point`
     * preserves the existing value.
     */
    setLocation(insert: UVec, rotation?: number | null, attachmentPoint?: number | null): MText;
    /**
     * Sets the background color as ACI value, as name string or as (r, g, b)
     * tuple.
     *
     * Use the special color name `canvas`, to set the background color to the
     * canvas background color. Remove the background filling by setting argument
     * `color` to `null`.
     */
    setBgColor(color: number | string | RGB | readonly number[] | null, scale?: number, textFrame?: boolean): MText;
    /** Append `text` to existing content (`text` attribute). PORT: `__iadd__`. */
    append(text: string): MText;
    /**
     * Returns the horizontal text direction as `Vec3` object, even if only the
     * text rotation is defined.
     */
    getTextDirection(): Vec3;
    /** Convert text rotation into text direction and discard text rotation. */
    convertRotationToTextDirection(): void;
    /**
     * Returns the UCS of the MText entity, defined by the insert location
     * (origin), the text direction or rotation (x-axis) and the extrusion vector
     * (z-axis).
     */
    ucs(): UCS;
    /** Transform the MTEXT entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Returns the text content without inline formatting codes.
     *
     * The "fast" mode is accurate if the DXF content was created by reliable (and
     * newer) CAD applications like AutoCAD or BricsCAD. The "accurate" mode is
     * for some rare cases where the content was created by older CAD applications
     * or unreliable DXF libraries and CAD applications.
     */
    plainText(split: true, fast?: boolean): string[];
    plainText(split?: false, fast?: boolean): string;
    plainText(split?: boolean, fast?: boolean): string[] | string;
    /** Returns the text content of all columns without inline formatting codes. */
    allColumnsPlainText(split: true): string[];
    allColumnsPlainText(split?: false): string;
    allColumnsPlainText(split?: boolean): string[] | string;
    /**
     * Returns the text content of all columns as a single string including the
     * inline formatting codes.
     */
    allColumnsRawContent(): string;
    /** Validity check. */
    audit(auditor: Auditor): void;
    destroy(): void;
    /**
     * Add linked columns (MTEXT) entities to entity database `db`, called from
     * EntityDB. (internal API)
     */
    addSubEntitiesToEntitydb(db: {
        add(entity: DXFEntity): void;
    }): void;
    /** Call `func` for linked columns. (internal API) */
    processSubEntities(func: (entity: DXFEntity) => void): void;
    setupColumns(columns: MTextColumns, linked?: boolean): void;
    /** Create linked MTEXT columns for DXF versions before R2018. */
    private _createLinkedColumns;
    removeDependencies(other?: DrawingLike | null): void;
    ocs(): OCS;
    /** Register required resources to the resource registry. */
    registerResources(registry: MTextRegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: MTextResourceMapperLike): void;
}
export declare function exportMtextContent(text: string, tagwriter: AbstractTagWriter): void;
interface MTextRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
    addTextStyle(name: string): void;
}
interface MTextResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getTextStyle(name: string): string;
}
export {};
