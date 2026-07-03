// Port of upstream/tests/test_05_tools/test_539_npshapes.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License

import { describe, it, expect, beforeEach } from "vitest";
import { NumpyPoints2d, NumpyPath2d, NumpyPoints3d } from "../../src/npshapes.js";
import {
  Matrix44,
  BoundingBox2d,
  closeVectors,
  Vec2,
  Vec3,
  hasClockwiseOrientation,
} from "../../src/math/index.js";
import {
  Command,
  fromVertices,
  Path,
  makeVertexIndex,
  Curve3To,
  Curve4To,
} from "../../src/path/index.js";
import * as forms from "../../src/render/forms.js";

describe("TestNumpyPoints2d", () => {
  const points = (): Vec2[] =>
    Vec2.list([
      [1, 2],
      [7, 4],
      [4, 7],
      [0, 1],
    ]);

  it("conversion", () => {
    const pl = new NumpyPoints2d(points());
    expect(pl.length).toBe(points().length);
    expect(closeVectors(pl.vertices(), points())).toBe(true);
  });

  it("extents", () => {
    const pl = new NumpyPoints2d(points());
    const [extmin, extmax] = pl.extents();
    expect(extmin.isclose([0, 1])).toBe(true);
    expect(extmax.isclose([7, 7])).toBe(true);
  });

  it("transform inplace", () => {
    const m = Matrix44.translate(7, 8, 0);
    const tPts = [...m.fast2dTransform(points())];
    const pl = new NumpyPoints2d(points());
    pl.transformInplace(m);
    expect(closeVectors(pl.vertices(), tPts)).toBe(true);
  });

  it("to tuples", () => {
    const pl = new NumpyPoints2d(points());
    const vertices = pl.toTuples();
    expect(Array.isArray(vertices)).toBe(true);
    expect(vertices.length).toBe(points().length);
    expect(vertices[0]!.length).toBe(2);
  });

  it("to list", () => {
    const pl = new NumpyPoints2d(points());
    const vertices = pl.toList();
    expect(Array.isArray(vertices)).toBe(true);
    expect(vertices.length).toBe(points().length);
    expect(vertices[0]!.length).toBe(2);
  });
});

describe("TestNumpyPoints3d", () => {
  const points = (): Vec3[] =>
    Vec3.list([
      [1, 2, 3],
      [7, 4, 3],
      [4, 7, 9],
      [0, 1, 3],
    ]);

  it("conversion", () => {
    const pl = new NumpyPoints3d(points());
    expect(pl.length).toBe(points().length);
    expect(closeVectors(pl.vertices(), points())).toBe(true);
  });

  it("extents", () => {
    const pl = new NumpyPoints3d(points());
    const [extmin, extmax] = pl.extents();
    expect(extmin.isclose([0, 1, 3])).toBe(true);
    expect(extmax.isclose([7, 7, 9])).toBe(true);
  });

  it("transform inplace", () => {
    const m = Matrix44.translate(7, 8, 0);
    const tPts = [...m.transformVertices(points())];
    const pl = new NumpyPoints3d(points());
    pl.transformInplace(m);
    expect(closeVectors(pl.vertices(), tPts)).toBe(true);
  });
});

