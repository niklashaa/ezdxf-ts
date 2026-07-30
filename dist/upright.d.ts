import { DXFGraphic } from "./entities/index.js";
/**
 * Flips an inverted OCS defined by extrusion vector (0, 0, -1) into a WCS
 * aligned OCS defined by extrusion vector (0, 0, 1). DXF entities with other
 * extrusion vectors and unsupported DXF entities will be silently ignored.
 */
export declare function upright(entity: DXFGraphic | null | undefined): void;
/** Call function `upright` for all DXF entities in iterable `entities`. */
export declare function uprightAll(entities: Iterable<DXFGraphic>): void;
export declare function _flipDegAngle(angle: number): number;
export declare function _flipRadAngle(angle: number): number;
