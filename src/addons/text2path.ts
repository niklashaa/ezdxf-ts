//  Copyright (c) 2021-2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/text2path.py

import type { Text, Attrib } from "../entities/index.js";
import { Hatch } from "../entities/index.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import * as const_ from "../lldxf/const.js";
import { TextEntityAlignment, MAP_TEXT_ENUM_TO_ALIGN_FLAGS } from "../enums.js";
import { Matrix44 } from "../math/index.js";
import type { BoundingBox } from "../math/index.js";
import { Path } from "../path/index.js";
import { bbox as pathBbox } from "../path/tools.js";
import { toHatches, toLwpolylines, toSplinesAndPolylines } from "../path/converter.js";
import * as fonts from "../fonts/fonts.js";
import { AbstractFont, FontRenderType } from "../fonts/fonts.js";
import type { FontFace, FontMeasurements } from "../fonts/fonts.js";
import { EntityQuery } from "../query.js";

type AnyText = Text | Attrib;
const VALID_TYPES: readonly string[] = ["TEXT", "ATTRIB"];

function fontRenderTypeOf(font: AbstractFont): FontRenderType {
  return (font.constructor as typeof AbstractFont).fontRenderType;
}

/**
 * Convert a single line string `s` into a Multi-Path object.
 * The text `size` is the height of the uppercase letter "X" (cap height).
 * The paths are aligned about the insertion point at (0, 0).
 * BASELINE means the bottom of the letter "X".
 */
export function makePathFromStr(
  s: string,
  font: FontFace,
  size = 1.0,
  align: TextEntityAlignment = TextEntityAlignment.LEFT,
  length = 0,
  m?: Matrix44,
): Path {
  if (s.length === 0) {
    return new Path();
  }
  const abstractFont = getFont(font);
  // scale font rendering units to drawing units:
  const p = strToPath(s, abstractFont, size);
  const bbox = pathBbox([p], true);

  // Text is rendered in drawing units, therefore do alignment in drawing units:
  const drawUnitsFm = abstractFont.measurements.scaleFromBaseline(size);
  let matrix = alignmentTransformation(drawUnitsFm, bbox, align, length);
  if (m !== undefined) {
    matrix = matrix.mul(m);
  }
  return p.transform(matrix);
}

/**
 * Convert a single line string `s` into a list of Path objects. All paths are
 * returned as a list of Single-Path objects.
 */
export function makePathsFromStr(
  s: string,
  font: FontFace,
  size = 1.0,
  align: TextEntityAlignment = TextEntityAlignment.LEFT,
  length = 0,
  m?: Matrix44,
): Path[] {
  if (s.length === 0) {
    return [];
  }
  const p = makePathFromStr(s, font, size, align, length, m);
  return [...p.subPaths()];
}

export function getFont(font: FontFace): AbstractFont {
  const fontName = fonts.fontManager.findFontName(font);
  return fonts.makeFont(fontName, 1.0);
}

function strToPath(s: string, renderEngine: AbstractFont, size = 1.0): Path {
  return renderEngine.textPathEx(s, size).toPath();
}

/**
 * Returns the alignment transformation matrix to transform a basic text path at
 * location (0, 0) and alignment LEFT into the final text path of the given
 * alignment. For the alignments FIT and ALIGNED, `length` defines the total
 * length of the final text path.
 */
export function alignmentTransformation(
  fm: FontMeasurements,
  bbox: BoundingBox,
  align: TextEntityAlignment,
  length: number,
): Matrix44 {
  const [halign, valign] = MAP_TEXT_ENUM_TO_ALIGN_FLAGS.get(align)!;
  let matrix = basicAlignmentTransformation(fm, bbox, halign, valign);

  let stretchX = 1.0;
  let stretchY = 1.0;
  if (align === TextEntityAlignment.ALIGNED) {
    stretchX = length / bbox.size.x;
    stretchY = stretchX;
  } else if (align === TextEntityAlignment.FIT) {
    stretchX = length / bbox.size.x;
  }
  if (stretchX !== 1.0) {
    matrix = matrix.mul(Matrix44.scale(stretchX, stretchY, 1.0));
  }
  return matrix;
}

export function basicAlignmentTransformation(
  fm: FontMeasurements,
  bbox: BoundingBox,
  halign: number,
  valign: number,
): Matrix44 {
  let shiftX: number;
  if (halign === const_.LEFT) {
    shiftX = 0.0;
  } else if (halign === const_.RIGHT) {
    shiftX = -bbox.extmax.x;
  } else if (halign === const_.CENTER || halign > 2) {
    // ALIGNED, MIDDLE, FIT
    shiftX = -bbox.center.x;
  } else {
    throw new Error(`invalid halign argument: ${halign}`);
  }
  const capHeight = fm.capHeight;
  const descenderHeight = fm.descenderHeight;
  let shiftY: number;
  if (valign === const_.BASELINE) {
    shiftY = 0.0;
  } else if (valign === const_.TOP) {
    shiftY = -capHeight;
  } else if (valign === const_.MIDDLE) {
    shiftY = -capHeight / 2;
  } else if (valign === const_.BOTTOM) {
    shiftY = descenderHeight;
  } else {
    throw new Error(`invalid valign argument: ${valign}`);
  }
  if (halign === 4) {
    // MIDDLE
    shiftY = -capHeight + fm.totalHeight / 2.0;
  }
  return Matrix44.translate(shiftX, shiftY, 0);
}