describe("TestNumpyPath2d", () => {
  const makePath = (): Path => {
    const p = new Path([1, 2]);
    p.lineTo([7, 4]);
    p.curve3To([4, 7], [0, 1]);
    p.moveTo([10, 0]);
    p.curve4To([15, 7], [13, 3], [14, 5]);
    return p;
  };

  it("clone", () => {
    const npPath = new NumpyPath2d(makePath());
    const clone = npPath.clone().toPath();
    expect(closeVectors(clone.controlVertices(), makePath().controlVertices())).toBe(true);
    expect(clone.commandCodes()).toEqual(makePath().commandCodes());
  });

  it("start point", () => {
    expect(makePath().start.isclose([1, 2])).toBe(true);
  });

  it("end point", () => {
    expect(makePath().end.isclose([15, 7])).toBe(true);
  });

  it("has subpaths", () => {
    expect(new NumpyPath2d(makePath()).hasSubPaths).toBe(true);
  });

  it("has no subpaths", () => {
    expect(new NumpyPath2d(new Path([1, 2])).hasSubPaths).toBe(false);
  });

  it("to path 2d", () => {
    const npPath = new NumpyPath2d(makePath());
    expect(npPath.length).toBe(makePath().length);

    const path = npPath.toPath();
    expect(path.length).toBe(4);
    expect(path.start.isclose([1, 2])).toBe(true);
    expect(path.end.isclose([15, 7])).toBe(true);

    const cmds = [...path.commands()];
    expect(cmds[0]!.type).toBe(Command.LINE_TO);
    expect(cmds[0]!.end.isclose([7, 4])).toBe(true);

    expect(cmds[1]!.type).toBe(Command.CURVE3_TO);
    expect(cmds[1]!.end.isclose([4, 7])).toBe(true);
    expect((cmds[1] as Curve3To).ctrl.isclose([0, 1])).toBe(true);

    expect(cmds[2]!.type).toBe(Command.MOVE_TO);
    expect(cmds[2]!.end.isclose([10, 0])).toBe(true);

    expect(cmds[3]!.type).toBe(Command.CURVE4_TO);
    expect(cmds[3]!.end.isclose([15, 7])).toBe(true);
    expect((cmds[3] as Curve4To).ctrl1.isclose([13, 3])).toBe(true);
    expect((cmds[3] as Curve4To).ctrl2.isclose([14, 5])).toBe(true);
  });

  it("extents", () => {
    const npPath = new NumpyPath2d(makePath());
    const [extmin, extmax] = npPath.extents();
    const box = new BoundingBox2d(makePath().controlVertices());
    expect(extmin.isclose(box.extmin)).toBe(true);
    expect(extmax.isclose(box.extmax)).toBe(true);
  });

  it("transform", () => {
    const m = Matrix44.scale(2, 3, 1).matmul(Matrix44.translate(-2, 10, 0));
    const npPath = new NumpyPath2d(makePath());
    npPath.transformInplace(m);
    expect(
      closeVectors(npPath.vertices(), makePath().transform(m).controlVertices()),
    ).toBe(true);
  });

  it("start point only path", () => {
    const p = new NumpyPath2d(new Path([10, 20]));
    expect(p.start.isclose([10, 20])).toBe(true);
    expect(p.toPath().start.isclose([10, 20])).toBe(true);
  });

  it("from empty path", () => {
    const p = new NumpyPath2d(new Path());
    expect(p.length).toBe(0);
    expect(p.start.isclose([0, 0])).toBe(true);
    expect(p.end.isclose([0, 0])).toBe(true);
    expect(p.toPath().start.isclose([0, 0])).toBe(true);
  });

  it("create empty path from none", () => {
    const p = new NumpyPath2d(null);
    expect(p.length).toBe(0);
    expect(() => p.start).toThrow(RangeError);
    expect(() => p.end).toThrow(RangeError);
    expect(p.toPath().start.isclose([0, 0])).toBe(true);
  });
});

const first = (): NumpyPath2d => {
  const p = new Path();
  p.lineTo([10, 0]);
  return new NumpyPath2d(p);
};
const second = (): NumpyPath2d => {
  const p = new Path([10, 0]);
  p.lineTo([20, 0]);
  return new NumpyPath2d(p);
};
const third = (): NumpyPath2d => {
  const p = new Path([20, 0]);
  p.lineTo([30, 0]);
  return new NumpyPath2d(p);
};
const curve3 = (): NumpyPath2d => {
  const p = new Path([0, 0]);
  p.curve3To([10, 0], [5, 3]);
  return new NumpyPath2d(p);
};
const curve4 = (): NumpyPath2d => {
  const p = new Path([10, 0]);
  p.curve4To([20, 0], [13, -3], [17, 3]);
  return new NumpyPath2d(p);
};

