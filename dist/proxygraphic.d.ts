import { DXFError } from "./lldxf/const.js";
import { Matrix44 } from "./math/index.js";
import type { DXFGraphic } from "./entities/dxfgfx.js";
import type { Tags } from "./lldxf/tags.js";
import type { AbstractTagWriter } from "./lldxf/tagwriter.js";
/** Mirrors `ezdxf.proxygraphic.ProxyGraphicError`. */
export declare class ProxyGraphicError extends DXFError {
}
export declare function loadProxyGraphic(tags: Tags, lengthCode?: number, dataCode?: number): Uint8Array | undefined;
export declare function exportProxyGraphic(data: Uint8Array, tagwriter: AbstractTagWriter, lengthCode?: number, dataCode?: number): void;
export declare enum ProxyGraphicTypes {
    EXTENTS = 1,
    CIRCLE = 2,
    CIRCLE_3P = 3,
    CIRCULAR_ARC = 4,
    CIRCULAR_ARC_3P = 5,
    POLYLINE = 6,
    POLYGON = 7,
    MESH = 8,
    SHELL = 9,
    TEXT = 10,
    TEXT2 = 11,
    XLINE = 12,
    RAY = 13,
    ATTRIBUTE_COLOR = 14,
    UNUSED_15 = 15,
    ATTRIBUTE_LAYER = 16,
    UNUSED_17 = 17,
    ATTRIBUTE_LINETYPE = 18,
    ATTRIBUTE_MARKER = 19,
    ATTRIBUTE_FILL = 20,
    UNUSED_21 = 21,
    ATTRIBUTE_TRUE_COLOR = 22,
    ATTRIBUTE_LINEWEIGHT = 23,
    ATTRIBUTE_LTSCALE = 24,
    ATTRIBUTE_THICKNESS = 25,
    ATTRIBUTE_PLOT_STYLE_NAME = 26,
    PUSH_CLIP = 27,
    POP_CLIP = 28,
    PUSH_MATRIX = 29,
    PUSH_MATRIX2 = 30,
    POP_MATRIX = 31,
    POLYLINE_WITH_NORMALS = 32,
    LWPOLYLINE = 33,
    ATTRIBUTE_MATERIAL = 34,
    ATTRIBUTE_MAPPER = 35,
    UNICODE_TEXT = 36,
    UNKNOWN_37 = 37,
    UNICODE_TEXT2 = 38,
    ELLIPTIC_ARC = 44
}
export declare class ProxyGraphic {
    private readonly _doc;
    private readonly _factory;
    private readonly _buffer;
    private readonly _index;
    dxfversion: string;
    encoding: string;
    color: number;
    layer: string;
    linetype: string;
    markerIndex: number;
    fill: boolean;
    trueColor: number | undefined;
    lineweight: number;
    ltscale: number;
    thickness: number;
    layers: string[];
    linetypes: string[];
    textstyles: Record<string, string>;
    requiredFonts: Set<string>;
    matrices: Matrix44[];
    private readonly _handlers;
    constructor(data: Uint8Array, doc?: unknown, options?: {
        dxfversion?: string;
    });
    info(): IterableIterator<[number, number, string]>;
    virtualEntities(): IterableIterator<DXFGraphic>;
    /** Implements the SupportsVirtualEntities protocol. */
    __virtualEntities__(): IterableIterator<DXFGraphic>;
    unsafeVirtualEntities(): IterableIterator<DXFGraphic>;
    pushMatrix(data: Uint8Array): void;
    popMatrix(_data: Uint8Array): void;
    resetColors(): void;
    attributeColor(data: Uint8Array): void;
    attributeLayer(data: Uint8Array): void;
    attributeLinetype(data: Uint8Array): void;
    attributeMarker(data: Uint8Array): void;
    attributeFill(data: Uint8Array): void;
    attributeTrueColor(data: Uint8Array): void;
    attributeLineweight(data: Uint8Array): void;
    attributeLtscale(data: Uint8Array): void;
    attributeThickness(data: Uint8Array): void;
    circle(data: Uint8Array): DXFGraphic;
    circle3p(data: Uint8Array): DXFGraphic;
    circularArc(data: Uint8Array): DXFGraphic;
    circularArc3p(data: Uint8Array): DXFGraphic;
    ellipticArc(data: Uint8Array): DXFGraphic;
    private _filledPolygon;
    private _polyline;
    polylineWithNormals(data: Uint8Array): DXFGraphic;
    polyline(data: Uint8Array): DXFGraphic;
    polygon(data: Uint8Array): DXFGraphic;
    lwpolyline(data: Uint8Array): DXFGraphic | undefined;
    mesh(data: Uint8Array): DXFGraphic;
    shell(data: Uint8Array): DXFGraphic;
    text(data: Uint8Array): DXFGraphic;
    unicodeText(data: Uint8Array): DXFGraphic;
    private _text;
    text2(data: Uint8Array): DXFGraphic;
    unicodeText2(data: Uint8Array): DXFGraphic;
    xline(data: Uint8Array): DXFGraphic;
    ray(data: Uint8Array): DXFGraphic;
    private _xline;
    private _getStyle;
    private static _loadVertices;
    private _buildDxfAttribs;
}
