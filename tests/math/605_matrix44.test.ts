// Ported from ezdxf/tests/test_06_math/test_605_matrix44.py
// PORT: upstream parametrizes the `m44` fixture over [Matrix44, CMatrix44]
// (pure-Python + C-extension). Only the pure-Python impl is ported, so the
// fixture collapses to the single TS Matrix44 class.
import { describe, it, expect } from "vitest";
import {
  Matrix44,
  Vec2,
  Vec3,
  X_AXIS,
  Y_AXIS,
  Z_AXIS,
  ZeroDivisionError,
} from "../../src/math/index.js";
import { isClose } from "../../src/python.js";
import { expectApprox } from "../helpers.js";

// PORT: ezdxf.math.close_vectors — trivial helper defined in ezdxf/math/__init__
// (not part of the Matrix44 module); replicated locally to keep test coverage.
function closeVectors(
  a: Iterable<Vec2 | Vec3>,
  b: Iterable<Vec2 | Vec3 | readonly number[]>,
  relTol = 1e-9,
  absTol = 1e-12,
): boolean {
  const bi = [...b];
  let i = 0;
  for (const v of a) {
    if (!v.isclose(bi[i]!, relTol, absTol)) {
      return false;
    }
    i++;
  }
  return true;
}

// PORT: ezdxf.math.has_matrix_2d_stretching lives in construct2d.py (not yet
// ported); replicated locally so its two module-level tests keep running.
function hasMatrix2dStretching(m: Matrix44): boolean {
  const ux = m.transformDirection(X_AXIS);
  const uy = m.transformDirection(Y_AXIS);
  return !isClose(ux.magnitudeSquare, uy.magnitudeSquare);
}

// PORT: ezdxf.math.has_matrix_3d_stretching lives in construct3d.py (not yet
// ported); replicated locally so its two module-level tests keep running.
function hasMatrix3dStretching(m: Matrix44): boolean {
  const uxMagSqr = m.transformDirection(X_AXIS).magnitudeSquare;
  const uy = m.transformDirection(Y_AXIS);
  const uz = m.transformDirection(Z_AXIS);
  return (
    !isClose(uxMagSqr, uy.magnitudeSquare) ||
    !isClose(uxMagSqr, uz.magnitudeSquare)
  );
}

function diag(values: readonly number[]): Matrix44 {
  const m = new Matrix44();
  values.forEach((value, i) => {
    m.setItem(i, i, value);
  });
  return m;
}

function equalMatrix(m1: Matrix44, m2: Matrix44, absTol = 1e-9): boolean {
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      if (!isClose(m1.at(row, col), m2.at(row, col), 1e-9, absTol)) {
        return false;
      }
    }
  }
  return true;
}

