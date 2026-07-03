// Port of upstream/src/ezdxf/addons/drawing/json.py
// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
import { Vec2, worldMercatorToGps } from "../../math/index.js";
import { Command, nesting } from "../../path/index.js";
import { orientPaths, singlePaths } from "../../npshapes.js";
import { pyRound } from "../../python.js";
import type { Color } from "./typeHints.js";
import {
  BackendInterface,
  type BkPath2d,
  type BkPoints2d,
  type ImageData,
} from "./backend.js";
import { Configuration } from "./config.js";
import type { BackendProperties } from "./properties.js";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

abstract class JSONBackend extends BackendInterface {
  protected _entities: Json[] = [];
  maxSagitta = 0.01; // set by configure()
  minLineweight = 0.05; // in mm, set by configure()
  lineweightScaling = 1.0; // set by configure()
  fixedLineweight = 0.0;

  abstract getJsonData(): Json;

  /** Returns the result as a JSON string. */
  getString(opts: { indent?: number | string } = {}): string {
    return pyJsonDumps(this.getJsonData(), opts.indent ?? 2);
  }

  override configure(config: Configuration): void {
    if (config.minLineweight) {
      // config.min_lineweight in 1/300 inch!
      const minLineweightMm = (config.minLineweight * 25.4) / 300;
      this.minLineweight = Math.max(0.05, minLineweightMm);
    }
    this.lineweightScaling = config.lineweightScaling;
    if (this.lineweightScaling === 0.0) {
      this.fixedLineweight = this.minLineweight;
    }
    this.maxSagitta = config.maxFlatteningDistance;
  }

  override clear(): void {
    this._entities = [];
  }

  override drawImage(_imageData: ImageData, _properties: BackendProperties): void {}
  override setBackground(_color: Color): void {}
  override finalize(): void {}
  override enterEntity(): void {}
  override exitEntity(): void {}
}

const MOVE_TO_ABS = "M";
const LINE_TO_ABS = "L";
const QUAD_TO_ABS = "Q";
const CUBIC_TO_ABS = "C";
const CLOSE_PATH = "Z";

/**
 * Creates a JSON-like output with a custom JSON scheme supporting curved shapes
 * via a SVG-path like structure.
 */
export class CustomJSONBackend extends JSONBackend {
  orientPaths: boolean;

  constructor(orientPaths = false) {
    super();
    this.orientPaths = orientPaths;
  }

  override getJsonData(): Json[] {
    return this._entities;
  }

  addEntity(
    entityType: string,
    geometry: Json,
    properties: BackendProperties,
  ): void {
    if (!geometry || (Array.isArray(geometry) && geometry.length === 0)) {
      return;
    }
    this._entities.push({
      type: entityType,
      properties: this.makePropertiesDict(properties),
      geometry,
    });
  }

  makePropertiesDict(properties: BackendProperties): Json {
    let strokeWidth: number;
    if (this.fixedLineweight) {
      strokeWidth = this.fixedLineweight;
    } else {
      strokeWidth = Math.max(
        this.minLineweight,
        properties.lineweight * this.lineweightScaling,
      );
    }
    return {
      color: properties.color,
      "stroke-width": pyRound(strokeWidth, 2),
      layer: properties.layer,
    };
  }

  override drawPoint(pos: Vec2, properties: BackendProperties): void {
    this.addEntity("point", [pos.x, pos.y], properties);
  }

  override drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void {
    this.addEntity("lines", [[start.x, start.y, end.x, end.y]], properties);
  }

  override drawSolidLines(
    lines: Iterable<readonly [Vec2, Vec2]>,
    properties: BackendProperties,
  ): void {
    const list = [...lines];
    if (list.length === 0) {
      return;
    }
    this.addEntity(
      "lines",
      list.map(([s, e]) => [s.x, s.y, e.x, e.y]),
      properties,
    );
  }

