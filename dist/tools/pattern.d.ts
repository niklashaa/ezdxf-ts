import { ISO_PATTERN } from "./_isoPattern.js";
export { ISO_PATTERN };
/** A pattern definition line: `[angle, origin, offset, dash_length_items]`. */
export type HatchPatternLineType = readonly [
    number,
    readonly [number, number],
    readonly [number, number],
    readonly number[]
];
export type HatchPatternType = readonly HatchPatternLineType[];
/**
 * Load hatch pattern definition, default scaling is like the iso.pat of
 * BricsCAD, set `measurement` to 0 to use the imperial (US) scaled pattern,
 * which has a scaling factor of 1/25.4 = ~0.03937.
 *
 * @param measurement like the $MEASUREMENT header variable, 0 to use imperial
 *   scaled pattern, 1 to use ISO scaled pattern.
 * @param factor hatch pattern scaling factor, overrides `measurement`
 */
export declare function load(measurement?: number, factor?: number): Record<string, HatchPatternType>;
export declare function scalePattern(pattern: HatchPatternType, factor?: number, angle?: number): HatchPatternType;
export declare function scaleAll(pattern: Record<string, HatchPatternType>, factor?: number, angle?: number): Record<string, HatchPatternType>;
export declare function parse(pattern: string): Record<string, HatchPatternType>;
export declare class PatternFileCompiler {
    private _lines;
    constructor(content: string);
    private _parsePattern;
    compilePattern(ndigits?: number): Record<string, HatchPatternType>;
}
export declare const IMPERIAL_PATTERN: Record<string, HatchPatternType>;
export declare function isSolid(pattern: readonly number[]): boolean;
export declare function roundAngle15Deg(angle: number): number;
export declare class PatternAnalyser {
    private _lines;
    constructor(pattern: HatchPatternType);
    hasAngle(angle: number): boolean;
    allAngles(angle: number): boolean;
    hasLine(angle: number, solid: boolean): boolean;
    allLines(angle: number, solid: boolean): boolean;
    hasSolidLine(): boolean;
    hasDashedLine(): boolean;
    allSolidLines(): boolean;
    allDashedLines(): boolean;
}
