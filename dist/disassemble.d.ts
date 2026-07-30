import type { DXFEntity, DXFGraphic } from "./entities/index.js";
import { Vec3 } from "./math/vector.js";
import { BoundingBox } from "./math/bbox.js";
import { Path } from "./path/path.js";
import { MeshBuilder } from "./render/mesh.js";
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
export declare abstract class Primitive {
    static maxFlatteningDistance: number;
    maxFlatteningDistance: number;
    entity: DXFEntity;
    protected _path: Path | null;
    protected _mesh: MeshBuilder | null;
    constructor(entity: DXFEntity, maxFlatteningDistance?: number | null);
    /**
     * Returns `true` if represents an empty primitive which does not yield any
     * vertices.
     */
    get isEmpty(): boolean;
    /**
     * `Path` representation or `null`; idiom to check if it is a path
     * representation (could be empty).
     */
    get path(): Path | null;
    /**
     * `MeshBuilder` representation or `null`; idiom to check if it is a mesh
     * representation (could be empty).
     */
    get mesh(): MeshBuilder | null;
    /** Yields all vertices of the path/mesh representation as `Vec3` objects. */
    abstract vertices(): IterableIterator<Vec3>;
    /**
     * Returns the `BoundingBox` of the path/mesh representation. Returns the
     * precise bounding box for the path representation if `fast` is `false`,
     * otherwise the bounding box for Bézier curves is based on their control
     * points.
     */
    bbox(fast?: boolean): BoundingBox;
}
export declare class EmptyPrimitive extends Primitive {
    get isEmpty(): boolean;
    vertices(): IterableIterator<Vec3>;
}
/**
 * Base class for all DXF entities which store the path/mesh representation at
 * instantiation.
 */
export declare abstract class ConvertedPrimitive extends Primitive {
    constructor(entity: DXFEntity);
    /** This method creates the path/mesh representation. */
    protected abstract _convertEntity(): void;
    get path(): Path | null;
    get mesh(): MeshBuilder | null;
    vertices(): IterableIterator<Vec3>;
}
export declare class CurvePrimitive extends Primitive {
    get path(): Path | null;
    vertices(): IterableIterator<Vec3>;
}
export declare class LinePrimitive extends Primitive {
    get path(): Path | null;
    vertices(): IterableIterator<Vec3>;
    bbox(_fast?: boolean): BoundingBox;
}
export declare class LwPolylinePrimitive extends ConvertedPrimitive {
    protected _convertEntity(): void;
}
export declare class PointPrimitive extends Primitive {
    get path(): Path | null;
    vertices(): IterableIterator<Vec3>;
    bbox(_fast?: boolean): BoundingBox;
}
export declare class MeshPrimitive extends ConvertedPrimitive {
    protected _convertEntity(): void;
}
export declare class QuadrilateralPrimitive extends ConvertedPrimitive {
    protected _convertEntity(): void;
}
export declare class PolylinePrimitive extends ConvertedPrimitive {
    protected _convertEntity(): void;
}
export declare class HatchPrimitive extends ConvertedPrimitive {
    protected _convertEntity(): void;
}
export declare const DESCENDER_FACTOR = 0.333;
export declare const X_HEIGHT_FACTOR = 0.666;
export declare class TextLinePrimitive extends ConvertedPrimitive {
    /**
     * Calculates the rough border path for a single line text.
     *
     * Calculation is based on a monospaced font and therefore the border path is
     * just an educated guess.
     *
     * Vertical text generation and oblique angle is ignored.
     */
    protected _convertEntity(): void;
}
export declare class MTextPrimitive extends ConvertedPrimitive {
    /**
     * Calculates the rough border path for a MTEXT entity.
     *
     * Calculation is based on a mono-spaced font and therefore the border path is
     * just an educated guess. Most special features of MTEXT are not supported.
     */
    protected _convertEntity(): void;
}
export declare class ImagePrimitive extends ConvertedPrimitive {
    protected _convertEntity(): void;
}
export declare class ViewportPrimitive extends ConvertedPrimitive {
    protected _convertEntity(): void;
}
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
export declare function makePrimitive(entity: DXFEntity, maxFlatteningDistance?: number | null): Primitive;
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
export declare function recursiveDecompose(entities: Iterable<DXFEntity>): IterableIterator<DXFEntity>;
/**
 * Yields all DXF entities as path or mesh primitives. Yields unsupported
 * entities as empty primitives, see `makePrimitive`.
 */
export declare function toPrimitives(entities: Iterable<DXFEntity>, maxFlatteningDistance?: number | null): IterableIterator<Primitive>;
/**
 * Yields all vertices from the given `primitives`. Paths will be flattened to
 * create the associated vertices. See also `toControlVertices` to collect only
 * the control vertices from the paths without flattening.
 */
export declare function toVertices(primitives: Iterable<Primitive>): IterableIterator<Vec3>;
/**
 * Yields all `Path` objects from the given `primitives`. Ignores primitives
 * without a defined path.
 */
export declare function toPaths(primitives: Iterable<Primitive>): IterableIterator<Path>;
/**
 * Yields all `MeshBuilder` objects from the given `primitives`. Ignores
 * primitives without a defined mesh.
 */
export declare function toMeshes(primitives: Iterable<Primitive>): IterableIterator<MeshBuilder>;
/**
 * Yields all path control vertices and all mesh vertices from the given
 * `primitives`. Like `toVertices`, but without flattening.
 */
export declare function toControlVertices(primitives: Iterable<Primitive>): IterableIterator<Vec3>;
export type { LWPolyline, Polyline, MTextEntity, TextEntity };
