import { Vec3 } from "./math/index.js";
import type { UVec, UCS, ConstructionArc } from "./math/index.js";
import { MultiLeaderMTextBuilder, MultiLeaderBlockBuilder } from "./render/mleaderRenderer.js";
import type { EntityDB } from "./entitydb.js";
import type { DXFGraphic, Point, Line, Circle, Arc, Text, Insert, AttDef, Solid, Trace, Face3d, Shape, LWPolyline, Polyline, Polyface, Polymesh, MText, Image, ImageDef, Wipeout, Ellipse, Spline, BlockRecord, Dictionary, Hatch, MPolygon, Ray, XLine, Mesh, MLine, Underlay, UnderlayDefinition, Leader, Helix, Body, Region, Solid3d, Surface, ExtrudedSurface, LoftedSurface, RevolvedSurface, SweptSurface } from "./entities/index.js";
import { DimStyleOverride } from "./entities/dimstyleoverride.js";
import type { ObjectsSection } from "./sections/objects.js";
import type { HeaderSection } from "./sections/header.js";
import type { TablesSection } from "./sections/tables.js";
import type { BlockRecordTable } from "./sections/table.js";
/** PORT: structural view of an `AttDef` entity (entities/attrib.ts). */
export interface AttDefLike {
    dxfattribs(drop?: Set<string>): Record<string, unknown>;
}
/** PORT: structural view of a `BlockLayout` (layouts/blocklayout.ts). */
export interface BlockLayoutLike {
    blockRecord: BlockRecord;
    readonly blockRecordHandle: string | null;
    readonly name: string;
    addBlockref(name: string, insert: UVec, dxfattribs?: Record<string, unknown>): Insert;
    attdefs(): IterableIterator<AttDefLike>;
}
/** PORT: structural view of the `BlocksSection` (sections/blocks.ts). */
export interface BlocksLike {
    "new"(name: string, basePoint?: UVec, dxfattribs?: Record<string, unknown>): BlockLayoutLike;
    newAnonymousBlock(typeChar?: string, basePoint?: UVec): BlockLayoutLike;
    get(name: string): BlockLayoutLike | null;
    /** PORT: Python `name in blocks`. */
    has(name: string): boolean;
    renameBlock(oldName: string, newName: string): void;
    deleteBlock(name: string, opts?: {
        safe?: boolean;
    }): void;
}
/** Structural `Drawing` document surface used by the layout system. */
export interface DrawingLike {
    dxfversion: string;
    isLoading: boolean;
    entitydb: EntityDB;
    rootdict: Dictionary;
    objects: ObjectsSection;
    tables: TablesSection;
    block_records: BlockRecordTable;
    blocks: BlocksLike;
    header: HeaderSection;
}
export declare class CreatorInterface {
    doc: DrawingLike;
    constructor(doc: DrawingLike);
    get dxfversion(): string;
    get isActivePaperspace(): boolean;
    /**
     * Create entity in drawing database and add entity to the entity space.
     *
     * @param type_ DXF type string, like "LINE", "CIRCLE" or "LWPOLYLINE"
     * @param dxfattribs DXF attributes for the new entity
     */
    newEntity(type_: string, dxfattribs: Record<string, unknown>): DXFGraphic;
    addEntity(_entity: DXFGraphic): void;
    /** Add a `Point` entity at `location`. */
    addPoint(location: UVec, dxfattribs?: Record<string, unknown>): Point;
    /** Add a `Line` entity from `start` to `end`. */
    addLine(start: UVec, end: UVec, dxfattribs?: Record<string, unknown>): Line;
    /** Add a `Circle` entity. */
    addCircle(center: UVec, radius: number, dxfattribs?: Record<string, unknown>): Circle;
    /**
     * Add an {@link Ellipse} entity, `ratio` is the ratio of minor axis to major
     * axis, `startParam` and `endParam` define start and end point of the
     * ellipse, a full ellipse goes from 0 to 2π. The ellipse goes from start to
     * end param in counter-clockwise direction. (requires DXF R2000)
     *
     * @param center center of ellipse as 2D/3D point in WCS
     * @param majorAxis major axis as vector (x, y, z)
     * @param ratio ratio of minor axis to major axis in range +/-[1e-6, 1.0]
     * @param startParam start of ellipse curve
     * @param endParam end param of ellipse curve
     * @param dxfattribs additional DXF attributes
     */
    addEllipse(center: UVec, majorAxis?: UVec, ratio?: number, startParam?: number, endParam?: number, dxfattribs?: Record<string, unknown>): Ellipse;
    /**
     * Add an `Arc` entity. The arc goes from `startAngle` to `endAngle` in
     * counter-clockwise direction by default, set `isCounterClockwise` to `false`
     * for clockwise orientation.
     */
    addArc(center: UVec, radius: number, startAngle: number, endAngle: number, isCounterClockwise?: boolean, dxfattribs?: Record<string, unknown>): Arc;
    /**
     * Add a `Solid` entity, `points` is an iterable of 3 or 4 points.
     *
     * The last two vertices are in reversed order: a square has the vertex order
     * 0-1-3-2.
     */
    addSolid(points: Iterable<UVec>, dxfattribs?: Record<string, unknown>): Solid;
    /**
     * Add a `Trace` entity, `points` is an iterable of 3 or 4 points.
     *
     * The last two vertices are in reversed order: a square has the vertex order
     * 0-1-3-2.
     */
    addTrace(points: Iterable<UVec>, dxfattribs?: Record<string, unknown>): Trace;
    /**
     * Add a `3DFace` entity, `points` is an iterable of 3 or 4 points.
     *
     * In contrast to SOLID and TRACE, the last two vertices are in regular order:
     * a square has the vertex order 0-1-2-3.
     */
    add3dface(points: Iterable<UVec>, dxfattribs?: Record<string, unknown>): Face3d;
    /** Add a `Text` entity, see also `Textstyle`. */
    addText(text: string, opts?: {
        height?: number;
        rotation?: number;
        dxfattribs?: Record<string, unknown>;
    }): Text;
    /**
     * Add an `Insert` (block reference) entity.
     *
     * @param name block name as string
     * @param insert insert location as 2D/3D point in WCS
     * @param dxfattribs additional DXF attributes
     */
    addBlockref(name: string, insert: UVec, dxfattribs?: Record<string, unknown>): Insert;
    /**
     * Add an {@link Insert} entity. This method adds for each {@link AttDef}
     * entity, defined in the block definition, automatically an `Attrib` entity
     * to the block reference and set (tag, value) DXF attributes of the ATTRIB
     * entities by the (key, value) pairs (both as strings) of the `values` dict.
     *
     * The Attrib entities are placed relative to the insert point, which is equal
     * to the block base point.
     *
     * This method wraps the INSERT and all the ATTRIB entities into an anonymous
     * block, which produces the best visual results, especially for non-uniform
     * scaled block references, because the transformation and scaling is done by
     * the CAD application.
     *
     * @param name block name
     * @param insert insert location as 2D/3D point in WCS
     * @param values `Attrib` tag values as (tag, value) pairs
     * @param dxfattribs additional DXF attributes
     */
    addAutoBlockref(name: string, insert: UVec, values: Record<string, string>, dxfattribs?: Record<string, unknown>): Insert;
    /**
     * Add an `AttDef` as stand alone DXF entity.
     *
     * @param tag tag name as string
     * @param insert insert location as 2D/3D point in WCS
     * @param text tag value as string
     */
    addAttdef(tag: string, insert?: UVec, text?: string, opts?: {
        height?: number;
        rotation?: number;
        dxfattribs?: Record<string, unknown>;
    }): AttDef;
    /**
     * Add a 2D `Polyline` entity.
     *
     * @param points iterable of 2D points in WCS
     * @param format user defined point format like `addLwpolyline`, default is
     *   `null` (append the raw points)
     * @param opts.close `true` for a closed polyline
     * @param opts.dxfattribs additional DXF attributes
     */
    addPolyline2d(points: Iterable<UVec>, format?: string | null, opts?: {
        close?: boolean;
        dxfattribs?: Record<string, unknown>;
    }): Polyline;
    /**
     * Add a 3D `Polyline` entity.
     *
     * @param points iterable of 3D points in WCS
     * @param opts.close `true` for a closed polyline
     * @param opts.dxfattribs additional DXF attributes
     */
    addPolyline3d(points: Iterable<UVec>, opts?: {
        close?: boolean;
        dxfattribs?: Record<string, unknown>;
    }): Polyline;
    /**
     * Add a `Polymesh` entity, a wrapper class for the POLYLINE entity. A polymesh
     * is a grid of `mcount` x `ncount` vertices and every vertex has its own
     * (x, y, z) coordinates.
     *
     * @param size 2-tuple (`mcount`, `ncount`)
     * @param dxfattribs additional DXF attributes
     */
    addPolymesh(size?: readonly [number, number], dxfattribs?: Record<string, unknown>): Polymesh;
    /**
     * Add a `Polyface` entity, a wrapper class for the POLYLINE entity.
     *
     * @param dxfattribs additional DXF attributes for the `Polyline` entity
     */
    addPolyface(dxfattribs?: Record<string, unknown>): Polyface;
    protected _addQuadrilateral(type_: string, points: Iterable<UVec>, dxfattribs?: Record<string, unknown>): DXFGraphic;
    protected static _fourPoints(points: Iterable<UVec>): Iterable<UVec>;
    /** Add a `Shape` reference to an external stored shape. */
    addShape(name: string, insert?: UVec, size?: number, dxfattribs?: Record<string, unknown>): Shape;
    /**
     * Add a 2D polyline as `LWPolyline` entity. Points are defined as
     * (x, y, [start_width, [end_width, [bulge]]]) tuples, order can be redefined
     * by `format`. (requires DXF R2000)
     */
    addLwpolyline(points: Iterable<UVec>, format?: string, opts?: {
        close?: boolean;
        dxfattribs?: Record<string, unknown>;
    }): LWPolyline;
    /**
     * Add a multiline text entity with automatic text wrapping at boundaries as
     * `MText` entity. (requires DXF R2000)
     */
    addMtext(text: string, dxfattribs?: Record<string, unknown>): MText;
    /**
     * Add a multiline text entity with static columns as `MText` entity. The
     * content is spread across the columns, the count of content strings
     * determines the count of columns.
     *
     * This factory method adds automatically a column break `"\\N"` at the end of
     * each column text to force a new column. (requires DXF R2000)
     */
    addMtextStaticColumns(content: Iterable<string>, width: number, gutterWidth: number, height: number, dxfattribs?: Record<string, unknown>): MText;
    /**
     * Add a multiline text entity with as many columns as needed for the given
     * common fixed `height`. The content is spread across the columns
     * automatically by the CAD application. (requires DXF R2000)
     */
    addMtextDynamicAutoHeightColumns(content: string, width: number, gutterWidth: number, height: number, count: number, dxfattribs?: Record<string, unknown>): MText;
    /**
     * Add a multiline text entity with dynamic columns as `MText` entity. The
     * content is spread across the columns automatically by the CAD application.
     * The `heights` sequence determines the height of the columns, except for the
     * last column, which always takes the remaining content. (requires DXF R2000)
     */
    addMtextDynamicManualHeightColumns(content: string, width: number, gutterWidth: number, heights: readonly number[], dxfattribs?: Record<string, unknown>): MText;
    /**
     * Add a {@link Ray} that begins at `start` point and continues to infinity
     * (construction line). (requires DXF R2000)
     *
     * @param start location 3D point in WCS
     * @param unitVector 3D vector (x, y, z)
     * @param dxfattribs additional DXF attributes
     */
    addRay(start: UVec, unitVector: UVec, dxfattribs?: Record<string, unknown>): Ray;
    /**
     * Add an infinity {@link XLine} (construction line). (requires DXF R2000)
     *
     * @param start location 3D point in WCS
     * @param unitVector 3D vector (x, y, z)
     * @param dxfattribs additional DXF attributes
     */
    addXline(start: UVec, unitVector: UVec, dxfattribs?: Record<string, unknown>): XLine;
    /**
     * Add a B-spline ({@link Spline} entity) defined by the given `fitPoints` -
     * the control points and knot values are created by the CAD application,
     * therefore it is not predictable how the rendered spline will look like.
     *
     * If `fitPoints` is `null`/`undefined`, an "empty" spline will be created, all
     * data has to be set by the user. The SPLINE entity requires DXF R2000.
     *
     * @param fitPoints iterable of fit points as (x, y[, z]) in WCS, creates an
     *   empty {@link Spline} if `null`
     * @param degree degree of B-spline, max. degree supported by AutoCAD is 11
     * @param dxfattribs additional DXF attributes
     */
    addSpline(fitPoints?: Iterable<UVec> | null, degree?: number, dxfattribs?: Record<string, unknown>): Spline;
    /**
     * Add a {@link Spline} entity passing through the given `fitPoints`, the
     * control points are calculated by a global curve interpolation without
     * start- and end tangent constraints. The new SPLINE is defined by control
     * points and not by the fit points.
     *
     * @param fitPoints iterable of fit points as (x, y[, z]) in WCS
     * @param degree degree of B-spline, max. degree supported by AutoCAD is 11
     * @param method calculation method for parameter vector t
     * @param dxfattribs additional DXF attributes
     */
    addSplineControlFrame(fitPoints: Iterable<UVec>, degree?: number, method?: string, dxfattribs?: Record<string, unknown>): Spline;
    /**
     * Add a {@link Spline} entity passing through the given fit points. This
     * method creates the same control points as CAD applications.
     *
     * @param fitPoints iterable of fit points as (x, y[, z]) in WCS
     * @param tangents start- and end tangent, default is autodetect
     * @param dxfattribs additional DXF attributes
     */
    addCadSplineControlFrame(fitPoints: Iterable<UVec>, tangents?: Iterable<UVec>, dxfattribs?: Record<string, unknown>): Spline;
    /**
     * Add an open uniform {@link Spline} defined by `controlPoints`.
     * (requires DXF R2000). Open uniform B-splines start and end at your first and
     * last control point.
     *
     * @param controlPoints iterable of 3D points in WCS
     * @param degree degree of B-spline, max. degree supported by AutoCAD is 11
     * @param knots knot values as iterable of floats
     * @param dxfattribs additional DXF attributes
     */
    addOpenSpline(controlPoints: Iterable<UVec>, degree?: number, knots?: Iterable<number>, dxfattribs?: Record<string, unknown>): Spline;
    /**
     * Add an open rational uniform {@link Spline} defined by `controlPoints`.
     * (requires DXF R2000). `weights` defines the influence of the associated
     * control point to the shape of the B-spline, one weight value per control
     * point. Open rational uniform B-splines start and end at the first and last
     * control point.
     *
     * @param controlPoints iterable of 3D points in WCS
     * @param weights weight values as iterable of floats
     * @param degree degree of B-spline, max. degree supported by AutoCAD is 11
     * @param knots knot values as iterable of floats
     * @param dxfattribs additional DXF attributes
     */
    addRationalSpline(controlPoints: Iterable<UVec>, weights: readonly number[], degree?: number, knots?: Iterable<number>, dxfattribs?: Record<string, unknown>): Spline;
    /**
     * Add a {@link Body} entity. (requires DXF R2000 or later)
     * The ACIS data has to be set as SAT or SAB.
     */
    addBody(dxfattribs?: Record<string, unknown>): Body;
    /** Add a {@link Region} entity. (requires DXF R2000 or later) */
    addRegion(dxfattribs?: Record<string, unknown>): Region;
    /** Add a 3DSOLID entity ({@link Solid3d}). (requires DXF R2000 or later) */
    add3dsolid(dxfattribs?: Record<string, unknown>): Solid3d;
    /** Add a {@link Surface} entity. (requires DXF R2007 or later) */
    addSurface(dxfattribs?: Record<string, unknown>): Surface;
    /** Add an {@link ExtrudedSurface} entity. (requires DXF R2007 or later) */
    addExtrudedSurface(dxfattribs?: Record<string, unknown>): ExtrudedSurface;
    /** Add a {@link LoftedSurface} entity. (requires DXF R2007 or later) */
    addLoftedSurface(dxfattribs?: Record<string, unknown>): LoftedSurface;
    /** Add a {@link RevolvedSurface} entity. (requires DXF R2007 or later) */
    addRevolvedSurface(dxfattribs?: Record<string, unknown>): RevolvedSurface;
    /** Add a {@link SweptSurface} entity. (requires DXF R2007 or later) */
    addSweptSurface(dxfattribs?: Record<string, unknown>): SweptSurface;
    private _addAcisEntity;
    /** Add a {@link Hatch} entity. (requires DXF R2000) */
    addHatch(color?: number, dxfattribs?: Record<string, unknown>): Hatch;
    /**
     * Add an {@link MPolygon} entity. (requires DXF R2000)
     *
     * The MPOLYGON entity is not a core DXF entity and is not supported by every
     * CAD application or DXF library. DXF R2004+ is required to use a fill color
     * different from BYLAYER; for R2000 the fill color is always BYLAYER, set any
     * ACI value to create a filled MPOLYGON entity.
     */
    addMpolygon(color?: number, fillColor?: number | null, dxfattribs?: Record<string, unknown>): MPolygon;
    /** Add a {@link Mesh} entity. (requires DXF R2000) */
    addMesh(dxfattribs?: Record<string, unknown>): Mesh;
    /**
     * Add a {@link MultiLeader} entity but return a
     * {@link MultiLeaderMTextBuilder}.
     */
    addMultileaderMtext(style?: string, dxfattribs?: Record<string, unknown>): MultiLeaderMTextBuilder;
    /**
     * Add a {@link MultiLeader} entity but return a
     * {@link MultiLeaderBlockBuilder}.
     */
    addMultileaderBlock(style?: string, dxfattribs?: Record<string, unknown>): MultiLeaderBlockBuilder;
    private _makeMultileader;
    /**
     * Add an {@link MLine} entity. (requires DXF R2000)
     *
     * @param vertices MLINE vertices (in WCS)
     * @param close `true` to add a closed MLINE
     * @param dxfattribs additional DXF attributes
     */
    addMline(vertices?: Iterable<UVec>, { close, dxfattribs }?: {
        close?: boolean;
        dxfattribs?: Record<string, unknown>;
    }): MLine;
    /**
     * Add an {@link Image} entity, requires an {@link ImageDef} entity.
     * (requires DXF R2000)
     *
     * @param imageDef required image definition
     * @param insert insertion point as 3D point in WCS
     * @param sizeInUnits size as (x, y) tuple in drawing units
     * @param rotation rotation angle around the extrusion axis (z-axis), in degrees
     * @param dxfattribs additional DXF attributes
     */
    addImage(imageDef: ImageDef, insert: UVec, sizeInUnits: readonly [number, number], rotation?: number, dxfattribs?: Record<string, unknown>): Image;
    /**
     * Add a {@link Wipeout} entity, the masking area is defined by WCS `vertices`.
     *
     * This method creates only a 2D entity in the xy-plane of the layout, the
     * z-axis of the input vertices is ignored.
     */
    addWipeout(vertices: Iterable<UVec>, dxfattribs?: Record<string, unknown>): Wipeout;
    /**
     * Render an arrow as basic DXF entities into the layout, returns the
     * connection point as `Vec3`.
     */
    addArrow(name: string, insert: UVec, size?: number, rotation?: number, dxfattribs?: Record<string, unknown>): Vec3;
    /**
     * Insert an arrow as a block reference into the layout, returns the
     * connection point as `Vec3`.
     */
    addArrowBlockref(name: string, insert: UVec, size?: number, rotation?: number, dxfattribs?: Record<string, unknown>): Vec3;
    /**
     * Add an {@link Underlay} entity, requires an {@link UnderlayDefinition}
     * entity. (requires DXF R2000)
     *
     * @param underlayDef required underlay definition
     * @param insert insertion point as 3D point in WCS
     * @param scale underlay scaling factor as (x, y, z) tuple or a single value for
     *   uniform scaling
     * @param rotation rotation angle around the extrusion axis (z-axis) in degrees
     * @param dxfattribs additional DXF attributes
     */
    addUnderlay(underlayDef: UnderlayDefinition, insert?: UVec, scale?: number | readonly [number, number, number], rotation?: number, dxfattribs?: Record<string, unknown>): Underlay;
    private _safeDimstyle;
    /**
     * Add a {@link Leader} entity — an arrow made up of one or more vertices (or
     * spline fit points) and an arrowhead. The label or other content is stored as
     * a separate entity, not part of the LEADER. (requires DXF R2000)
     *
     * LEADER shares its styling infrastructure with {@link Dimension}. By default a
     * LEADER without any annotation is created.
     *
     * @param vertices leader vertices (in WCS)
     * @param dimstyle dimension style name (default "EZDXF")
     * @param override override DimStyleOverride attributes
     * @param dxfattribs additional DXF attributes
     */
    addLeader(vertices: Iterable<UVec>, dimstyle?: string, override?: Record<string, unknown> | null, dxfattribs?: Record<string, unknown>): Leader;
    /** PORT: builds a `DimStyleOverride`, converting the plain override dict to a Map. */
    private _dimStyleOverride;
    /**
     * Add horizontal, vertical or rotated linear {@link Dimension}. Returns a
     * {@link DimStyleOverride}; call `render()` to generate the geometry.
     */
    addLinearDim(base: UVec, p1: UVec, p2: UVec, opts?: {
        location?: UVec | null;
        text?: string;
        angle?: number;
        textRotation?: number | null;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /**
     * Add multiple linear dimensions for iterable `points`. Sets many design
     * decisions itself and renders the geometry automatically — no `render()`
     * call needed nor possible.
     */
    addMultiPointLinearDim(base: UVec, points: Iterable<UVec>, opts?: {
        angle?: number;
        ucs?: UCS | null;
        avoidDoubleRendering?: boolean;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
        discard?: boolean;
    }): Promise<void>;
    /** Add a linear dimension aligned with measurement points `p1` and `p2`. */
    addAlignedDim(p1: UVec, p2: UVec, distance: number, opts?: {
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Add an angular {@link Dimension} from two lines, measured line1 → line2 CCW. */
    addAngularDim2l(base: UVec, line1: readonly [UVec, UVec], line2: readonly [UVec, UVec], opts?: {
        location?: UVec | null;
        text?: string;
        textRotation?: number | null;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Add an angular {@link Dimension} from three points, measured p1 → p2 CCW. */
    addAngularDim3p(base: UVec, center: UVec, p1: UVec, p2: UVec, opts?: {
        location?: UVec | null;
        text?: string;
        textRotation?: number | null;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to create an angular dimension by center, radius and start/end angles. */
    addAngularDimCra(center: UVec, radius: number, startAngle: number, endAngle: number, distance: number, opts?: {
        location?: UVec | null;
        text?: string;
        textRotation?: number | null;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to create an angular dimension from a {@link ConstructionArc}. */
    addAngularDimArc(arc: ConstructionArc, distance: number, opts?: {
        location?: UVec | null;
        text?: string;
        textRotation?: number | null;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Add an `ArcDimension` from three points (center, p1, p2). */
    addArcDim3p(base: UVec, center: UVec, p1: UVec, p2: UVec, opts?: {
        location?: UVec | null;
        text?: string;
        textRotation?: number | null;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to create an arc dimension by center, radius and start/end angles. */
    addArcDimCra(center: UVec, radius: number, startAngle: number, endAngle: number, distance: number, opts?: {
        location?: UVec | null;
        text?: string;
        textRotation?: number | null;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to create an arc dimension from a {@link ConstructionArc}. */
    addArcDimArc(arc: ConstructionArc, distance: number, opts?: {
        location?: UVec | null;
        text?: string;
        textRotation?: number | null;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /**
     * Add a diameter {@link Dimension} line, defined by a `center` and a point
     * `mpoint` on the circle, or by `radius` + dimension line `angle` (degrees).
     */
    addDiameterDim(center: UVec, opts?: {
        mpoint?: UVec | null;
        radius?: number | null;
        angle?: number | null;
        location?: UVec | null;
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to create a diameter dimension by two points on the circle. */
    addDiameterDim2p(p1: UVec, p2: UVec, opts?: {
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /**
     * Add a radius {@link Dimension} line, defined by a `center` and a point
     * `mpoint` on the circle, or by `radius` + dimension line `angle` (degrees).
     */
    addRadiusDim(center: UVec, opts?: {
        mpoint?: UVec | null;
        radius?: number | null;
        angle?: number | null;
        location?: UVec | null;
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to create a radius dimension by center and a measurement point. */
    addRadiusDim2p(center: UVec, mpoint: UVec, opts?: {
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to create a radius dimension by center, radius and angle. */
    addRadiusDimCra(center: UVec, radius: number, angle: number, opts?: {
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /**
     * Add an ordinate type {@link Dimension} line. `dtype` selects 1 = x-type,
     * 0 = y-type.
     */
    addOrdinateDim(featureLocation: UVec, offset: UVec, dtype: number, opts?: {
        origin?: UVec;
        rotation?: number;
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to add an x-type feature ordinate DIMENSION. */
    addOrdinateXDim(featureLocation: UVec, offset: UVec, opts?: {
        origin?: UVec;
        rotation?: number;
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /** Shortcut to add a y-type feature ordinate DIMENSION. */
    addOrdinateYDim(featureLocation: UVec, offset: UVec, opts?: {
        origin?: UVec;
        rotation?: number;
        text?: string;
        dimstyle?: string;
        override?: Record<string, unknown> | null;
        dxfattribs?: Record<string, unknown>;
    }): DimStyleOverride;
    /**
     * Add a {@link Helix} entity. The center is always (0, 0, 0) and the helix
     * axis direction is the +z-axis. (requires DXF R2000)
     */
    addHelix(radius: number, pitch: number, turns: number, ccw?: boolean, dxfattribs?: Record<string, unknown>): Helix;
}
