import * as colors from "../colors.js";
import { BoundingBox, Matrix44, OCS, UCS, Vec2, Vec3 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { DXFError } from "../lldxf/const.js";
import { ProxyGraphicError } from "../proxygraphic.js";
import { LeaderData, LeaderLine } from "../entities/mleader.js";
import type { MLeaderContext, MLeaderStyle, MultiLeader } from "../entities/mleader.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import type { MText } from "../entities/mtext.js";
import type { Insert } from "../entities/insert.js";
export { ProxyGraphicError };
interface EntityDBLike {
    get(handle: string | null | undefined): DXFGraphic | undefined;
    has(handle: string | null | undefined): boolean;
}
interface TableEntryLike {
    dxf: {
        handle: string;
        name?: string;
        get(name: string, def?: unknown): unknown;
    };
}
interface TableLike {
    get(name: string, def?: unknown): TableEntryLike | null | undefined;
}
interface BlockLayoutLike extends Iterable<DXFGraphic> {
    basePoint: Vec3;
    attdefs(): Iterable<{
        dxf: {
            tag: string;
            handle: string;
        };
    }>;
    blockRecordHandle: string;
}
interface BlocksLike {
    get(name: string): BlockLayoutLike | null | undefined;
    has(name: string): boolean;
    new (name: string): unknown;
}
interface Drawing {
    entitydb: EntityDBLike;
    styles: TableLike;
    linetypes: TableLike;
    blocks: BlocksLike;
    mleader_styles: {
        get(name: string): MLeaderStyle | null | undefined;
    };
}
export declare class ConnectionTypeError extends DXFError {
}
export declare const OVERRIDE_FLAG: Record<string, number>;
export declare class MLeaderStyleOverride {
    private _style_dxf;
    private _mleader_dxf;
    private _context;
    private _property_override_flags;
    private _block_scale_vector;
    use_mtext_default_content: boolean;
    constructor(style: MLeaderStyle, mleader: MultiLeader);
    get(attribName: string): unknown;
    isOverridden(attribName: string): boolean;
}
export declare function virtualEntities(mleader: MultiLeader, proxyGraphic?: boolean): IterableIterator<DXFGraphic>;
export declare class RenderEngine {
    entities: DXFGraphic[];
    mleader: MultiLeader;
    doc: Drawing;
    style: MLeaderStyleOverride;
    context: MLeaderContext;
    insert: Vec3;
    extrusion: Vec3;
    ocs: OCS | null;
    elevation: number;
    scale: number;
    layer: string;
    linetype: string;
    lineweight: number;
    leader_aci_color: number;
    leader_true_color: number | null;
    leader_type: number;
    has_text_frame: boolean;
    has_dogleg: boolean;
    arrow_heads: Map<number, string>;
    arrow_head_handle: unknown;
    dxf_mtext_entity: MText | null;
    private _dxf_mtext_extents;
    has_horizontal_attachment: boolean;
    left_attachment_type: number;
    right_attachment_type: number;
    top_attachment_type: number;
    bottom_attachment_type: number;
    constructor(mleader: MultiLeader, doc: Drawing);
    get has_extrusion(): boolean;
    get has_text_content(): boolean;
    get has_block_content(): boolean;
    /** Calculate MTEXT width on demand. */
    get mtext_extents(): [number, number];
    /** Entry point to render MLEADER entities. */
    run(): DXFGraphic[];
    linetypeName(): string;
    arrowBlockName(index: number): string;
    leaderLineAttribs(rawColor?: number | null): Record<string, unknown>;
    addContent(): void;
    addMtextContent(): void;
    addTextFrame(): void;
    addBlockContent(): void;
    addBlockAttributes(insert: Insert): void;
    addLeaders(): void;
    addTextUnderline(leader: LeaderData): void;
    addOverline(leader: LeaderData): void;
    leaderVertices(leader: LeaderData, lineVertices: Vec3[], hasDogleg?: boolean): Vec3[];
    addLeaderLine(leader: LeaderData, line: LeaderLine): void;
    createArrowBlock(name: string): string;
    addDxfSpline(fitPoints: Vec3[], tangents?: Iterable<UVec> | null, color?: number | null): void;
    addDxfLine(start: Vec3, end: Vec3, color?: number | null): void;
    addArrow(name: string, location: Vec3, direction: Vec3, scale: number, color: number): void;
}
export declare enum LeaderType {
    none = 0,
    straight_lines = 1,
    splines = 2
}
/**
 * The leader connection side. Vertical (top, bottom) and horizontal attachment
 * sides (left, right) can not be mixed in a single entity.
 */
export declare enum ConnectionSide {
    left = 1,
    right = 2,
    top = 3,
    bottom = 4
}
export declare enum HorizontalConnection {
    by_style = -1,
    top_of_top_line = 0,
    middle_of_top_line = 1,
    middle_of_text = 2,
    middle_of_bottom_line = 3,
    bottom_of_bottom_line = 4,
    bottom_of_bottom_line_underline = 5,
    bottom_of_top_line_underline = 6,
    bottom_of_top_line = 7,
    bottom_of_top_line_underline_all = 8
}
export declare enum VerticalConnection {
    by_style = 0,
    center = 9,
    center_overline = 10
}
export declare enum TextAlignment {
    left = 1,
    center = 2,
    right = 3
}
export declare enum BlockAlignment {
    center_extents = 0,
    insertion_point = 1
}
/**
 * Contains the connection points for all 4 sides of the content, the landing
 * gap is included.
 */
export declare class ConnectionBox {
    readonly left: Vec2;
    readonly right: Vec2;
    readonly top: Vec2;
    readonly bottom: Vec2;
    constructor(left: Vec2, right: Vec2, top: Vec2, bottom: Vec2);
    get(side: ConnectionSide): Vec2;
}
/** Returns the ocs rotation angle of the UCS. */
export declare function ocsRotation(ucs: UCS): number;
export declare abstract class MultiLeaderBuilder {
    protected _doc: Drawing;
    protected _mleader_style: MLeaderStyle;
    protected _multileader: MultiLeader;
    protected _leaders: Map<ConnectionSide, Vec2[][]>;
    constructor(multileader: MultiLeader);
    protected abstract _initContent(): void;
    protected _resetCache(): void;
    /**
     * Returns the connection box with the connection points on all 4 sides in
     * build UCS coordinates.
     */
    protected abstract _buildConnectionBox(): ConnectionBox;
    protected abstract _transformContentToRenderUcs(insert: Vec2, rotation: number): void;
    protected abstract _applyConversionFactor(conversionFactor: number): void;
    protected abstract _setBasePoint(left: Vec3, bottom: Vec3): void;
    /** Returns the MultiLeader entity. */
    get multileader(): MultiLeader;
    /** Returns the context entity MLeaderContext. */
    get context(): MLeaderContext;
    protected get _landing_gap_size(): number;
    protected getLeaders(side: ConnectionSide): Vec2[][];
    /**
     * Reset base properties by MLeaderStyle properties. This also resets the
     * content!
     */
    setMleaderStyle(style: MLeaderStyle): void;
    /** Set the properties how to connect the leader line to the content. */
    setConnectionProperties(landingGap?: number, doglegLength?: number): void;
    /** Set the connection type for each connection side. */
    setConnectionTypes(left?: HorizontalConnection, right?: HorizontalConnection, top?: VerticalConnection, bottom?: VerticalConnection): void;
    /**
     * Set the overall scaling factor for the whole entity, except for the leader
     * line vertices!
     */
    setOverallScaling(scale: number): void;
    /** Set leader line properties. */
    setLeaderProperties(color?: number | colors.RGB, linetype?: string, lineweight?: number, leaderType?: LeaderType): void;
    /** Set leader arrow properties; all leader lines have the same arrow type. */
    setArrowProperties(name?: string, size?: number): void;
    /** Add leader as iterable of vertices in render UCS coordinates. */
    addLeaderLine(side: ConnectionSide, vertices: Iterable<Vec2>): void;
    /**
     * Compute the required geometry data. The construction plane is the xy-plane
     * of the given render UCS.
     */
    build(insert: Vec2, rotation?: number, ucs?: UCS | null): void;
    protected _setAttachmentDirection(): void;
    protected _transformToWcs(ucs: UCS): void;
    protected _setRequiredMultileaderAttributes(): void;
    protected _buildLeader(leaderLines: Vec2[][], side: ConnectionSide, connectionPoint: Vec2, m: Matrix44): void;
    protected static _appendLeaderLines(leader: LeaderData, leaderLines: Vec2[][]): void;
}
export declare class MultiLeaderMTextBuilder extends MultiLeaderBuilder {
    protected _initContent(): void;
    /** Set MTEXT content. */
    setContent(content: string, color?: number | colors.RGB | null, // None = uses MLEADERSTYLE value
    charHeight?: number, // unscaled char height, 0.0 is by style
    alignment?: TextAlignment, style?: string): void;
    private _setMtextStyle;
    protected _buildConnectionBox(): ConnectionBox;
    protected _transformContentToRenderUcs(insert: Vec2, rotation: number): void;
    protected _applyConversionFactor(conversionFactor: number): void;
    /** Creates a quick MTEXT leader. */
    quickLeader(content: string, target: Vec2, segment1: Vec2, segment2?: Vec2 | null, connectionType?: HorizontalConnection | VerticalConnection, ucs?: UCS | null): void;
    protected _setBasePoint(left: Vec3, bottom: Vec3): void;
}
export declare class MultiLeaderBlockBuilder extends MultiLeaderBuilder {
    private _block_layout;
    private _extents;
    protected _initContent(): void;
    protected _resetCache(): void;
    /** Returns the block layout. */
    get block_layout(): BlockLayoutLike;
    /** Returns the bounding box of the block. */
    get extents(): BoundingBox;
    protected _buildConnectionBox(): ConnectionBox;
    protected _transformContentToRenderUcs(insert: Vec2, rotation: number): void;
    protected _applyConversionFactor(conversionFactor: number): void;
    /** Set BLOCK content. */
    setContent(name: string, color?: number | colors.RGB, scale?: number, alignment?: BlockAlignment): void;
    /** Add BLOCK attributes based on an ATTDEF entity in the block definition. */
    setAttribute(tag: string, text: string, width?: number): void;
    protected _setBasePoint(left: Vec3, _bottom: Vec3): void;
}
