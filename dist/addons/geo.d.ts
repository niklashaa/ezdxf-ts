import { Vec3, type Matrix44 } from "../math/index.js";
import { DXFGraphic } from "../entities/index.js";
export type GeoMapping = Record<string, any>;
export type PostProcessFunc = (entity: DXFGraphic, mapping: GeoMapping) => void;
type TFunc = (v: Vec3) => Vec3;
export declare const MAX_FLATTENING_DISTANCE = 0.1;
/** Polygon conversion types. */
export declare enum PolygonConversion {
    HATCH = 1,
    POLYLINE = 2,
    HATCH_AND_POLYLINE = 3,
    MPOLYGON = 4
}
/**
 * Returns a {@link GeoProxy} object.
 *
 * @param entity a single DXF entity or iterable of DXF entities
 * @param distance maximum flattening distance for curve approximations
 * @param forceLineString by default this function returns Polygon objects for
 *   closed geometries like CIRCLE, SOLID, closed POLYLINE and so on; by setting
 *   `forceLineString` to `true`, these entities are returned as LineString
 *   objects.
 */
export declare function proxy(entity: DXFGraphic | Iterable<DXFGraphic>, distance?: number, forceLineString?: boolean): GeoProxy;
/**
 * Returns `__geo_interface__` mappings as DXF entities.
 *
 * @param geoMapping `__geo_interface__` mapping as object or a value with a
 *   `__geo_interface__` property
 * @param polygon see {@link PolygonConversion}
 * @param dxfattribs object with additional DXF attributes
 * @param options.postProcess post process function that gets the created DXF
 *   entity and the geo mapping as input, see {@link assignLayers}
 */
export declare function dxfEntities(geoMapping: GeoMapping, polygon?: PolygonConversion, dxfattribs?: GeoMapping | null, options?: {
    postProcess?: PostProcessFunc;
}): IterableIterator<DXFGraphic>;
/**
 * Filter DXF entities from iterable `entities`, which are incompatible to the
 * `__geo_reference__` interface.
 */
export declare function gfilter(entities: Iterable<DXFGraphic>): IterableIterator<DXFGraphic>;
/**
 * Stores the `__geo_interface__` mapping in a parsed and compiled form.
 *
 * Stores coordinates as {@link Vec3} objects and represents "Polygon" always as
 * tuple (exterior, holes) even without holes.
 */
export declare class GeoProxy {
    private _root;
    places: number;
    constructor(geoMapping: GeoMapping, places?: number);
    /**
     * Parse and compile a `__geo_interface__` mapping (or a value with a
     * `__geo_interface__` property), does some basic syntax checks, converts all
     * coordinates into {@link Vec3} objects, represents "Polygon" always as tuple
     * (exterior, holes) even without holes.
     */
    static parse(geoMapping: GeoMapping): GeoProxy;
    get root(): GeoMapping;
    /** Returns the top level entity type or `undefined`. */
    get geotype(): string | undefined;
    /** Returns a deep copy. */
    copy(): GeoProxy;
    /** Returns the `__geo_interface__` compatible mapping as a plain object. */
    get __geo_interface__(): GeoMapping;
    /**
     * Iterate over all geometry entities.
     *
     * Yields only "Point", "LineString", "Polygon", "MultiPoint",
     * "MultiLineString" and "MultiPolygon" objects, returns the content of
     * "GeometryCollection", "FeatureCollection" and "Feature" as geometry objects.
     */
    [Symbol.iterator](): IterableIterator<GeoMapping>;
    /**
     * Removes all mappings for which `func()` returns `false`. The function only
     * has to handle Point, LineString and Polygon entities, other entities like
     * MultiPolygon are divided into separate entities, as is any collection.
     */
    filter(func: (proxy: GeoProxy) => boolean): void;
    /**
     * Transform all coordinates recursively from globe representation in longitude
     * and latitude in decimal degrees into 2D map representation in meters.
     *
     * Default is WGS84 EPSG:4326 (GPS) to WGS84 EPSG:3395 World Mercator.
     */
    globeToMap(func?: TFunc | null): void;
    /**
     * Transform all coordinates recursively from 2D map representation in meters
     * into globe representation as longitude and latitude in decimal degrees.
     *
     * Default is WGS84 EPSG:3395 World Mercator to WGS84 EPSG:4326 GPS.
     */
    mapToGlobe(func?: TFunc | null): void;
    /**
     * Transform all coordinates recursively from CRS into WCS coordinates by
     * transformation matrix `crs` inplace.
     */
    crsToWcs(crs: Matrix44): void;
    /**
     * Transform all coordinates recursively from WCS coordinates into Coordinate
     * Reference System (CRS) by transformation matrix `crs` inplace.
     */
    wcsToCrs(crs: Matrix44): void;
    /** Apply the transformation function `func` recursively to all coordinates. */
    apply(func: TFunc): void;
    /**
     * Constructor from a single DXF entity or an iterable of DXF entities.
     */
    static fromDxfEntities(entity: DXFGraphic | Iterable<DXFGraphic>, distance?: number, forceLineString?: boolean): GeoProxy;
    /**
     * Returns stored `__geo_interface__` mappings as DXF entities.
     *
     * @param polygon see {@link PolygonConversion}
     * @param dxfattribs object with additional DXF attributes
     * @param options.postProcess post process function that gets the created DXF
     *   entity and the geo mapping as input, see {@link assignLayers}
     */
    toDxfEntities(polygon?: PolygonConversion, dxfattribs?: GeoMapping | null, options?: {
        postProcess?: PostProcessFunc;
    }): IterableIterator<DXFGraphic>;
}
/**
 * Yields all geometries of a `__geo_interface__` mapping as [feature, geometry]
 * tuples.
 *
 * If no feature is defined the `feature` value is an empty object. When a
 * feature contains GeometryCollections, the function yields for each sub-geometry
 * a separate [feature, geometry] tuple.
 */
