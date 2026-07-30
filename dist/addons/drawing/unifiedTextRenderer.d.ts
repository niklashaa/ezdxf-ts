import * as fonts from "../../fonts/index.js";
import type { FontMeasurements } from "../../fonts/index.js";
import type { NumpyPath2d } from "../../npshapes.js";
import { TextRenderer } from "./textRenderer.js";
/** Supports .ttf, .ttc, .otf, .shx, .shp and .lff fonts. */
export declare class UnifiedTextRenderer extends TextRenderer {
    private _fontCache;
    getFont(fontFace: fonts.FontFace): fonts.AbstractFont;
    isStrokeFont(fontFace: fonts.FontFace): boolean;
    getFontMeasurements(fontFace: fonts.FontFace, capHeight?: number): FontMeasurements;
    getTextPath(text: string, fontFace: fonts.FontFace, capHeight?: number): NumpyPath2d;
    getTextGlyphPaths(text: string, fontFace: fonts.FontFace, capHeight?: number): NumpyPath2d[];
    getTextLineWidth(text: string, fontFace: fonts.FontFace, capHeight?: number): number;
}