/**
 * Convert a single line string `s` into a list of virtual Hatch entities.
 *
 * Important: Returns an empty list for .shx, .shp and .lff fonts a.k.a. stroke
 * fonts.
 */
export function makeHatchesFromStr(
  s: string,
  font: FontFace,
  size = 1.0,
  align: TextEntityAlignment = TextEntityAlignment.LEFT,
  length = 0,
  dxfattribs?: Record<string, unknown>,
  m?: Matrix44,
): Hatch[] {
  const font_ = getFont(font);
  if (fontRenderTypeOf(font_) === FontRenderType.STROKE) {
    return [];
  }

  // HATCH is an OCS entity, transforming just the polyline paths is not correct!
  // The Hatch has to be created in the xy-plane!
  const paths = makePathsFromStr(s, font, size, align, length);
  const attribs: Record<string, unknown> = { ...(dxfattribs ?? {}) };
  if (!("solid_fill" in attribs)) attribs["solid_fill"] = 1;
  if (!("pattern_name" in attribs)) attribs["pattern_name"] = "SOLID";
  if (!("color" in attribs)) attribs["color"] = const_.BYLAYER;
  const hatches = [...toHatches(paths, { edgePath: true, dxfattribs: attribs })];
  if (m !== undefined) {
    // Transform HATCH entities as a unit:
    return hatches.map((hatch) => hatch.transform(m) as Hatch);
  } else {
    return hatches;
  }
}

export function checkEntityType(entity: unknown): void {
  if (entity === null || entity === undefined) {
    throw new TypeError("entity is None");
  } else if (!VALID_TYPES.includes((entity as DXFGraphic).dxftype())) {
    throw new TypeError(`unsupported entity type: ${(entity as DXFGraphic).dxftype()}`);
  }
}

/**
 * Convert text content from DXF entities TEXT and ATTRIB into a Multi-Path
 * object. The paths are located at the location of the source entity.
 */
export function makePathFromEntity(entity: AnyText): Path {
  checkEntityType(entity);
  const text = entity.plainText();
  const p = makePathFromStr(
    text,
    fonts.getFontFace(entity.fontName()),
    entity.dxf.height as number, // cap height in drawing units
    entity.getAlignEnum(),
    entity.fitLength(),
  );
  const m = entity.wcsTransformationMatrix();
  return p.transform(m);
}

/**
 * Convert text content from DXF entities TEXT and ATTRIB into a list of Path
 * objects. The paths are located at the location of the source entity.
 */
export function makePathsFromEntity(entity: AnyText): Path[] {
  return [...makePathFromEntity(entity).subPaths()];
}

/**
 * Convert text content from DXF entities TEXT and ATTRIB into a list of virtual
 * Hatch entities. The hatches are placed at the same location as the source
 * entity and have the same DXF attributes as the source entity.
 */
export function makeHatchesFromEntity(entity: AnyText): Hatch[] {
  checkEntityType(entity);
  const extrusion = entity.dxf.extrusion;
  const attribs = entity.graphicProperties();
  const paths = makePathsFromEntity(entity);
  return [
    ...toHatches(paths, {
      edgePath: true,
      extrusion: extrusion as never,
      dxfattribs: attribs,
    }),
  ];
}

/**
 * The `Kind` enum defines the DXF types to create as bit flags, e.g. 1+2 to get
 * HATCHES as filling and SPLINES and POLYLINES as outline.
 */
export enum Kind {
  HATCHES = 1,
  SPLINES = 2,
  LWPOLYLINES = 4,
}

/**
 * Convert the text content of DXF entities TEXT and ATTRIB into virtual SPLINE
 * and 3D POLYLINE entities or approximated LWPOLYLINE entities as outlines, or
 * as HATCH entities as fillings.
 */
export function virtualEntities(entity: AnyText, kind: number = Kind.HATCHES): EntityQuery {
  checkEntityType(entity);
  const extrusion = entity.dxf.extrusion;
  const attribs = entity.graphicProperties();
  const entities: DXFGraphic[] = [];

  if (kind & Kind.HATCHES) {
    entities.push(...makeHatchesFromEntity(entity));
  }
  if (kind & (Kind.SPLINES + Kind.LWPOLYLINES)) {
    const paths = makePathsFromEntity(entity);
    if (kind & Kind.SPLINES) {
      entities.push(...toSplinesAndPolylines(paths, { dxfattribs: attribs }));
    }
    if (kind & Kind.LWPOLYLINES) {
      entities.push(
        ...toLwpolylines(paths, { extrusion: extrusion as never, dxfattribs: attribs }),
      );
    }
  }

  return new EntityQuery(entities);
}

/**
 * Explode the text `entity` into virtual entities, see `virtualEntities`. The
 * source entity will be destroyed.
 *
 * The target layout is given by the `target` argument, if `target` is
 * undefined, the target layout is the source layout of the text entity.
 */
export function explode(
  entity: AnyText,
  kind: number = Kind.HATCHES,
  target?: { addEntity(e: DXFGraphic): void } | null,
): EntityQuery {
  const entities = virtualEntities(entity, kind);

  // Explicit check for null/undefined is required, because empty layouts are
  // also falsy.
  if (target === undefined) {
    target = entity.getLayout() as { addEntity(e: DXFGraphic): void } | null;
  }
  entity.destroy();

  if (target !== null && target !== undefined) {
    for (const e of entities) {
      target.addEntity(e as DXFGraphic);
    }
  }
  return new EntityQuery(entities);
}
