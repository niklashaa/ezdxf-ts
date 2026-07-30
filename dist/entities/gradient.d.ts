import { RGB } from "../colors.js";
import { Tags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const GRADIENT_CODES: ReadonlySet<number>;
export declare enum GradientType {
    NONE = 0,
    LINEAR = 1,
    CYLINDER = 2,
    INVCYLINDER = 3,
    SPHERICAL = 4,
    INVSPHERICAL = 5,
    HEMISPHERICAL = 6,
    INVHEMISPHERICAL = 7,
    CURVED = 8,
    INVCURVED = 9
}
export declare class Gradient {
    kind: number;
    number_of_colors: number;
    color1: RGB;
    aci1: number | undefined;
    color2: RGB;
    aci2: number | undefined;
    one_color: number;
    rotation: number;
    centered: number;
    tint: number;
    name: string;
    constructor(kind?: number, num?: number, type?: GradientType);
    /** PORT: `copy.deepcopy` — RGB values are immutable and may be shared. */
    clone(): Gradient;
    static loadTags(tags: Tags): Gradient;
    exportDxf(tagwriter: AbstractTagWriter): void;
}
