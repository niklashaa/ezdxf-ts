import { Vec3, Vec2 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { CreatorInterface } from "../graphicsfactory.js";
type GenericLayoutType = CreatorInterface;
interface DrawingLike {
    blocks: {
        new: (name: string) => GenericLayoutType;
    };
}
export declare const DIMENSIONS_MIN_DISTANCE = 0.05;
export declare const DIMENSIONS_FLOATINGPOINT = ".";
export declare const ANGLE_DEG: number;
export declare const ANGLE_GRAD: number;
export declare const ANGLE_RAD = 1;
/**
 * DimStyle parameter struct, a dumb object just to store values.
 *
 * PORT: upstream subclasses `dict` with `__getattr__`/`__setattr__`. Here the
 * values live in a plain record accessed via `get`/`set`.
 */
export declare class DimStyle {
    private values;
    constructor(name: string, kwargs?: Record<string, unknown>);
    get(key: string): unknown;
    set(key: string, value: unknown): void;
}
/** DimStyle container. */
export declare class DimStyles {
    private _styles;
    default: DimStyle;
    constructor();
    /** Get DimStyle object by name. */
    get(name: string): DimStyle;
    /** Create a new dimstyle. */
    new(name: string, kwargs?: Record<string, unknown>): DimStyle;
    /** Insert necessary definitions into drawing: ticks. */
    static setup(drawing: DrawingLike): void;
}
/** use this factory to create new dimstyles */
export declare const dimstyles: DimStyles;
/** Abstract base class for dimension lines. */
declare abstract class DimensionBase {
    dimstyle: DimStyle;
    layer: string | null;
    roundval: number | null;
    constructor(dimstyle: string, layer: string | null, roundval: number | null);
    /**
     * Get dimension line properties by `propertyName` with the possibility to
     * override several properties.
     */
    prop(propertyName: string): unknown;
    /** Format the dimension text. */
    formatDimtext(dimvalue: number): string;
    abstract render(layout: GenericLayoutType): void;
}
/**
 * Simple straight dimension line with two or more measure points, built with
 * basic DXF entities. This is NOT a DXF dimension entity. And this is a 2D
 * element, so all z-values will be ignored!
 */
export declare class LinearDimension extends DimensionBase {
    angle: number;
    measurePoints: Vec3[];
    textOverride: string[];
    dimlinepos: Vec3;
    layout: GenericLayoutType | null;
    private dimlinePoints;
    private pointOrder;
    private parallelVector;
    private normalVector;
    /**
     * @param pos location of dimension line, line goes through this point
     * @param measurePoints points to dimension (two or more)
     * @param angle angle (in degree) of dimension line
     * @param dimstyle dimstyle name, 'Default' is the default value
     * @param layer dimension line layer, overrides the dimstyle default
     * @param roundval count of decimal places
     */
    constructor(pos: UVec, measurePoints: Iterable<UVec>, angle?: number, dimstyle?: string, layer?: string | null, roundval?: number | null);
    /** Set and override the text of the given dimension line section. */
    setText(section: number, text: string): void;
    /** Calc setup values and determine the point order of the points. */
    private _setup;
    /** Get point on the dimension line, index runs left to right. */
    private _getDimlinePoint;
    /** Get start and end point on the dimension line of dimension section. */
    private _getSectionPoints;
    /** Get the first and the last point of dimension line. */
    private _getDimlineBounds;
    /** count of dimline sections */
    get sectionCount(): number;
    /** count of dimline points */
    get pointCount(): number;
    /** build dimension line object with basic dxf entities */
    render(layout: GenericLayoutType): void;
    /** get indices of points, for points sorted by x, y values */
    private static _indicesOfSortedPoints;
    /** build unit vectors, parallel and normal to dimension line */
    private _buildVectors;
    /** get the measure target point projection on the dimension line */
    private static _getPointOnDimline;
    /** build dimension line entity */
    private _drawDimline;
    /** build the extension lines entities */
    private _drawExtensionLines;
    /** build the dimension value text entity */
    private _drawText;
    /** get the dimension value as text, distance from point1 to point2 */
    private _getDimvalueText;
    /** get the dimension value text insert point */
    private _getTextInsertPoint;
    /** insert the dimension line ticks (markers on the dimension line) */
    private _drawTicks;
}
/**
 * Draw an angle dimensioning line at dimline pos from start to end, dimension
 * text is the angle built of the three points start-center-end.
 */
export declare class AngularDimension extends DimensionBase {
    static readonly DEG: number;
    static readonly GRAD: number;
    static readonly RAD = 1;
    dimlinepos: Vec3;
    center: Vec3;
    start: Vec3;
    end: Vec3;
    protected posRadius: number;
    protected radius: number;
    protected startVector: Vec3;
    protected endVector: Vec3;
    protected startAngle: number;
    protected endAngle: number;
    constructor(pos: UVec, center: UVec, start: UVec, end: UVec, dimstyle?: string, layer?: string | null, roundval?: number | null);
    /** setup calculation values */
    protected _setup(): void;
    /** build dimension line object with basic dxf entities */
    render(layout: GenericLayoutType): void;
    /** draw the dimension line from start- to endangle. */
    protected _drawDimensionLine(layout: GenericLayoutType): void;
    /** build the extension lines entities */
    protected _drawExtensionLines(layout: GenericLayoutType): void;
    protected _getExtlineStart(vector: Vec3): Vec3;
    protected _getExtlineEnd(vector: Vec3): Vec3;
    protected _drawDimensionText(layout: GenericLayoutType): void;
    protected _getTextInsertPoint(): Vec3;
    protected _drawTicks(layout: GenericLayoutType): void;
    protected _getDimtext(): string;
}
/**
 * Arc is defined by start- and endpoint on arc and the center point, or by
 * three points lying on the arc if arc3points is true. Measured length goes
 * from start- to endpoint. The dimension line goes through the dimlinepos.
 */
export declare class ArcDimension extends AngularDimension {
    arc3points: boolean;
    constructor(pos: UVec, center: UVec, start: UVec, end: UVec, arc3points?: boolean, dimstyle?: string, layer?: string | null, roundval?: number | null);
    protected _setup(): void;
    protected _getExtlineStart(vector: Vec3): Vec3;
    protected _getExtlineEnd(vector: Vec3): Vec3;
    protected _getDimtext(): string;
}
/**
 * Draw a radius dimension line from `target` in direction of `center` with
 * length drawing units. RadialDimension has a special tick!!
 */
export declare class RadialDimension extends DimensionBase {
    center: Vec3;
    target: Vec3;
    length: number;
    private targetVector;
    private radius;
    constructor(center: UVec, target: UVec, length?: number, dimstyle?: string, layer?: string | null, roundval?: number | null);
    private _setup;
    /** build dimension line object with basic dxf entities */
    render(layout: GenericLayoutType): void;
    private _drawDimensionLine;
    private _drawDimensionText;
    private _getInsertPoint;
    private _getDimtext;
    private _drawTicks;
}
/**
 * Calc center point of 3 point arc. ConstructionCircle is defined by 3 points
 * on the circle: point1, point2 and point3.
 */
export declare function centerOf3pointsArc(point1: UVec, point2: UVec, point3: UVec): Vec2;
export {};
