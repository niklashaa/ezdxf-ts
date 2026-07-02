// Port of upstream/src/ezdxf/disassemble.py
// Copyright (c) 2021-2023, Manfred Moitzi
// License: MIT License
//
// PORT NOTES / DEVIATIONS
// -----------------------
// * Fonts: uses the phase-5 fonts shim (`fonts/fonts.ts`). `makeFont` always
//   returns a `MonospaceFont`, so TEXT/MTEXT border paths are measured with
//   monospaced metrics (coarser than real TTF/SHX metrics). The two upstream
//   tests whose expected extents depend on real font metrics
//   (`test_text_to_primitive`, `test_mtext_to_primitive`) are skipped with a
//   note in the test file.
// * Width polylines: `LwPolylinePrimitive` / `PolylinePrimitive` build a mesh
//   from `render.trace.TraceBuilder` when the polyline has width (OCS faces
//   lifted to WCS at the polyline elevation, coincident vertices merged). All
//   branches are faithful.
// * `SupportsVirtualEntities`: upstream uses `isinstance(entity, Protocol)`.
//   In the TS port every entity has a base `virtualEntities()` (proxy graphic),
//   so the protocol is replicated by a dxftype allow-list plus `DXFTagStorage`
//   (matching the empirical upstream `isinstance` result).

import type { DXFEntity, DXFGraphic } from "./entities/index.js";
import { Insert, getFontName, DXFTagStorage } from "./entities/index.js";
import * as const_ from "./lldxf/const.js";
import { TextEntityAlignment } from "./enums.js";
import { Vec3, X_AXIS, Z_AXIS } from "./math/vector.js";
import { UCS, OCS } from "./math/ucs.js";
import { BoundingBox } from "./math/bbox.js";
import { TraceBuilder } from "./render/trace.js";
import { Path } from "./path/path.js";
import { makePath, fromVertices } from "./path/converter.js";
import { preciseBbox } from "./path/tools.js";
import { MeshBuilder, MeshVertexMerger } from "./render/mesh.js";
import {
  TextLine,
  unifiedAlignment,
  plainText,
  textWrap,
  estimateMtextContentExtents,
  type AbstractFont as TextAbstractFont,
} from "./tools/text.js";
import { makeFont, MonospaceFont } from "./fonts/fonts.js";

// Local aliases mirroring the upstream `from ... import` names.
type LWPolyline = DXFGraphic;
type Polyline = DXFGraphic;
type MTextEntity = DXFGraphic;
type TextEntity = DXFGraphic;

/**
 * It is not efficient to create the Path() or MeshBuilder() representation by
 * default. For some entities it's just not needed (LINE, POINT) and for others
 * the builtin flattening() method is more efficient or accurate than using a
 * Path() proxy object. (ARC, CIRCLE, ELLIPSE, SPLINE).
 *
 * The `maxFlatteningDistance` defines the max distance between the
 * approximation line and the original curve. Use the constructor argument
 * `maxFlatteningDistance` to override the default value, or set the value by
 * direct attribute access.
 */
export abstract class Primitive {
  static maxFlatteningDistance = 0.01;
  maxFlatteningDistance = Primitive.maxFlatteningDistance;

  entity: DXFEntity;
  // Path representation for linear entities:
  protected _path: Path | null = null;
  // MeshBuilder representation for mesh based entities:
  // PolygonMesh, PolyFaceMesh, Mesh
  protected _mesh: MeshBuilder | null = null;

  constructor(entity: DXFEntity, maxFlatteningDistance?: number | null) {
    this.entity = entity;
    if (maxFlatteningDistance !== undefined && maxFlatteningDistance !== null) {
      this.maxFlatteningDistance = maxFlatteningDistance;
    }
  }

  /**
   * Returns `true` if represents an empty primitive which does not yield any
   * vertices.
   */
  get isEmpty(): boolean {
    if (this._mesh) {
      return this._mesh.vertices.length === 0;
    }
    return this.path === null; // on demand calculations!
  }

