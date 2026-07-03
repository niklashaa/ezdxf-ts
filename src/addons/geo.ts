// Copyright (c) 2020-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/addons/geo.py
//
// Implementation of the `__geo_interface__`:
// https://gist.github.com/sgillies/2217756
// which is also supported by Shapely. Type definitions see GeoJson Standard:
// https://tools.ietf.org/html/rfc7946
//
// PORT: In Python `__geo_interface__` returns a `dict`; here it returns a plain
// object. Coordinates are stored as `Vec3` objects in the compiled internal
// representation and rebuilt as plain `[x, y]` / `[x, y, z]` number arrays for
// the exported `__geo_interface__` mapping (Python used tuples). "Polygon"
// coordinates are always the tuple `[exterior, holes]` (here a 2-element array),
// even without holes.

import {
  Vec3,
  hasClockwiseOrientation,
  gpsToWorldMercator,
  worldMercatorToGps,
  type Matrix44,
  type UVec,
} from "../math/index.js";
import {
  makePath,
  fromHatchBoundaryPath,
  makePolygonStructure,
} from "../path/index.js";
import {
  DXFGraphic,
  LWPolyline,
  Point,
  Polyline,
  Line,
  DXFPolygon,
  type AbstractBoundaryPath,
} from "../entities/index.js";
import type { Path } from "../path/index.js";
import type { OCS } from "../math/index.js";
import * as factory from "../entities/factory.js";
import {
  HATCH_STYLE_OUTERMOST,
  HATCH_STYLE_IGNORE,
  BOUNDARY_PATH_EXTERNAL,
  BOUNDARY_PATH_OUTERMOST,
} from "../lldxf/const.js";
import { pyRound } from "../python.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type GeoMapping = Record<string, any>;
export type PostProcessFunc = (entity: DXFGraphic, mapping: GeoMapping) => void;
type TFunc = (v: Vec3) => Vec3;

const TYPE = "type";
const COORDINATES = "coordinates";
const POINT = "Point";
const MULTI_POINT = "MultiPoint";
const LINE_STRING = "LineString";
const MULTI_LINE_STRING = "MultiLineString";
const POLYGON = "Polygon";
const MULTI_POLYGON = "MultiPolygon";
const GEOMETRY_COLLECTION = "GeometryCollection";
const GEOMETRIES = "geometries";
const GEOMETRY = "geometry";
const FEATURES = "features";
const FEATURE = "Feature";
const PROPERTIES = "properties";
const FEATURE_COLLECTION = "FeatureCollection";
export const MAX_FLATTENING_DISTANCE = 0.1;

const SUPPORTED_DXF_TYPES = new Set<string>([
  "POINT",
  "LINE",
  "LWPOLYLINE",
  "POLYLINE",
  "HATCH",
  "MPOLYGON",
  "SOLID",
  "TRACE",
  "3DFACE",
  "CIRCLE",
  "ARC",
  "ELLIPSE",
  "SPLINE",
]);

/** Polygon conversion types. */
export enum PolygonConversion {
  HATCH = 1,
  POLYLINE = 2,
  HATCH_AND_POLYLINE = 3,
  MPOLYGON = 4,
}

