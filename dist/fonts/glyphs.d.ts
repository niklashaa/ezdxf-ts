import { NumpyPath2d } from "../npshapes.js";
import type { FontMeasurements } from "./fontMeasurements.js";
export declare const GlyphPath: typeof NumpyPath2d;
export type GlyphPath = NumpyPath2d;
export declare abstract class Glyphs {
    abstract fontMeasurements: FontMeasurements;
    abstract spaceWidth: number;
    abstract getScalingFactor(capHeight: number): number;
    abstract getTextLength(text: string, capHeight: number, widthFactor?: number): number;
    getTextPath(text: string, capHeight: number, widthFactor?: number): GlyphPath;
    abstract getTextGlyphPaths(text: string, capHeight: number, widthFactor?: number): GlyphPath[];
}