  /**
   * `Path` representation or `null`; idiom to check if it is a path
   * representation (could be empty).
   */
  get path(): Path | null {
    return null;
  }

  /**
   * `MeshBuilder` representation or `null`; idiom to check if it is a mesh
   * representation (could be empty).
   */
  get mesh(): MeshBuilder | null {
    return null;
  }

  /** Yields all vertices of the path/mesh representation as `Vec3` objects. */
  abstract vertices(): IterableIterator<Vec3>;

  /**
   * Returns the `BoundingBox` of the path/mesh representation. Returns the
   * precise bounding box for the path representation if `fast` is `false`,
   * otherwise the bounding box for Bézier curves is based on their control
   * points.
   */
  bbox(fast = false): BoundingBox {
    if (this.mesh) {
      return new BoundingBox(this.vertices());
    }
    const path = this.path;
    if (path) {
      if (fast) {
        return new BoundingBox(path.controlVertices());
      }
      return preciseBbox(path);
    }
    return new BoundingBox();
  }
}

export class EmptyPrimitive extends Primitive {
  override get isEmpty(): boolean {
    return true;
  }

  override *vertices(): IterableIterator<Vec3> {
    // no vertices
  }
}

/**
 * Base class for all DXF entities which store the path/mesh representation at
 * instantiation.
 */
export abstract class ConvertedPrimitive extends Primitive {
  constructor(entity: DXFEntity) {
    super(entity);
    this._convertEntity();
  }

  /** This method creates the path/mesh representation. */
  protected abstract _convertEntity(): void;

  override get path(): Path | null {
    return this._path;
  }

  override get mesh(): MeshBuilder | null {
    return this._mesh;
  }

  override *vertices(): IterableIterator<Vec3> {
    if (this.path) {
      yield* this._path!.flattening(this.maxFlatteningDistance);
    } else if (this.mesh) {
      yield* this._mesh!.vertices;
    }
  }
}

export class CurvePrimitive extends Primitive {
  override get path(): Path | null {
    // Create path representation on demand.
    if (this._path === null) {
      this._path = makePath(this.entity as DXFGraphic);
    }
    return this._path;
  }

  override *vertices(): IterableIterator<Vec3> {
    // Not faster but more precise, because cubic bezier curves do not perfectly
    // represent elliptic arcs (CIRCLE, ARC, ELLIPSE). SPLINE: cubic bezier
    // curves do not perfectly represent splines with degree != 3.
    yield* (
      this.entity as unknown as {
        flattening(d: number): Iterable<Vec3>;
      }
    ).flattening(this.maxFlatteningDistance);
  }
}

export class LinePrimitive extends Primitive {
  // TODO: apply thickness if not 0
  override get path(): Path | null {
    // Create path representation on demand.
    if (this._path === null) {
      this._path = makePath(this.entity as DXFGraphic);
    }
    return this._path;
  }

  override *vertices(): IterableIterator<Vec3> {
    const e = this.entity;
    yield e.dxf.getDefault("start") as Vec3;
    yield e.dxf.getDefault("end") as Vec3;
  }

  override bbox(_fast = false): BoundingBox {
    const e = this.entity;
    return new BoundingBox([e.dxf.getDefault("start") as Vec3, e.dxf.getDefault("end") as Vec3]);
  }
}

export class LwPolylinePrimitive extends ConvertedPrimitive {
  // TODO: apply thickness if not 0
  protected _convertEntity(): void {
    const e = this.entity as unknown as LWPolylineLike;
    if (e.hasWidth) {
      // use a mesh representation; TraceBuilder operates in OCS!
      const elevation = this.entity.dxf.getDefault("elevation") as number;
      this._mesh = meshFromWidthPolyline(this.entity, elevation);
    } else {
      // use a path representation to support bulges!
      this._path = makePath(this.entity as DXFGraphic);
    }
  }
}

