import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
import { Matrix44 } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import { CopyStrategy } from "./copy.js";
import { TransformByBlockReference } from "./temporaryTransform.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_modeler_geometry: DefSubclass;
export declare const acdb_modeler_geometry_group_codes: Map<number, string | string[]>;
export declare class Body extends DXFGraphic {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    protected _sat: readonly string[];
    protected _sab: Uint8Array;
    protected _update: boolean;
    protected _temporaryTransformation: TransformByBlockReference;
    /** Returns SAT data for DXF R2000-R2010 and SAB data for DXF R2013+. */
    get acisData(): Uint8Array | readonly string[];
    /** Get/Set SAT data as sequence of strings. */
    get sat(): readonly string[];
    set sat(data: readonly string[]);
    /** Get/Set SAB data as bytes. */
    get sab(): Uint8Array;
    set sab(data: Uint8Array);
    /** Returns ``true`` if the entity contains SAB data (DXF R2013+). */
    get hasBinaryData(): boolean;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    mapResources(clone: this, mapping: Parameters<DXFGraphic["mapResources"]>[1]): void;
    convertAcisData(): void;
    notify(messageType: number, _data?: unknown): void;
    preprocessExport(tagwriter: AbstractTagWriter): boolean;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadSatData(tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportSatData(tagwriter: AbstractTagWriter): void;
    /** Returns ACIS SAT data as a single string if the entity has SAT data. */
    tostring(): string;
    destroy(): void;
    transform(m: Matrix44): this;
    temporaryTransformation(): TransformByBlockReference;
}
export declare function tags2textlines(tags: Iterable<DXFTag>): IterableIterator<string>;
export declare function textlines2tags(lines: Iterable<string>): IterableIterator<DXFTag>;
export declare class Region extends Body {
    static DXFTYPE: string;
}
export declare const acdb_3dsolid: DefSubclass;
export declare const acdb_3dsolid_group_codes: Map<number, string | string[]>;
export declare class Solid3d extends Body {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare function loadMatrix(subclass: Tags, code: number): Matrix44;
export declare function exportMatrix(tagwriter: AbstractTagWriter, code: number, matrix: Matrix44): void;
export declare const acdb_surface: DefSubclass;
export declare const acdb_surface_group_codes: Map<number, string | string[]>;
export declare class Surface extends Body {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_extruded_surface: DefSubclass;
export declare const acdb_extruded_surface_group_codes: Map<number, string | string[]>;
export declare class ExtrudedSurface extends Surface {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    transformation_matrix_extruded_entity: Matrix44;
    sweep_entity_transformation_matrix: Matrix44;
    path_entity_transformation_matrix: Matrix44;
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadMatrices(tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_lofted_surface: DefSubclass;
export declare const acdb_lofted_surface_group_codes: Map<number, string | string[]>;
export declare class LoftedSurface extends Surface {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    transformation_matrix_lofted_entity: Matrix44;
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadMatrices(tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_revolved_surface: DefSubclass;
export declare const acdb_revolved_surface_group_codes: Map<number, string | string[]>;
export declare class RevolvedSurface extends Surface {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    transformation_matrix_revolved_entity: Matrix44;
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadMatrices(tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
export declare const acdb_swept_surface: DefSubclass;
export declare const acdb_swept_surface_group_codes: Map<number, string | string[]>;
export declare class SweptSurface extends Surface {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    transformation_matrix_sweep_entity: Matrix44;
    transformation_matrix_path_entity: Matrix44;
    sweep_entity_transformation_matrix: Matrix44;
    path_entity_transformation_matrix: Matrix44;
    copyData(entity: this, copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadMatrices(tags: Tags): void;
    exportEntity(tagwriter: AbstractTagWriter): void;
}
