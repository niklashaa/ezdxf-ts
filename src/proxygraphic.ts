// Port of upstream/src/ezdxf/proxygraphic.py
// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
//
// PORT NOTES / DEVIATIONS
// -----------------------
// * `struct.unpack("<...", data)` on a raw `bytes` slice → `unpackDoubles()` /
//   `readUint32LE()` / `readFloat64LE()` helpers over a `DataView`.
// * `ProxyGraphic(data, doc=None, *, dxfversion=...)` → constructor
//   `(data, doc?, options?: { dxfversion?: string })`. `doc` is loosely typed
//   (`ProxyGraphicDoc`) — the doc-integration branches (attribute_layer,
//   attribute_linetype, _get_style style creation) are untested upstream too.
// * Dispatch: Python `getattr(self, name)` where `name` is the lower-cased enum
//   member name → an explicit `Record<string, handler>` map, one entry per
//   decoder method (the same set upstream exposes as methods).
// * `math.degrees` → local `degrees()` helper (no shared export in src/math).

import * as const_ from "./lldxf/const.js";
import { DXFError } from "./lldxf/const.js";
import { ByteStream, BitStream, bytesToHexstr } from "./tools/binarydata.js";
import * as colors from "./colors.js";
import type { RGB } from "./colors.js";
import {
  Vec3,
  Vec2,
  Matrix44,
  Z_AXIS,
  X_AXIS,
  ConstructionCircle,
  ConstructionArc,
  OCS,
  UCS,
} from "./math/index.js";
import * as factory from "./entities/factory.js";
import type { DXFGraphic } from "./entities/dxfgfx.js";
import type { Tags } from "./lldxf/tags.js";
import type { AbstractTagWriter } from "./lldxf/tagwriter.js";

// PORT: `logging.getLogger("ezdxf")` — no-op, like the other ported modules.
const logger = {
  debug(_msg: string): void {},
  warning(_msg: string): void {},
  error(_msg: string): void {},
};

const CHUNK_SIZE = 127;

function degrees(rad: number): number {
  return (rad * 180.0) / Math.PI;
}

/** Loose structural view of a `Drawing` used by the proxy-graphic decoder. */
interface ProxyGraphicDoc {
  dxfversion: string;
  encoding: string;
  layers: Iterable<{ dxf: { name: string } }>;
  linetypes: Iterable<{ dxf: { name: string } }>;
  styles: {
    [Symbol.iterator](): Iterator<{ dxf: { font: string; name: string } }>;
    hasEntry(name: string): boolean;
    // quoted so it is a normal method named `new`, not a construct signature.
    "new"(name: string, opts: { dxfattribs: Record<string, unknown> }): unknown;
  };
}

/** Mirrors `ezdxf.proxygraphic.ProxyGraphicError`. */
export class ProxyGraphicError extends DXFError {}

// --- struct helpers over raw bytes ------------------------------------------

function dataView(data: Uint8Array): DataView {
  return new DataView(data.buffer, data.byteOffset, data.byteLength);
}

/** `struct.unpack("<L", data)[0]` */
function readUint32LE(data: Uint8Array): number {
  return dataView(data).getUint32(0, true);
}

/** `struct.unpack("<d", data)[0]` */
function readFloat64LE(data: Uint8Array): number {
  return dataView(data).getFloat64(0, true);
}

/** `struct.unpack("<{count}d", data)` */
function unpackDoubles(data: Uint8Array, count: number): number[] {
  const view = dataView(data);
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(view.getFloat64(i * 8, true));
  }
  return out;
}

export function loadProxyGraphic(
  tags: Tags,
  lengthCode = 160,
  dataCode = 310,
): Uint8Array | undefined {
  const binaryData: Uint8Array[] = [];
  for (const tag of tags.popTags([lengthCode, dataCode])) {
    if (tag.code === dataCode) {
      binaryData.push(tag.value as Uint8Array);
    }
  }
  if (binaryData.length === 0) {
    return undefined;
  }
  let total = 0;
  for (const b of binaryData) total += b.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const b of binaryData) {
    out.set(b, offset);
    offset += b.length;
  }
  return out;
}

export function exportProxyGraphic(
  data: Uint8Array,
  tagwriter: AbstractTagWriter,
  lengthCode = 160,
  dataCode = 310,
): void {
  // Do not export proxy graphic for DXF R12 files
  if (!(tagwriter.dxfversion > const_.DXF12)) {
    throw new Error("assertion failed: dxfversion > DXF12");
  }

  const length = data.length;
  if (length === 0) {
    return;
  }

  tagwriter.writeTag2(lengthCode, length);
  let index = 0;
  while (index < length) {
    const hexStr = bytesToHexstr(data.subarray(index, index + CHUNK_SIZE));
    tagwriter.writeTag2(dataCode, hexStr);
    index += CHUNK_SIZE;
  }
}

function hasPrimTraits(flags: number): boolean {
  return Boolean(flags & 0xffff);
}