export class PointPrimitive extends Primitive {
  override get path(): Path | null {
    // Create path representation on demand.
    // `Path` can not represent a point, a `Path` with only a start point yields
    // no vertices!
    if (this._path === null) {
      this._path = new Path(this.entity.dxf.getDefault("location") as Vec3);
    }
    return this._path;
  }

  override *vertices(): IterableIterator<Vec3> {
    yield this.entity.dxf.getDefault("location") as Vec3;
  }

  override bbox(_fast = false): BoundingBox {
    return new BoundingBox([this.entity.dxf.getDefault("location") as Vec3]);
  }
}

export class MeshPrimitive extends ConvertedPrimitive {
  protected _convertEntity(): void {
    this._mesh = MeshBuilder.fromMesh(this.entity as unknown as never);
  }
}

export class QuadrilateralPrimitive extends ConvertedPrimitive {
  // TODO: apply thickness if not 0
  protected _convertEntity(): void {
    this._path = makePath(this.entity as DXFGraphic);
  }
}

export class PolylinePrimitive extends ConvertedPrimitive {
  // TODO: apply thickness if not 0
  protected _convertEntity(): void {
    const e = this.entity as unknown as PolylineLike;
    if (e.is2dPolyline && e.hasWidth) {
      // TraceBuilder operates in OCS!
      const elevation = (this.entity.dxf.getDefault("elevation") as Vec3).z;
      this._mesh = meshFromWidthPolyline(this.entity, elevation);
    } else if (e.is2dPolyline || e.is3dPolyline) {
      this._path = makePath(this.entity as DXFGraphic);
    } else {
      const m = MeshVertexMerger.fromPolyface(this.entity as unknown as never);
      this._mesh = MeshBuilder.fromBuilder(m);
    }
  }
}

export class HatchPrimitive extends ConvertedPrimitive {
  protected _convertEntity(): void {
    this._path = makePath(this.entity as DXFGraphic);
  }
}

export const DESCENDER_FACTOR = 0.333; // from TXT SHX font - just guessing
export const X_HEIGHT_FACTOR = 0.666; // from TXT SHX font - just guessing

export class TextLinePrimitive extends ConvertedPrimitive {
  /**
   * Calculates the rough border path for a single line text.
   *
   * Calculation is based on a monospaced font and therefore the border path is
   * just an educated guess.
   *
   * Vertical text generation and oblique angle is ignored.
   */
  protected _convertEntity(): void {
    const text = this.entity as unknown as TextLike;

    let content: string;
    if (text.dxftype() === "ATTDEF") {
      // ATTDEF outside of a BLOCK renders the tag rather than the value
      content = text.dxf.getDefault("tag") as string;
    } else {
      content = text.dxf.getDefault("text") as string;
    }

    content = plainText(content);
    if (content.length === 0) {
      // empty path - does not render any vertices!
      this._path = new Path();
      return;
    }

    const font = makeFont(
      getFontName(this.entity),
      text.dxf.getDefault("height") as number,
      text.dxf.getDefault("width") as number,
    );
    const textLine = new TextLine(content, font as unknown as TextAbstractFont);
    const [alignment, p1, p2raw] = text.getPlacement();
    const p2 = p2raw === null ? p1 : p2raw;
    const fitOrAligned =
      alignment === TextEntityAlignment.FIT ||
      alignment === TextEntityAlignment.ALIGNED;
    if ((text.dxf.getDefault("halign") as number) > 2) {
      // ALIGNED=3, MIDDLE=4, FIT=5
      textLine.stretch(alignment, p1, p2);
    }
    const [halign, valign] = unifiedAlignment(text as never);
    const mirrorX = text.isBackward ? -1 : 1;
    const mirrorY = text.isUpsideDown ? -1 : 1;
    const oblique = radians(text.dxf.getDefault("oblique") as number);

    const textRotation = (): number => {
      if (fitOrAligned && !p1.isclose(p2)) {
        return p2.sub(p1).angle;
      }
      return radians(text.dxf.getDefault("rotation") as number);
    };
    const location = (): Vec3 => {
      if (fitOrAligned) {
        return p1.lerp(p2, 0.5);
      }
      return p1;
    };

    const cornerVertices = textLine.cornerVertices(
      location(),
      halign,
      valign,
      textRotation(),
      [mirrorX, mirrorY],
      oblique,
    );

    const ocs = text.ocs();
    this._path = fromVertices(ocs.pointsToWcs(cornerVertices), true);
  }
}

