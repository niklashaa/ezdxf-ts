import { type UVec } from "./math/index.js";
import { LWPolyline } from "./entities/lwpolyline.js";
import type { DXFEntity } from "./entities/dxfentity.js";
import type { BaseLayout } from "./layouts/base.js";
export declare const REVCLOUD_PROPS = "RevcloudProps";
export declare const REQUIRED_BULGE = 0.520567050552;
/**
 * Returns the points for an {@link LWPolyline} entity to render a revision
 * cloud, similar to the REVCLOUD command in CAD applications.
 *
 * @param vertices corner points of a polygon
 * @param segmentLength approximate segment length
 * @param bulge LWPOLYLINE bulge value (required to be recognized as a REVCLOUD)
 * @param startWidth start width of the segment arc
 * @param endWidth end width of the segment arc; CAD applications use
 *   `0.1 * segmentLength` for a calligraphy effect
 */
export declare function points(vertices: Iterable<UVec>, segmentLength: number, { bulge, startWidth, endWidth, }?: {
    bulge?: number;
    startWidth?: number;
    endWidth?: number;
}): number[][];
/**
 * Adds a revision cloud as an {@link LWPolyline} entity to `layout`, similar to
 * the REVCLOUD command in CAD applications.
 *
 * @param layout target layout
 * @param vertices corner points of a polygon
 * @param segmentLength approximate segment length
 * @param calligraphy `true` for a calligraphy effect
 * @param dxfattribs additional DXF attributes
 */
export declare function addEntity(layout: BaseLayout, vertices: Iterable<UVec>, segmentLength: number, { calligraphy, dxfattribs, }?: {
    calligraphy?: boolean;
    dxfattribs?: Record<string, unknown>;
}): LWPolyline;
/** Returns `true` when the given entity represents a revision cloud. */
export declare function isRevcloud(entity: DXFEntity): boolean;