describe("TestMatrix44", () => {
  it.each([0, 1, 2, 3])("default constructor: [%i, %i] == 1.0", (index) => {
    const matrix = new Matrix44();
    expect(matrix.at(index, index)).toBe(1.0);
  });

  it("numbers constructor", () => {
    const matrix = new Matrix44([
      0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15,
    ]);
    expect(matrix.getRow(0)).toEqual([0.0, 1.0, 2.0, 3.0]);
    expect(matrix.getRow(1)).toEqual([4.0, 5.0, 6.0, 7.0]);
    expect(matrix.getRow(2)).toEqual([8.0, 9.0, 10.0, 11.0]);
    expect(matrix.getRow(3)).toEqual([12.0, 13.0, 14.0, 15.0]);
  });

  it("row constructor", () => {
    const matrix = new Matrix44(
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [8, 9, 10, 11],
      [12, 13, 14, 15],
    );
    expect(matrix.getRow(0)).toEqual([0.0, 1.0, 2.0, 3.0]);
    expect(matrix.getRow(1)).toEqual([4.0, 5.0, 6.0, 7.0]);
    expect(matrix.getRow(2)).toEqual([8.0, 9.0, 10.0, 11.0]);
    expect(matrix.getRow(3)).toEqual([12.0, 13.0, 14.0, 15.0]);
  });

  it("invalid row constructor", () => {
    expect(
      () =>
        new Matrix44(
          [0, 1, 2, 3],
          [4, 5, 6, 7],
          [8, 9, 10, 11],
          [12, 13, 14, 15, 16],
        ),
    ).toThrow();
    expect(
      () =>
        new Matrix44([0, 1, 2, 3], [4, 5, 6, 7], [8, 9, 10, 11], [12, 13, 14]),
    ).toThrow();
  });

  it("invalid number constructor", () => {
    const range = (n: number): number[] => Array.from({ length: n }, (_, i) => i);
    expect(() => new Matrix44(range(17))).toThrow();
    expect(() => new Matrix44(range(15))).toThrow();
  });

  it.skip("get item does not support slicing (Python slice syntax has no TS equivalent)", () => {
    // m44()[:] raises TypeError in Python; there is no slice indexing in TS.
  });

  it("get item index error", () => {
    expect(() => new Matrix44().at(-1, -1)).toThrow(RangeError);
    expect(() => new Matrix44().at(0, 4)).toThrow(RangeError);
    expect(() => new Matrix44().at(1, -1)).toThrow(RangeError);
    expect(() => new Matrix44().at(4, 4)).toThrow(RangeError);
  });

  it.skip("set item does not support slicing (Python slice syntax has no TS equivalent)", () => {
    // m44()[:] = (1, 2) raises TypeError in Python; no slice indexing in TS.
  });

  it("set item index error", () => {
    expect(() => new Matrix44().setItem(-1, -1, 0)).toThrow(RangeError);
    expect(() => new Matrix44().setItem(4, 4, 0)).toThrow(RangeError);
  });

  it("iter", () => {
    const values = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    const matrix = new Matrix44(values);
    expect([...matrix]).toEqual(values);
  });

  it("copy", () => {
    const values = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
    const m1 = new Matrix44(values);
    const matrix = m1.copy();
    expect([...matrix]).toEqual(values);
  });

  it("get row index error", () => {
    expect(() => new Matrix44().getRow(-1)).toThrow(RangeError);
    expect(() => new Matrix44().getRow(4)).toThrow(RangeError);
  });

  it("set row", () => {
    const matrix = new Matrix44();
    matrix.setRow(0, [2.0, 3.0, 4.0, 5.0]);
    expect(matrix.getRow(0)).toEqual([2.0, 3.0, 4.0, 5.0]);
    matrix.setRow(1, [6.0, 7.0, 8.0, 9.0]);
    expect(matrix.getRow(1)).toEqual([6.0, 7.0, 8.0, 9.0]);
    matrix.setRow(2, [10.0, 11.0, 12.0, 13.0]);
    expect(matrix.getRow(2)).toEqual([10.0, 11.0, 12.0, 13.0]);
    matrix.setRow(3, [14.0, 15.0, 16.0, 17.0]);
    expect(matrix.getRow(3)).toEqual([14.0, 15.0, 16.0, 17.0]);
  });

  it("set row index error", () => {
    expect(() => new Matrix44().setRow(-1, [0])).toThrow(RangeError);
    expect(() => new Matrix44().setRow(4, [0])).toThrow(RangeError);
  });

  it("get col", () => {
    const matrix = new Matrix44();
    expect(matrix.getCol(0)).toEqual([1.0, 0.0, 0.0, 0.0]);
    expect(matrix.getCol(1)).toEqual([0.0, 1.0, 0.0, 0.0]);
    expect(matrix.getCol(2)).toEqual([0.0, 0.0, 1.0, 0.0]);
    expect(matrix.getCol(3)).toEqual([0.0, 0.0, 0.0, 1.0]);
  });

  it("get col index error", () => {
    expect(() => new Matrix44().getCol(-1)).toThrow(RangeError);
    expect(() => new Matrix44().getCol(4)).toThrow(RangeError);
  });

  it("set col", () => {
    const matrix = new Matrix44();
    matrix.setCol(0, [2.0, 3.0, 4.0, 5.0]);
    expect(matrix.getCol(0)).toEqual([2.0, 3.0, 4.0, 5.0]);
    matrix.setCol(1, [6.0, 7.0, 8.0, 9.0]);
    expect(matrix.getCol(1)).toEqual([6.0, 7.0, 8.0, 9.0]);
    matrix.setCol(2, [10.0, 11.0, 12.0, 13.0]);
    expect(matrix.getCol(2)).toEqual([10.0, 11.0, 12.0, 13.0]);
    matrix.setCol(3, [14.0, 15.0, 16.0, 17.0]);
    expect(matrix.getCol(3)).toEqual([14.0, 15.0, 16.0, 17.0]);
  });

  it("set col index error", () => {
    expect(() => new Matrix44().setCol(-1, [0])).toThrow(RangeError);
    expect(() => new Matrix44().setCol(4, [0])).toThrow(RangeError);
  });

  it("is orthogonal", () => {
    expect(new Matrix44().isOrthogonal).toBe(true);
  });

  it("is cartesian", () => {
    expect(new Matrix44().isCartesian).toBe(true);
  });

  it("translate", () => {
    const t = Matrix44.translate(10, 20, 30);
    const x = diag([1.0, 1.0, 1.0, 1.0]);
    x.setItem(3, 0, 10.0);
    x.setItem(3, 1, 20.0);
    x.setItem(3, 2, 30.0);
    expect(equalMatrix(t, x)).toBe(true);
  });

  it("scale", () => {
    const t = Matrix44.scale(10, 20, 30);
    const x = diag([10.0, 20.0, 30.0, 1.0]);
    expect(equalMatrix(t, x)).toBe(true);
  });

  it("x rotate", () => {
    const alpha = (25 * Math.PI) / 180;
    const t = Matrix44.xRotate(alpha);
    const x = diag([1.0, 1.0, 1.0, 1.0]);
    x.setItem(1, 1, Math.cos(alpha));
    x.setItem(2, 1, -Math.sin(alpha));
    x.setItem(1, 2, Math.sin(alpha));
    x.setItem(2, 2, Math.cos(alpha));
    expect(equalMatrix(t, x)).toBe(true);
  });

  it("y rotate", () => {
    const alpha = (25 * Math.PI) / 180;
    const t = Matrix44.yRotate(alpha);
    const x = diag([1.0, 1.0, 1.0, 1.0]);
    x.setItem(0, 0, Math.cos(alpha));
    x.setItem(2, 0, Math.sin(alpha));
    x.setItem(0, 2, -Math.sin(alpha));
    x.setItem(2, 2, Math.cos(alpha));
    expect(equalMatrix(t, x)).toBe(true);
  });

  it("z rotate", () => {
    const alpha = (25 * Math.PI) / 180;
    const t = Matrix44.zRotate(alpha);
    const x = diag([1.0, 1.0, 1.0, 1.0]);
    x.setItem(0, 0, Math.cos(alpha));
    x.setItem(1, 0, -Math.sin(alpha));
    x.setItem(0, 1, Math.sin(alpha));
    x.setItem(1, 1, Math.cos(alpha));
    expect(equalMatrix(t, x)).toBe(true);
  });

  it("chain", () => {
    const s = Matrix44.scale(10, 20, 30);
    const t = Matrix44.translate(10, 20, 30);

    const c = Matrix44.chain(s, t);
    const x = diag([10.0, 20.0, 30.0, 1.0]);
    x.setItem(3, 0, 10.0);
    x.setItem(3, 1, 20.0);
    x.setItem(3, 2, 30.0);
    expect(equalMatrix(c, x)).toBe(true);
  });

  it("chain2", () => {
    const s = Matrix44.scale(10, 20, 30);
    const t = Matrix44.translate(10, 20, 30);
    const r = Matrix44.axisRotate([0.0, 0.0, 1.0], Math.PI / 2);
    const points = [
      [23.0, 97.0, 0.5],
      [2.0, 7.0, 13.0],
    ];

    let p1 = [...s.transformVertices(points)];
    p1 = [...t.transformVertices(p1)];
    p1 = [...r.transformVertices(p1)];

    const c = Matrix44.chain(s, t, r);
    const p2 = [...c.transformVertices(points)];
    expect(closeVectors(p1, p2)).toBe(true);
  });

  it("transform", () => {
    const t = Matrix44.scale(2.0, 0.5, 1.0);
    const r = t.transform([10.0, 20.0, 30.0]);
    expect(r.isEqual([20.0, 10.0, 30.0])).toBe(true);
  });

  it("multiply", () => {
    const range16 = Array.from({ length: 16 }, (_, i) => i);
    const m1 = new Matrix44(range16);
    const m2 = new Matrix44(range16);
    let res = m1.mul(m2);
    const expected = new Matrix44(
      [56.0, 62.0, 68.0, 74.0],
      [152.0, 174.0, 196.0, 218.0],
      [248.0, 286.0, 324.0, 362.0],
      [344.0, 398.0, 452.0, 506.0],
    );
    expect(equalMatrix(res, expected)).toBe(true);
    // matmul (Python __matmul__)
    res = m1.matmul(m2);
    expect(equalMatrix(res, expected)).toBe(true);
  });

  it("transpose", () => {
    const matrix = new Matrix44(
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [8, 9, 10, 11],
      [12, 13, 14, 15],
    );
    matrix.transpose();
    expect(matrix.getRow(0)).toEqual([0.0, 4.0, 8.0, 12.0]);
    expect(matrix.getRow(1)).toEqual([1.0, 5.0, 9.0, 13.0]);
    expect(matrix.getRow(2)).toEqual([2.0, 6.0, 10.0, 14.0]);
    expect(matrix.getRow(3)).toEqual([3.0, 7.0, 11.0, 15.0]);
  });

  it("inverse error", () => {
    const m = new Matrix44(Array(16).fill(1));
    expect(() => m.inverse()).toThrow(ZeroDivisionError);
  });

  it("determinant", () => {
    const matrix = new Matrix44(
      [3, 1, 3, 3],
      [5, 5, 6, 7],
      [8, 9, 0, 11],
      [12, 14, 14, 15],
    );
    expectApprox(matrix.determinant(), 289);
  });

  it("axis rotate for axis normalization", () => {
    const m1 = Matrix44.axisRotate([0, 0, 1], 1.23);
    const m2 = Matrix44.axisRotate([0, 0, 0.5], 1.23);
    const a = [...m1];
    const b = [...m2];
    a.forEach((value, i) => {
      expect(isClose(value, b[i]!)).toBe(true);
    });
  });

  it("assign after initialized", () => {
    const matrix = new Matrix44();
    matrix.setItem(0, 0, 12);
    const matrix2 = new Matrix44();
    expect(matrix2.at(0, 0)).toBe(1);

    const values = Array.from({ length: 16 }, (_, i) => i);
    const matrix3 = new Matrix44(values);
    matrix3.setItem(0, 0, 12);
    expect(values[0]).toBe(0);
    expect(matrix3.at(0, 0)).toBe(12);
  });

  it.skip("picklable (relies on CPython pickle)", () => {
    // pickle.loads(pickle.dumps(matrix)) — CPython-only serialization.
  });

  it("shear xy", () => {
    const angle = Math.PI / 4;
    const matrix = Matrix44.shearXy(angle, -angle);
    expectApprox(matrix.at(0, 1), -1.0);
    expectApprox(matrix.at(1, 0), 1.0);
  });

  it("from 2d transformation", () => {
    const components = [2, 0, 0, 2, 10, 20];
    const matrix = Matrix44.from2dTransformation(components);
    expect(matrix.transform([1, 1]).isclose([12, 22])).toBe(true);
  });

  it.each([[[]], [[0, 1, 2, 3, 4]], [[0, 1, 2, 3, 4, 5, 6]]])(
    "from 2d transformation checks component count: %j",
    (components) => {
      expect(() => Matrix44.from2dTransformation(components)).toThrow();
    },
  );
});