describe("TestNumpyPath2dExtend", () => {
  it("extend empty path", () => {
    const empty = new NumpyPath2d(null);
    empty.extend([second()]);
    expect(empty.length).toBe(1);
    expect(empty.start.isclose([10, 0])).toBe(true);
    expect(empty.end.isclose([20, 0])).toBe(true);
  });

  it("extend by empty path", () => {
    const f = first();
    f.extend([new NumpyPath2d(null)]);
    expect(f.length).toBe(1);
    expect(f.start.isclose([0, 0])).toBe(true);
    expect(f.end.isclose([10, 0])).toBe(true);
  });

  it("extend by empty 2d path", () => {
    const f = first();
    const empty = new Path(new Vec2(7, 7)); // has no drawing commands
    f.extend([new NumpyPath2d(empty)]);
    expect(f.length).toBe(1);
    expect(f.start.isclose([0, 0])).toBe(true);
    expect(f.end.isclose([10, 0])).toBe(true);
  });

  it("extend by empty list", () => {
    const f = first();
    f.extend([]);
    expect(f.length).toBe(1);
    expect(f.start.isclose([0, 0])).toBe(true);
    expect(f.end.isclose([10, 0])).toBe(true);
  });

  it("concatenate adjacent paths", () => {
    const base = NumpyPath2d.concatenate([first(), second()]);
    expect(base.commandCodes()).toEqual([1, 1]);
    expect(base.start.isclose([0, 0])).toBe(true);
    expect(base.end.isclose([20, 0])).toBe(true);
  });

  it("concatenate separated paths", () => {
    const base = NumpyPath2d.concatenate([first(), third()]);
    expect(base.hasSubPaths).toBe(true);
    expect(base.commandCodes()).toEqual([1, 4, 1]);
    const vertices = base.vertices();
    expect(vertices.length).toBe(4);
    expect(vertices[0]!.isclose([0, 0])).toBe(true);
    expect(vertices[1]!.isclose([10, 0])).toBe(true);
    expect(vertices[2]!.isclose([20, 0])).toBe(true);
    expect(vertices[3]!.isclose([30, 0])).toBe(true);
  });

  it("concatenate all paths", () => {
    const base = NumpyPath2d.concatenate([first(), second(), third()]);
    expect(base.commandCodes()).toEqual([1, 1, 1]);
    const vertices = base.vertices();
    expect(vertices.length).toBe(4);
    expect(vertices[0]!.isclose([0, 0])).toBe(true);
    expect(vertices[3]!.isclose([30, 0])).toBe(true);
  });

  it("concatenate curves", () => {
    const base = NumpyPath2d.concatenate([curve3(), curve4()]);
    expect(base.commandCodes()).toEqual([2, 3]);
    const vertices = base.vertices();
    expect(vertices.length).toBe(6);
    expect(vertices[0]!.isclose([0, 0])).toBe(true);
    expect(vertices[1]!.isclose([5, 3])).toBe(true);
    expect(vertices[2]!.isclose([10, 0])).toBe(true);
    expect(vertices[3]!.isclose([13, -3])).toBe(true);
    expect(vertices[4]!.isclose([17, 3])).toBe(true);
    expect(vertices[5]!.isclose([20, 0])).toBe(true);
  });

  it("concatenate empty list returns empty path", () => {
    const base = NumpyPath2d.concatenate([]);
    expect(base.commandCodes()).toEqual([]);
    expect(base.vertices()).toEqual([]);
    expect(() => base.start).toThrow(RangeError);
    expect(() => base.end).toThrow(RangeError);
  });
});

