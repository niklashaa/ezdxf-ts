import type { Text, Attrib } from "../entities/index.js";
import { Hatch } from "../entities/index.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import { TextEntityAlignment } from "../enums.js";
import { Matrix44 } from "../math/index.js";
import type { BoundingBox } from "../math/index.js";
import { Path } from "../path/index.js";
import { AbstractFont } from "../fonts/fonts.js";
import type { FontFace, FontMeasurements } from "../fonts/fonts.js";
import { EntityQuery } from "../query.js";
type AnyText = Text | Attrib;
/**
 * Convert a single line string `s` into a Multi-Path object.
 * The text `size` is the height of the uppercase letter "X" (cap height).
 * The paths are aligned about the insertion point at (0, 0).
 * BASELINE means the bottom of the letter "X".
 */
export declare function makePathFromStr(s: string, font: FontFace, size?: number, align?: TextEntityAlignment, length?: number, m?: Matrix44): Path;
/**
 * Convert a single line string `s` into a list of Path objects. All paths are
 * returned as a list of Single-Path objects.
 */
export declare function makePathsFromStr(s: string, font: FontFace, size?: number, align?: TextEntityAlignment, length?: number, m?: Matrix44): Path[];
export declare function getFont(font: FontFace): AbstractFont;
/**
 * Returns the alignment transformation matrix to transform a basic text path at
 * location (0, 0) and alignment LEFT into the final text path of the given
 * alignment. For the alignments FIT and ALIGNED, `length` defines the total
 * length of the final text path.
 */
export declare function alignmentTransformation(fm: FontMeasurements, bbox: BoundingBox, align: TextEntityAlignment, length: number): Matrix44;
export declare function basicAlignmentTransformation(fm: FontMeasurements, bbox: BoundingBox, halign: number, valign: number): Matrix44;
/**
 * Convert a single line string `s` into a list of virtual Hatch entities.
 *
 * Important: Returns an empty list for .shx, .shp and .lff fonts a.k.a. stroke
 * fonts.
 */
export declare function makeHatchesFromStr(s: string, font: FontFace, size?: number, align?: TextEntityAlignment, length?: number, dxfattribs?: Record<string, unknown>, m?: Matrix44): Hatch[];
export declare function checkEntityType(entity: unknown): void;
/**
 * Convert text content from DXF entities TEXT and ATTRIB into a Multi-Path
 * object. The paths are located at the location of the source entity.
 */
export declare function makePathFromEntity(entity: AnyText): Path;
/**
 * Convert text content from DXF entities TEXT and ATTRIB into a list of Path
 * objects. The paths are located at the location of the source entity.
 */
export declare function makePathsFromEntity(entity: AnyText): Path[];
/**
 * Convert text content from DXF entities TEXT and ATTRIB into a list of virtual
 * Hatch entities. The hatches are placed at the same location as the source
 * entity and have the same DXF attributes as the source entity.
 */
export declare function makeHatchesFromEntity(entity: AnyText): Hatch[];
/**
 * The `Kind` enum defines the DXF types to create as bit flags, e.g. 1+2 to get
 * HATCHES as filling and SPLINES and POLYLINES as outline.
 */
export declare enum Kind {
    HATCHES = 1,
    SPLINES = 2,
    LWPOLYLINES = 4
}
/**
 * Convert the text content of DXF entities TEXT and ATTRIB into virtual SPLINE
 * and 3D POLYLINE entities or approximated LWPOLYLINE entities as outlines, or
 * as HATCH entities as fillings.
 */
export declare function virtualEntities(entity: AnyText, kind?: number): EntityQuery;
/**
 * Explode the text `entity` into virtual entities, see `virtualEntities`. The
 * source entity will be destroyed.
 *
 * The target layout is given by the `target` argument, if `target` is
 * undefined, the target layout is the source layout of the text entity.
 */
export declare function explode(entity: AnyText, kind?: number, target?: {
    addEntity(e: DXFGraphic): void;
} | null): EntityQuery;
export {};
