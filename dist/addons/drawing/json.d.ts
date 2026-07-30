import { Vec2 } from "../../math/index.js";
import type { Color } from "./typeHints.js";
import { BackendInterface, type BkPath2d, type BkPoints2d, type ImageData } from "./backend.js";
import { Configuration } from "./config.js";
import type { BackendProperties } from "./properties.js";
type Json = any;
declare abstract class JSONBackend extends BackendInterface {
    protected _entities: Json[];
    maxSagitta: number;
    minLineweight: number;
    lineweightScaling: number;
    fixedLineweight: number;
    abstract getJsonData(): Json;
    /** Returns the result as a JSON string. */
    getString(opts?: {
        indent?: number | string;
    }): string;
    configure(config: Configuration): void;
    clear(): void;
    drawImage(_imageData: ImageData, _properties: BackendProperties): void;
    setBackground(_color: Color): void;
    finalize(): void;
    enterEntity(): void;
    exitEntity(): void;
}
/**
 * Creates a JSON-like output with a custom JSON scheme supporting curved shapes
 * via a SVG-path like structure.
 */
export declare class CustomJSONBackend extends JSONBackend {
    orientPaths: boolean;
    constructor(orientPaths?: boolean);
    getJsonData(): Json[];
    addEntity(entityType: string, geometry: Json, properties: BackendProperties): void;
    makePropertiesDict(properties: BackendProperties): Json;
    drawPoint(pos: Vec2, properties: BackendProperties): void;
    drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    drawSolidLines(lines: Iterable<readonly [Vec2, Vec2]>, properties: BackendProperties): void;
    drawPath(path: BkPath2d, properties: BackendProperties): void;
    drawFilledPaths(pathsIn: Iterable<BkPath2d>, properties: BackendProperties): void;
    drawFilledPolygon(points: BkPoints2d, properties: BackendProperties): void;
}
export declare function makeJsonPath(path: BkPath2d, close?: boolean): Json[];
export type PropertiesMaker = (color: string, strokeWidth: number, layer: string) => Json;
export type TransformFunc = (location: Vec2) => [number, number];
type Ring = [number, number][];
type GeoJsonPolygon = Ring[];
/** Returns the property dict. Returning an empty object omits GeoJSON properties. */
export declare function propertiesMaker(color: string, strokeWidth: number, layer: string): Json;
/** Dummy transformation function. Returns the input coordinates. */
export declare function noTransform(location: Vec2): [number, number];
/**
 * Returns a function to transform WGS84 World Mercator (EPSG:3395) meters into
 * WGS84 decimal degrees longitude/latitude (EPSG:4326).
 */
export declare function makeWorldMercatorToGpsFunction(tol?: number): TransformFunc;
/** Creates a JSON-like output according the GeoJSON scheme. */
export declare class GeoJSONBackend extends JSONBackend {
    private _propertiesDictMaker;
    private _transformFunction;
    constructor(propertiesMakerFn?: PropertiesMaker, transformFunc?: TransformFunc);
    getJsonData(): Json;
    addEntity(entity: Json, properties: BackendProperties): void;
    makeProperties(properties: BackendProperties): [string, number, string];
    drawPoint(pos: Vec2, properties: BackendProperties): void;
    drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    drawSolidLines(lines: Iterable<readonly [Vec2, Vec2]>, properties: BackendProperties): void;
    drawPath(path: BkPath2d, properties: BackendProperties): void;
    drawFilledPaths(pathsIn: Iterable<BkPath2d>, properties: BackendProperties): void;
    drawFilledPolygon(points: BkPoints2d, properties: BackendProperties): void;
}
export declare function geojsonObject(name: string, coordinates: Json): Json;
/** Returns a linear ring according to the GeoJSON specs. */
export declare function geojsonRing(path: BkPath2d, isHole: boolean, maxSagitta: number, tf: TransformFunc): Ring;
/** Returns a list of polygons (exterior path + optional holes). */
export declare function geojsonPolygons(path: BkPath2d, maxSagitta: number, tf: TransformFunc): GeoJsonPolygon[];
export {};
