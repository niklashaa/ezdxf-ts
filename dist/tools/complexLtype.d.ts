import { DXFTag } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
type SubToken = string | number;
export type Token = string | number | SubToken[];
/**
 * PORT: minimal structural view of the (not-yet-ported, phase 4) `Drawing`
 * document and its `styles` table, capturing only what `complexLtypeTags`
 * needs. Replace with the real `Drawing` type once tables land.
 */
interface StyleEntry {
    dxf: {
        handle: string;
    };
}
interface StylesTable {
    getShx(font: string): StyleEntry;
    get(font: string): StyleEntry;
    new: (font: string) => StyleEntry;
}
export interface DrawingLike {
    styles: StylesTable;
}
/**
 * Compiles line type definitions like 'A,.5,-.25,.5,-.25,0,-.25' or
 * 'A,.5,-.2,["GAS",STANDARD,S=.1,U=0.0,X=-0.1,Y=-.05],-.25' into DXFTags().
 *
 * PORT: upstream annotates the return type as `Sequence[DXFTag]`, but the list
 * actually mixes `DXFTag` (dash lengths, code 49) with `ComplexLineTypePart`
 * objects (for the `[...]` sublists), reflected here in the element type.
 */
export declare function linCompiler(definition: string): Array<DXFTag | ComplexLineTypePart>;
export declare class ComplexLineTypePart {
    type: string;
    value: string | number;
    font: string;
    tags: Tags;
    constructor(type_: string, value: string | number, font?: string);
    complexLtypeTags(doc: DrawingLike | null): DXFTag[];
}
export declare const CMD_CODES: Record<string, number>;
export declare function compileComplexDefinition(tokens: SubToken[]): ComplexLineTypePart;
export declare function linParser(definition: string): Token[];
export declare function linTokenizer(definition: string): IterableIterator<string>;
export {};