  override drawPath(path: BkPath2d, properties: BackendProperties): void {
    this.addEntity("path", makeJsonPath(path), properties);
  }

  override drawFilledPaths(
    pathsIn: Iterable<BkPath2d>,
    properties: BackendProperties,
  ): void {
    let paths = [...pathsIn];
    if (paths.length === 0) {
      return;
    }
    if (this.orientPaths) {
      paths = orientPaths(paths); // returns single paths
    } else {
      // Just single paths allowed, no multi paths!
      paths = singlePaths(paths);
    }
    const jsonPaths: Json[] = [];
    for (const path of paths) {
      if (path.length) {
        jsonPaths.push(makeJsonPath(path, true));
      }
    }
    if (jsonPaths.length) {
      this.addEntity("filled-paths", jsonPaths, properties);
    }
  }

  override drawFilledPolygon(
    points: BkPoints2d,
    properties: BackendProperties,
  ): void {
    const vertices = points.vertices();
    if (vertices.length < 3) {
      return;
    }
    if (!vertices[0]!.isclose(vertices[vertices.length - 1]!)) {
      vertices.push(vertices[0]!);
    }
    this.addEntity(
      "filled-polygon",
      vertices.map((v) => [v.x, v.y]),
      properties,
    );
  }
}

export function makeJsonPath(path: BkPath2d, close = false): Json[] {
  if (path.length === 0) {
    return [];
  }
  let end: Vec2 = path.start;
  const commands: Json[] = [[MOVE_TO_ABS, end.x, end.y]];
  for (const cmd of path.commands()) {
    end = cmd.end as Vec2;
    if (cmd.type === Command.MOVE_TO) {
      commands.push([MOVE_TO_ABS, end.x, end.y]);
    } else if (cmd.type === Command.LINE_TO) {
      commands.push([LINE_TO_ABS, end.x, end.y]);
    } else if (cmd.type === Command.CURVE3_TO) {
      const c1 = (cmd as { ctrl: Vec2 }).ctrl;
      commands.push([QUAD_TO_ABS, c1.x, c1.y, end.x, end.y]);
    } else if (cmd.type === Command.CURVE4_TO) {
      const c1 = (cmd as { ctrl1: Vec2 }).ctrl1;
      const c2 = (cmd as { ctrl2: Vec2 }).ctrl2;
      commands.push([CUBIC_TO_ABS, c1.x, c1.y, c2.x, c2.y, end.x, end.y]);
    }
  }
  if (close) {
    commands.push([CLOSE_PATH]);
  }
  return commands;
}

export type PropertiesMaker = (
  color: string,
  strokeWidth: number,
  layer: string,
) => Json;
export type TransformFunc = (location: Vec2) => [number, number];
type Ring = [number, number][];
type GeoJsonPolygon = Ring[];

/** Returns the property dict. Returning an empty object omits GeoJSON properties. */
export function propertiesMaker(
  color: string,
  strokeWidth: number,
  layer: string,
): Json {
  return {
    color,
    "stroke-width": pyRound(strokeWidth, 2),
    layer,
  };
}

/** Dummy transformation function. Returns the input coordinates. */
export function noTransform(location: Vec2): [number, number] {
  return [location.x, location.y];
}

/**
 * Returns a function to transform WGS84 World Mercator (EPSG:3395) meters into
 * WGS84 decimal degrees longitude/latitude (EPSG:4326).
 */
export function makeWorldMercatorToGpsFunction(tol = 1e-6): TransformFunc {
  return (location: Vec2) => worldMercatorToGps(location.x, location.y, tol);
}

/** Creates a JSON-like output according the GeoJSON scheme. */
export class GeoJSONBackend extends JSONBackend {
  private _propertiesDictMaker: PropertiesMaker;
  private _transformFunction: TransformFunc;

