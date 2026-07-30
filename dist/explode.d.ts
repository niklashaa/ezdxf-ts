import { EntityQuery } from "./query.js";
import type { CopyStrategy } from "./entities/copy.js";
import type { DXFGraphic } from "./entities/dxfgfx.js";
import type { Insert } from "./entities/insert.js";
import type { BaseAttrib } from "./entities/attrib.js";
import type { Text } from "./entities/text.js";
import type { DXFPolygon } from "./entities/polygon.js";
interface LayoutLike extends Iterable<DXFGraphic> {
    addEntity(entity: DXFGraphic): void;
    deleteEntity(entity: DXFGraphic): void;
    entitiesInRedrawOrder(reverse?: boolean): Iterable<DXFGraphic>;
}
/**
 * Explode a block reference into DXF primitives.
 *
 * Transforms the block entities into the required WCS location by applying the
 * block reference attributes `insert`, `extrusion`, `rotation` and the scaling
 * values `xscale`, `yscale` and `zscale`.
 *
 * Returns an EntityQuery() container with all exploded DXF entities.
 *
 * Attached ATTRIB entities are converted to TEXT entities, this is the behavior
 * of the BURST command of the AutoCAD Express Tools.
 *
 * (internal API)
 */
export declare function explodeBlockReference(blockRef: Insert, targetLayout: LayoutLike, opts?: {
    redrawOrder?: boolean;
    copyStrategy?: CopyStrategy;
}): EntityQuery;
export declare function attribToText(attrib: BaseAttrib): Text;
/**
 * Yields 'virtual' parts of block reference `blockRef`.
 *
 * These entities are located at the 'exploded' positions, but are not stored in
 * the entity database, have no handle and are not assigned to any layout.
 *
 * (internal API)
 */
export declare function virtualBlockReferenceEntities(blockRef: Insert, opts?: {
    skippedEntityCallback?: (entity: DXFGraphic, reason: string) => void;
    redrawOrder?: boolean;
    copyStrategy?: CopyStrategy;
}): IterableIterator<DXFGraphic>;
/**
 * Explode parts of an entity as primitives into `targetLayout`; if `targetLayout`
 * is undefined, the target layout is the layout of the source entity.
 *
 * Returns an EntityQuery container with all DXF parts.
 *
 * (internal API)
 */
export declare function explodeEntity(entity: DXFGraphic, targetLayout?: LayoutLike | null): EntityQuery;
/**
 * Converts the boundary paths of a HATCH/MPOLYGON into virtual DXF primitives,
 * one list per path.
 */
export declare function virtualBoundaryPathEntities(polygon: DXFPolygon): DXFGraphic[][];
export {};