function primsHaveColors(flags: number): boolean {
  return Boolean(flags & 0x0001);
}

function primsHaveLayers(flags: number): boolean {
  return Boolean(flags & 0x0002);
}

function primsHaveLinetypes(flags: number): boolean {
  return Boolean(flags & 0x0004);
}

function primsHaveMarkers(flags: number): boolean {
  return Boolean(flags & 0x0020);
}

function primsHaveVisibilities(flags: number): boolean {
  return Boolean(flags & 0x0040);
}

function primsHaveNormals(flags: number): boolean {
  return Boolean(flags & 0x0080);
}

function primsHaveOrientation(flags: number): boolean {
  return Boolean(flags & 0x0400);
}

const TRAIT_TESTER: Record<
  string,
  [(flags: number) => boolean, "RL" | "3RD"]
> = {
  colors: [primsHaveColors, "RL"],
  layers: [primsHaveLayers, "RL"],
  linetypes: [primsHaveLinetypes, "RL"],
  markers: [primsHaveMarkers, "RL"],
  visibilities: [primsHaveVisibilities, "RL"],
  normals: [primsHaveNormals, "3RD"],
};

function readPrimTraits(
  bs: ByteStream,
  types: readonly string[],
  primFlags: number,
  count: number,
): Record<string, number[] | Vec3[]> {
  const readFloatList = (): number[] => {
    const out: number[] = [];
    for (let i = 0; i < count; i++) out.push(bs.readLong());
    return out;
  };
  const readVertices = (): Vec3[] => {
    const out: Vec3[] = [];
    for (let i = 0; i < count; i++) out.push(new Vec3(bs.readVertex()));
    return out;
  };

  const data: Record<string, number[] | Vec3[]> = {};
  for (const t of types) {
    const [testTrait, dataType] = TRAIT_TESTER[t]!;
    if (testTrait(primFlags)) {
      if (dataType === "3RD") {
        data[t] = readVertices();
      } else if (dataType === "RL") {
        data[t] = readFloatList();
      } else {
        throw new TypeError(dataType);
      }
    }
  }
  return data;
}

type MeshTraits = {
  edges?: Record<string, number[] | Vec3[]>;
  faces?: Record<string, number[] | Vec3[]>;
  vertices?: { normals?: Vec3[]; orientation?: boolean };
};

function readMeshTraits(
  bs: ByteStream,
  edgeCount: number,
  faceCount: number,
  vertexCount: number,
): MeshTraits {
  const traits: MeshTraits = {};
  const edgeFlags = bs.readLong();
  if (hasPrimTraits(edgeFlags)) {
    traits.edges = readPrimTraits(
      bs,
      ["colors", "layers", "linetypes", "markers", "visibilities"],
      edgeFlags,
      edgeCount,
    );
  }
  const faceFlags = bs.readLong();
  if (hasPrimTraits(faceFlags)) {
    traits.faces = readPrimTraits(
      bs,
      ["colors", "layers", "markers", "normals", "visibilities"],
      faceFlags,
      faceCount,
    );
  }

  // Note: DXF entities PolyFaceMesh and Mesh do not support vertex normals!
  // disable useless reading process by vertexCount = 0
  if (vertexCount > 0) {
    const vertexFlags = bs.readLong();
    if (hasPrimTraits(vertexFlags)) {
      const vertices: { normals?: Vec3[]; orientation?: boolean } = {};
      if (primsHaveNormals(vertexFlags)) {
        const normals: Vec3[] = [];
        for (let i = 0; i < vertexCount; i++) {
          normals.push(new Vec3(bs.readVertex()));
        }
        vertices.normals = normals;
      }
      if (primsHaveOrientation(vertexFlags)) {
        vertices.orientation = Boolean(bs.readLong());
      }
      traits.vertices = vertices;
    }
  }
  return traits;
}

export enum ProxyGraphicTypes {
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
  ELLIPTIC_ARC = 44, // found in test data of issue #832
}

export class ProxyGraphic {
  private readonly _doc: ProxyGraphicDoc | undefined;
  private readonly _factory = factory.new;
  private readonly _buffer: Uint8Array;
  private readonly _index: number = 8;
  dxfversion: string;
  encoding: string;
  color: number = const_.BYLAYER;
  layer = "0";
  linetype = "BYLAYER";
  markerIndex = 0;
  fill = false;
  trueColor: number | undefined = undefined;
  lineweight: number = const_.LINEWEIGHT_DEFAULT;
  ltscale = 1.0;
  thickness = 0.0;
  // Layer list in storage order
  layers: string[] = [];
  // Linetypes list in storage order
  linetypes: string[] = [];
  // List of text styles, with font name as key
  textstyles: Record<string, string> = {};
  requiredFonts: Set<string> = new Set();
  matrices: Matrix44[] = [];