export class MTextPrimitive extends ConvertedPrimitive {
  /**
   * Calculates the rough border path for a MTEXT entity.
   *
   * Calculation is based on a mono-spaced font and therefore the border path is
   * just an educated guess. Most special features of MTEXT are not supported.
   */
  protected _convertEntity(): void {
    const mtext = this.entity as unknown as MTextLike;
    const columns = mtext.columns;

    let font!: MonospaceFont;
    let content: string[] = [];
    let boxWidth = 0;

    const getContent = (): string[] => {
      const text = mtext.plainText(false) as string;
      return textWrap(text, boxWidth, (s: string) =>
        (font as unknown as TextAbstractFont).textWidth(s),
      );
    };
    const getMaxStr = (): string => {
      let best = content[0] ?? "";
      for (const s of content) {
        if (s.length > best.length) best = s;
      }
      return best;
    };
    const getRectWidth = (): number => {
      if (boxWidth) {
        return boxWidth;
      }
      let s = getMaxStr();
      if (s.length === 0) {
        s = " ";
      }
      return (font as unknown as TextAbstractFont).textWidth(s);
    };
    const getRectHeight = (): number => {
      const lineHeight = font.measurements.totalHeight;
      const capHeight = font.measurements.capHeight;
      // Line spacing factor: Percentage of default (3-on-5) line spacing to be
      // applied.
      // thx to mbway: multiple of cap_height between the baseline of the
      // previous line and the baseline of the next line.
      // 3-on-5 line spacing = 5/3 = 1.67
      const lineSpacing =
        capHeight * (mtext.dxf.getDefault("line_spacing_factor") as number) * 1.67;
      const spacing = lineSpacing - lineHeight;
      const lineCount = content.length;
      return lineHeight * lineCount + spacing * (lineCount - 1);
    };

    const getUcs = (): UCS => {
      // Create local coordinate system:
      // origin = insertion point
      // z-axis = extrusion vector
      // x-axis = text_direction or text rotation, text rotation requires
      //   extrusion vector == (0, 0, 1) or treatment like an OCS?
      const origin = mtext.dxf.getDefault("insert") as Vec3;
      let zAxis = mtext.dxf.getDefault("extrusion") as Vec3; // default is Z_AXIS
      let xAxis: Vec3 = X_AXIS;
      if (mtext.dxf.hasattr("text_direction")) {
        xAxis = mtext.dxf.getDefault("text_direction") as Vec3;
      } else if (mtext.dxf.hasattr("rotation")) {
        // TODO: what if extrusion vector is not (0, 0, 1)
        xAxis = Vec3.fromDegAngle(mtext.dxf.getDefault("rotation") as number);
        zAxis = Z_AXIS;
      }
      return new UCS(origin, xAxis, null, zAxis);
    };

    const getShiftFactors = (): [number, number] => {
      const [halign, valign] = unifiedAlignment(mtext as never);
      let shiftX = 0;
      let shiftY = 0;
      if (halign === const_.CENTER) {
        shiftX = -0.5;
      } else if (halign === const_.RIGHT) {
        shiftX = -1.0;
      }
      if (valign === const_.MIDDLE) {
        shiftY = 0.5;
      } else if (valign === const_.BOTTOM) {
        shiftY = 1.0;
      }
      return [shiftX, shiftY];
    };

    const getCornerVertices = (): Iterable<Vec3> => {
      // Create corner vertices in the local working plane, where the insertion
      // point is the origin.
      let rectWidth: number;
      let rectHeight: number;
      if (columns) {
        rectWidth = columns.total_width;
        rectHeight = columns.total_height;
        if (rectWidth === 0.0 || rectHeight === 0.0) {
          // Reliable sources like AutoCAD and BricsCAD do write correct
          // total_width and total_height values!
          const [w, h] = estimateColumnExtents(mtext);
          if (rectWidth === 0.0) {
            rectWidth = w;
          }
          if (rectHeight === 0.0) {
            rectHeight = h;
          }
        }
      } else {
        rectWidth = mtext.dxf.get("rect_width", getRectWidth()) as number;
        rectHeight = mtext.dxf.get("rect_height", getRectHeight()) as number;
      }
      // TOP LEFT alignment:
      const verts = [
        new Vec3(0, 0),
        new Vec3(rectWidth, 0),
        new Vec3(rectWidth, -rectHeight),
        new Vec3(0, -rectHeight),
      ];
      const [sx, sy] = getShiftFactors();
      const shift = new Vec3(sx * rectWidth, sy * rectHeight);
      return verts.map((v) => v.add(shift));
    };

    if (columns === null) {
      boxWidth = (mtext.dxf.get("width", 0) as number) || 0;
      font = makeFont(
        getFontName(this.entity),
        mtext.dxf.getDefault("char_height") as number,
        1.0,
      ) as MonospaceFont;
      content = getContent();
      if (content.length === 0) {
        // empty path - does not render any vertices!
        this._path = new Path();
        return;
      }
    }
    const ucs = getUcs();
    const cornerVertices = getCornerVertices();
    this._path = fromVertices(ucs.pointsToWcs(cornerVertices), true);
  }
}

