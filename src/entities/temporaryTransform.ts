// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/temporary_transform.py — the abstract
// `TemporaryTransformation` and the concrete `TransformByBlockReference`.
// See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `abc.ABC` + `@abc.abstractmethod` → an abstract TS class with abstract
//   methods; instances are never created directly.
// * Python `matrix @ m` (Matrix44 matmul) → `matrix.matmul(m)`.
// * `apply_transformation` lazily imports `transform_entity_by_blockref` from
//   ../transform.js (mirrors upstream's function-local import to avoid a
//   circular module-init dependency). The static import is safe because the
//   binding is only used at call time.
import type { Matrix44 } from "../math/index.js";
import type { DXFEntity } from "./dxfentity.js";
import { transformEntityByBlockref } from "../transform.js";

export abstract class TemporaryTransformation {
  protected _matrix: Matrix44 | null = null;

  getMatrix(): Matrix44 | null {
    return this._matrix;
  }

  setMatrix(m: Matrix44 | null): void {
    this._matrix = m;
  }

  addMatrix(m: Matrix44): void {
    const matrix = this.getMatrix();
    if (matrix !== null) {
      m = matrix.matmul(m);
    }
    this.setMatrix(m);
  }

  abstract copy(): TemporaryTransformation;

  abstract applyTransformation(entity: DXFEntity): boolean;
}

export class TransformByBlockReference extends TemporaryTransformation {
  applyTransformation(entity: DXFEntity): boolean {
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

  copy(): TransformByBlockReference {
    const clone = new TransformByBlockReference();
    clone._matrix = this._matrix;
    return clone;
  }
}
