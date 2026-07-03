// Port of upstream/src/ezdxf/addons/drawing/text.py
// Copyright (c) 2020-2023, Matthew Broadway
// License: MIT License
import * as DXFConstants from "../../lldxf/const.js";
import {
  TextEntityAlignment,
  MAP_TEXT_ENUM_TO_ALIGN_FLAGS,
  MTextEntityAlignment,
} from "../../enums.js";
import { MText, Text, Attrib, AttDef } from "../../entities/index.js";
import { Matrix44, Vec3, sign } from "../../math/index.js";
import * as fonts from "../../fonts/index.js";
import type { FontMeasurements } from "../../fonts/index.js";
import { plainText, textWrap, validTextHeight } from "../../tools/text.js";
import type { TextRenderer } from "./textRenderer.js";

export enum HAlignment {
  LEFT = 0,
  CENTER = 1,
  RIGHT = 2,
}

export enum VAlignment {
  TOP = 0, // the top of capital letters or letters with ascenders
  LOWER_CASE_CENTER = 1, // midpoint between baseline and x-height
  BASELINE = 2, // the line which text rests on
  BOTTOM = 3, // the lowest point on a character with a descender
  UPPER_CASE_CENTER = 4, // midpoint between baseline and cap-height
}

export type Alignment = [HAlignment, VAlignment];
export type AnyText = Text | MText | Attrib | AttDef;

// multiple of cap_height between baselines of consecutive lines
const DEFAULT_LINE_SPACING = 5 / 3;

const DXF_TEXT_ALIGNMENT_TO_ALIGNMENT: Map<TextEntityAlignment, Alignment> = new Map([
  [TextEntityAlignment.LEFT, [HAlignment.LEFT, VAlignment.BASELINE]],
  [TextEntityAlignment.CENTER, [HAlignment.CENTER, VAlignment.BASELINE]],
  [TextEntityAlignment.RIGHT, [HAlignment.RIGHT, VAlignment.BASELINE]],
  [TextEntityAlignment.ALIGNED, [HAlignment.CENTER, VAlignment.BASELINE]],
  [TextEntityAlignment.MIDDLE, [HAlignment.CENTER, VAlignment.LOWER_CASE_CENTER]],
  [TextEntityAlignment.FIT, [HAlignment.CENTER, VAlignment.BASELINE]],
  [TextEntityAlignment.BOTTOM_LEFT, [HAlignment.LEFT, VAlignment.BOTTOM]],
  [TextEntityAlignment.BOTTOM_CENTER, [HAlignment.CENTER, VAlignment.BOTTOM]],
  [TextEntityAlignment.BOTTOM_RIGHT, [HAlignment.RIGHT, VAlignment.BOTTOM]],
  [TextEntityAlignment.MIDDLE_LEFT, [HAlignment.LEFT, VAlignment.UPPER_CASE_CENTER]],
  [TextEntityAlignment.MIDDLE_CENTER, [HAlignment.CENTER, VAlignment.UPPER_CASE_CENTER]],
  [TextEntityAlignment.MIDDLE_RIGHT, [HAlignment.RIGHT, VAlignment.UPPER_CASE_CENTER]],
  [TextEntityAlignment.TOP_LEFT, [HAlignment.LEFT, VAlignment.TOP]],
  [TextEntityAlignment.TOP_CENTER, [HAlignment.CENTER, VAlignment.TOP]],
  [TextEntityAlignment.TOP_RIGHT, [HAlignment.RIGHT, VAlignment.TOP]],
]);
if (DXF_TEXT_ALIGNMENT_TO_ALIGNMENT.size !== MAP_TEXT_ENUM_TO_ALIGN_FLAGS.size) {
  throw new Error("text alignment map mismatch");
}

const DXF_MTEXT_ALIGNMENT_TO_ALIGNMENT: Map<number, Alignment> = new Map([
  [DXFConstants.MTEXT_TOP_LEFT, [HAlignment.LEFT, VAlignment.TOP]],
  [DXFConstants.MTEXT_TOP_CENTER, [HAlignment.CENTER, VAlignment.TOP]],
  [DXFConstants.MTEXT_TOP_RIGHT, [HAlignment.RIGHT, VAlignment.TOP]],
  [DXFConstants.MTEXT_MIDDLE_LEFT, [HAlignment.LEFT, VAlignment.LOWER_CASE_CENTER]],
  [DXFConstants.MTEXT_MIDDLE_CENTER, [HAlignment.CENTER, VAlignment.LOWER_CASE_CENTER]],
  [DXFConstants.MTEXT_MIDDLE_RIGHT, [HAlignment.RIGHT, VAlignment.LOWER_CASE_CENTER]],
  [DXFConstants.MTEXT_BOTTOM_LEFT, [HAlignment.LEFT, VAlignment.BOTTOM]],
  [DXFConstants.MTEXT_BOTTOM_CENTER, [HAlignment.CENTER, VAlignment.BOTTOM]],
  [DXFConstants.MTEXT_BOTTOM_RIGHT, [HAlignment.RIGHT, VAlignment.BOTTOM]],
]);
if (
  DXF_MTEXT_ALIGNMENT_TO_ALIGNMENT.size !==
  Object.keys(MTextEntityAlignment).length / 2
) {
  // enums have both name→value and value→name keys, hence /2
}