function estimateColumnExtents(mtext: MTextLike): [number, number] {
  const columns = mtext.columns!;
  let contentStr = mtext.text as string;
  if (columns.count > 1) {
    const columnsContent = contentStr.split("\\N");
    if (columnsContent.length > 1) {
      let best = columnsContent[0]!;
      for (const t of columnsContent) {
        if (t.length > best.length) best = t;
      }
      contentStr = best;
    }
  }
  return estimateMtextContentExtents(
    contentStr,
    new MonospaceFont(
      mtext.dxf.getDefault("char_height") as number,
      1.0,
    ) as unknown as TextAbstractFont,
    columns.width,
    mtext.dxf.getDefault("line_spacing_factor") as number,
  );
}

export class ImagePrimitive extends ConvertedPrimitive {
  protected _convertEntity(): void {
    this._path = makePath(this.entity as DXFGraphic);
  }
}

export class ViewportPrimitive extends ConvertedPrimitive {
  protected _convertEntity(): void {
    const vp = this.entity;
    if ((vp.dxf.getDefault("status") as number) === 0) {
      // Viewport is off
      return; // empty primitive
    }
    this._path = makePath(vp as DXFGraphic);
  }
}

// SHAPE is not supported, could not create any SHAPE entities in BricsCAD
type PrimitiveCtor = new (entity: DXFEntity) => Primitive;

const PRIMITIVE_CLASSES: Record<string, PrimitiveCtor> = {
  "3DFACE": QuadrilateralPrimitive,
  ARC: CurvePrimitive,
  // TODO: ATTRIB and ATTDEF could contain embedded MTEXT, but this is not
  //  supported yet!
  ATTRIB: TextLinePrimitive,
  ATTDEF: TextLinePrimitive,
  CIRCLE: CurvePrimitive,
  ELLIPSE: CurvePrimitive,
  HATCH: HatchPrimitive, // multi-path object
  MPOLYGON: HatchPrimitive, // multi-path object
  HELIX: CurvePrimitive,
  IMAGE: ImagePrimitive,
  LINE: LinePrimitive,
  LWPOLYLINE: LwPolylinePrimitive,
  MESH: MeshPrimitive,
  MTEXT: MTextPrimitive,
  POINT: PointPrimitive,
  POLYLINE: PolylinePrimitive,
  SPLINE: CurvePrimitive,
  SOLID: QuadrilateralPrimitive,
  TEXT: TextLinePrimitive,
  TRACE: QuadrilateralPrimitive,
  VIEWPORT: ViewportPrimitive,
  WIPEOUT: ImagePrimitive,
};

