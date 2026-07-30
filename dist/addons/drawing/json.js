// Port of upstream/src/ezdxf/addons/drawing/json.py
// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
import { worldMercatorToGps } from "../../math/index.js";
import { Command, nesting } from "../../path/index.js";
import { orientPaths, singlePaths } from "../../npshapes.js";
import { pyRound } from "../../python.js";
import { BackendInterface, } from "./backend.js";
class JSONBackend extends BackendInterface {
    _entities = [];
    maxSagitta = 0.01; // set by configure()
    minLineweight = 0.05; // in mm, set by configure()
    lineweightScaling = 1.0; // set by configure()
    fixedLineweight = 0.0;
    /** Returns the result as a JSON string. */
    getString(opts = {}) {
        return pyJsonDumps(this.getJsonData(), opts.indent ?? 2);
    }
    configure(config) {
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
    clear() {
        this._entities = [];
    }
    drawImage(_imageData, _properties) { }
    setBackground(_color) { }
    finalize() { }
    enterEntity() { }
    exitEntity() { }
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
    orientPaths;
    constructor(orientPaths = false) {
        super();
        this.orientPaths = orientPaths;
    }
    getJsonData() {
        return this._entities;
    }
    addEntity(entityType, geometry, properties) {
        if (!geometry || (Array.isArray(geometry) && geometry.length === 0)) {
            return;
        }
        this._entities.push({
            type: entityType,
            properties: this.makePropertiesDict(properties),
            geometry,
        });
    }
    makePropertiesDict(properties) {
        let strokeWidth;
        if (this.fixedLineweight) {
            strokeWidth = this.fixedLineweight;
        }
        else {
            strokeWidth = Math.max(this.minLineweight, properties.lineweight * this.lineweightScaling);
        }
        return {
            color: properties.color,
            "stroke-width": pyRound(strokeWidth, 2),
            layer: properties.layer,
        };
    }
    drawPoint(pos, properties) {
        this.addEntity("point", [pos.x, pos.y], properties);
    }
    drawLine(start, end, properties) {
        this.addEntity("lines", [[start.x, start.y, end.x, end.y]], properties);
    }
    drawSolidLines(lines, properties) {
        const list = [...lines];
        if (list.length === 0) {
            return;
        }
        this.addEntity("lines", list.map(([s, e]) => [s.x, s.y, e.x, e.y]), properties);
    }
    drawPath(path, properties) {
        this.addEntity("path", makeJsonPath(path), properties);
    }
    drawFilledPaths(pathsIn, properties) {
        let paths = [...pathsIn];
        if (paths.length === 0) {
            return;
        }
        if (this.orientPaths) {
            paths = orientPaths(paths); // returns single paths
        }
        else {
            // Just single paths allowed, no multi paths!
            paths = singlePaths(paths);
        }
        const jsonPaths = [];
        for (const path of paths) {
            if (path.length) {
                jsonPaths.push(makeJsonPath(path, true));
            }
        }
        if (jsonPaths.length) {
            this.addEntity("filled-paths", jsonPaths, properties);
        }
    }
    drawFilledPolygon(points, properties) {
        const vertices = points.vertices();
        if (vertices.length < 3) {
            return;
        }
        if (!vertices[0].isclose(vertices[vertices.length - 1])) {
            vertices.push(vertices[0]);
        }
        this.addEntity("filled-polygon", vertices.map((v) => [v.x, v.y]), properties);
    }
}
export function makeJsonPath(path, close = false) {
    if (path.length === 0) {
        return [];
    }
    let end = path.start;
    const commands = [[MOVE_TO_ABS, end.x, end.y]];
    for (const cmd of path.commands()) {
        end = cmd.end;
        if (cmd.type === Command.MOVE_TO) {
            commands.push([MOVE_TO_ABS, end.x, end.y]);
        }
        else if (cmd.type === Command.LINE_TO) {
            commands.push([LINE_TO_ABS, end.x, end.y]);
        }
        else if (cmd.type === Command.CURVE3_TO) {
            const c1 = cmd.ctrl;
            commands.push([QUAD_TO_ABS, c1.x, c1.y, end.x, end.y]);
        }
        else if (cmd.type === Command.CURVE4_TO) {
            const c1 = cmd.ctrl1;
            const c2 = cmd.ctrl2;
            commands.push([CUBIC_TO_ABS, c1.x, c1.y, c2.x, c2.y, end.x, end.y]);
        }
    }
    if (close) {
        commands.push([CLOSE_PATH]);
    }
    return commands;
}
/** Returns the property dict. Returning an empty object omits GeoJSON properties. */
export function propertiesMaker(color, strokeWidth, layer) {
    return {
        color,
        "stroke-width": pyRound(strokeWidth, 2),
        layer,
    };
}
/** Dummy transformation function. Returns the input coordinates. */
export function noTransform(location) {
    return [location.x, location.y];
}
/**
 * Returns a function to transform WGS84 World Mercator (EPSG:3395) meters into
 * WGS84 decimal degrees longitude/latitude (EPSG:4326).
 */
export function makeWorldMercatorToGpsFunction(tol = 1e-6) {
    return (location) => worldMercatorToGps(location.x, location.y, tol);
}
/** Creates a JSON-like output according the GeoJSON scheme. */
export class GeoJSONBackend extends JSONBackend {
    _propertiesDictMaker;
    _transformFunction;
    constructor(propertiesMakerFn = propertiesMaker, transformFunc = noTransform) {
        super();
        this._propertiesDictMaker = propertiesMakerFn;
        this._transformFunction = transformFunc;
    }
    getJsonData() {
        if (this._entities.length === 0) {
            return {};
        }
        const usingFeatures = this._entities[0].type === "Feature";
        if (usingFeatures) {
            return { type: "FeatureCollection", features: this._entities };
        }
        else {
            return { type: "GeometryCollection", geometries: this._entities };
        }
    }
    addEntity(entity, properties) {
        if (!entity) {
            return;
        }
        const [color, strokeWidth, layer] = this.makeProperties(properties);
        const propertiesDict = this._propertiesDictMaker(color, strokeWidth, layer);
        if (propertiesDict && Object.keys(propertiesDict).length > 0) {
            this._entities.push({
                type: "Feature",
                properties: propertiesDict,
                geometry: entity,
            });
        }
        else {
            this._entities.push(entity);
        }
    }
    makeProperties(properties) {
        let strokeWidth;
        if (this.fixedLineweight) {
            strokeWidth = this.fixedLineweight;
        }
        else {
            strokeWidth = Math.max(this.minLineweight, properties.lineweight * this.lineweightScaling);
        }
        return [properties.color, pyRound(strokeWidth, 2), properties.layer];
    }
    drawPoint(pos, properties) {
        this.addEntity(geojsonObject("Point", this._transformFunction(pos)), properties);
    }
    drawLine(start, end, properties) {
        const tf = this._transformFunction;
        this.addEntity(geojsonObject("LineString", [tf(start), tf(end)]), properties);
    }
    drawSolidLines(lines, properties) {
        const list = [...lines];
        if (list.length === 0) {
            return;
        }
        const tf = this._transformFunction;
        const jsonLines = list.map(([s, e]) => [tf(s), tf(e)]);
        this.addEntity(geojsonObject("MultiLineString", jsonLines), properties);
    }
    drawPath(path, properties) {
        if (path.length === 0) {
            return;
        }
        const tf = this._transformFunction;
        const vertices = [...path.flattening(this.maxSagitta)].map((v) => tf(v));
        this.addEntity(geojsonObject("LineString", vertices), properties);
    }
    drawFilledPaths(pathsIn, properties) {
        const paths = [...pathsIn];
        if (paths.length === 0) {
            return;
        }
        const polygons = [];
        for (const path of paths) {
            if (path.length) {
                polygons.push(...geojsonPolygons(path, this.maxSagitta, this._transformFunction));
            }
        }
        if (polygons.length) {
            this.addEntity(geojsonObject("MultiPolygon", polygons), properties);
        }
    }
    drawFilledPolygon(points, properties) {
        const vertices = points.vertices();
        if (vertices.length < 3) {
            return;
        }
        if (!vertices[0].isclose(vertices[vertices.length - 1])) {
            vertices.push(vertices[0]);
        }
        const tf = this._transformFunction;
        this.addEntity(geojsonObject("Polygon", [vertices.map((v) => tf(v))]), properties);
    }
}
export function geojsonObject(name, coordinates) {
    return { type: name, coordinates };
}
/** Returns a linear ring according to the GeoJSON specs. */
export function geojsonRing(path, isHole, maxSagitta, tf) {
    if (path.hasSubPaths) {
        throw new TypeError("multi-paths not allowed");
    }
    const vertices = [...path.flattening(maxSagitta)].map((v) => tf(v));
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
function unwrapPath(node) {
    const n = node;
    if (n && n.path) {
        return n.path;
    }
    return node;
}
/** Returns a list of polygons (exterior path + optional holes). */
export function geojsonPolygons(path, maxSagitta, tf) {
    const subPaths = path.subPaths();
    if (subPaths.length === 0) {
        return [];
    }
    if (subPaths.length === 1) {
        return [[geojsonRing(subPaths[0], false, maxSagitta, tf)]];
    }
    const polygons = nesting.makePolygonStructure(subPaths);
    const result = [];
    for (const polygon of polygons) {
        const geojsonPolygon = [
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
            }
            else {
                geojsonPolygon.push(geojsonRing(unwrapPath(holes), true, maxSagitta, tf));
            }
        }
        result.push(geojsonPolygon);
    }
    return result;
}
/** Python `json.dumps(obj, indent=...)` compatible serializer. */
function pyJsonDumps(obj, indent) {
    const pad = typeof indent === "number" ? " ".repeat(indent) : indent;
    const serialize = (value, depth) => {
        if (value === null)
            return "null";
        if (typeof value === "boolean")
            return value ? "true" : "false";
        if (typeof value === "number")
            return pyNumber(value);
        if (typeof value === "string")
            return JSON.stringify(value);
        const curIndent = pad.repeat(depth + 1);
        const closeIndent = pad.repeat(depth);
        if (Array.isArray(value)) {
            if (value.length === 0)
                return "[]";
            const items = value.map((v) => curIndent + serialize(v, depth + 1));
            return "[\n" + items.join(",\n") + "\n" + closeIndent + "]";
        }
        // object
        const keys = Object.keys(value);
        if (keys.length === 0)
            return "{}";
        const items = keys.map((k) => curIndent + JSON.stringify(k) + ": " + serialize(value[k], depth + 1));
        return "{\n" + items.join(",\n") + "\n" + closeIndent + "}";
    };
    return serialize(obj, 0);
}
// PORT: DXF coordinates are Python floats; Python json.dumps renders 13.0 as
// "13.0". JS numbers carry no float-ness, so integer-valued numbers are rendered
// with a trailing ".0" to match Python output.
function pyNumber(n) {
    if (Number.isInteger(n) && Number.isFinite(n)) {
        return `${n}.0`;
    }
    return String(n);
}
