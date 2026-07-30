import { Vec2, BoundingBox2d, Matrix44 } from "../../math/index.js";
import type { Color } from "./typeHints.js";
import { BackendInterface, type BkPath2d, type BkPoints2d, type ImageData } from "./backend.js";
import { Configuration, LineweightPolicy } from "./config.js";
import type { BackendProperties } from "./properties.js";
import * as layout from "./layout.js";
import * as recorder from "./recorder.js";
/** Minimal ElementTree-compatible XML element. */
export declare class XmlElement {
    tag: string;
    attrib: Map<string, string>;
    children: XmlElement[];
    text: string | null;
    constructor(tag: string, attrib?: Record<string, string>);
    set(key: string, value: string): void;
    get(key: string): string | undefined;
    append(child: XmlElement): void;
    get length(): number;
    /** ET.SubElement(parent, tag, **attribs). */
    static subElement(parent: XmlElement, tag: string, attrib?: Record<string, string>): XmlElement;
    /** ET.tostring(self, encoding="unicode", xml_declaration=...). */
    toString(xmlDeclaration?: boolean): string;
    private _serialize;
}
/**
 * Native SVG rendering backend. Records the frontend output via the Recorder
 * backend and replays it onto {@link SVGRenderBackend}.
 */
export declare class SVGBackend extends recorder.Recorder {
    private _initFlipY;
    transformationMatrix: Matrix44 | null;
    getXmlRootElement(page: layout.Page, opts?: {
        settings?: layout.Settings;
        renderBox?: BoundingBox2d | null;
    }): XmlElement;
    /** Returns the XML data as a string. */
    getString(page: layout.Page, opts?: {
        settings?: layout.Settings;
        renderBox?: BoundingBox2d | null;
        xmlDeclaration?: boolean;
    }): string;
    /** Override this method to use a customized render backend. */
    static makeBackend(page: layout.Page, settings: layout.Settings): SVGRenderBackend;
}
export declare function makeViewBox(page: layout.Page, outputCoordinateSpace: number): [number, number];
export declare function scalePageToViewBox(page: layout.Page, outputCoordinateSpace: number): number;
export declare class Styles {
    private _xml;
    private _classNames;
    private _counter;
    constructor(xml: XmlElement);
    getClass(opts?: {
        stroke?: Color;
        strokeWidth?: number | string;
        strokeOpacity?: number;
        fill?: Color;
        fillOpacity?: number;
    }): string;
    private _addClass;
}
export declare class SVGRenderBackend extends BackendInterface {
    settings: layout.Settings;
    private _strokeWidthCache;
    strokeWidthScale: number;
    minLineweight: number;
    lineweightScaling: number;
    lineweightPolicy: LineweightPolicy;
    maxStrokeWidth: number;
    minStrokeWidth: number;
    fixedStrokeWidth: number;
    root: XmlElement;
    styles: Styles;
    background: XmlElement;
    entities: XmlElement;
    constructor(page: layout.Page, settings: layout.Settings);
    getXmlRootElement(): XmlElement;
    addStrokes(d: string, properties: BackendProperties): void;
    addFilling(d: string, properties: BackendProperties): void;
    resolveColor(color: Color): [Color, number];
    resolveStrokeWidth(width: number): number;
    setBackground(color: Color): void;
    drawPoint(pos: Vec2, properties: BackendProperties): void;
    drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void;
    drawSolidLines(lines: Iterable<readonly [Vec2, Vec2]>, properties: BackendProperties): void;
    drawPath(path: BkPath2d, properties: BackendProperties): void;
    drawFilledPaths(paths: Iterable<BkPath2d>, properties: BackendProperties): void;
    drawFilledPolygon(points: BkPoints2d, properties: BackendProperties): void;
    drawImage(_imageData: ImageData, _properties: BackendProperties): void;
    static makePolylineStr(points: readonly Vec2[], close?: boolean): string;
    static makeMultiLineStr(lines: readonly (readonly [Vec2, Vec2])[]): string;
    static makePathStr(path: BkPath2d, close?: boolean): string;
    configure(config: Configuration): void;
    clear(): void;
    finalize(): void;
    enterEntity(): void;
    exitEntity(): void;
}
export declare function alphaToOpacity(alpha: string): number;
export declare function mapLineweightToStrokeWidth(lineweight: number, minStrokeWidth: number, maxStrokeWidth: number, minLineweight?: number, // defined by DXF
maxLineweight?: number): number;
