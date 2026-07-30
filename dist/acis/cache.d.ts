import { Body, type EncodedData } from "./entities.js";
import type { DXFEntity } from "../entities/dxfentity.js";
export declare class AcisCache {
    private _entries;
    hits: number;
    misses: number;
    static hashData(data: EncodedData): number;
    get length(): number;
    getBodies(data: EncodedData): readonly Body[];
    fromDxfEntity(entity: DXFEntity): readonly Body[];
}
