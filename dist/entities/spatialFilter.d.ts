import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Vec2, Matrix44, type UVec } from "../math/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
export declare const acdb_filter: DefSubclass;
export declare const acdb_spatial_filter: DefSubclass;
export declare const acdb_spatial_filter_group_codes: Map<number, string | string[]>;
/** DXF SPATIAL_FILTER object. */
export declare class SpatialFilter extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    private _boundaryVertices;
    private _inverseInsertMatrix;
    private _transformMatrix;
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    /** Returns the clipping path vertices in OCS coordinates. */
    get boundaryVertices(): readonly Vec2[];
    /** Set the clipping path vertices in OCS coordinates. */
    setBoundaryVertices(vertices: Iterable<UVec>): void;
    /**
     * Returns the inverse insert matrix.
     *
     * This matrix is the inverse of the original block reference (insert entity)
     * transformation.
     */
    get inverseInsertMatrix(): Matrix44;
    setInverseInsertMatrix(m: Matrix44): void;
    /**
     * Returns the transform matrix.
     *
     * This matrix transforms points into the coordinate system of the clip
     * boundary.
     */
    get transformMatrix(): Matrix44;
    setTransformMatrix(m: Matrix44): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    private _loadBoundaryData;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
}
