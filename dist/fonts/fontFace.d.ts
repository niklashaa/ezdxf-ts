export declare class FontFace {
    readonly filename: string;
    readonly family: string;
    readonly style: string;
    readonly weight: number;
    readonly width: number;
    constructor(filename?: string, family?: string, style?: string, weight?: number, width?: number);
    /** Returns `true` if font face is italic. */
    get isItalic(): boolean;
    /** Returns `true` if font face is oblique. */
    get isOblique(): boolean;
    /** Returns `true` if font face weight > 400. */
    get isBold(): boolean;
    /** Returns the weight as string e.g. "Thin", "Normal", "Bold", ... */
    get weightStr(): string;
    /** Returns the width as string e.g. "Condensed", "Expanded", ... */
    get widthStr(): string;
    distance(fontFace: FontFace): [number, number];
}
export declare const WEIGHT_STR: Record<number, string>;
export declare const WIDTH_STR: Record<number, string>;
/** Returns the weight as string e.g. "Thin", "Normal", "Bold", ... */
export declare function getWeightStr(weight: number): string;
/** Returns the width as string e.g. "Condensed", "Expanded", ... */
export declare function getWidthStr(width: number): string;
