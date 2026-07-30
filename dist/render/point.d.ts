import type { Point } from "../entities/point.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import "../entities/line.js";
import "../entities/circle.js";
/**
 * Returns the point graphic as DXF primitives LINE and CIRCLE entities.
 * The dimensionless point is rendered as zero-length line!
 *
 * Check for this condition::
 *
 *     e.dxftype() == 'LINE' and e.dxf.start.isclose(e.dxf.end)
 *
 * if the rendering engine can't handle zero-length lines.
 *
 * @param point DXF POINT entity
 * @param pdsize point size in drawing units
 * @param pdmode point styling mode, see the `Point` class
 */
export declare function virtualEntities(point: Point, pdsize?: number, pdmode?: number): DXFGraphic[];
