import { MText, Text, Attrib, AttDef } from "../../entities/index.js";
import { Matrix44 } from "../../math/index.js";
import * as fonts from "../../fonts/index.js";
import type { TextRenderer } from "./textRenderer.js";
export declare enum HAlignment {
    LEFT = 0,
    CENTER = 1,
    RIGHT = 2
}
export declare enum VAlignment {
    TOP = 0,// the top of capital letters or letters with ascenders
    LOWER_CASE_CENTER = 1,// midpoint between baseline and x-height
    BASELINE = 2,// the line which text rests on
    BOTTOM = 3,// the lowest point on a character with a descender
    UPPER_CASE_CENTER = 4
}
export type Alignment = [HAlignment, VAlignment];
export type AnyText = Text | MText | Attrib | AttDef;
/**
 * Splits a complex text entity into simple chunks of text which can all be
 * rendered the same way: render the string (no newlines) with the given
 * cap_height with (left, baseline) at (0, 0) then transform it into place.
 */
export declare function simplifiedTextChunks(text: AnyText, renderEngine: TextRenderer, fontFace: fonts.FontFace): IterableIterator<[string, Matrix44, number]>;
