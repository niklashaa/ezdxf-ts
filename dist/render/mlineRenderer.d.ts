import type { MLine } from "../entities/mline.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
/**
 * Yields 'virtual' parts of MLINE as LINE, ARC and HATCH entities.
 *
 * These entities are located at the original positions, but are not stored in
 * the entity database, have no handle and are not assigned to any layout.
 */
export declare function virtualEntities(mline: MLine): DXFGraphic[];
