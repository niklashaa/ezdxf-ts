export declare const BACKSLASH_UNICODE: RegExp;
export declare const MIF_ENCODED: RegExp;
/** Shortcut to use the correct error handler. */
export declare function encode(s: string, encoding?: string): Uint8Array;
/** Returns ``true`` if string `s` contains ``\\U+xxxx`` encoded characters. */
export declare function hasDxfUnicode(s: string): boolean;
/** Decode ``\\U+xxxx`` encoded characters. */
export declare function decodeDxfUnicode(s: string): string;
/** Returns ``true`` if string `s` contains MIF encoded (``\\M+cxxxx``) characters. */
export declare function hasMifEncoding(s: string): boolean;
/** Decode MIF encoded characters ``\\M+cxxxx``. */
export declare function decodeMifToUnicode(s: string): string;
export declare const MIF_CODE_PAGE: Record<string, string>;
