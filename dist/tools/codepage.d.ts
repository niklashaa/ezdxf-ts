export declare const codepage_to_encoding: Record<string, string>;
export declare const encoding_to_codepage: Record<string, string>;
export declare function isSupportedEncoding(encoding?: string): boolean;
export declare function toencoding(dxfcodepage: string): string;
export declare function tocodepage(encoding: string): string;