export declare function iterFeatures(geoMapping: GeoMapping): IterableIterator<[GeoMapping, GeoMapping]>;
/**
 * Parse `__geo_interface__`, convert all coordinates into {@link Vec3} objects,
 * Polygon['coordinates'] is always a tuple (exterior, holes), holes may be an
 * empty list.
 */
export declare function parse(geoMapping: GeoMapping): GeoMapping;
/**
 * Create the compiled `__geo_interface__` mapping for the given DXF `entity`,
 * all coordinates are {@link Vec3} objects and "Polygon" is always represented
 * as tuple (exterior, holes) even without holes.
 *
 * Internal API - result is **not** a valid `__geo_interface__` mapping!
 */
export declare function mapping(entity: DXFGraphic, distance?: number, forceLineString?: boolean): GeoMapping;
/**
 * Create the `__geo_interface__` mapping for the given DXF `entities`.
 *
 * Returns a "MultiPoint", "MultiLineString" or "MultiPolygon" collection if all
 * entities return the same GeoJSON type, else a "GeometryCollection".
 *
 * Internal API - result is **not** a valid `__geo_interface__` mapping!
 */
export declare function collection(entities: Iterable<DXFGraphic>, distance?: number, forceLineString?: boolean): GeoMapping;
/** Returns a "LineString" mapping. */
export declare function lineStringMapping(points: Vec3[]): GeoMapping;
export declare function isLinearRing(points: Vec3[]): boolean;
/**
 * Return `points` as linear ring (last vertex == first vertex), argument `ccw`
 * defines the winding orientation, `true` for counter-clockwise and `false` for
 * clockwise.
 */
export declare function linearRing(points: Vec3[], ccw?: boolean): Vec3[];
/** Returns a "Polygon" mapping. */
export declare function polygonMapping(points: Vec3[], holes: Vec3[][]): GeoMapping;
/**
 * Returns multiple geometries as a "MultiPoint", "MultiLineString" or
 * "MultiPolygon" mapping.
 */
export declare function joinMultiSingleTypeMappings(geometries: Iterable<GeoMapping>): GeoMapping;
/** Returns multiple geometries as a "GeometryCollection" mapping. */
export declare function geometryCollectionMapping(geometries: Iterable<GeoMapping>): GeoMapping;
/**
 * Transform WGS84 EPSG:4326 location given as latitude and longitude in decimal
 * degrees as used by GPS into World Mercator cartesian 2D coordinates in meters
 * EPSG:3395.
 *
 * @param location `Vec3` object, x-attribute represents the longitude value
 *   (East-West) in decimal degrees and the y-attribute represents the latitude
 *   value (North-South) in decimal degrees.
 */
export declare function wgs84_4326_to_3395(location: Vec3): Vec3;
/**
 * Transform WGS84 World Mercator EPSG:3395 location given as cartesian 2D
 * coordinates x, y in meters into WGS84 decimal degrees as longitude and
 * latitude EPSG:4326 as used by GPS.
 *
 * @param location `Vec3` object, z-axis is ignored
 * @param tol accuracy for latitude calculation
 */
export declare function wgs84_3395_to_4326(location: Vec3, tol?: number): Vec3;
/** Convert degree, minutes, seconds into decimal degrees. */
export declare function dms2dd(d: number, m?: number, s?: number): number;
/** Convert decimal degrees into degree, minutes, seconds. */
export declare function dd2dms(dd: number): [number, number, number];
/** Reference implementation for a post-process function, see {@link dxfEntities}. */
export declare function assignLayers(entity: DXFGraphic, mapping: GeoMapping): void;
export {};
