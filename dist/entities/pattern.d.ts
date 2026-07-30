import { Tags } from "../lldxf/tags.js";
import { Vec2 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare class Pattern {
    lines: PatternLine[];
    constructor(lines?: Iterable<PatternLine>);
    /** PORT: `copy.deepcopy` — deep-copies each pattern line. */
    clone(): Pattern;
    static loadTags(tags: Tags): Pattern;
    /** Delete all pattern definition lines. */
    clear(): void;
    /**
     * Create a new pattern definition line and add the line to the
     * {@link Pattern.lines} attribute.
     */
    addLine(angle?: number, basePoint?: UVec, offset?: UVec, dashLengthItems?: Iterable<number>): void;
    exportDxf(tagwriter: AbstractTagWriter, force?: boolean): void;
    toString(): string;
    asList(): Array<[number, Vec2, Vec2, number[]]>;
    /**
     * Scale and rotate pattern.
     *
     * Be careful, this changes the base pattern definition, maybe better use
     * {@link DXFPolygon.setPatternScale} or {@link DXFPolygon.setPatternAngle}.
     *
     * @param factor scaling factor
     * @param angle rotation angle in degrees
     */
    scale(factor?: number, angle?: number): void;
}
export declare class PatternLine {
    angle: number;
    base_point: Vec2;
    offset: Vec2;
    dash_length_items: number[];
    constructor(angle?: number, basePoint?: UVec, offset?: UVec, dashLengthItems?: Iterable<number>);
    /** PORT: `copy.deepcopy` — Vec2 is immutable; the dash list is copied. */
    clone(): PatternLine;
    static loadTags(tags: Tags): PatternLine;
    exportDxf(tagwriter: AbstractTagWriter): void;
    toString(): string;
    asList(): [number, Vec2, Vec2, number[]];
}