describe("TestSubPaths", () => {
  it("empty path", () => {
    expect(new NumpyPath2d(null).subPaths().length).toBe(0);
  });

  it("single path", () => {
    const f = first();
    const paths = f.subPaths();
    expect(paths.length).toBe(1);
    expect(paths[0]).toBe(f);
  });

  it("multipath of two", () => {
    const multiPath = NumpyPath2d.concatenate([first(), third()]);
    const paths = multiPath.subPaths();
    expect(paths.length).toBe(2);
    for (const p of paths) {
      expect(p.commandCodes()).toEqual([1]);
    }
    const [f, s] = paths;
    let vertices = f!.vertices();
    expect(vertices.length).toBe(2);
    expect(vertices[0]!.isclose([0, 0])).toBe(true);
    expect(vertices[1]!.isclose([10, 0])).toBe(true);
    vertices = s!.vertices();
    expect(vertices[0]!.isclose([20, 0])).toBe(true);
    expect(vertices[1]!.isclose([30, 0])).toBe(true);
  });

  it("multipath with curve3", () => {
    const multiPath = NumpyPath2d.concatenate([first(), curve3(), third()]);
    const paths = multiPath.subPaths();
    expect(paths.length).toBe(3);
    const [f, s, t] = paths;
    expect(f!.commandCodes()).toEqual([1]);
    expect(s!.commandCodes()).toEqual([2]);
    expect(t!.commandCodes()).toEqual([1]);

    let vertices = s!.vertices();
    expect(vertices.length).toBe(3);
    expect(vertices[0]!.isclose([0, 0])).toBe(true);
    expect(vertices[1]!.isclose([5, 3])).toBe(true);
    expect(vertices[2]!.isclose([10, 0])).toBe(true);
    vertices = t!.vertices();
    expect(vertices[0]!.isclose([20, 0])).toBe(true);
  });

  it("multipath with curve4", () => {
    const multiPath = NumpyPath2d.concatenate([curve4(), third(), first()]);
    const paths = multiPath.subPaths();
    expect(paths.length).toBe(2);
    const [f, s] = paths;
    expect(f!.commandCodes()).toEqual([3, 1]);
    expect(s!.commandCodes()).toEqual([1]);

    const vertices = f!.vertices();
    expect(vertices.length).toBe(5);
    expect(vertices[0]!.isclose([10, 0])).toBe(true);
    expect(vertices[1]!.isclose([13, -3])).toBe(true);
    expect(vertices[2]!.isclose([17, 3])).toBe(true);
    expect(vertices[3]!.isclose([20, 0])).toBe(true);
    expect(vertices[4]!.isclose([30, 0])).toBe(true);
  });

  it("sub paths are reversible", () => {
    const multiPath = NumpyPath2d.concatenate([first(), third()]);
    const paths = multiPath.subPaths();
    const [f] = paths;
    f!.reverse();
    const vertices = f!.vertices();
    expect(vertices[0]!.isclose([10, 0])).toBe(true);
    expect(vertices[1]!.isclose([0, 0])).toBe(true);
  });
});

it("path conversion methods", () => {
  const sourcePath = fromVertices([...forms.circle(32)]);
  const p0 = new Path([2, 0]);
  p0.curve3To([3, 0], [2.5, 1]);
  sourcePath.extendMultiPath(p0);
  // PORT: upstream passes the tuple (5, 0) as the truthy `close` flag here.
  const p1 = fromVertices([...forms.translate(forms.circle(32))], true);
  sourcePath.extendMultiPath(p1);
  expect(sourcePath.hasSubPaths).toBe(true);
  expect(sourcePath.hasCurves).toBe(true);
  expect(sourcePath.hasLines).toBe(true);

  const convertedPath = new NumpyPath2d(sourcePath).toPath();
  expect(convertedPath.hasSubPaths).toBe(true);
  expect(convertedPath.hasCurves).toBe(true);
  expect(convertedPath.hasLines).toBe(true);

  expect(sourcePath.start.isclose(convertedPath.start)).toBe(true);
  expect(sourcePath.end.isclose(convertedPath.end)).toBe(true);
  expect(sourcePath.commandCodes()).toEqual(convertedPath.commandCodes());
  const cv0 = sourcePath.controlVertices();
  const cv1 = convertedPath.controlVertices();
  expect(cv0.length).toBe(cv1.length);
  expect(closeVectors(cv0, cv1)).toBe(true);
  // PORT: upstream compares the private _start_index; here compare the same
  // vertex-index derived from the (equal) command codes.
  expect(makeVertexIndex(sourcePath.commandCodes())).toEqual(
    makeVertexIndex(convertedPath.commandCodes()),
  );
});

describe("flatten path", () => {
  const p1 = (): Path => {
    const path = new Path();
    path.lineTo([2, 0]);
    path.curve4To([4, 0], [2, 1], [4, 1]);
    path.curve3To([6, 0], [5, -1]);
    return path;
  };

  it("flatten path", () => {
    const p2 = new NumpyPath2d(p1());
    const v1 = [...p1().flattening(0.01)];
    const v2 = [...p2.flattening(0.01)];
    expect(closeVectors(v1, v2)).toBe(true);
  });
});

