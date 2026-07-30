import { DXFVertex, DXFTag } from "./types.js";
export declare function SingleValue(value: string | number, code?: number): DXFTag;
export declare function Point2D(value: Iterable<number>): DXFVertex;
export declare function Point3D(value: Iterable<number>): DXFVertex;
/**
 * PORT: upstream `HeaderVarDef` is a `typing.NamedTuple`. Modelled here as a
 * class with named fields; `factory` is any callable and `default` is optional.
 */
export declare class HeaderVarDef {
    readonly name: string;
    readonly code: number;
    readonly factory: (value: unknown) => unknown;
    readonly mindxf: string;
    readonly maxdxf: string;
    readonly priority: number;
    readonly default: unknown;
    constructor(name: string, code: number, factory: (value: unknown) => unknown, mindxf: string, maxdxf: string, priority: number, defaultValue?: unknown);
}
