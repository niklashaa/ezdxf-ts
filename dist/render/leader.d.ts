import type { DXFGraphic, Leader } from "../entities/index.js";
/**
 * Yields the DXF primitives (LINE / SPLINE / arrow entities) the LEADER entity is
 * built up as virtual entities.
 *
 * Source: https://atlight.github.io/formats/dxf-leader.html
 */
export declare function virtualEntities(leader: Leader): IterableIterator<DXFGraphic>;
