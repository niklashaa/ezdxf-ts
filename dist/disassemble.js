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
import { Insert, getFontName, DXFTagStorage } from "./entities/index.js";
import * as const_ from "./lldxf/const.js";
import { TextEntityAlignment } from "./enums.js";
import { Vec3, X_AXIS, Z_AXIS } from "./math/vector.js";
import { UCS } from "./math/ucs.js";
import { BoundingBox } from "./math/bbox.js";
import { TraceBuilder } from "./render/trace.js";
import { Path } from "./path/path.js";
import { makePath, fromVertices } from "./path/converter.js";
import { preciseBbox } from "./path/tools.js";
import { MeshBuilder, MeshVertexMerger } from "./render/mesh.js";
import { TextLine, unifiedAlignment, plainText, textWrap, estimateMtextContentExtents, } from "./tools/text.js";
import { makeFont, MonospaceFont } from "./fonts/fonts.js";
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
export class Primitive {
    static maxFlatteningDistance = 0.01;
    maxFlatteningDistance = Primitive.maxFlatteningDistance;
    entity;
    // Path representation for linear entities:
    _path = null;
    // MeshBuilder representation for mesh based entities:
    // PolygonMesh, PolyFaceMesh, Mesh
    _mesh = null;
    constructor(entity, maxFlatteningDistance) {
        this.entity = entity;
        if (maxFlatteningDistance !== undefined && maxFlatteningDistance !== null) {
            this.maxFlatteningDistance = maxFlatteningDistance;
        }
    }
    /**
     * Returns `true` if represents an empty primitive which does not yield any
     * vertices.
     */
    get isEmpty() {
        if (this._mesh) {
            return this._mesh.vertices.length === 0;
        }
        return this.path === null; // on demand calculations!
    }
    /**
     * `Path` representation or `null`; idiom to check if it is a path
     * representation (could be empty).
     */
    get path() {
        return null;
    }
    /**
     * `MeshBuilder` representation or `null`; idiom to check if it is a mesh
     * representation (could be empty).
     */
    get mesh() {
        return null;
    }
    /**
     * Returns the `BoundingBox` of the path/mesh representation. Returns the
     * precise bounding box for the path representation if `fast` is `false`,
     * otherwise the bounding box for Bézier curves is based on their control
     * points.
     */
    bbox(fast = false) {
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
    get isEmpty() {
        return true;
    }
    *vertices() {
        // no vertices
    }
}
/**
 * Base class for all DXF entities which store the path/mesh representation at
 * instantiation.
 */
export class ConvertedPrimitive extends Primitive {
    constructor(entity) {
        super(entity);
        this._convertEntity();
    }
    get path() {
        return this._path;
    }
    get mesh() {
        return this._mesh;
    }
    *vertices() {
        if (this.path) {
            yield* this._path.flattening(this.maxFlatteningDistance);
        }
        else if (this.mesh) {
            yield* this._mesh.vertices;
        }
    }
}
export class CurvePrimitive extends Primitive {
    get path() {
        // Create path representation on demand.
        if (this._path === null) {
            this._path = makePath(this.entity);
        }
        return this._path;
    }
    *vertices() {
        // Not faster but more precise, because cubic bezier curves do not perfectly
        // represent elliptic arcs (CIRCLE, ARC, ELLIPSE). SPLINE: cubic bezier
        // curves do not perfectly represent splines with degree != 3.
        yield* this.entity.flattening(this.maxFlatteningDistance);
    }
}
export class LinePrimitive extends Primitive {
    // TODO: apply thickness if not 0
    get path() {
        // Create path representation on demand.
        if (this._path === null) {
            this._path = makePath(this.entity);
        }
        return this._path;
    }
    *vertices() {
        const e = this.entity;
        yield e.dxf.getDefault("start");
        yield e.dxf.getDefault("end");
    }
    bbox(_fast = false) {
        const e = this.entity;
        return new BoundingBox([e.dxf.getDefault("start"), e.dxf.getDefault("end")]);
    }
}
export class LwPolylinePrimitive extends ConvertedPrimitive {
    // TODO: apply thickness if not 0
    _convertEntity() {
        const e = this.entity;
        if (e.hasWidth) {
            // use a mesh representation; TraceBuilder operates in OCS!
            const elevation = this.entity.dxf.getDefault("elevation");
            this._mesh = meshFromWidthPolyline(this.entity, elevation);
        }
        else {
            // use a path representation to support bulges!
            this._path = makePath(this.entity);
        }
    }
}
export class PointPrimitive extends Primitive {
    get path() {
        // Create path representation on demand.
        // `Path` can not represent a point, a `Path` with only a start point yields
        // no vertices!
        if (this._path === null) {
            this._path = new Path(this.entity.dxf.getDefault("location"));
        }
        return this._path;
    }
    *vertices() {
        yield this.entity.dxf.getDefault("location");
    }
    bbox(_fast = false) {
        return new BoundingBox([this.entity.dxf.getDefault("location")]);
    }
}
export class MeshPrimitive extends ConvertedPrimitive {
    _convertEntity() {
        this._mesh = MeshBuilder.fromMesh(this.entity);
    }
}
export class QuadrilateralPrimitive extends ConvertedPrimitive {
    // TODO: apply thickness if not 0
    _convertEntity() {
        this._path = makePath(this.entity);
    }
}
export class PolylinePrimitive extends ConvertedPrimitive {
    // TODO: apply thickness if not 0
    _convertEntity() {
        const e = this.entity;
        if (e.is2dPolyline && e.hasWidth) {
            // TraceBuilder operates in OCS!
            const elevation = this.entity.dxf.getDefault("elevation").z;
            this._mesh = meshFromWidthPolyline(this.entity, elevation);
        }
        else if (e.is2dPolyline || e.is3dPolyline) {
            this._path = makePath(this.entity);
        }
        else {
            const m = MeshVertexMerger.fromPolyface(this.entity);
            this._mesh = MeshBuilder.fromBuilder(m);
        }
    }
}
export class HatchPrimitive extends ConvertedPrimitive {
    _convertEntity() {
        this._path = makePath(this.entity);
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
    _convertEntity() {
        const text = this.entity;
        let content;
        if (text.dxftype() === "ATTDEF") {
            // ATTDEF outside of a BLOCK renders the tag rather than the value
            content = text.dxf.getDefault("tag");
        }
        else {
            content = text.dxf.getDefault("text");
        }
        content = plainText(content);
        if (content.length === 0) {
            // empty path - does not render any vertices!
            this._path = new Path();
            return;
        }
        const font = makeFont(getFontName(this.entity), text.dxf.getDefault("height"), text.dxf.getDefault("width"));
        const textLine = new TextLine(content, font);
        const [alignment, p1, p2raw] = text.getPlacement();
        const p2 = p2raw === null ? p1 : p2raw;
        const fitOrAligned = alignment === TextEntityAlignment.FIT ||
            alignment === TextEntityAlignment.ALIGNED;
        if (text.dxf.getDefault("halign") > 2) {
            // ALIGNED=3, MIDDLE=4, FIT=5
            textLine.stretch(alignment, p1, p2);
        }
        const [halign, valign] = unifiedAlignment(text);
        const mirrorX = text.isBackward ? -1 : 1;
        const mirrorY = text.isUpsideDown ? -1 : 1;
        const oblique = radians(text.dxf.getDefault("oblique"));
        const textRotation = () => {
            if (fitOrAligned && !p1.isclose(p2)) {
                return p2.sub(p1).angle;
            }
            return radians(text.dxf.getDefault("rotation"));
        };
        const location = () => {
            if (fitOrAligned) {
                return p1.lerp(p2, 0.5);
            }
            return p1;
        };
        const cornerVertices = textLine.cornerVertices(location(), halign, valign, textRotation(), [mirrorX, mirrorY], oblique);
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
    _convertEntity() {
        const mtext = this.entity;
        const columns = mtext.columns;
        let font;
        let content = [];
        let boxWidth = 0;
        const getContent = () => {
            const text = mtext.plainText(false);
            return textWrap(text, boxWidth, (s) => font.textWidth(s));
        };
        const getMaxStr = () => {
            let best = content[0] ?? "";
            for (const s of content) {
                if (s.length > best.length)
                    best = s;
            }
            return best;
        };
        const getRectWidth = () => {
            if (boxWidth) {
                return boxWidth;
            }
            let s = getMaxStr();
            if (s.length === 0) {
                s = " ";
            }
            return font.textWidth(s);
        };
        const getRectHeight = () => {
            const lineHeight = font.measurements.totalHeight;
            const capHeight = font.measurements.capHeight;
            // Line spacing factor: Percentage of default (3-on-5) line spacing to be
            // applied.
            // thx to mbway: multiple of cap_height between the baseline of the
            // previous line and the baseline of the next line.
            // 3-on-5 line spacing = 5/3 = 1.67
            const lineSpacing = capHeight * mtext.dxf.getDefault("line_spacing_factor") * 1.67;
            const spacing = lineSpacing - lineHeight;
            const lineCount = content.length;
            return lineHeight * lineCount + spacing * (lineCount - 1);
        };
        const getUcs = () => {
            // Create local coordinate system:
            // origin = insertion point
            // z-axis = extrusion vector
            // x-axis = text_direction or text rotation, text rotation requires
            //   extrusion vector == (0, 0, 1) or treatment like an OCS?
            const origin = mtext.dxf.getDefault("insert");
            let zAxis = mtext.dxf.getDefault("extrusion"); // default is Z_AXIS
            let xAxis = X_AXIS;
            if (mtext.dxf.hasattr("text_direction")) {
                xAxis = mtext.dxf.getDefault("text_direction");
            }
            else if (mtext.dxf.hasattr("rotation")) {
                // TODO: what if extrusion vector is not (0, 0, 1)
                xAxis = Vec3.fromDegAngle(mtext.dxf.getDefault("rotation"));
                zAxis = Z_AXIS;
            }
            return new UCS(origin, xAxis, null, zAxis);
        };
        const getShiftFactors = () => {
            const [halign, valign] = unifiedAlignment(mtext);
            let shiftX = 0;
            let shiftY = 0;
            if (halign === const_.CENTER) {
                shiftX = -0.5;
            }
            else if (halign === const_.RIGHT) {
                shiftX = -1.0;
            }
            if (valign === const_.MIDDLE) {
                shiftY = 0.5;
            }
            else if (valign === const_.BOTTOM) {
                shiftY = 1.0;
            }
            return [shiftX, shiftY];
        };
        const getCornerVertices = () => {
            // Create corner vertices in the local working plane, where the insertion
            // point is the origin.
            let rectWidth;
            let rectHeight;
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
            }
            else {
                rectWidth = mtext.dxf.get("rect_width", getRectWidth());
                rectHeight = mtext.dxf.get("rect_height", getRectHeight());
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
            boxWidth = mtext.dxf.get("width", 0) || 0;
            font = makeFont(getFontName(this.entity), mtext.dxf.getDefault("char_height"), 1.0);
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
function estimateColumnExtents(mtext) {
    const columns = mtext.columns;
    let contentStr = mtext.text;
    if (columns.count > 1) {
        const columnsContent = contentStr.split("\\N");
        if (columnsContent.length > 1) {
            let best = columnsContent[0];
            for (const t of columnsContent) {
                if (t.length > best.length)
                    best = t;
            }
            contentStr = best;
        }
    }
    return estimateMtextContentExtents(contentStr, new MonospaceFont(mtext.dxf.getDefault("char_height"), 1.0), columns.width, mtext.dxf.getDefault("line_spacing_factor"));
}
export class ImagePrimitive extends ConvertedPrimitive {
    _convertEntity() {
        this._path = makePath(this.entity);
    }
}
export class ViewportPrimitive extends ConvertedPrimitive {
    _convertEntity() {
        const vp = this.entity;
        if (vp.dxf.getDefault("status") === 0) {
            // Viewport is off
            return; // empty primitive
        }
        this._path = makePath(vp);
    }
}
const PRIMITIVE_CLASSES = {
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
export function makePrimitive(entity, maxFlatteningDistance) {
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
const SUPPORTS_VIRTUAL_ENTITIES = new Set([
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
function supportsVirtualEntities(entity) {
    // DXFTagStorage (unknown/unsupported entity types) also implements the
    // protocol upstream.
    return (SUPPORTS_VIRTUAL_ENTITIES.has(entity.dxftype()) ||
        entity instanceof DXFTagStorage);
}
function virtualEntitiesOf(entity) {
    return entity.virtualEntities();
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
export function* recursiveDecompose(entities) {
    for (const entity of entities) {
        if (entity instanceof Insert) {
            // TODO: emit internal XCLIP marker entity?
            if (entity.mcount > 1) {
                yield* recursiveDecompose(entity.multiInsert());
            }
            else {
                yield* entity.attribs;
                yield* recursiveDecompose(virtualEntitiesOf(entity));
            }
        }
        else if (supportsVirtualEntities(entity)) {
            // could contain block references:
            yield* recursiveDecompose(virtualEntitiesOf(entity));
        }
        else {
            yield entity;
        }
    }
}
/**
 * Yields all DXF entities as path or mesh primitives. Yields unsupported
 * entities as empty primitives, see `makePrimitive`.
 */
export function* toPrimitives(entities, maxFlatteningDistance) {
    for (const e of entities) {
        yield makePrimitive(e, maxFlatteningDistance);
    }
}
/**
 * Yields all vertices from the given `primitives`. Paths will be flattened to
 * create the associated vertices. See also `toControlVertices` to collect only
 * the control vertices from the paths without flattening.
 */
export function* toVertices(primitives) {
    for (const p of primitives) {
        yield* p.vertices();
    }
}
/**
 * Yields all `Path` objects from the given `primitives`. Ignores primitives
 * without a defined path.
 */
export function* toPaths(primitives) {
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
export function* toMeshes(primitives) {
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
export function* toControlVertices(primitives) {
    for (const prim of primitives) {
        // POINT has only a start point and yields from vertices()!
        if (prim.path) {
            yield* prim.path.controlVertices();
        }
        else {
            yield* prim.vertices();
        }
    }
}
// ---------------------------------------------------------------------------
// Helpers / interfaces
// ---------------------------------------------------------------------------
function radians(deg) {
    return (deg * Math.PI) / 180;
}
/**
 * Builds the mesh representation of a width polyline via
 * {@link TraceBuilder.fromPolyline}. `TraceBuilder` operates in OCS, so faces are
 * lifted to WCS at `elevation` before being merged (coincident vertices merged).
 */
function meshFromWidthPolyline(entity, elevation) {
    const ocs = entity.ocs();
    const tb = TraceBuilder.fromPolyline(entity);
    const mb = new MeshVertexMerger(); // merges coincident vertices
    for (const face of tb.facesWcs(ocs, elevation)) {
        mb.addFace(face);
    }
    return MeshBuilder.fromBuilder(mb);
}
