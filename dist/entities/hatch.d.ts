import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { RGB } from "../colors.js";
import type { DrawingLike } from "./factory.js";
import type { DXFEntity } from "./dxfentity.js";
import { DXFPolygon } from "./polygon.js";
import type { AbstractBoundaryPath } from "./boundaryPaths.js";
export declare const acdb_hatch: DefSubclass;
/** DXF HATCH entity. */
export declare class Hatch extends DXFPolygon {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    static LOAD_GROUP_CODES: Map<number, string | string[]>;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    loadSeeds(tags: Tags): Tags;
    exportSeeds(tagwriter: AbstractTagWriter): void;
    /** Remove all dependencies from actual document. (internal API) */
    removeDependencies(_other?: DrawingLike | null): void;
    /** Remove associated path elements. */
    removeAssociation(): void;
    /**
     * Set the solid fill mode and removes all gradient and pattern fill related
     * data.
     */
    setSolidFill(color?: number, style?: number, rgb?: RGB | null): void;
    /**
     * Set association from hatch boundary `path` to DXF geometry `entities`.
     *
     * A HATCH entity can be associative to a base geometry; this association is
     * not maintained nor verified by ezdxf. USE WITH CARE!
     */
    associate(path: AbstractBoundaryPath, entities: Iterable<DXFEntity>): void;
    /**
     * Set seed points, `points` is an iterable of (x, y)-tuples. All points in
     * OCS (`Hatch.dxf.elevation` is the Z value).
     */
    setSeedPoints(points: Iterable<readonly [number, number]>): void;
}
