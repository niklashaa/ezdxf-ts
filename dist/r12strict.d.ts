import type { Drawing } from "./document.js";
/** Apply all DXF R12 requirements, so Autodesk products will load the document. */
export declare function makeAcadCompatible(doc: Drawing): void;
/**
 * Translate table and block names into strict DXF R12 names.
 *
 * ACAD Releases upto 14 limit names to 31 characters in length and all names are
 * uppercase. Names can include the letters A to Z, the numerals 0 to 9, and the
 * special characters dollar sign ($), underscore (_), hyphen (-) and the
 * asterisk (*) as first character for special names like anonymous blocks.
 *
 * .. note:: This is a destructive process and modifies the internals of the DXF
 * document.
 */
export declare function translateNames(doc: Drawing): void;
/** Removes all features that are not supported for DXF R12 by Autodesk products. */
export declare function clean(doc: Drawing): void;
/**
 * Translate table and block names into strict DXF R12 names.
 *
 * ACAD Releases upto 14 limit names to 31 characters in length and all names are
 * uppercase. Names can include the letters A to Z, the numerals 0 to 9, and the
 * special characters dollar sign ($), underscore (_), hyphen (-) and the
 * asterisk (*) as first character for special names like anonymous blocks.
 */
export declare class R12NameTranslator {
    static readonly VALID_R12_NAME_CHARS: ReadonlySet<string>;
    translatedNames: Map<string, string>;
    usedR12Names: Set<string>;
    reset(): void;
    translate(name: string): string;
    private _getUniqueR12Name;
    private static _nameSanitizer;
}
