import type { DXFEntity } from "../entities/dxfentity.js";
import { Body } from "./entities.js";
/**
 * Store the ACIS `bodies` in the given DXF entity. The DXF entity has to be an
 * ACIS based entity ({@link DXFBody}) bound to a valid DXF document R2000+.
 */
export declare function exportDxf(entity: DXFEntity, bodies: readonly Body[]): void;
/**
 * Load the ACIS bodies from the given DXF entity. Only a limited set of ACIS
 * entities is supported; unsupported entities load as NONE_ENTITY and their
 * data is lost.
 */
export declare function loadDxf(entity: DXFEntity): Body[];
