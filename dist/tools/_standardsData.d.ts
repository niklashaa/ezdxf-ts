export type LTypeDef = readonly [string, string, readonly number[]];
export declare const ANSI_LINE_TYPES: readonly LTypeDef[];
export interface VisualStyleR2000 {
    description: string;
    style_type: number;
    internal_use_only_flag: number;
    face_modifiers: number;
    face_opacity_level: number;
    color1: number;
    edge_hide_precision: number;
}
export declare const VISUAL_STYLES_R2000: readonly VisualStyleR2000[];
export interface VisualStyleR2013 {
    description: string;
    style_type: number;
    unknown1: number;
    internal_use_only_flag: number;
    /** ACAD xdata as compact [group-code, value] pairs. */
    xdata: readonly (readonly [number, number | string])[];
}
export declare const VISUAL_STYLES_R2013: Readonly<Record<string, VisualStyleR2013>>;
export declare const PAGE_SIZES: Readonly<Record<string, readonly [string, number, number]>>;
