import type { Matrix44 } from "../math/index.js";
import type { DXFEntity } from "./dxfentity.js";
export declare abstract class TemporaryTransformation {
    protected _matrix: Matrix44 | null;
    getMatrix(): Matrix44 | null;
    setMatrix(m: Matrix44 | null): void;
    addMatrix(m: Matrix44): void;
    abstract copy(): TemporaryTransformation;
    abstract applyTransformation(entity: DXFEntity): boolean;
}
export declare class TransformByBlockReference extends TemporaryTransformation {
    applyTransformation(entity: DXFEntity): boolean;
    copy(): TransformByBlockReference;
}
