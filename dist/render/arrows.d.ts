import { Vec2, Shape2d } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { CreatorInterface } from "../graphicsfactory.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
type GenericLayoutType = CreatorInterface;
interface BlocksSectionLike {
    has(name: string): boolean;
    "new"(name: string): GenericLayoutType & {
        readonly blockRecordHandle: string | null;
    };
    get(name: string): (GenericLayoutType & {
        readonly blockRecordHandle: string | null;
    }) | null;
}
export declare const DEFAULT_ARROW_ANGLE = 18.924644;
export declare const DEFAULT_BETA = 45;
/** PORT: injection hook used by layouts/base.ts to break the import cycle. */
export declare function _setVirtualLayout(ctor: new () => GenericLayoutType): void;
export declare class BaseArrow {
    shape: Shape2d;
    constructor(vertices: Iterable<UVec>);
    render(_layout: GenericLayoutType, _dxfattribs?: Record<string, unknown>): void;
    place(insert: UVec, angle: number): void;
}
export declare class NoneStroke extends BaseArrow {
    constructor(insert: UVec, _size?: number, _angle?: number);
}
export declare class ObliqueStroke extends BaseArrow {
    size: number;
    constructor(insert: UVec, size?: number, angle?: number);
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class ArchTick extends ObliqueStroke {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class ClosedArrowBlank extends BaseArrow {
    constructor(insert: UVec, size?: number, angle?: number);
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class ClosedArrow extends ClosedArrowBlank {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class ClosedArrowFilled extends ClosedArrow {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
declare class OpenArrowBase extends BaseArrow {
    constructor(arrowAngle: number, insert: UVec, size?: number, angle?: number);
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class OpenArrow extends OpenArrowBase {
    constructor(insert: UVec, size?: number, angle?: number);
}
export declare class OpenArrow30 extends OpenArrowBase {
    constructor(insert: UVec, size?: number, angle?: number);
}
export declare class OpenArrow90 extends OpenArrowBase {
    constructor(insert: UVec, size?: number, angle?: number);
}
export declare class Circle extends BaseArrow {
    radius: number;
    constructor(insert: UVec, size?: number, angle?: number);
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class Origin extends Circle {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class CircleBlank extends Circle {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class Origin2 extends Circle {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class DotSmall extends Circle {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class Dot extends DotSmall {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class Box extends BaseArrow {
    constructor(insert: UVec, size?: number, angle?: number);
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class BoxFilled extends Box {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class Integral extends BaseArrow {
    radius: number;
    angle: number;
    constructor(insert: UVec, size?: number, angle?: number);
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class DatumTriangle extends BaseArrow {
    static REVERSE_ANGLE: number;
    constructor(insert: UVec, size?: number, angle?: number);
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class DatumTriangleFilled extends DatumTriangle {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
declare class EzArrowBase extends BaseArrow {
    constructor(insert: UVec, size?: number, angle?: number);
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class EzArrowBlank extends EzArrowBase {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class EzArrow extends EzArrowBase {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
export declare class EzArrowFilled extends EzArrowBase {
    render(layout: GenericLayoutType, dxfattribs?: Record<string, unknown>): void;
}
type ArrowCtor = new (insert: UVec, size?: number, angle?: number) => BaseArrow;
export declare class _Arrows {
    readonly closed_filled = "";
    readonly dot = "DOT";
    readonly dot_small = "DOTSMALL";
    readonly dot_blank = "DOTBLANK";
    readonly origin_indicator = "ORIGIN";
    readonly origin_indicator_2 = "ORIGIN2";
    readonly open = "OPEN";
    readonly right_angle = "OPEN90";
    readonly open_30 = "OPEN30";
    readonly closed = "CLOSED";
    readonly dot_smallblank = "SMALL";
    readonly none = "NONE";
    readonly oblique = "OBLIQUE";
    readonly box_filled = "BOXFILLED";
    readonly box = "BOXBLANK";
    readonly closed_blank = "CLOSEDBLANK";
    readonly datum_triangle_filled = "DATUMFILLED";
    readonly datum_triangle = "DATUMBLANK";
    readonly integral = "INTEGRAL";
    readonly architectural_tick = "ARCHTICK";
    readonly ez_arrow = "EZ_ARROW";
    readonly ez_arrow_blank = "EZ_ARROW_BLANK";
    readonly ez_arrow_filled = "EZ_ARROW_FILLED";
    readonly CLASSES: Record<string, ArrowCtor>;
    readonly ORIGIN_ZERO: ReadonlySet<string>;
    private readonly _acad;
    /** PORT: upstream `ARROWS.__acad__` — set of standard AutoCAD arrow names. */
    get acadArrows(): ReadonlySet<string>;
    private readonly _ezdxf;
    private readonly _allArrows;
    readonly EXTENSIONS_ALLOWED: ReadonlySet<string>;
    /** Returns `true` if `item` is a standard AutoCAD arrow. */
    isAcadArrow(item: string): boolean;
    /** Returns `true` if `item` is a special `ezdxf` arrow. */
    isEzdxfArrow(item: string): boolean;
    /** Returns `true` if the arrow `name` supports extension lines. */
    hasExtensionLine(name: string): boolean;
    /**
     * PORT: `__contains__`. Returns `true` if `item` is an arrow managed by this
     * class.
     */
    contains(item: string | null | undefined): boolean;
    /** Creates the BLOCK definition for arrow `name`. */
    createBlock(blocks: BlocksSectionLike, name: string): string;
    /** Returns the BLOCK_RECORD handle for arrow `name`. */
    arrowHandle(blocks: BlocksSectionLike, name: string): string;
    /** Returns the block name. */
    blockName(name: string): string;
    /** Returns the arrow name. */
    arrowName(blockName: string): string;
    /** Insert arrow as block reference into `layout`. */
    insertArrow(layout: GenericLayoutType, name: string, insert?: UVec, size?: number, rotation?: number, dxfattribs?: Record<string, unknown>): Vec2;
    /** Render arrow as basic DXF entities into `layout`. */
    renderArrow(layout: GenericLayoutType, name: string, insert?: UVec, size?: number, rotation?: number, dxfattribs?: Record<string, unknown>): Vec2;
    /** Returns all arrow components as virtual DXF entities. */
    virtualEntities(name: string, insert?: UVec, size?: number, rotation?: number, dxfattribs?: Record<string, unknown>): IterableIterator<DXFGraphic>;
    /** Returns an instance of the shape management class for arrow `name`. */
    arrowShape(name: string, insert: UVec, size: number, rotation: number): BaseArrow;
}
/** Returns the connection point for `arrowName`. */
export declare function connectionPoint(arrowName: string, insert: UVec, scale?: number, rotation?: number): Vec2;
/** Returns the scaled arrow length of `arrowName`. */
export declare function arrowLength(arrowName: string, scale?: number): number;
export declare const ARROWS: _Arrows;
export {};