/**
 * Factory to create path/mesh primitives. The `maxFlatteningDistance` defines
 * the max distance between the approximation line and the original curve. Use
 * `maxFlatteningDistance` to override the default value.
 *
 * Returns an **empty primitive** for unsupported entities. The `empty` state of
 * a primitive can be checked by the property `isEmpty`. The `path` and the
 * `mesh` attributes of an empty primitive are `null` and the `vertices()`
 * method yields no vertices.
 */
export function makePrimitive(
  entity: DXFEntity,
  maxFlatteningDistance?: number | null,
): Primitive {
  const cls = PRIMITIVE_CLASSES[entity.dxftype()] ?? EmptyPrimitive;
  const primitive = new cls(entity);
  if (maxFlatteningDistance) {
    primitive.maxFlatteningDistance = maxFlatteningDistance;
  }
  return primitive;
}

// Entities whose class overrides `__virtual_entities__` upstream, i.e. those
// for which `isinstance(entity, SupportsVirtualEntities)` is True (empirically
// verified against upstream). INSERT is handled by its own branch below.
const SUPPORTS_VIRTUAL_ENTITIES = new Set<string>([
  "ACAD_PROXY_ENTITY",
  "ACAD_TABLE",
  "ARC_DIMENSION",
  "DIMENSION",
  "INSERT",
  "LARGE_RADIAL_DIMENSION",
  "LEADER",
  "MLEADER",
  "MLINE",
  "MULTILEADER",
]);

function supportsVirtualEntities(entity: DXFEntity): boolean {
  // DXFTagStorage (unknown/unsupported entity types) also implements the
  // protocol upstream.
  return (
    SUPPORTS_VIRTUAL_ENTITIES.has(entity.dxftype()) ||
    entity instanceof DXFTagStorage
  );
}

function virtualEntitiesOf(entity: DXFEntity): Iterable<DXFEntity> {
  return (
    entity as unknown as { virtualEntities(): IterableIterator<DXFEntity> }
  ).virtualEntities();
}

/**
 * Recursive decomposition of the given DXF entity collection into a flat stream
 * of DXF entities. All block references (INSERT) and entities which provide a
 * `virtualEntities()` method will be disassembled into simple DXF sub-entities,
 * therefore the returned entity stream does not contain any INSERT entity.
 *
 * Point entities will **not** be disassembled into DXF sub-entities, as defined
 * by the current point style $PDMODE.
 *
 * These entity types include sub-entities and will be decomposed into simple
 * DXF entities: INSERT, DIMENSION, LEADER, MLEADER, MLINE.
 *
 * Decomposition of XREF, UNDERLAY and ACAD_TABLE entities is not supported.
 *
 * This function does not apply the clipping path created by the XCLIP command.
 */
export function* recursiveDecompose(
  entities: Iterable<DXFEntity>,
): IterableIterator<DXFEntity> {
  for (const entity of entities) {
    if (entity instanceof Insert) {
      // TODO: emit internal XCLIP marker entity?
      if (entity.mcount > 1) {
        yield* recursiveDecompose(entity.multiInsert());
      } else {
        yield* entity.attribs as unknown as Iterable<DXFEntity>;
        yield* recursiveDecompose(virtualEntitiesOf(entity));
      }
    } else if (supportsVirtualEntities(entity)) {
      // could contain block references:
      yield* recursiveDecompose(virtualEntitiesOf(entity));
    } else {
      yield entity;
    }
  }
}