it("has matrix 2d stretching", () => {
  // Note: Uniform scaling is not stretching in this context.
  expect(hasMatrix2dStretching(Matrix44.scale(1, 1, 1))).toBe(false);
  expect(hasMatrix2dStretching(Matrix44.scale(2, 2, 2))).toBe(false);
  expect(hasMatrix2dStretching(Matrix44.scale(1, 1, 2))).toBe(false); // ignore z-axis
  expect(hasMatrix2dStretching(Matrix44.scale(2, 1, 1))).toBe(true);
  expect(hasMatrix2dStretching(Matrix44.scale(1, 2, 1))).toBe(true);
});

it("has matrix 3d stretching", () => {
  // Note: Uniform scaling is not stretching in this context.
  expect(hasMatrix3dStretching(Matrix44.scale(1, 1, 1))).toBe(false);
  expect(hasMatrix3dStretching(Matrix44.scale(2, 2, 2))).toBe(false);
  expect(hasMatrix3dStretching(Matrix44.scale(2, 1, 1))).toBe(true);
  expect(hasMatrix3dStretching(Matrix44.scale(1, 2, 1))).toBe(true);
  expect(hasMatrix3dStretching(Matrix44.scale(1, 1, 2))).toBe(true);
});

describe("TestFast2dTransform", () => {
  it("fast translate", () => {
    const m = Matrix44.translate(10, 20, 0);
    const points = [...m.fast2dTransform([[0, 0], [1, 1, 1]])];
    expect(points[0]!.isclose([10, 20])).toBe(true);
    expect(points[1]!.isclose([11, 21])).toBe(true);
  });

  it("fast z rotate", () => {
    const m = Matrix44.zRotate((90 * Math.PI) / 180);
    const points = [...m.fast2dTransform([[10, 0], [0, 10, 1]])];
    expect(points[0]!.isclose([0, 10])).toBe(true);
    expect(points[1]!.isclose([-10, 0])).toBe(true);
  });

  it("fast scale", () => {
    const m = Matrix44.scale(2, 3, 4);
    const points = [...m.fast2dTransform([[10, 10], [-20, -20, 1]])];
    expect(points[0]!.isclose([20, 30])).toBe(true);
    expect(points[1]!.isclose([-40, -60])).toBe(true);
  });

  it("fast scale rotate translate", () => {
    const m = Matrix44.scale(2, 3, 4)
      .matmul(Matrix44.zRotate((90 * Math.PI) / 180))
      .matmul(Matrix44.translate(10, 20, 0));
    const points = [
      [10, 10],
      [-20, -20, 1],
    ];
    const res3d = [...m.transformVertices(points)];
    const res2d = [...m.fast2dTransform(points)];

    expect(res2d[0]!.isclose(res3d[0]!)).toBe(true);
    expect(res2d[1]!.isclose(res3d[1]!)).toBe(true);
  });
});

describe("TestTransformArrayInplace", () => {
  it("ndim 2", () => {
    const points = [
      [23.0, 97.0],
      [2.0, 7.0],
    ];
    const s = Matrix44.scale(10, 20, 1);
    const t = Matrix44.translate(10, 20, 0);
    const r = Matrix44.zRotate(Math.PI / 2);
    const m = Matrix44.chain(s, r, t);
    const array = points.map((p) => [...p]);

    const control = [...m.fast2dTransform(points)];
    m.transformArrayInplace(array, 2);
    expect(closeVectors(control, array)).toBe(true);
  });

  it("ndim 3", () => {
    const points = [
      [23.0, 97.0, 0.5],
      [2.0, 7.0, 13.0],
    ];
    const s = Matrix44.scale(10, 20, 30);
    const t = Matrix44.translate(10, 20, 30);
    const r = Matrix44.zRotate(Math.PI / 2);
    const m = Matrix44.chain(s, r, t);
    const array = points.map((p) => [...p]);

    const control = [...m.transformVertices(points)];
    m.transformArrayInplace(array, 3);
    expect(closeVectors(control, array)).toBe(true);
  });
});