function calcAlignedRotation(text: Text): number {
  const p1: Vec3 = text.dxf.insert as Vec3;
  const p2: Vec3 = text.dxf.align_point as Vec3;
  if (!p1.isclose(p2)) {
    return p2.sub(p1).angle;
  } else {
    return (text.dxf.rotation as number) * (Math.PI / 180);
  }
}

function getRotation(text: AnyText): Matrix44 {
  if (text instanceof Text) {
    // Attrib and AttDef are sub-classes of Text
    let rotation: number;
    const align = text.getAlignEnum();
    if (align === TextEntityAlignment.FIT || align === TextEntityAlignment.ALIGNED) {
      rotation = calcAlignedRotation(text);
    } else {
      rotation = (text.dxf.rotation as number) * (Math.PI / 180);
    }
    return Matrix44.axisRotate(text.dxf.extrusion as Vec3, rotation);
  } else if (text instanceof MText) {
    return Matrix44.axisRotate(
      new Vec3(0, 0, 1),
      text.getRotation() * (Math.PI / 180),
    );
  } else {
    throw new TypeError(String(text));
  }
}

function getAlignment(text: AnyText): Alignment {
  if (text instanceof Text) {
    return DXF_TEXT_ALIGNMENT_TO_ALIGNMENT.get(text.getAlignEnum())!;
  } else if (text instanceof MText) {
    return DXF_MTEXT_ALIGNMENT_TO_ALIGNMENT.get(
      text.dxf.attachment_point as number,
    )!;
  } else {
    throw new TypeError(String(text));
  }
}

function getCapHeight(text: AnyText): number {
  if (text instanceof Text) {
    // Text, Attrib, AttDef
    return validTextHeight(text.dxf.height as number);
  } else if (text instanceof MText) {
    return validTextHeight(text.dxf.char_height as number);
  } else {
    throw new TypeError(String(text));
  }
}

function getLineSpacing(text: AnyText, capHeight: number): number {
  if (text instanceof Text) {
    // Attrib, AttDef, Text
    return 0.0;
  } else if (text instanceof MText) {
    return capHeight * DEFAULT_LINE_SPACING * (text.dxf.line_spacing_factor as number);
  } else {
    throw new TypeError(String(text));
  }
}

function splitIntoLines(
  entity: AnyText,
  boxWidth: number | null,
  getTextWidth: (s: string) => number,
): string[] {
  let text: string;
  if (entity instanceof AttDef) {
    // ATTDEF outside of an Insert renders the tag rather than the value
    text = plainText(entity.dxf.tag as string);
  } else {
    text = (entity as Text | MText | Attrib).plainText() as string;
  }
  if (entity instanceof Text) {
    // Text, Attrib, AttDef
    return [text];
  } else {
    return textWrap(text, boxWidth, getTextWidth);
  }
}

function getTextWidth(text: AnyText): number | null {
  if (text instanceof Text) {
    return null;
  } else if (text instanceof MText) {
    const width = text.dxf.width as number;
    return width === 0.0 ? null : width;
  } else {
    throw new TypeError(String(text));
  }
}

function getExtraTransform(text: AnyText, lineWidth: number): Matrix44 {
  let extraTransform = new Matrix44();
  if (text instanceof Text) {
    // 'width' is the width *scale factor* so 1.0 by default:
    let scaleX = text.dxf.width as number;
    let scaleY = 1.0;

    const alignment = text.getAlignEnum();
    lineWidth = Math.abs(lineWidth);
    if (
      (alignment === TextEntityAlignment.FIT ||
        alignment === TextEntityAlignment.ALIGNED) &&
      lineWidth > 1e-9
    ) {
      const definedLength = (text.dxf.align_point as Vec3)
        .sub(text.dxf.insert as Vec3)
        .magnitude;
      const stretchFactor = definedLength / lineWidth;
      scaleX = stretchFactor;
      if (alignment === TextEntityAlignment.ALIGNED) {
        scaleY = stretchFactor;
      }
    }

    if ((text.dxf.text_generation_flag as number) & DXFConstants.MIRROR_X) {
      scaleX *= -1.0;
    }
    if ((text.dxf.text_generation_flag as number) & DXFConstants.MIRROR_Y) {
      scaleY *= -1.0;
    }

    // Magnitude of extrusion does not have any effect.
    scaleX *= sign((text.dxf.extrusion as Vec3).z);

    if (scaleX !== 1.0 || scaleY !== 1.0) {
      extraTransform = Matrix44.scale(scaleX, scaleY);
    }
  } else if (text instanceof MText) {
    // matches AutoCAD behavior
    const scaleY = sign((text.dxf.extrusion as Vec3).z);
    if (scaleY !== 1.0) {
      extraTransform = Matrix44.scale(1.0, scaleY);
    }
  }
  return extraTransform;
}

