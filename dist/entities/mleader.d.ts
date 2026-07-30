import type { DXFTag } from "../lldxf/types.js";
import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { Vec3, Matrix44, WCSTransform } from "../math/index.js";
import * as colors from "../colors.js";
import type { SubclassProcessor, DXFNamespace } from "./dxfns.js";
import { DXFObject } from "./dxfobj.js";
import { DXFGraphic } from "./dxfgfx.js";
import { ObjectCollection, type ObjectCollectionDoc } from "./objectcollection.js";
import { type CopyStrategy } from "./copy.js";
import type { EntityQuery } from "../query.js";
import type { Auditor } from "../audit.js";
export declare const acdb_mleader: DefSubclass;
/** A DXF tag or a nested list of tags/lists (the compiled CONTEXT_DATA tree). */
export type ContextTag = DXFTag | ContextTag[];
export declare function compileContextTags(data: readonly DXFTag[], stopCode: number): ContextTag[];
/** namedtuple("ArrowHeadData", "index, handle"). */
export declare class ArrowHeadData {
    readonly index: number;
    readonly handle: string;
    constructor(index: number, handle: string);
    replace(changes: {
        index?: number;
        handle?: string;
    }): ArrowHeadData;
}
/** namedtuple("AttribData", "handle, index, width, text"). */
export declare class AttribData {
    readonly handle: string;
    readonly index: number;
    readonly width: number;
    readonly text: string;
    constructor(handle: string, index: number, width: number, text: string);
    replace(changes: {
        handle?: string;
        index?: number;
        width?: number;
        text?: string;
    }): AttribData;
}
export declare class MultiLeader extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    context: MLeaderContext;
    arrow_heads: ArrowHeadData[];
    block_attribs: AttribData[];
    constructor();
    /** `true` if MULTILEADER has MTEXT content. */
    get hasMtextContent(): boolean;
    /** Get MTEXT content as string, "" if MULTILEADER has BLOCK content. */
    getMtextContent(): string;
    /** Set MTEXT content as string, does nothing if MULTILEADER has BLOCK content. */
    setMtextContent(text: string): void;
    /** `true` if MULTILEADER has BLOCK content. */
    get hasBlockContent(): boolean;
    /** Get BLOCK attributes as dictionary of (tag, value) pairs. */
    getBlockContent(): Record<string, string>;
    /** Set BLOCK attributes by a dictionary of (tag, value) pairs. */
    setBlockContent(content: Record<string, string>): void;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    static extractContextData(tags: Tags): DXFTag[];
    static loadContext(data: DXFTag[]): MLeaderContext;
    static extractArrowHeads(data: Tags): ArrowHeadData[];
    static extractBlockAttribs(data: Tags): AttribData[];
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportArrowHeads(tagwriter: AbstractTagWriter): void;
    exportBlockAttribs(tagwriter: AbstractTagWriter): void;
    registerResources(registry: unknown): void;
    mapResources(clone: this, mapping: unknown): void;
    mapArrowHeadHandles(mapping: unknown): void;
    mapBlockAttribHandles(mapping: unknown): void;
    /**
     * Yields the graphical representation of MULTILEADER as virtual DXF
     * primitives, located at the original location but not stored in the entity
     * database, without a handle and not assigned to any layout.
     */
    virtualEntities(): IterableIterator<DXFGraphic>;
    /**
     * Explode MULTILEADER as DXF primitives into `targetLayout` (default: the
     * layout of the source entity).
     */
    explode(targetLayout?: unknown): EntityQuery;
    /** Support for the "VirtualEntities" protocol. */
    __virtualEntities__(): IterableIterator<DXFGraphic>;
    /** Support for the "ReferencedBlocks" protocol. */
    referencedBlocks(): IterableIterator<string>;
    /**
     * Transform the MULTILEADER entity by transformation matrix `m` inplace.
     * Non-uniform scaling is not supported.
     *
     * @throws {NonUniformScalingError} for non-uniform scaling
     */
    transform(m: Matrix44): this;
    updateProxyGraphic(): void;
}
export declare class MLeader extends MultiLeader {
    static DXFTYPE: string;
}
export declare class MLeaderContext {
    static readonly ATTRIBS: ReadonlyMap<number, string>;
    get ATTRIBS(): ReadonlyMap<number, string>;
    leaders: LeaderData[];
    scale: number;
    base_point: Vec3;
    char_height: number;
    arrow_head_size: number;
    landing_gap_size: number;
    left_attachment: number;
    right_attachment: number;
    text_align_type: number;
    attachment_type: number;
    mtext: MTextData | null;
    block: BlockData | null;
    plane_origin: Vec3;
    plane_x_axis: Vec3;
    plane_y_axis: Vec3;
    plane_normal_reversed: number;
    top_attachment: number;
    bottom_attachment: number;
    static load(context: ContextTag[]): MLeaderContext;
    registerResources(registry: unknown): void;
    mapResources(mapping: unknown): void;
    get isValid(): boolean;
    get plane_z_axis(): Vec3;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(wcs: WCSTransform): void;
    setScale(value: number): void;
    /** PORT: `copy.deepcopy` — Vec3 is immutable and safely shared. */
    clone(): MLeaderContext;
}
export declare class MTextData {
    static readonly ATTRIBS: ReadonlyMap<number, string>;
    get ATTRIBS(): ReadonlyMap<number, string>;
    default_content: string;
    extrusion: Vec3;
    style_handle: string;
    insert: Vec3;
    text_direction: Vec3;
    rotation: number;
    width: number;
    defined_height: number;
    line_spacing_factor: number;
    line_spacing_style: number;
    color: number;
    alignment: number;
    flow_direction: number;
    bg_color: number;
    bg_scale_factor: number;
    bg_transparency: number;
    use_window_bg_color: number;
    has_bg_fill: number;
    column_type: number;
    use_auto_height: number;
    column_width: number;
    column_gutter_width: number;
    column_flow_reversed: number;
    column_sizes: number[];
    use_word_break: number;
    registerResources(registry: unknown): void;
    mapResources(mapping: unknown): void;
    /** return `true` if data belongs to mtext else `false` (end of mtext section) */
    parse(code: number, value: unknown): boolean;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(wcs: WCSTransform): void;
    applyConversionFactor(conversionFactor: number): void;
    clone(): MTextData;
}
export declare class BlockData {
    static readonly ATTRIBS: ReadonlyMap<number, string>;
    get ATTRIBS(): ReadonlyMap<number, string>;
    block_record_handle: string | null;
    extrusion: Vec3;
    insert: Vec3;
    scale: Vec3;
    rotation: number;
    color: number;
    _matrix: number[];
    registerResources(registry: unknown): void;
    mapResources(mapping: unknown): void;
    get matrix44(): Matrix44;
    set matrix44(m: Matrix44);
    /** return `true` if data belongs to block else `false` (end of block section) */
    parse(code: number, value: unknown): boolean;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(wcs: WCSTransform): void;
    applyConversionFactor(conversionFactor: number): void;
    clone(): BlockData;
}
export declare class LeaderData {
    lines: LeaderLine[];
    has_last_leader_line: number;
    has_dogleg_vector: number;
    last_leader_point: Vec3;
    dogleg_vector: Vec3;
    dogleg_length: number;
    index: number;
    attachment_direction: number;
    breaks: Vec3[];
    get has_horizontal_attachment(): boolean;
    static load(context: ContextTag[]): LeaderData;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(wcs: WCSTransform): void;
    clone(): LeaderData;
}
export declare class LeaderLine {
    vertices: Vec3[];
    breaks: Array<number | Vec3>;
    index: number;
    color: number;
    static load(tags: ContextTag[]): LeaderLine;
    exportDxf(tagwriter: AbstractTagWriter): void;
    transform(wcs: WCSTransform): void;
    clone(): LeaderLine;
}
export declare const acdb_mleader_style: DefSubclass;
export declare class MLeaderStyle extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    registerResources(registry: unknown): void;
    mapResources(clone: this, mapping: unknown): void;
    setMtextStyle(name: string): void;
    setLeaderProperties(color?: number | colors.RGB, linetype?: string, lineweight?: number, leaderType?: number): void;
    setArrowHead(name?: string): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
    /** Support for the "ReferencedBlocks" protocol. */
    referencedBlocks(): IterableIterator<string>;
    audit(auditor: Auditor): void;
}
export declare class MLeaderStyleCollection extends ObjectCollection<MLeaderStyle> {
    constructor(doc: ObjectCollectionDoc);
    createRequiredEntries(): void;
}