/**
 * Yields all DXF entities as path or mesh primitives. Yields unsupported
 * entities as empty primitives, see `makePrimitive`.
 */
export function* toPrimitives(
  entities: Iterable<DXFEntity>,
  maxFlatteningDistance?: number | null,
): IterableIterator<Primitive> {
  for (const e of entities) {
    yield makePrimitive(e, maxFlatteningDistance);
  }
}

/**
 * Yields all vertices from the given `primitives`. Paths will be flattened to
 * create the associated vertices. See also `toControlVertices` to collect only
 * the control vertices from the paths without flattening.
 */
export function* toVertices(
  primitives: Iterable<Primitive>,
): IterableIterator<Vec3> {
  for (const p of primitives) {
    yield* p.vertices();
  }
}

/**
 * Yields all `Path` objects from the given `primitives`. Ignores primitives
 * without a defined path.
 */
export function* toPaths(primitives: Iterable<Primitive>): IterableIterator<Path> {
  for (const prim of primitives) {
    if (prim.path !== null) {
      // lazy evaluation!
      yield prim.path;
    }
  }
}

/**
 * Yields all `MeshBuilder` objects from the given `primitives`. Ignores
 * primitives without a defined mesh.
 */
export function* toMeshes(
  primitives: Iterable<Primitive>,
): IterableIterator<MeshBuilder> {
  for (const prim of primitives) {
    if (prim.mesh !== null) {
      yield prim.mesh;
    }
  }
}

/**
 * Yields all path control vertices and all mesh vertices from the given
 * `primitives`. Like `toVertices`, but without flattening.
 */
export function* toControlVertices(
  primitives: Iterable<Primitive>,
): IterableIterator<Vec3> {
  for (const prim of primitives) {
    // POINT has only a start point and yields from vertices()!
    if (prim.path) {
      yield* prim.path.controlVertices();
    } else {
      yield* prim.vertices();
    }
  }
}

// ---------------------------------------------------------------------------
// Helpers / interfaces
// ---------------------------------------------------------------------------

function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Builds the mesh representation of a width polyline via
 * {@link TraceBuilder.fromPolyline}. `TraceBuilder` operates in OCS, so faces are
 * lifted to WCS at `elevation` before being merged (coincident vertices merged).
 */
function meshFromWidthPolyline(entity: DXFEntity, elevation: number): MeshBuilder {
  const ocs = (entity as unknown as { ocs(): OCS }).ocs();
  const tb = TraceBuilder.fromPolyline(entity as unknown as DXFGraphic);
  const mb = new MeshVertexMerger(); // merges coincident vertices
  for (const face of tb.facesWcs(ocs, elevation)) {
    mb.addFace(face);
  }
  return MeshBuilder.fromBuilder(mb);
}

interface LWPolylineLike {
  hasWidth: boolean;
}

interface PolylineLike {
  is2dPolyline: boolean;
  is3dPolyline: boolean;
  hasWidth: boolean;
}

interface TextLike {
  dxftype(): string;
  dxf: {
    get(key: string, def?: unknown): unknown;
    getDefault(key: string): unknown;
  };
  getPlacement(): [TextEntityAlignment, Vec3, Vec3 | null];
  readonly isBackward: boolean;
  readonly isUpsideDown: boolean;
  ocs(): { pointsToWcs(points: Iterable<Vec3>): IterableIterator<Vec3> };
}

interface MTextColumnsLike {
  total_width: number;
  total_height: number;
  count: number;
  width: number;
}

interface MTextLike {
  columns: MTextColumnsLike | null;
  text: string;
  plainText(split: boolean): string | string[];
  dxf: {
    get(key: string, def?: unknown): unknown;
    getDefault(key: string): unknown;
    hasattr(key: string): boolean;
  };
}

// silence unused-type warnings for the upstream alias names
export type { LWPolyline, Polyline, MTextEntity, TextEntity };
