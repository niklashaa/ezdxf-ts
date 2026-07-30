import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_linetype: DefSubclass;
export declare const CONTINUOUS_PATTERN: readonly number[];
export declare class LinetypePattern {
    tags: Tags;
    constructor(tags: Tags);
    get length(): number;
    exportDxf(tagwriter: AbstractTagWriter): void;
    exportR12Dxf(tagwriter: AbstractTagWriter): void;
    isComplexType(): boolean;
    getStyleHandle(): string;
    setStyleHandle(handle: string): void;
    /**
     * Returns the simplified dash-gap-dash... line pattern, a dash-length of 0
     * represents a point.
     */
    compile(): readonly number[];
    /** PORT: deep copy of the pattern tags (Python `copy.deepcopy`). */
    clone(): LinetypePattern;
}
/**
 * Returns the simplified dash-gap-dash... line pattern, a dash-length of 0
 * represents a point.
 */
export declare function compileLinePattern(totalLength: number | null, elements: readonly number[]): readonly number[];
interface LtypeRegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addEntity(entity: DXFEntity): void;
}
interface LtypeResourceMapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
}
/** DXF LTYPE entity */
export declare class Linetype extends DXFEntity {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    patternTags: LinetypePattern;
    constructor();
    /** Copy pattern tags. */
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    preprocessExport(tagwriter: AbstractTagWriter): boolean;
    exportEntity(tagwriter: AbstractTagWriter): void;
    setupPattern(pattern: readonly number[] | string, length?: number): void;
    private setupComplexPattern;
    /**
     * Returns the simplified dash-gap-dash... line pattern, a dash-length of 0
     * represents a point. Complex line types including text or shapes are not
     * supported and return a continuous line pattern.
     */
    simplifiedLinePattern(): readonly number[];
    registerResources(registry: LtypeRegistryLike): void;
    mapResources(clone: this, mapping: LtypeResourceMapperLike): void;
}
export {};
