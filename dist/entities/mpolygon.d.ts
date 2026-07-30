import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { RGB } from "../colors.js";
import { DXFPolygon } from "./polygon.js";
export declare const acdb_mpolygon: DefSubclass;
/** DXF MPOLYGON entity. */
export declare class MPolygon extends DXFPolygon {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    static LOAD_GROUP_CODES: Map<number, string | string[]>;
    preprocessExport(_tagwriter: AbstractTagWriter): boolean;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportDegeneratedLoops(tagwriter: AbstractTagWriter): void;
    exportGradient(tagwriter: AbstractTagWriter): void;
    /**
     * Set {@link MPolygon} to solid fill mode and removes all gradient and
     * pattern fill related data.
     */
    setSolidFill(color?: number, _style?: number, rgb?: RGB | null): void;
    /**
     * Set solid fill color as gradient of a single RGB color. This disables
     * pattern fill! (internal API)
     */
    setSolidRgbGradient(rgb: RGB): void;
}