  constructor(
    propertiesMakerFn: PropertiesMaker = propertiesMaker,
    transformFunc: TransformFunc = noTransform,
  ) {
    super();
    this._propertiesDictMaker = propertiesMakerFn;
    this._transformFunction = transformFunc;
  }

  override getJsonData(): Json {
    if (this._entities.length === 0) {
      return {};
    }
    const usingFeatures = this._entities[0].type === "Feature";
    if (usingFeatures) {
      return { type: "FeatureCollection", features: this._entities };
    } else {
      return { type: "GeometryCollection", geometries: this._entities };
    }
  }

  addEntity(entity: Json, properties: BackendProperties): void {
    if (!entity) {
      return;
    }
    const [color, strokeWidth, layer] = this.makeProperties(properties);
    const propertiesDict: Json = this._propertiesDictMaker(
      color,
      strokeWidth,
      layer,
    );
    if (propertiesDict && Object.keys(propertiesDict).length > 0) {
      this._entities.push({
        type: "Feature",
        properties: propertiesDict,
        geometry: entity,
      });
    } else {
      this._entities.push(entity);
    }
  }

  makeProperties(properties: BackendProperties): [string, number, string] {
    let strokeWidth: number;
    if (this.fixedLineweight) {
      strokeWidth = this.fixedLineweight;
    } else {
      strokeWidth = Math.max(
        this.minLineweight,
        properties.lineweight * this.lineweightScaling,
      );
    }
    return [properties.color, pyRound(strokeWidth, 2), properties.layer];
  }

  override drawPoint(pos: Vec2, properties: BackendProperties): void {
    this.addEntity(
      geojsonObject("Point", this._transformFunction(pos)),
      properties,
    );
  }

  override drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void {
    const tf = this._transformFunction;
    this.addEntity(
      geojsonObject("LineString", [tf(start), tf(end)]),
      properties,
    );
  }

  override drawSolidLines(
    lines: Iterable<readonly [Vec2, Vec2]>,
    properties: BackendProperties,
  ): void {
    const list = [...lines];
    if (list.length === 0) {
      return;
    }
    const tf = this._transformFunction;
    const jsonLines = list.map(([s, e]) => [tf(s), tf(e)]);
    this.addEntity(geojsonObject("MultiLineString", jsonLines), properties);
  }

  override drawPath(path: BkPath2d, properties: BackendProperties): void {
    if (path.length === 0) {
      return;
    }
    const tf = this._transformFunction;
    const vertices = [...path.flattening(this.maxSagitta)].map((v) => tf(v));
    this.addEntity(geojsonObject("LineString", vertices), properties);
  }

  override drawFilledPaths(
    pathsIn: Iterable<BkPath2d>,
    properties: BackendProperties,
  ): void {
    const paths = [...pathsIn];
    if (paths.length === 0) {
      return;
    }
    const polygons: GeoJsonPolygon[] = [];
    for (const path of paths) {
      if (path.length) {
        polygons.push(
          ...geojsonPolygons(path, this.maxSagitta, this._transformFunction),
        );
      }
    }
    if (polygons.length) {
      this.addEntity(geojsonObject("MultiPolygon", polygons), properties);
    }
  }

  override drawFilledPolygon(
    points: BkPoints2d,
    properties: BackendProperties,
  ): void {
    const vertices = points.vertices();
    if (vertices.length < 3) {
      return;
    }
    if (!vertices[0]!.isclose(vertices[vertices.length - 1]!)) {
      vertices.push(vertices[0]!);
    }
    const tf = this._transformFunction;
    this.addEntity(
      geojsonObject("Polygon", [vertices.map((v) => tf(v))]),
      properties,
    );
  }
}

export function geojsonObject(name: string, coordinates: Json): Json {
  return { type: name, coordinates };
}

