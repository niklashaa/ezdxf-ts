import { MText } from "./mtext.js";
export declare function makeStaticColumnsR2000(content: readonly string[], width: number, gutterWidth: number, height: number, dxfattribs?: Record<string, unknown> | null): MText;
export declare function makeDynamicAutoHeightColumnsR2000(content: string, width: number, gutterWidth: number, height: number, count?: number, dxfattribs?: Record<string, unknown> | null): MText;
export declare function makeDynamicManualHeightColumnsR2000(content: string, width: number, gutterWidth: number, heights: readonly number[], dxfattribs?: Record<string, unknown> | null): MText;
export declare function makeStaticColumnsR2018(content: readonly string[], width: number, gutterWidth: number, height: number, dxfattribs?: Record<string, unknown> | null): MText;
export declare function makeDynamicAutoHeightColumnsR2018(content: string, width: number, gutterWidth: number, height: number, count: number, dxfattribs?: Record<string, unknown> | null): MText;
export declare function makeDynamicManualHeightColumnsR2018(content: string, width: number, gutterWidth: number, heights: readonly number[], dxfattribs?: Record<string, unknown> | null): MText;