  private readonly _handlers: Record<
    string,
    (data: Uint8Array) => DXFGraphic | DXFGraphic[] | undefined | void
  >;

  constructor(
    data: Uint8Array,
    doc?: unknown,
    options: { dxfversion?: string } = {},
  ) {
    this._doc = (doc ?? undefined) as ProxyGraphicDoc | undefined;
    this._buffer = data;
    this.dxfversion = this._doc ? this._doc.dxfversion : options.dxfversion ?? const_.DXF2000;
    this.encoding = this.dxfversion < const_.DXF2007 ? "cp1252" : "utf-8";

    if (this._doc) {
      this.layers = Array.from(this._doc.layers, (layer) => layer.dxf.name);
      this.linetypes = Array.from(
        this._doc.linetypes,
        (linetype) => linetype.dxf.name,
      );
      this.textstyles = {};
      for (const style of this._doc.styles) {
        this.textstyles[style.dxf.font] = style.dxf.name;
      }
      this.encoding = this._doc.encoding;
    }

    // getattr(self, name) dispatch table (name = lower-cased enum member name).
    this._handlers = {
      push_matrix: (d) => this.pushMatrix(d),
      pop_matrix: (d) => this.popMatrix(d),
      attribute_color: (d) => this.attributeColor(d),
      attribute_layer: (d) => this.attributeLayer(d),
      attribute_linetype: (d) => this.attributeLinetype(d),
      attribute_marker: (d) => this.attributeMarker(d),
      attribute_fill: (d) => this.attributeFill(d),
      attribute_true_color: (d) => this.attributeTrueColor(d),
      attribute_lineweight: (d) => this.attributeLineweight(d),
      attribute_ltscale: (d) => this.attributeLtscale(d),
      attribute_thickness: (d) => this.attributeThickness(d),
      circle: (d) => this.circle(d),
      circle_3p: (d) => this.circle3p(d),
      circular_arc: (d) => this.circularArc(d),
      circular_arc_3p: (d) => this.circularArc3p(d),
      elliptic_arc: (d) => this.ellipticArc(d),
      polyline_with_normals: (d) => this.polylineWithNormals(d),
      polyline: (d) => this.polyline(d),
      polygon: (d) => this.polygon(d),
      lwpolyline: (d) => this.lwpolyline(d),
      mesh: (d) => this.mesh(d),
      shell: (d) => this.shell(d),
      text: (d) => this.text(d),
      unicode_text: (d) => this.unicodeText(d),
      text2: (d) => this.text2(d),
      unicode_text2: (d) => this.unicodeText2(d),
      xline: (d) => this.xline(d),
      ray: (d) => this.ray(d),
    };
  }

  *info(): IterableIterator<[number, number, string]> {
    let index = this._index;
    const buffer = this._buffer;
    const view = dataView(buffer);
    while (index < buffer.length) {
      const size = view.getUint32(index, true);
      const type_ = view.getUint32(index + 4, true);
      const name = ProxyGraphicTypes[type_] ?? `UNKNOWN_TYPE_${type_}`;
      yield [index, size, name];
      index += size;
    }
  }

  virtualEntities(): IterableIterator<DXFGraphic> {
    return this.__virtualEntities__();
  }