describe("TestReversePath", () => {
  const p1 = (): Path => {
    const path = new Path();
    path.lineTo([2, 0]);
    path.curve4To([4, 0], [2, 1], [4, 1]);
    path.curve3To([6, 0], [5, -1]);
    return path;
  };

  it("reversing empty path", () => {
    const p = new NumpyPath2d(null);
    p.reverse();
    expect(p.length).toBe(0);
  });

  it("reversing one line", () => {
    const p = new Path();
    p.lineTo([1, 0]);
    const p2 = new NumpyPath2d(p).reverse();
    expect(
      closeVectors(p2.controlVertices(), [
        [1, 0],
        [0, 0],
      ]),
    ).toBe(true);
  });

  it("reversing one curve3", () => {
    const p = new Path();
    p.curve3To([3, 0], [1.5, 1]);
    const p2 = new NumpyPath2d(p).reverse();
    expect(
      closeVectors(p2.controlVertices(), [
        [3, 0],
        [1.5, 1],
        [0, 0],
      ]),
    ).toBe(true);
  });

  it("reversing one curve4", () => {
    const p = new Path();
    p.curve4To([3, 0], [1, 1], [2, 1]);
    const p2 = new NumpyPath2d(p).reverse();
    expect(
      closeVectors(p2.controlVertices(), [
        [3, 0],
        [2, 1],
        [1, 1],
        [0, 0],
      ]),
    ).toBe(true);
  });

  it("reversing path ctrl vertices", () => {
    const p2 = new NumpyPath2d(p1()).reverse();
    const rev = [...p1().controlVertices()].reverse();
    expect(closeVectors(p2.controlVertices(), rev)).toBe(true);
  });

  it("reversing flattened path", () => {
    const p2 = new NumpyPath2d(p1());
    p2.reverse();
    const v1 = [...p1().flattening(0.01)];
    const v2 = [...p2.flattening(0.01)].reverse();
    expect(closeVectors(v1, v2)).toBe(true);
  });

  it("reversing multi path", () => {
    const p = new Path();
    p.lineTo([1, 0, 0]);
    p.moveTo([2, 0, 0]);
    p.lineTo([3, 0, 0]);
    const r = new NumpyPath2d(p).reverse();
    expect(r.hasSubPaths).toBe(true);
    expect(r.length).toBe(3);
    expect(r.commandCodes()).toEqual([1, 4, 1]);
    expect(r.start.isclose([3, 0])).toBe(true);
    expect(r.end.isclose([0, 0])).toBe(true);
  });

  it("reversing multi path with a move_to cmd at the end", () => {
    const p = new Path();
    p.lineTo([1, 0, 0]);
    p.moveTo([2, 0, 0]);
    const r = new NumpyPath2d(p).reverse();
    expect(r.length).toBe(1);
    expect(r.commandCodes()).toEqual([1]);
    expect(r.start.isclose([1, 0])).toBe(true);
    expect(r.end.isclose([0, 0])).toBe(true);
    expect(r.hasSubPaths).toBe(false);
  });

  it("has clockwise orientation", () => {
    expect(new NumpyPath2d(p1()).hasClockwiseOrientation()).toBe(true);
  });

  it("has counter clockwise orientation", () => {
    expect(new NumpyPath2d(p1()).reverse().hasClockwiseOrientation()).toBe(false);
  });

  it("cw and ccw orientation", () => {
    const p2 = new NumpyPath2d(p1());
    expect(hasClockwiseOrientation(p2.clockwise().controlVertices())).toBe(true);
    expect(hasClockwiseOrientation(p2.counterClockwise().controlVertices())).toBe(false);
  });
});

it("clockwise orientation of implicit closed path", () => {
  const p2 = new NumpyPath2d(
    fromVertices([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]),
  );
  expect(p2.hasClockwiseOrientation()).toBe(false);
});

it("clockwise orientation of explicit closed path", () => {
  const p2 = new NumpyPath2d(
    fromVertices(
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      true,
    ),
  );
  expect(p2.hasClockwiseOrientation()).toBe(false);
});

it("counter clockwise orientation of implicit closed path", () => {
  const p2 = new NumpyPath2d(
    fromVertices([
      [0, 10],
      [10, 10],
      [10, 0],
      [0, 0],
    ]),
  );
  expect(p2.hasClockwiseOrientation()).toBe(true);
});

it("counter clockwise orientation of explicit closed path", () => {
  const p2 = new NumpyPath2d(
    fromVertices(
      [
        [0, 10],
        [10, 10],
        [10, 0],
        [0, 0],
      ],
      true,
    ),
  );
  expect(p2.hasClockwiseOrientation()).toBe(true);
});

// silence unused import in case a future edit drops the only user
void beforeEach;