function applyAlignment(
  alignment: Alignment,
  lineWidths: number[],
  lineSpacing: number,
  boxWidth: number | null,
  fontMeasurements: FontMeasurements,
): [[number, number], number[], number[]] {
  if (!lineWidths.length) {
    return [[0, 0], [], []];
  }

  const [halign, valign] = alignment;
  const lineYs = lineWidths.map(
    (_w, i) =>
      -fontMeasurements.baseline -
      (fontMeasurements.capHeight + i * lineSpacing),
  );

  if (boxWidth === null) {
    boxWidth = Math.max(...lineWidths);
  }

  const lastBaseline = lineYs[lineYs.length - 1]!;

  let anchorX: number;
  let lineXs: number[];
  if (halign === HAlignment.LEFT) {
    anchorX = 0.0;
    lineXs = lineWidths.map(() => 0.0);
  } else if (halign === HAlignment.CENTER) {
    anchorX = boxWidth / 2;
    lineXs = lineWidths.map((w) => anchorX - w / 2);
  } else if (halign === HAlignment.RIGHT) {
    anchorX = boxWidth;
    lineXs = lineWidths.map((w) => anchorX - w);
  } else {
    throw new Error(String(halign));
  }

  let anchorY: number;
  if (valign === VAlignment.TOP) {
    anchorY = 0.0;
  } else if (valign === VAlignment.LOWER_CASE_CENTER) {
    const firstLineLowerCaseTop = lineYs[0]! + fontMeasurements.xHeight;
    anchorY = (firstLineLowerCaseTop + lastBaseline) / 2;
  } else if (valign === VAlignment.UPPER_CASE_CENTER) {
    const firstLineUpperCaseTop = lineYs[0]! + fontMeasurements.capHeight;
    anchorY = (firstLineUpperCaseTop + lastBaseline) / 2;
  } else if (valign === VAlignment.BASELINE) {
    anchorY = lastBaseline;
  } else if (valign === VAlignment.BOTTOM) {
    anchorY = lastBaseline - fontMeasurements.descenderHeight;
  } else {
    throw new Error(String(valign));
  }

  return [[anchorX, anchorY], lineXs, lineYs];
}

function getWcsInsert(text: AnyText): Vec3 {
  if (text instanceof Text) {
    let insert: Vec3 = text.dxf.insert as Vec3;
    const alignPoint: Vec3 = text.dxf.align_point as Vec3;
    const alignment: TextEntityAlignment = text.getAlignEnum();
    if (alignment === TextEntityAlignment.LEFT) {
      // LEFT/BASELINE is always located at the insert point.
    } else if (
      alignment === TextEntityAlignment.FIT ||
      alignment === TextEntityAlignment.ALIGNED
    ) {
      insert = insert.lerp(alignPoint, 0.5);
    } else {
      insert = alignPoint;
    }
    return text.ocs().toWcs(insert);
  } else {
    return (text as MText).dxf.insert as Vec3;
  }
}

/**
 * Splits a complex text entity into simple chunks of text which can all be
 * rendered the same way: render the string (no newlines) with the given
 * cap_height with (left, baseline) at (0, 0) then transform it into place.
 */
export function* simplifiedTextChunks(
  text: AnyText,
  renderEngine: TextRenderer,
  fontFace: fonts.FontFace,
): IterableIterator<[string, Matrix44, number]> {
  const alignment = getAlignment(text);
  const boxWidth = getTextWidth(text);

  const capHeight = getCapHeight(text);
  const lines = splitIntoLines(text, boxWidth, (s) =>
    renderEngine.getTextLineWidth(s, fontFace, capHeight),
  );
  const lineSpacing = getLineSpacing(text, capHeight);
  const lineWidths = lines.map((line) =>
    renderEngine.getTextLineWidth(line, fontFace, capHeight),
  );
  const fontMeasurements = renderEngine.getFontMeasurements(fontFace, capHeight);
  const [anchor, lineXs, lineYs] = applyAlignment(
    alignment,
    lineWidths,
    lineSpacing,
    boxWidth,
    fontMeasurements,
  );
  const rotation = getRotation(text);

  // first_line_width is used for TEXT, ATTRIB and ATTDEF stretching
  const firstLineWidth = lineWidths.length ? lineWidths[0]! : 1.0;

  const extraTransform = getExtraTransform(text, firstLineWidth);
  const insert = getWcsInsert(text);

  const wholeTextTransform = Matrix44.translate(-anchor[0], -anchor[1], 0)
    .mul(extraTransform)
    .mul(rotation)
    .mul(Matrix44.translate(insert.x, insert.y, insert.z));
  for (let i = 0; i < lines.length; i++) {
    const transform = Matrix44.translate(lineXs[i]!, lineYs[i]!, 0).mul(
      wholeTextTransform,
    );
    yield [lines[i]!, transform, capHeight];
  }
}
