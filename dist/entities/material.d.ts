import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { ObjectCollection, type ObjectCollectionDoc } from "./objectcollection.js";
import { Matrix44 } from "../math/matrix44.js";
import { type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
/**
 * PORT: collects up to 16 reals of group code `code` from `tags` into a
 * `Matrix44`. Returns `[remainingTags, matrix]` if a full 16-value matrix was
 * found, otherwise `[tags, null]` (with the original tags untouched).
 */
export declare function fetchMatrix(tags: Tags, code: number): [Tags, Matrix44 | null];
export declare function exportMatrix(tagwriter: AbstractTagWriter, code: number, matrix: Matrix44 | null): void;
export declare const acdb_material: DefSubclass;
export declare class Material extends DXFObject {
    static DXFTYPE: string;
    static DEFAULT_ATTRIBS: Record<string, unknown>;
    static DXFATTRIBS: DXFAttributes;
    diffuse_mapper_matrix: Matrix44 | null;
    specular_mapper_matrix: Matrix44 | null;
    reflexion_mapper_matrix: Matrix44 | null;
    opacity_mapper_matrix: Matrix44 | null;
    bump_mapper_matrix: Matrix44 | null;
    refraction_mapper_matrix: Matrix44 | null;
    normal_mapper_matrix: Matrix44 | null;
    constructor();
    /** Copy material mapper matrices. */
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadMatrices(tags: Tags): void;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare class MaterialCollection extends ObjectCollection<Material> {
    constructor(doc: ObjectCollectionDoc);
    createRequiredEntries(): void;
}
