import { transformEntityByBlockref } from "../transform.js";
export class TemporaryTransformation {
    _matrix = null;
    getMatrix() {
        return this._matrix;
    }
    setMatrix(m) {
        this._matrix = m;
    }
    addMatrix(m) {
        const matrix = this.getMatrix();
        if (matrix !== null) {
            m = matrix.matmul(m);
        }
        this.setMatrix(m);
    }
}
export class TransformByBlockReference extends TemporaryTransformation {
    applyTransformation(entity) {
        const m = this.getMatrix();
        if (m === null) {
            return false;
        }
        if (transformEntityByBlockref(entity, m)) {
            this.setMatrix(null);
            return true;
        }
        return false;
    }
    copy() {
        const clone = new TransformByBlockReference();
        clone._matrix = this._matrix;
        return clone;
    }
}
