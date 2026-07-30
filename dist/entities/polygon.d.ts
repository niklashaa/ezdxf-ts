import { RGB } from "../colors.js";
import { Tags } from "../lldxf/tags.js";
import { Vec3 } from "../math/index.js";
import type { Matrix44 } from "../math/index.js";
import type { Auditor } from "../audit.js";
import type { HatchPatternType } from "../tools/pattern.js";
import { BoundaryPaths } from "./boundaryPaths.js";
import type { SubclassProcessor, DXFNamespace } from "./dxfns.js";
import { DXFGraphic } from "./dxfgfx.js";
import { Gradient } from "./gradient.js";
import { Pattern } from "./pattern.js";
import { type CopyStrategy } from "./copy.js";
export interface PolygonRenderImpls {
    triangulate(polygon: DXFPolygon, maxSagitta: number, minSegments: number): IterableIterator<readonly Vec3[]>;
    renderPatternLines(polygon: DXFPolygon): IterableIterator<readonly [Vec3, Vec3]>;
}
export declare function _registerPolygonRender(impls: PolygonRenderImpls): void;
/** Base class for the HATCH and the MPOLYGON entity. */
export declare abstract class DXFPolygon extends DXFGraphic {
    static LOAD_GROUP_CODES: ReadonlyMap<number, string | string[]>;
    paths: BoundaryPaths;
    pattern: Pattern | undefined;
    gradient: Gradient | undefined;
    seeds: Array<readonly [number, number]>;
    constructor();
    get LOAD_GROUP_CODES(): ReadonlyMap<number, string | string[]>;
    /** Copy paths, pattern, gradient, seeds. */
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadPaths(tags: Tags): Tags;
    loadPattern(tags: Tags): Tags;
    loadGradient(tags: Tags): Tags;
    loadSeeds(tags: Tags): Tags;
    /** `true` if entity has a solid fill. (read only) */
    get hasSolidFill(): boolean;
    /** `true` if entity has a pattern fill. (read only) */
    get hasPatternFill(): boolean;
    /**
     * `true` if entity has a gradient fill. A hatch with gradient fill has also a
     * solid fill. (read only)
     */
    get hasGradientData(): boolean;
    /**
     * Get the pattern fill background color as an {@link RGB}, or `null` if not
     * set.
     */
    getBgcolor(): RGB | null;
    /** Set the pattern fill background color as (r, g, b). */
    setBgcolor(rgb: RGB | readonly number[]): void;
    /** Delete the pattern fill background color. */
    delBgcolor(): void;
    /**
     * Sets the gradient fill mode and removes all pattern fill related data,
     * requires DXF R2004 or newer. A gradient filled hatch is also a solid filled
     * hatch.
     */
    setGradient(opts?: {
        color1?: RGB;
        color2?: RGB;
        rotation?: number;
        centered?: number;
        oneColor?: number;
        tint?: number;
        name?: string;
    }): void;
    /**
     * Sets the pattern fill mode and removes all gradient related data.
     *
     * The pattern definition should be designed for a scale factor 1 and a
     * rotation angle of 0 degrees.
     */
    setPatternFill(name: string, opts?: {
        color?: number;
        angle?: number;
        scale?: number;
        double?: number;
        style?: number;
        patternType?: number;
        definition?: HatchPatternType | null;
    }): void;
    /**
     * Setup pattern definition by a list of definition lines. The definition line
     * is a 4-tuple `(angle, base_point, offset, dash_length_items)`. The pattern
     * definition should be designed for a pattern scale factor of 1 and a pattern
     * rotation angle of 0.
     */
    setPatternDefinition(lines: HatchPatternType, factor?: number, angle?: number): void;
    /** Sets the pattern scale factor and scales the pattern definition. */
    setPatternScale(scale: number): void;
    /** Sets the pattern rotation angle and rotates the pattern definition. */
    setPatternAngle(angle: number): void;
    /** Transform entity by transformation matrix `m` inplace. */
    transform(m: Matrix44): this;
    /**
     * Triangulate the HATCH/MPOLYGON in OCS coordinates, elevation and offset is
     * applied to all vertices.
     *
     * @param maxSagitta maximum distance from the center of the curve to the
     *   center of the line segment between two approximation points to determine
     *   if a segment should be subdivided.
     * @param minSegments minimum segment count per Bézier curve
     */
    triangulate(maxSagitta: number, minSegments?: number): IterableIterator<readonly Vec3[]>;
    /** Yields the pattern lines in WCS coordinates. */
    renderPatternLines(): IterableIterator<readonly [Vec3, Vec3]>;
    abstract setSolidFill(color?: number, style?: number, rgb?: RGB | null): void;
    audit(auditor: Auditor): void;
}