// PORT: Python `copy.deepcopy` — clones plain mappings/arrays and Vec3 leaves.
function deepcopy<T>(obj: T): T {
  if (obj instanceof Vec3) {
    return new Vec3(obj) as unknown as T;
  }
  if (Array.isArray(obj)) {
    return obj.map((item) => deepcopy(item)) as unknown as T;
  }
  if (obj !== null && typeof obj === "object") {
    const result: GeoMapping = {};
    for (const key of Object.keys(obj as GeoMapping)) {
      result[key] = deepcopy((obj as GeoMapping)[key]);
    }
    return result as unknown as T;
  }
  return obj;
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
export function proxy(
  entity: DXFGraphic | Iterable<DXFGraphic>,
  distance = MAX_FLATTENING_DISTANCE,
  forceLineString = false,
): GeoProxy {
  return GeoProxy.fromDxfEntities(entity, distance, forceLineString);
}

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
export function dxfEntities(
  geoMapping: GeoMapping,
  polygon: PolygonConversion = PolygonConversion.HATCH,
  dxfattribs: GeoMapping | null = null,
  options: { postProcess?: PostProcessFunc } = {},
): IterableIterator<DXFGraphic> {
  return GeoProxy.parse(geoMapping).toDxfEntities(polygon, dxfattribs, options);
}

/**
 * Filter DXF entities from iterable `entities`, which are incompatible to the
 * `__geo_reference__` interface.
 */
export function* gfilter(
  entities: Iterable<DXFGraphic>,
): IterableIterator<DXFGraphic> {
  for (const e of entities) {
    if (e instanceof Polyline) {
      if (e.is2dPolyline || e.is3dPolyline) {
        yield e;
      }
    } else if (SUPPORTED_DXF_TYPES.has(e.dxftype())) {
      yield e;
    }
  }
}

/**
 * Stores the `__geo_interface__` mapping in a parsed and compiled form.
 *
 * Stores coordinates as {@link Vec3} objects and represents "Polygon" always as
 * tuple (exterior, holes) even without holes.
 */
export class GeoProxy {
  private _root: GeoMapping;
  places: number;

  constructor(geoMapping: GeoMapping, places = 6) {
    this._root = geoMapping;
    this.places = places;
  }

  /**
   * Parse and compile a `__geo_interface__` mapping (or a value with a
   * `__geo_interface__` property), does some basic syntax checks, converts all
   * coordinates into {@link Vec3} objects, represents "Polygon" always as tuple
   * (exterior, holes) even without holes.
   */
  static parse(geoMapping: GeoMapping): GeoProxy {
    // PORT: Python `hasattr(geo_mapping, "__geo_interface__")`.
    const gi = (geoMapping as GeoMapping)["__geo_interface__"];
    if (gi !== undefined) {
      geoMapping = gi;
    }
    return new GeoProxy(parse(geoMapping));
  }

  get root(): GeoMapping {
    return this._root;
  }

  /** Returns the top level entity type or `undefined`. */
  get geotype(): string | undefined {
    return this._root[TYPE];
  }

  /** Returns a deep copy. */
  copy(): GeoProxy {
    return new GeoProxy(deepcopy(this._root), this.places);
  }

  /** Returns the `__geo_interface__` compatible mapping as a plain object. */
  get __geo_interface__(): GeoMapping {
    return _rebuild(this._root, this.places);
  }

  /**
   * Iterate over all geometry entities.
   *
   * Yields only "Point", "LineString", "Polygon", "MultiPoint",
   * "MultiLineString" and "MultiPolygon" objects, returns the content of
   * "GeometryCollection", "FeatureCollection" and "Feature" as geometry objects.
   */
  *[Symbol.iterator](): IterableIterator<GeoMapping> {
    function* _iter(node: GeoMapping): IterableIterator<GeoMapping> {
      const type_ = node[TYPE];
      if (type_ === FEATURE_COLLECTION) {
        for (const feature of node[FEATURES]) {
          yield* _iter(feature);
        }
      } else if (type_ === GEOMETRY_COLLECTION) {
        for (const geometry of node[GEOMETRIES]) {
          yield* _iter(geometry);
        }
      } else if (type_ === FEATURE) {
        const geometry = node[GEOMETRY];
        if (geometry[TYPE] === GEOMETRY_COLLECTION) {
          yield* _iter(geometry);
        } else {
          yield geometry;
        }
      } else {
        yield node;
      }
    }

    yield* _iter(this._root);
  }

  /**
   * Removes all mappings for which `func()` returns `false`. The function only
   * has to handle Point, LineString and Polygon entities, other entities like
   * MultiPolygon are divided into separate entities, as is any collection.
   */
  filter(func: (proxy: GeoProxy) => boolean): void {
    function multiEntity(root: GeoMapping, type_: string): boolean {
      const coordinates: GeoMapping[] = [];
      for (const entity of root[COORDINATES]) {
        if (func(new GeoProxy({ [TYPE]: type_, [COORDINATES]: entity }))) {
          coordinates.push(entity);
        }
      }
      root[COORDINATES] = coordinates;
      return Boolean(coordinates.length);
    }

    function check(root: GeoMapping): boolean {
      const type_ = root[TYPE];
      if (type_ === FEATURE_COLLECTION) {
        root[FEATURES] = (root[FEATURES] as GeoMapping[]).filter((feature) =>
          check(feature),
        );
        return Boolean(root[FEATURES].length);
      } else if (type_ === GEOMETRY_COLLECTION) {
        root[GEOMETRIES] = (root[GEOMETRIES] as GeoMapping[]).filter(
          (geometry) => check(geometry),
        );
        return Boolean(root[GEOMETRIES].length);
      } else if (type_ === FEATURE) {
        root[GEOMETRY] = check(root[GEOMETRY]) ? root[GEOMETRY] : {};
        return Boolean(Object.keys(root[GEOMETRY]).length);
      } else if (type_ === MULTI_POINT) {
        return multiEntity(root, POINT);
      } else if (type_ === MULTI_LINE_STRING) {
        return multiEntity(root, LINE_STRING);
      } else if (type_ === MULTI_POLYGON) {
        return multiEntity(root, POLYGON);
      } else {
        return func(new GeoProxy(root));
      }
    }

    if (!check(this._root)) {
      this._root = {};
    }
  }

  /**
   * Transform all coordinates recursively from globe representation in longitude
   * and latitude in decimal degrees into 2D map representation in meters.
   *
   * Default is WGS84 EPSG:4326 (GPS) to WGS84 EPSG:3395 World Mercator.
   */
  globeToMap(func: TFunc | null = null): void {
    if (func === null) {
      func = wgs84_4326_to_3395;
    }
    this.apply(func);
  }

  /**
   * Transform all coordinates recursively from 2D map representation in meters
   * into globe representation as longitude and latitude in decimal degrees.
   *
   * Default is WGS84 EPSG:3395 World Mercator to WGS84 EPSG:4326 GPS.
   */
  mapToGlobe(func: TFunc | null = null): void {
    if (func === null) {
      func = wgs84_3395_to_4326;
    }
    this.apply(func);
  }

  /**
   * Transform all coordinates recursively from CRS into WCS coordinates by
   * transformation matrix `crs` inplace.
   */
  crsToWcs(crs: Matrix44): void {
    this.apply((v) => crs.ucsVertexFromWcs(v));
  }

  /**
   * Transform all coordinates recursively from WCS coordinates into Coordinate
   * Reference System (CRS) by transformation matrix `crs` inplace.
   */
  wcsToCrs(crs: Matrix44): void {
    this.apply((v) => crs.transform(v));
  }

  /** Apply the transformation function `func` recursively to all coordinates. */
  apply(func: TFunc): void {
    function transform(coords: Vec3 | GeoMapping): Vec3 | GeoMapping {
      if (coords instanceof Vec3) {
        return func(coords);
      } else {
        return (coords as GeoMapping[]).map((c) => transform(c));
      }
    }

    for (const entity of this) {
      entity[COORDINATES] = transform(entity[COORDINATES]);
    }
  }

  /**
   * Constructor from a single DXF entity or an iterable of DXF entities.
   */
  static fromDxfEntities(
    entity: DXFGraphic | Iterable<DXFGraphic>,
    distance = MAX_FLATTENING_DISTANCE,
    forceLineString = false,
  ): GeoProxy {
    let m: GeoMapping;
    if (entity instanceof DXFGraphic) {
      m = mapping(entity, distance, forceLineString);
    } else {
      m = collection(entity, distance, forceLineString);
    }
    return new GeoProxy(m);
  }

  /**
   * Returns stored `__geo_interface__` mappings as DXF entities.
   *
   * @param polygon see {@link PolygonConversion}
   * @param dxfattribs object with additional DXF attributes
   * @param options.postProcess post process function that gets the created DXF
   *   entity and the geo mapping as input, see {@link assignLayers}
   */
  *toDxfEntities(
    polygon: PolygonConversion = PolygonConversion.HATCH,
    dxfattribs: GeoMapping | null = null,
    options: { postProcess?: PostProcessFunc } = {},
  ): IterableIterator<DXFGraphic> {
    const postProcess = options.postProcess;

    function point(vertex: Vec3): Point {
      const p = factory.new("POINT", dxfattribs ?? undefined) as unknown as Point;
      p.dxf.location = vertex;
      return p;
    }

    function lwpolyline(vertices: Vec3[]): LWPolyline {
      const pline = factory.new(
        "LWPOLYLINE",
        dxfattribs ?? undefined,
      ) as unknown as LWPolyline;
      // PORT: the TS boundary/LW point API expects plain number arrays, not Vec3
      // objects (unlike Python, which accepts Vec3 directly).
      pline.appendPoints(
        vertices.map((v) => v.xyz),
        "xy",
      );
      return pline;
    }

    function* polygon_(
      exterior: Vec3[],
      holes: Vec3[][],
    ): IterableIterator<DXFGraphic> {
      if (polygon === PolygonConversion.MPOLYGON) {
        yield mpolygon_(exterior, holes);
        // the following DXF entities do not support the "fill_color" attribute
        return;
      }
      if (polygon & PolygonConversion.HATCH) {
        yield hatch_(exterior, holes);
      }
      if (polygon & PolygonConversion.POLYLINE) {
        for (const path of [exterior, ...holes]) {
          yield lwpolyline(path);
        }
      }
    }

    function dxfPolygon_(
      dxftype: string,
      exterior: Vec3[],
      holes: Vec3[][],
    ): DXFPolygon {
      const dxfPolygon = factory.new(
        dxftype,
        dxfattribs ?? undefined,
      ) as unknown as DXFPolygon;
      dxfPolygon.dxf.hatch_style = HATCH_STYLE_OUTERMOST;
      // PORT: pass Vec3 vertices as (x, y, z) arrays; the TS boundary path API
      // does not accept Vec3 objects directly (matches Python's z→bulge quirk).
      dxfPolygon.paths.addPolylinePath(
        exterior.map((v) => v.xyz),
        true,
        BOUNDARY_PATH_EXTERNAL,
      );
      for (const hole of holes) {
        dxfPolygon.paths.addPolylinePath(
          hole.map((v) => v.xyz),
          true,
          BOUNDARY_PATH_OUTERMOST,
        );
      }
      return dxfPolygon;
    }

    function hatch_(exterior: Vec3[], holes: Vec3[][]): DXFPolygon {
      return dxfPolygon_("HATCH", exterior, holes);
    }

    function mpolygon_(exterior: Vec3[], holes: Vec3[][]): DXFPolygon {
      return dxfPolygon_("MPOLYGON", exterior, holes);
    }

    function* entity(
      type_: string,
      coordinates: GeoMapping,
    ): IterableIterator<DXFGraphic> {
      if (type_ === POINT) {
        yield point(coordinates as Vec3);
      } else if (type_ === LINE_STRING) {
        yield lwpolyline(coordinates as Vec3[]);
      } else if (type_ === POLYGON) {
        const [exterior, holes] = coordinates as [Vec3[], Vec3[][]];
        yield* polygon_(exterior, holes);
      } else if (type_ === MULTI_POINT) {
        for (const data of coordinates as Vec3[]) {
          yield point(data);
        }
      } else if (type_ === MULTI_LINE_STRING) {
        for (const data of coordinates as Vec3[][]) {
          yield lwpolyline(data);
        }
      } else if (type_ === MULTI_POLYGON) {
        for (const data of coordinates as [Vec3[], Vec3[][]][]) {
          const [exterior, holes] = data;
          yield* polygon_(exterior, holes);
        }
      }
    }

    if (polygon < 1 || polygon > 4) {
      throw new Error(`invalid value for polygon: ${polygon}`);
    }

    dxfattribs = { ...(dxfattribs ?? {}) };
    for (const [feature, geometry] of iterFeatures(this._root)) {
      const type_ = geometry[TYPE];
      for (const e of entity(type_, geometry[COORDINATES])) {
        if (postProcess) {
          postProcess(e, feature);
        }
        yield e;
      }
    }
  }
}

/**
 * Yields all geometries of a `__geo_interface__` mapping as [feature, geometry]
 * tuples.
 *
 * If no feature is defined the `feature` value is an empty object. When a
 * feature contains GeometryCollections, the function yields for each sub-geometry
 * a separate [feature, geometry] tuple.
 */
export function* iterFeatures(
  geoMapping: GeoMapping,
): IterableIterator<[GeoMapping, GeoMapping]> {
  let currentFeature: GeoMapping = {};

  function* features(
    node: GeoMapping,
  ): IterableIterator<[GeoMapping, GeoMapping]> {
    const type_ = node[TYPE];
    if (type_ === FEATURE_COLLECTION) {
      for (const feature of node[FEATURES]) {
        yield* features(feature);
      }
    } else if (type_ === GEOMETRY_COLLECTION) {
      for (const geometry of node[GEOMETRIES]) {
        yield* features(geometry);
      }
    } else if (type_ === FEATURE) {
      currentFeature = node;
      const geometry = node[GEOMETRY];
      if (geometry[TYPE] === GEOMETRY_COLLECTION) {
        yield* features(geometry);
      } else {
        yield [currentFeature, geometry];
      }
    } else {
      yield [currentFeature, node];
    }
  }

  yield* features(geoMapping);
}

/**
 * Parse `__geo_interface__`, convert all coordinates into {@link Vec3} objects,
 * Polygon['coordinates'] is always a tuple (exterior, holes), holes may be an
 * empty list.
 */
export function parse(geoMapping: GeoMapping): GeoMapping {
  geoMapping = deepcopy(geoMapping);
  const type_ = geoMapping[TYPE];
  if (type_ === undefined) {
    throw new Error(`Required key "${TYPE}" not found.`);
  }

  if (type_ === FEATURE_COLLECTION) {
    // It is possible for this array to be empty.
    const features = geoMapping[FEATURES];
    if (features) {
      geoMapping[FEATURES] = (features as GeoMapping[]).map((f) => parse(f));
    } else {
      throw new Error(`Missing key "${FEATURES}" in FeatureCollection.`);
    }
  } else if (type_ === GEOMETRY_COLLECTION) {
    // It is possible for this array to be empty.
    const geometries = geoMapping[GEOMETRIES];
    if (geometries) {
      geoMapping[GEOMETRIES] = (geometries as GeoMapping[]).map((g) => parse(g));
    } else {
      throw new Error(`Missing key "${GEOMETRIES}" in GeometryCollection.`);
    }
  } else if (type_ === FEATURE) {
    // The value of the geometry member SHALL be either a Geometry object or, in
    // the case that the Feature is unlocated, a null value.
    if (GEOMETRY in geoMapping) {
      const geometry = geoMapping[GEOMETRY];
      geoMapping[GEOMETRY] = geometry ? parse(geometry) : null;
    } else {
      throw new Error(`Missing key "${GEOMETRY}" in Feature.`);
    }
  } else if (
    type_ === POINT ||
    type_ === LINE_STRING ||
    type_ === POLYGON ||
    type_ === MULTI_POINT ||
    type_ === MULTI_LINE_STRING ||
    type_ === MULTI_POLYGON
  ) {
    let coordinates = geoMapping[COORDINATES];
    if (coordinates === undefined || coordinates === null) {
      throw new Error(`Missing key "${COORDINATES}" in ${type_}.`);
    }
    if (type_ === POINT) {
      coordinates = new Vec3(coordinates);
    } else if (type_ === LINE_STRING || type_ === MULTI_POINT) {
      coordinates = Vec3.list(coordinates);
    } else if (type_ === POLYGON) {
      coordinates = _parsePolygon(coordinates);
    } else if (type_ === MULTI_LINE_STRING) {
      coordinates = (coordinates as unknown[]).map((v) =>
        Vec3.list(v as Iterable<UVec>),
      );
    } else if (type_ === MULTI_POLYGON) {
      coordinates = (coordinates as GeoMapping[]).map((v) => _parsePolygon(v));
    }
    geoMapping[COORDINATES] = coordinates;
  } else {
    throw new TypeError(`Invalid type "${type_}".`);
  }
  return geoMapping;
}

/**
 * Returns `true` for a sequence of coordinates like [(0, 0), (1, 0)] and
 * `false` for a sequence of sequences: [[(0, 0), (1, 0)], [(2, 0), (3, 0)]]
 */
function _isCoordinateSequence(coordinates: unknown): boolean {
  if (!Array.isArray(coordinates)) {
    throw new Error("Invalid coordinate sequence.");
  }
  if (coordinates.length === 0) {
    throw new Error("Invalid coordinate sequence.");
  }
  const firstItem = coordinates[0];
  if (firstItem.length === 0) {
    throw new Error("Invalid coordinate sequence.");
  }
  return typeof firstItem[0] === "number";
}

/** Returns polygon definition as tuple (exterior, [holes]). */
function _parsePolygon(coordinates: unknown): [Vec3[], Vec3[][]] {
  let exterior: Iterable<UVec>;
  let holes: Iterable<UVec>[];
  if (_isCoordinateSequence(coordinates)) {
    exterior = coordinates as Iterable<UVec>;
    holes = [];
  } else {
    const coords = coordinates as Iterable<UVec>[];
    exterior = coords[0]!;
    holes = coords.slice(1);
  }
  return [Vec3.list(exterior), holes.map((h) => Vec3.list(h))];
}

/**
 * Returns a `__geo_interface__` compatible mapping (plain object) from the
 * compiled internal representation.
 */
function _rebuild(geoMapping: GeoMapping, places = 6): GeoMapping {
  function vertex2d(v: Vec3): [number, number] {
    return [pyRound(v.x, places), pyRound(v.y, places)];
  }

  function vertex3d(v: Vec3): [number, number, number] {
    return [pyRound(v.x, places), pyRound(v.y, places), pyRound(v.z, places)];
  }

  function vertices(
    coords: Vec3[],
  ): ([number, number] | [number, number, number])[] {
    if (coords.some((v) => v.z)) {
      return coords.map((v) => vertex3d(v));
    }
    return coords.map((v) => vertex2d(v));
  }

  function _polygon(exterior: Vec3[], holes: Vec3[][]): GeoMapping {
    // For type "Polygon", the "coordinates" member MUST be an array of linear
    // ring coordinate arrays.
    return [exterior, ...holes].map((ring) => vertices(ring));
  }

  const geoInterface: GeoMapping = { ...geoMapping };
  const type_ = geoInterface[TYPE];
  if (type_ === FEATURE_COLLECTION) {
    // PORT: nested calls use the default places (6), like upstream.
    geoInterface[FEATURES] = (geoInterface[FEATURES] as GeoMapping[]).map((f) =>
      _rebuild(f),
    );
  } else if (type_ === GEOMETRY_COLLECTION) {
    geoInterface[GEOMETRIES] = (geoInterface[GEOMETRIES] as GeoMapping[]).map(
      (g) => _rebuild(g),
    );
  } else if (type_ === FEATURE) {
    geoInterface[GEOMETRY] = _rebuild(geoInterface[GEOMETRY]);
  } else if (type_ === POINT) {
    const v = geoInterface[COORDINATES] as Vec3;
    geoInterface[COORDINATES] = v.z ? vertex3d(v) : vertex2d(v);
  } else if (type_ === LINE_STRING || type_ === MULTI_POINT) {
    geoInterface[COORDINATES] = vertices(geoInterface[COORDINATES] as Vec3[]);
  } else if (type_ === MULTI_LINE_STRING) {
    const coordinates: GeoMapping[] = [];
    for (const line of geoInterface[COORDINATES] as Vec3[][]) {
      coordinates.push(vertices(line));
    }
    geoInterface[COORDINATES] = coordinates;
  } else if (type_ === POLYGON) {
    const [exterior, holes] = geoInterface[COORDINATES] as [Vec3[], Vec3[][]];
    geoInterface[COORDINATES] = _polygon(exterior, holes);
  } else if (type_ === MULTI_POLYGON) {
    geoInterface[COORDINATES] = (
      geoInterface[COORDINATES] as [Vec3[], Vec3[][]][]
    ).map(([exterior, holes]) => _polygon(exterior, holes));
  }
  return geoInterface;
}

/**
 * Create the compiled `__geo_interface__` mapping for the given DXF `entity`,
 * all coordinates are {@link Vec3} objects and "Polygon" is always represented
 * as tuple (exterior, holes) even without holes.
 *
 * Internal API - result is **not** a valid `__geo_interface__` mapping!
 */
export function mapping(
  entity: DXFGraphic,
  distance = MAX_FLATTENING_DISTANCE,
  forceLineString = false,
): GeoMapping {
  const dxftype = entity.dxftype();
  if (entity instanceof Point) {
    return { [TYPE]: POINT, [COORDINATES]: entity.dxf.location };
  } else if (entity instanceof Line) {
    return lineStringMapping([entity.dxf.start, entity.dxf.end]);
  } else if (entity instanceof Polyline) {
    if (entity.is3dPolyline || entity.is2dPolyline) {
      // May contain arcs as bulge values:
      const path = makePath(entity);
      const points = [...path.flattening(distance)];
      return _lineStringOrPolygonMapping(points, forceLineString);
    } else {
      throw new TypeError("Polymesh and Polyface not supported.");
    }
  } else if (entity instanceof LWPolyline) {
    // May contain arcs as bulge values:
    const path = makePath(entity);
    const points = [...path.flattening(distance)];
    return _lineStringOrPolygonMapping(points, forceLineString);
  } else if (
    dxftype === "CIRCLE" ||
    dxftype === "ARC" ||
    dxftype === "ELLIPSE" ||
    dxftype === "SPLINE"
  ) {
    const flattening = (
      entity as unknown as { flattening(d: number): Iterable<Vec3> }
    ).flattening(distance);
    return _lineStringOrPolygonMapping([...flattening], forceLineString);
  } else if (dxftype === "SOLID" || dxftype === "TRACE" || dxftype === "3DFACE") {
    const wcsVertices = (
      entity as unknown as { wcsVertices(close: boolean): Vec3[] }
    ).wcsVertices(true);
    return _lineStringOrPolygonMapping(wcsVertices, forceLineString);
  } else if (entity instanceof DXFPolygon) {
    return _hatchAsPolygon(entity, distance, forceLineString);
  } else {
    throw new TypeError(dxftype);
  }
}

function _lineStringOrPolygonMapping(
  points: Vec3[],
  forceLineString: boolean,
): GeoMapping {
  const len_ = points.length;
  if (len_ < 2) {
    throw new Error("Invalid vertex count.");
  }
  if (len_ === 2 || forceLineString) {
    return lineStringMapping(points);
  } else {
    if (isLinearRing(points)) {
      return polygonMapping(points, []);
    } else {
      return lineStringMapping(points);
    }
  }
}

function _hatchAsPolygon(
  hatch: DXFPolygon,
  distance: number,
  forceLineString: boolean,
): GeoMapping {
  const elevation = new Vec3(hatch.dxf.elevation).z;
  const ocs = hatch.ocs();

  function boundaryToVertices(boundary: AbstractBoundaryPath): Vec3[] {
    const path = fromHatchBoundaryPath(boundary, ocs, elevation);
    return pathToVertices(path);
  }

  function pathToVertices(path: Path): Vec3[] {
    path.close();
    return [...path.flattening(distance)];
  }

  // Path vertex winding order can be ignored here, validation and correction is
  // done in polygonMapping().

  const hatchStyle = hatch.dxf.hatch_style;

  // Returns boundaries in EXTERNAL, OUTERMOST and DEFAULT order and filters
  // unused boundaries according to the hatch style:
  const boundaries = [...hatch.paths.rendering_paths(hatchStyle)];
  const count = boundaries.length;
  if (count === 0) {
    throw new Error(`${hatch.dxftype()} without any boundary path.`);
  }
  // Take first path as exterior path, multiple EXTERNAL paths are possible
  const exterior = boundaries[0]!;
  if (count === 1 || hatchStyle === HATCH_STYLE_IGNORE) {
    const points = boundaryToVertices(exterior);
    return _lineStringOrPolygonMapping(points, forceLineString);
  } else {
    if (forceLineString) {
      // Build a MultiString collection:
      let points = boundaryToVertices(exterior);
      const geometries = [_lineStringOrPolygonMapping(points, forceLineString)];
      // All other boundary paths are treated as holes
      for (const hole of boundaries.slice(1)) {
        points = boundaryToVertices(hole);
        geometries.push(_lineStringOrPolygonMapping(points, forceLineString));
      }
      return joinMultiSingleTypeMappings(geometries);
    } else {
      // Multiple separated polygons are possible in one HATCH entity:
      const polygons: GeoMapping[] = [];
      for (const [ext, holes] of _boundariesToPolygons(
        boundaries,
        ocs,
        elevation,
      )) {
        const points = pathToVertices(ext);
        polygons.push(
          polygonMapping(
            points,
            holes.map((hole) => pathToVertices(hole)),
          ),
        );
      }
      if (polygons.length > 1) {
        return joinMultiSingleTypeMappings(polygons);
      }
      return polygons[0]!;
    }
  }
}

function* _boundariesToPolygons(
  boundaries: AbstractBoundaryPath[],
  ocs: OCS,
  elevation: number,
): IterableIterator<[Path, Path[]]> {
  const paths = boundaries.map((boundary) =>
    fromHatchBoundaryPath(boundary, ocs, elevation),
  );
  for (const polygon of makePolygonStructure(paths)) {
    // PORT: `polygon` is a nested-polygon array `[exterior, ...holeGroups]`.
    const p = polygon as Path[];
    const exterior = p[0]!;
    // only take exterior path of level 1 holes, nested holes are ignored
    yield [exterior, p.slice(1).map((hole) => (hole as unknown as Path[])[0]!)];
  }
}

/**
 * Create the `__geo_interface__` mapping for the given DXF `entities`.
 *
 * Returns a "MultiPoint", "MultiLineString" or "MultiPolygon" collection if all
 * entities return the same GeoJSON type, else a "GeometryCollection".
 *
 * Internal API - result is **not** a valid `__geo_interface__` mapping!
 */
export function collection(
  entities: Iterable<DXFGraphic>,
  distance = MAX_FLATTENING_DISTANCE,
  forceLineString = false,
): GeoMapping {
  const m = [...entities].map((e) => mapping(e, distance, forceLineString));
  const types = new Set(m.map((g) => g[TYPE]));
  if (types.size > 1) {
    return geometryCollectionMapping(m);
  } else {
    return joinMultiSingleTypeMappings(m);
  }
}

/** Returns a "LineString" mapping. */
export function lineStringMapping(points: Vec3[]): GeoMapping {
  return { [TYPE]: LINE_STRING, [COORDINATES]: points };
}

export function isLinearRing(points: Vec3[]): boolean {
  return points[0]!.isclose(points[points.length - 1]!);
}

// GeoJSON: A linear ring MUST follow the right-hand rule with respect to the
// area it bounds, i.e., exterior rings are counterclockwise, and holes are
// clockwise.
/**
 * Return `points` as linear ring (last vertex == first vertex), argument `ccw`
 * defines the winding orientation, `true` for counter-clockwise and `false` for
 * clockwise.
 */
export function linearRing(points: Vec3[], ccw = true): Vec3[] {
  if (points.length < 3) {
    throw new Error(`Invalid vertex count: ${points.length}`);
  }
  if (!points[0]!.isclose(points[points.length - 1]!)) {
    points.push(points[0]!);
  }

  if (hasClockwiseOrientation(points)) {
    if (ccw) {
      points.reverse();
    }
  } else {
    if (!ccw) {
      points.reverse();
    }
  }

  return points;
}

/** Returns a "Polygon" mapping. */
export function polygonMapping(points: Vec3[], holes: Vec3[][]): GeoMapping {
  const exterior = linearRing(points, true);
  let rings: [Vec3[], Vec3[][]];
  if (holes.length) {
    const orientedHoles = holes.map((hole) => linearRing(hole, false));
    rings = [exterior, orientedHoles];
  } else {
    rings = [exterior, []];
  }
  return {
    [TYPE]: POLYGON,
    [COORDINATES]: rings,
  };
}

/**
 * Returns multiple geometries as a "MultiPoint", "MultiLineString" or
 * "MultiPolygon" mapping.
 */
export function joinMultiSingleTypeMappings(
  geometries: Iterable<GeoMapping>,
): GeoMapping {
  const types = new Set<string>();
  const data: GeoMapping[] = [];
  for (const g of geometries) {
    types.add(g[TYPE]);
    data.push(g[COORDINATES]);
  }

  if (types.size > 1) {
    throw new TypeError(`Type mismatch: ${JSON.stringify([...types])}`);
  } else if (types.size === 0) {
    return {};
  } else {
    return { [TYPE]: "Multi" + [...types][0], [COORDINATES]: data };
  }
}

/** Returns multiple geometries as a "GeometryCollection" mapping. */
export function geometryCollectionMapping(
  geometries: Iterable<GeoMapping>,
): GeoMapping {
  return { [TYPE]: GEOMETRY_COLLECTION, [GEOMETRIES]: [...geometries] };
}

// Values stored in GeoData RSS tag are not precise enough to match control
// calculation at epsg.io. The WGS84_* constants and gps<->world-mercator
// transforms live in src/math/construct.ts.

/**
 * Transform WGS84 EPSG:4326 location given as latitude and longitude in decimal
 * degrees as used by GPS into World Mercator cartesian 2D coordinates in meters
 * EPSG:3395.
 *
 * @param location `Vec3` object, x-attribute represents the longitude value
 *   (East-West) in decimal degrees and the y-attribute represents the latitude
 *   value (North-South) in decimal degrees.
 */
export function wgs84_4326_to_3395(location: Vec3): Vec3 {
  return new Vec3(gpsToWorldMercator(location.x, location.y));
}

/**
 * Transform WGS84 World Mercator EPSG:3395 location given as cartesian 2D
 * coordinates x, y in meters into WGS84 decimal degrees as longitude and
 * latitude EPSG:4326 as used by GPS.
 *
 * @param location `Vec3` object, z-axis is ignored
 * @param tol accuracy for latitude calculation
 */
export function wgs84_3395_to_4326(location: Vec3, tol = 1e-6): Vec3 {
  return new Vec3(worldMercatorToGps(location.x, location.y, tol));
}

/** Convert degree, minutes, seconds into decimal degrees. */
export function dms2dd(d: number, m = 0, s = 0): number {
  const dd = d + m / 60 + s / 3600;
  return dd;
}

/** Convert decimal degrees into degree, minutes, seconds. */
export function dd2dms(dd: number): [number, number, number] {
  // PORT: Python `divmod(a, b)` → [Math.floor(a / b), a - Math.floor(a / b) * b].
  const total = dd * 3600;
  let m = Math.floor(total / 60);
  const s = total - m * 60;
  const d = Math.floor(m / 60);
  m = m - d * 60;
  return [d, m, s];
}

/** Reference implementation for a post-process function, see {@link dxfEntities}. */
export function assignLayers(entity: DXFGraphic, mapping: GeoMapping): void {
  const properties = mapping[PROPERTIES];
  if (properties === undefined || properties === null) {
    return;
  }
  const layer = properties["layer"];
  if (layer) {
    entity.dxf.layer = layer;
  }
}