  /** Implements the SupportsVirtualEntities protocol. */
  *__virtualEntities__(): IterableIterator<DXFGraphic> {
    try {
      yield* this.unsafeVirtualEntities();
    } catch (e) {
      throw new ProxyGraphicError(
        `Proxy graphic error: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  *unsafeVirtualEntities(): IterableIterator<DXFGraphic> {
    const transform = (entity: DXFGraphic): DXFGraphic => {
      if (this.matrices.length) {
        return (
          entity as unknown as { transform(m: Matrix44): DXFGraphic }
        ).transform(this.matrices[this.matrices.length - 1]!);
      }
      return entity;
    };

    let index = this._index;
    const buffer = this._buffer;
    const view = dataView(buffer);
    while (index < buffer.length) {
      // read 2 unsigned long (8 bytes)
      const size = view.getUint32(index, true);
      const type_ = view.getUint32(index + 4, true);
      // chunk size has to be >= 8 to advance to the next chunk.
      if (size < 8) {
        throw new Error("parsing error: chunk size < 8 bytes");
      }
      const enumName = ProxyGraphicTypes[type_];
      if (enumName === undefined) {
        logger.debug(`Unsupported Type Code: ${type_}`);
        index += size;
        continue;
      }
      const name = enumName.toLowerCase();
      const method = this._handlers[name];
      if (method) {
        const result = method(buffer.subarray(index + 8, index + size));
        if (Array.isArray(result)) {
          for (const entity of result) {
            yield transform(entity);
          }
        } else if (result) {
          yield transform(result);
        }
        if (result) {
          // reset fill after each graphic entity
          this.fill = false;
        }
      } else {
        logger.debug(`Unsupported feature ProxyGraphic.${name}()`);
      }
      index += size;
    }
  }

  pushMatrix(data: Uint8Array): void {
    const values = unpackDoubles(data, 16);
    const m = new Matrix44(values);
    m.transpose();
    this.matrices.push(m);
  }

  popMatrix(_data: Uint8Array): void {
    if (this.matrices.length) {
      this.matrices.pop();
    }
  }

  resetColors(): void {
    this.color = const_.BYLAYER;
    this.trueColor = undefined;
  }

  attributeColor(data: Uint8Array): void {
    this.resetColors();
    this.color = readUint32LE(data);
    if (this.color < 0 || this.color > 256) {
      this.color = const_.BYLAYER;
    }
  }

  attributeLayer(data: Uint8Array): void {
    if (this._doc) {
      const index = readUint32LE(data);
      if (index < this.layers.length) {
        this.layer = this.layers[index]!;
      }
    }
  }

  attributeLinetype(data: Uint8Array): void {
    if (this._doc) {
      const index = readUint32LE(data);
      // first two entries ByLayer and ByBlock are not included in CAD
      // applications:
      const lt = this.linetypes[index + 2];
      if (lt !== undefined) {
        this.linetype = lt;
      } else if (index === 32766) {
        this.linetype = "BYBLOCK";
      } else {
        // index is 32767 or invalid
        this.linetype = "BYLAYER";
      }
    }
  }

  attributeMarker(data: Uint8Array): void {
    this.markerIndex = readUint32LE(data);
  }

  attributeFill(data: Uint8Array): void {
    this.fill = Boolean(readUint32LE(data));
  }

  attributeTrueColor(data: Uint8Array): void {
    this.resetColors();
    const [code, value] = colors.decodeRawColor(readUint32LE(data));
    if (code === colors.COLOR_TYPE_RGB) {
      this.trueColor = colors.rgb2int(value as RGB);
    } else {
      // ACI colors, BYLAYER, BYBLOCK
      this.color = value as number;
    }
  }

  attributeLineweight(data: Uint8Array): void {
    const lw = readUint32LE(data);
    if (lw > const_.MAX_VALID_LINEWEIGHT) {
      this.lineweight = Math.max(lw - 0x100000000, const_.LINEWEIGHT_DEFAULT);
    } else {
      this.lineweight = lw;
    }
  }

  attributeLtscale(data: Uint8Array): void {
    this.ltscale = readFloat64LE(data);
  }

  attributeThickness(data: Uint8Array): void {
    this.thickness = readFloat64LE(data);
  }

  circle(data: Uint8Array): DXFGraphic {
    const bs = new ByteStream(data);
    const attribs = this._buildDxfAttribs();
    let center = new Vec3(bs.readVertex());
    attribs.radius = bs.readFloat();
    const normal = new Vec3(bs.readVertex());
    attribs.extrusion = normal;
    if (!normal.isclose(Z_AXIS)) {
      // TODO: (issue 873) circle has a normal vector but center is in WCS
      const ocs = new OCS(normal);
      center = ocs.fromWcs(center);
    }
    attribs.center = center;
    return this._factory("CIRCLE", attribs) as DXFGraphic;
  }

  circle3p(data: Uint8Array): DXFGraphic {
    const bs = new ByteStream(data);
    const attribs = this._buildDxfAttribs();
    const p1 = new Vec3(bs.readVertex());
    const p2 = new Vec3(bs.readVertex());
    const p3 = new Vec3(bs.readVertex());
    const circle = ConstructionCircle.from3p(p1, p2, p3);
    attribs.center = circle.center;
    attribs.radius = circle.radius;
    return this._factory("CIRCLE", attribs) as DXFGraphic;
  }

  circularArc(data: Uint8Array): DXFGraphic {
    const bs = new ByteStream(data);
    const attribs = this._buildDxfAttribs();
    let center = new Vec3(bs.readVertex()); // in WCS
    attribs.radius = bs.readFloat();
    const normal = new Vec3(bs.readVertex()); // UCS z-axis
    const startVec = new Vec3(bs.readVertex()); // UCS x-axis
    // sweep angle around normal vector!
    const sweepAngle = bs.readFloat(); // in radians
    // arcType = bs.readLong()  // unused yet - meaning?
    let startAngle: number; // in degrees
    let endAngle: number; // in degrees
    if (!normal.isclose(Z_AXIS)) {
      // local UCS
      const ucs = new UCS([0, 0, 0], startVec, null, normal);
      // target OCS
      const ocs = new OCS(normal);
      // convert start angle == UCS x-axis to OCS
      startAngle = ocs.fromWcs(ucs.toWcs(X_AXIS)).angleDeg;
      // convert end angle to OCS
      const endVec = Vec3.fromAngle(sweepAngle);
      endAngle = ocs.fromWcs(ucs.toWcs(endVec)).angleDeg;
      // setup OCS for ARC entity
      attribs.extrusion = normal;
      // convert WCS center to OCS center
      center = ocs.fromWcs(center);
    } else {
      startAngle = startVec.angleDeg;
      endAngle = startAngle + degrees(sweepAngle);
    }
    attribs.center = center;
    attribs.start_angle = startAngle;
    attribs.end_angle = endAngle;
    return this._factory("ARC", attribs) as DXFGraphic;
  }

  circularArc3p(data: Uint8Array): DXFGraphic {
    const bs = new ByteStream(data);
    const attribs = this._buildDxfAttribs();
    const p1 = new Vec3(bs.readVertex());
    const p2 = new Vec3(bs.readVertex());
    const p3 = new Vec3(bs.readVertex());
    // arcType = bs.readLong()  // unused yet
    const arc = ConstructionArc.from3p(p1, p3, p2);
    attribs.center = arc.center;
    attribs.radius = arc.radius;
    attribs.start_angle = arc.startAngle;
    attribs.end_angle = arc.endAngle;
    return this._factory("ARC", attribs) as DXFGraphic;
  }

  ellipticArc(data: Uint8Array): DXFGraphic {
    const bs = new ByteStream(data);
    const attribs = this._buildDxfAttribs();
    attribs.center = new Vec3(bs.readVertex());
    const extrusion = new Vec3(bs.readVertex());
    attribs.extrusion = extrusion;
    const majorAxisLength = bs.readFloat();
    const minorAxisLength = bs.readFloat();
    attribs.ratio = minorAxisLength / majorAxisLength;
    const startParam = bs.readFloat();
    const endParam = bs.readFloat();
    const majorAxisAngle = bs.readFloat();

    const ocs = new OCS(extrusion);
    const majorAxis = ocs.toWcs(Vec3.fromAngle(majorAxisAngle, majorAxisLength));
    attribs.major_axis = majorAxis;
    attribs.start_param = startParam;
    attribs.end_param = endParam;
    return this._factory("ELLIPSE", attribs) as DXFGraphic;
  }

  private _filledPolygon(
    vertices: Vec3[],
    attribs: Record<string, unknown>,
  ): DXFGraphic {
    const hatch = this._factory("HATCH", attribs) as unknown as {
      paths: {
        addPolylinePath(v: Iterable<readonly number[]>, closed: boolean): unknown;
      };
      dxf: { elevation: unknown };
    };
    const elevation = _getElevation(vertices);
    hatch.paths.addPolylinePath(
      [...Vec2.generate(vertices)].map((v) => [v.x, v.y]),
      true,
    );
    if (elevation) {
      hatch.dxf.elevation = new Vec3(0, 0, elevation);
    }
    return hatch as unknown as DXFGraphic;
  }

  private _polyline(vertices: Vec3[], close = false): DXFGraphic {
    // Polyline without bulge values!
    // Current implementation ignores the normal vector!
    // Polyline ignores the filled flag, see #906
    const attribs = this._buildDxfAttribs();
    const count = vertices.length;
    if (count === 1 || (count === 2 && vertices[0]!.isclose(vertices[1]!))) {
      attribs.location = vertices[0];
      return this._factory("POINT", attribs) as DXFGraphic;
    }
    if (!is2dPolyline(vertices)) {
      attribs.flags = const_.POLYLINE_3D_POLYLINE;
    }
    const polyline = this._factory("POLYLINE", attribs) as unknown as {
      appendVertices(v: Iterable<Vec3>): void;
      close(): void;
      newSeqend(): void;
    };
    polyline.appendVertices(vertices);
    if (close) {
      polyline.close();
    }
    polyline.newSeqend();
    return polyline as unknown as DXFGraphic;
  }

  polylineWithNormals(data: Uint8Array): DXFGraphic {
    // Polyline without bulge values!
    // Polyline ignores the filled flag, see #906
    const [vertices] = ProxyGraphic._loadVertices(data, true);
    return this._polyline(vertices);
  }

  polyline(data: Uint8Array): DXFGraphic {
    // Polyline without bulge values!
    // Polyline ignores the filled flag, see #906
    const [vertices] = ProxyGraphic._loadVertices(data, false);
    return this._polyline(vertices);
  }

  polygon(data: Uint8Array): DXFGraphic {
    // Polyline without bulge values!
    const [vertices] = ProxyGraphic._loadVertices(data, false);
    if (this.fill) {
      return this._filledPolygon(vertices, this._buildDxfAttribs());
    }
    return this._polyline(vertices, true);
  }

  lwpolyline(data: Uint8Array): DXFGraphic | undefined {
    // OpenDesign Specs LWPLINE: 20.4.85 Page 211
    const attribs = this._buildDxfAttribs();
    let numBulges = 0;
    let numVertexIds = 0;
    let numWidth = 0;
    let isClosed = false;
    const bs = new BitStream(data);

    bs.readUnsignedLong(); // num_data_bytes
    const flag = bs.readBitShort();
    if (flag & 4) {
      attribs.const_width = bs.readBitDouble();
    }
    if (flag & 8) {
      attribs.elevation = bs.readBitDouble();
    }
    if (flag & 2) {
      attribs.thickness = bs.readBitDouble();
    }
    if (flag & 1) {
      attribs.extrusion = new Vec3(bs.readBitDouble(3));
    }
    if (flag & 512) {
      // todo: is this correct? not documented by the ODA DWG ref.
      isClosed = true;
    }
    const numPoints = bs.readBitLong();
    if (numPoints <= 0) {
      return undefined; // ignored in method unsafeVirtualEntities()
    }

    if (flag & 16) {
      numBulges = bs.readBitLong();
    }

    if (this.dxfversion >= "AC1024") {
      // R2010+
      if (flag & 1024) {
        numVertexIds = bs.readBitLong();
      }
      if (flag & 32) {
        numWidth = bs.readBitLong();
      }
    }
    // ignore DXF R13/14 special vertex order

    const vertices: [number, number][] = [
      bs.readRawDouble(2) as [number, number],
    ];
    let prevPoint = vertices[vertices.length - 1]!;
    for (let i = 0; i < numPoints - 1; i++) {
      const x = bs.readBitDoubleDefault(1, prevPoint[0])[0]!;
      const y = bs.readBitDoubleDefault(1, prevPoint[1])[0]!;
      prevPoint = [x, y];
      vertices.push(prevPoint);
    }
    let bulges: number[] = [];
    for (let i = 0; i < numBulges; i++) bulges.push(bs.readBitDouble());
    const vertexIds: number[] = [];
    for (let i = 0; i < numVertexIds; i++) vertexIds.push(bs.readBitLong());
    let widths: [number, number][] = [];
    for (let i = 0; i < numWidth; i++) {
      widths.push([bs.readBitDouble(), bs.readBitDouble()]);
    }
    if (bulges.length === 0) {
      bulges = new Array(numPoints).fill(0);
    }
    if (widths.length === 0) {
      widths = Array.from({ length: numPoints }, () => [0, 0]);
    }
    const points: number[][] = [];
    const n = Math.min(vertices.length, widths.length, bulges.length);
    for (let i = 0; i < n; i++) {
      const v = vertices[i]!;
      const w = widths[i]!;
      const b = bulges[i]!;
      points.push([v[0], v[1], w[0], w[1], b]);
    }
    const lwpolyline = this._factory("LWPOLYLINE", attribs) as unknown as {
      setPoints(points: Iterable<readonly number[]>): void;
      closed: boolean;
    };
    lwpolyline.setPoints(points);
    lwpolyline.closed = isClosed;
    return lwpolyline as unknown as DXFGraphic;
  }

  mesh(data: Uint8Array): DXFGraphic {
    // Limitations of the PolyFaceMesh entity:
    // - all VERTEX entities have to reside on the same layer
    // - does not support vertex normals
    // - all faces have the same color (no face record)
    logger.warning("Untested proxy graphic entity: MESH - Need examples!");
    const bs = new ByteStream(data);
    const [rows, columns] = bs.readStruct("<2L") as [number, number];
    const totalEdgeCount = (rows - 1) * columns + (columns - 1) * rows;
    const totalFaceCount = (rows - 1) * (columns - 1);
    const totalVertexCount = rows * columns;
    const vertices: Vec3[] = [];
    for (let i = 0; i < totalVertexCount; i++) {
      vertices.push(new Vec3(bs.readVertex()));
    }

    try {
      readMeshTraits(bs, totalEdgeCount, totalFaceCount, 0);
    } catch (e) {
      logger.error(
        "Structure error while parsing traits for MESH proxy graphic",
      );
    }

    // create PolyMesh entity
    const attribs = this._buildDxfAttribs();
    attribs.m_count = rows;
    attribs.n_count = columns;
    attribs.flags = const_.POLYLINE_3D_POLYMESH;
    const polymesh = this._factory("POLYLINE", attribs) as unknown as {
      appendVertices(v: Iterable<Vec3>): void;
    };
    polymesh.appendVertices(vertices);
    return polymesh as unknown as DXFGraphic;
  }

  shell(data: Uint8Array): DXFGraphic {
    // Limitations of the PolyFaceMesh entity:
    // - all VERTEX entities have to reside on the same layer
    // - does not support vertex normals
    const bs = new ByteStream(data);
    const attribs = this._buildDxfAttribs();
    attribs.flags = const_.POLYLINE_POLYFACE;
    const polyface = this._factory("POLYLINE", attribs) as unknown as {
      appendFaces(faces: Iterable<Iterable<Vec3>>): void;
      optimize(): void;
      vertices: Array<{ isFaceRecord: boolean; dxf: { color: number } }>;
    };
    const totalVertexCount = bs.readLong();
    const vertices: Vec3[] = [];
    for (let i = 0; i < totalVertexCount; i++) {
      vertices.push(new Vec3(bs.readVertex()));
    }
    const faceEntryCount = bs.readLong();
    const faces: Vec3[][] = [];
    let readCount = 0;
    let totalFaceCount = 0;
    let totalEdgeCount = 0;
    while (readCount < faceEntryCount) {
      const edgeCount = Math.abs(bs.readSignedLong());
      readCount += 1 + edgeCount;
      const faceIndices: number[] = [];
      for (let i = 0; i < edgeCount; i++) faceIndices.push(bs.readLong());
      const face = faceIndices.map((index) => vertices[index]!);
      totalFaceCount += 1;
      totalEdgeCount += edgeCount;
      faces.push(face);
    }

    let traits: MeshTraits = {};
    try {
      traits = readMeshTraits(bs, totalEdgeCount, totalFaceCount, 0);
    } catch (e) {
      logger.error(
        "Structure error while parsing traits for SHELL proxy graphic",
      );
    }
    polyface.appendFaces(faces);
    if (traits && traits.faces) {
      const faceColors = traits.faces.colors;
      if (faceColors) {
        logger.warning(
          "Untested proxy graphic feature for SHELL: apply face colors - " +
            "Need examples!",
        );
        _applyFaceColors(polyface, faceColors as number[]);
      }
    }
    polyface.optimize();
    return polyface as unknown as DXFGraphic;
  }

  text(data: Uint8Array): DXFGraphic {
    return this._text(data, false);
  }

  unicodeText(data: Uint8Array): DXFGraphic {
    return this._text(data, true);
  }

  private _text(data: Uint8Array, unicode = false): DXFGraphic {
    const bs = new ByteStream(data);
    const startPoint = new Vec3(bs.readVertex());
    const normal = new Vec3(bs.readVertex());
    const textDirection = new Vec3(bs.readVertex());
    const [height, widthFactor, obliqueAngle] = bs.readStruct("<3d") as [
      number,
      number,
      number,
    ];
    let text = "";
    if (unicode) {
      try {
        text = bs.readPaddedUnicodeString();
      } catch (e) {
        logger.debug(
          `ProxyGraphic._text(unicode=True); ${
            e instanceof Error ? e.message : String(e)
          }`,
        );
      }
    } else {
      try {
        text = bs.readPaddedString(this.encoding);
      } catch (e) {
        logger.debug(
          `ProxyGraphic._text(unicode=False); encoding=${this.encoding}; ${
            e instanceof Error ? e.message : String(e)
          }`,
        );
      }
    }
    const attribs = this._buildDxfAttribs();
    attribs.insert = startPoint;
    attribs.text = text;
    attribs.height = height;
    attribs.width = widthFactor;
    attribs.rotation = textDirection.angleDeg;
    attribs.oblique = degrees(obliqueAngle);
    attribs.extrusion = normal;
    return this._factory("TEXT", attribs) as DXFGraphic;
  }

  text2(data: Uint8Array): DXFGraphic {
    const encoding = this.encoding;
    const bs = new ByteStream(data);
    const startPoint = new Vec3(bs.readVertex());
    const normal = new Vec3(bs.readVertex());
    const textDirection = new Vec3(bs.readVertex());
    let text = "";
    try {
      text = bs.readPaddedString(encoding);
    } catch (e) {
      logger.debug(
        `ProxyGraphic.text2(); text; encoding=${encoding}; ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }

    bs.readStruct("<2l"); // ignore_length_of_string, raw
    const [height, widthFactor, obliqueAngle] = bs.readStruct("<4d") as number[];
    const [isBackwards, isUpsideDown] = bs.readStruct("<5L") as number[];
    let fontFilename = "TXT.SHX";
    let bigFontFilename = "";
    try {
      fontFilename = bs.readPaddedString(encoding);
      bigFontFilename = bs.readPaddedString(encoding);
    } catch (e) {
      logger.debug(
        `ProxyGraphic.text2(); fonts; encoding='${encoding}'; ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }

    const attribs = this._buildDxfAttribs();
    attribs.insert = startPoint;
    attribs.text = text;
    attribs.height = height;
    attribs.width = widthFactor;
    attribs.rotation = textDirection.angleDeg;
    attribs.oblique = degrees(obliqueAngle!);
    attribs.style = this._getStyle(fontFilename, bigFontFilename);
    attribs.text_generation_flag = 2 * isBackwards! + 4 * isUpsideDown!;
    attribs.extrusion = normal;
    return this._factory("TEXT", attribs) as DXFGraphic;
  }

  unicodeText2(data: Uint8Array): DXFGraphic {
    const bs = new ByteStream(data);
    const startPoint = new Vec3(bs.readVertex());
    const normal = new Vec3(bs.readVertex());
    const textDirection = new Vec3(bs.readVertex());
    let text = "";
    try {
      text = bs.readPaddedUnicodeString();
    } catch (e) {
      logger.debug(
        `ProxyGraphic.unicode_text2(); text; ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }

    bs.readStruct("<2l"); // ignore_length_of_string, ignore_raw
    const [height, widthFactor, obliqueAngle] = bs.readStruct("<4d") as number[];
    const [isBackwards, isUpsideDown] = bs.readStruct("<5L") as number[];
    bs.readStruct("<4L"); // is_bold, is_italic, charset, pitch

    let fontFilename = "TXT.SHX";
    let bigFontFilename = "";
    try {
      bs.readPaddedUnicodeString(); // type_face
      fontFilename = bs.readPaddedUnicodeString();
      bigFontFilename = bs.readPaddedUnicodeString();
    } catch (e) {
      logger.debug(
        `ProxyGraphic.unicode_text2(); fonts; ${
          e instanceof Error ? e.message : String(e)
        }`,
      );
    }

    const attribs = this._buildDxfAttribs();
    attribs.insert = startPoint;
    attribs.text = text;
    attribs.height = height;
    attribs.width = widthFactor;
    attribs.rotation = textDirection.angleDeg;
    attribs.oblique = degrees(obliqueAngle!);
    attribs.style = this._getStyle(fontFilename, bigFontFilename);
    attribs.text_generation_flag = 2 * isBackwards! + 4 * isUpsideDown!;
    attribs.extrusion = normal;
    return this._factory("TEXT", attribs) as DXFGraphic;
  }

  xline(data: Uint8Array): DXFGraphic {
    return this._xline(data, "XLINE");
  }

  ray(data: Uint8Array): DXFGraphic {
    return this._xline(data, "RAY");
  }

  private _xline(data: Uint8Array, type_: string): DXFGraphic {
    logger.warning("Untested proxy graphic entity: RAY/XLINE - Need examples!");
    const bs = new ByteStream(data);
    const attribs = this._buildDxfAttribs();
    const startPoint = new Vec3(bs.readVertex());
    const otherPoint = new Vec3(bs.readVertex());
    attribs.start = startPoint;
    attribs.unit_vector = otherPoint.sub(startPoint).normalize();
    return this._factory(type_, attribs) as DXFGraphic;
  }

  private _getStyle(font: string, bigfont: string): string {
    this.requiredFonts.add(font);
    let style: string;
    if (font in this.textstyles) {
      style = this.textstyles[font]!;
    } else {
      style = font;
      if (this._doc && !this._doc.styles.hasEntry(style)) {
        this._doc.styles.new(font, {
          dxfattribs: { font, bigfont },
        });
        this.textstyles[font] = style;
      }
    }
    return style;
  }

  private static _loadVertices(
    data: Uint8Array,
    loadNormal = false,
  ): [Vec3[], Vec3] {
    let normal = Z_AXIS;
    const bs = new ByteStream(data);
    let count = bs.readLong();
    if (loadNormal) {
      count += 1;
    }
    const vertices: Vec3[] = [];
    while (count > 0) {
      vertices.push(new Vec3(bs.readStruct("<3d") as number[]));
      count -= 1;
    }
    if (loadNormal) {
      normal = vertices.pop()!;
    }
    return [vertices, normal];
  }

  private _buildDxfAttribs(): Record<string, unknown> {
    const attribs: Record<string, unknown> = {};
    if (this.layer !== "0") {
      attribs.layer = this.layer;
    }
    if (this.color !== const_.BYLAYER) {
      attribs.color = this.color;
    }
    if (this.linetype !== "BYLAYER") {
      attribs.linetype = this.linetype;
    }
    if (this.lineweight !== const_.LINEWEIGHT_DEFAULT) {
      attribs.lineweight = this.lineweight;
    }
    if (this.ltscale !== 1.0) {
      attribs.ltscale = this.ltscale;
    }
    if (this.trueColor !== undefined) {
      attribs.true_color = this.trueColor;
    }
    return attribs;
  }
}

function _applyFaceColors(
  polyface: { vertices: Array<{ isFaceRecord: boolean; dxf: { color: number } }> },
  colorList: number[],
): void {
  const colorCount = colorList.length;
  if (colorCount === 0) {
    return;
  }
  let index = 0;
  for (const vertex of polyface.vertices) {
    if (vertex.isFaceRecord) {
      vertex.dxf.color = colorList[index]!;
      index += 1;
      if (index >= colorCount) {
        return;
      }
    }
  }
}

function _getElevation(vertices: Vec3[]): number {
  if (vertices.length) {
    return vertices[0]!.z;
  }
  return 0.0;
}

function is2dPolyline(vertices: Vec3[]): boolean {
  if (vertices.length < 1) {
    return true;
  }
  const z = vertices[0]!.z;
  return vertices.every((v) => isClose(z, v.z));
}

function isClose(a: number, b: number): boolean {
  // math.isclose default: rel_tol=1e-9, abs_tol=0.0
  return Math.abs(a - b) <= 1e-9 * Math.max(Math.abs(a), Math.abs(b));
}