/** Returns a linear ring according to the GeoJSON specs. */
export function geojsonRing(
  path: BkPath2d,
  isHole: boolean,
  maxSagitta: number,
  tf: TransformFunc,
): Ring {
  if (path.hasSubPaths) {
    throw new TypeError("multi-paths not allowed");
  }
  const vertices: Ring = [...path.flattening(maxSagitta)].map((v) => tf(v));
  if (!path.isClosed) {
    const start = path.start;
    vertices.push(tf(start));
  }
  const clockwise = path.hasClockwiseOrientation();
  if ((isHole && !clockwise) || (!isHole && clockwise)) {
    vertices.reverse();
  }
  return vertices;
}

// PORT: the TS `nesting.makePolygonStructure` wraps each path in a BoxStruct
// `{ bbox, path }` node instead of returning the raw path like upstream. The
// helper below unwraps a node to its `NumpyPath2d`. This code path (filled
// paths → GeoJSON MultiPolygon) is not covered by the upstream tests.
function unwrapPath(node: unknown): BkPath2d {
  const n = node as { path?: BkPath2d };
  if (n && n.path) {
    return n.path;
  }
  return node as BkPath2d;
}

/** Returns a list of polygons (exterior path + optional holes). */
export function geojsonPolygons(
  path: BkPath2d,
  maxSagitta: number,
  tf: TransformFunc,
): GeoJsonPolygon[] {
  const subPaths = path.subPaths();
  if (subPaths.length === 0) {
    return [];
  }
  if (subPaths.length === 1) {
    return [[geojsonRing(subPaths[0]!, false, maxSagitta, tf)]];
  }

  const polygons = nesting.makePolygonStructure(subPaths as never) as Json[];
  const result: GeoJsonPolygon[] = [];
  for (const polygon of polygons) {
    const geojsonPolygon: GeoJsonPolygon = [
      geojsonRing(unwrapPath(polygon[0]), false, maxSagitta, tf),
    ];
    if (polygon.length > 1) {
      // GeoJSON has no support for nested hole structures.
      const holes = polygon[1];
      if (Array.isArray(holes)) {
        for (let hole of holes) {
          if (Array.isArray(hole)) {
            // nested polygon: TODO add sub polygons as separated polygons
            hole = hole[0];
          }
          geojsonPolygon.push(geojsonRing(unwrapPath(hole), true, maxSagitta, tf));
        }
      } else {
        geojsonPolygon.push(geojsonRing(unwrapPath(holes), true, maxSagitta, tf));
      }
    }
    result.push(geojsonPolygon);
  }
  return result;
}

/** Python `json.dumps(obj, indent=...)` compatible serializer. */
function pyJsonDumps(obj: Json, indent: number | string): string {
  const pad = typeof indent === "number" ? " ".repeat(indent) : indent;
  const serialize = (value: Json, depth: number): string => {
    if (value === null) return "null";
    if (typeof value === "boolean") return value ? "true" : "false";
    if (typeof value === "number") return pyNumber(value);
    if (typeof value === "string") return JSON.stringify(value);
    const curIndent = pad.repeat(depth + 1);
    const closeIndent = pad.repeat(depth);
    if (Array.isArray(value)) {
      if (value.length === 0) return "[]";
      const items = value.map((v) => curIndent + serialize(v, depth + 1));
      return "[\n" + items.join(",\n") + "\n" + closeIndent + "]";
    }
    // object
    const keys = Object.keys(value);
    if (keys.length === 0) return "{}";
    const items = keys.map(
      (k) => curIndent + JSON.stringify(k) + ": " + serialize(value[k], depth + 1),
    );
    return "{\n" + items.join(",\n") + "\n" + closeIndent + "}";
  };
  return serialize(obj, 0);
}

// PORT: DXF coordinates are Python floats; Python json.dumps renders 13.0 as
// "13.0". JS numbers carry no float-ness, so integer-valued numbers are rendered
// with a trailing ".0" to match Python output.
function pyNumber(n: number): string {
  if (Number.isInteger(n) && Number.isFinite(n)) {
    return `${n}.0`;
  }
  return String(n);
}
