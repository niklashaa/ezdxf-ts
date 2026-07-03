//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/backend.py
//
// Page coordinates are always plot units:
// 1 plot unit (plu) = 0.025mm; 40 plu = 1mm; 1016 plu = 1 inch; 3.39 plu = 1 dot @300 dpi
// positive x-axis is horizontal from left to right
// positive y-axis is vertical from bottom to top

import { luminance } from "../../colors.js";
import { NumpyPath2d, NumpyPoints2d } from "../../npshapes.js";
import {
  Vec2,
  Path,
  BoundingBox2d,
  Matrix44,
} from "./deps.js";
import { Properties, Pen } from "./properties.js";

/** Abstract base class for implementing a low level output backend. */
export abstract class Backend {
  /**
   * Draws a polyline from a sequence `points`. The input coordinates are page
   * coordinates in plot units. The `points` sequence can contain 0 or more
   * points!
   */
  abstract drawPolyline(properties: Properties, points: readonly Vec2[]): void;

  /**
   * Draws filled or outline paths from the sequence of `paths`. The input
   * coordinates are page coordinates in plot units. Draws outline paths if
   * `filled` is false and filled paths otherwise.
   */
  abstract drawPaths(
    properties: Properties,
    paths: readonly Path[],
    filled: boolean,
  ): void;
}

export enum RecordType {
  POLYLINE = 1,
  FILLED_PATHS = 2,
  OUTLINE_PATHS = 3,
}

export class DataRecord {
  constructor(
    readonly type: RecordType,
    readonly propertyHash: string,
    public data: NumpyPoints2d | NumpyPath2d[],
  ) {}
}

/** The `Recorder` class records the output of the `Plotter` class. */
export class Recorder extends Backend {
  private _records: DataRecord[] = [];
  private _properties: Map<string, Properties> = new Map();
  private _pens: Pen[] = [];

  /**
   * Returns a `Player` instance with the original recordings. Make a copy of
   * this player to protect the original recordings from being modified.
   */
  player(): Player {
    return new Player(this._records, this._properties);
  }

  override drawPolyline(properties: Properties, points: readonly Vec2[]): void {
    this.store(RecordType.POLYLINE, properties, new NumpyPoints2d(points));
  }

  override drawPaths(
    properties: Properties,
    paths: readonly Path[],
    filled: boolean,
  ): void {
    const data = paths.map((p) => new NumpyPath2d(p));
    const recordType = filled ? RecordType.FILLED_PATHS : RecordType.OUTLINE_PATHS;
    this.store(recordType, properties, data);
  }

  store(
    recordType: RecordType,
    properties: Properties,
    args: NumpyPoints2d | NumpyPath2d[],
  ): void {
    const propHash = properties.hash();
    if (!this._properties.has(propHash)) {
      this._properties.set(propHash, properties.copy());
    }
    this._records.push(new DataRecord(recordType, propHash, args));
    if (this._pens.length !== properties.penTable.size) {
      this._pens = [...properties.penTable.values()];
    }
  }
}

/**
 * This class replays the recordings of the `Recorder` class on another backend.
 * The class can modify the recorded output.
 */
export class Player {
  private _records: DataRecord[];
  private _properties: Map<string, Properties>;
  private _bbox = new BoundingBox2d();

  constructor(records: DataRecord[], properties: Map<string, Properties>) {
    this._records = records;
    this._properties = properties;
  }

  /** Returns a new `Player` instance with a copy of recordings. */
  copy(): Player {
    const records = this._records.map(
      (r) =>
        new DataRecord(
          r.type,
          r.propertyHash,
          Array.isArray(r.data)
            ? r.data.map((p) => p.clone())
            : r.data.clone(),
        ),
    );
    const player = new Player(records, this._properties);
    player._bbox = this._bbox.copy() as BoundingBox2d;
    return player;
  }

  /** Yields all recordings as `[RecordType, Properties, Data]` tuples. */
  *recordings(): IterableIterator<
    [RecordType, Properties, NumpyPoints2d | NumpyPath2d[]]
  > {
    const props = this._properties;
    for (const record of this._records) {
      yield [record.type, props.get(record.propertyHash)!, record.data];
    }
  }

  /** Returns the bounding box of all recorded polylines and polygons. */
  bbox(): BoundingBox2d {
    if (!this._bbox.hasData) {
      this.updateBbox();
    }
    return this._bbox;
  }

  updateBbox(): void {
    const points: Vec2[] = [];
    for (const record of this._records) {
      if (record.type === RecordType.POLYLINE) {
        points.push(...(record.data as NumpyPoints2d).extents());
      } else {
        for (const path of record.data as NumpyPath2d[]) {
          points.push(...path.extents());
        }
      }
    }
    this._bbox = new BoundingBox2d(points);
  }

  /** Replay the recording on another backend. */
  replay(backend: Backend): void {
    let currentProps = new Properties();
    const props = this._properties;
    for (const record of this._records) {
      currentProps = props.get(record.propertyHash) ?? currentProps;
      if (record.type === RecordType.POLYLINE) {
        backend.drawPolyline(currentProps, (record.data as NumpyPoints2d).vertices());
      } else {
        const paths = (record.data as NumpyPath2d[]).map((p) => p.toPath());
        backend.drawPaths(currentProps, paths, record.type === RecordType.FILLED_PATHS);
      }
    }
  }

  /** Transforms the recordings by a transformation matrix `m`. */
  transform(m: Matrix44): void {
    for (const record of this._records) {
      if (record.type === RecordType.POLYLINE) {
        (record.data as NumpyPoints2d).transformInplace(m);
      } else {
        for (const path of record.data as NumpyPath2d[]) {
          path.transformInplace(m);
        }
      }
    }

    if (this._bbox.hasData) {
      // fast, but maybe inaccurate update
      this._bbox = new BoundingBox2d([...m.fast2dTransform(this._bbox.rectVertices())]);
    }
  }

  /**
   * Sort filled paths by descending luminance (from light to dark).
   *
   * This also changes the plot order in the way that all filled paths are
   * plotted before polylines and outline paths.
   */
  sortFilledPaths(): void {
    const fillings: [number, DataRecord][] = [];
    const outlines: DataRecord[] = [];
    let current = new Properties();
    const props = this._properties;
    for (const record of this._records) {
      if (record.type === RecordType.FILLED_PATHS) {
        current = props.get(record.propertyHash) ?? current;
        const key = luminance(current.resolveFillColor());
        fillings.push([key, record]);
      } else {
        outlines.push(record);
      }
    }

    // Python's list.sort is stable; Array.prototype.sort is stable too.
    fillings.sort((a, b) => b[0] - a[0]); // reverse=True -> descending
    const records = fillings.map((sortRec) => sortRec[1]);
    records.push(...outlines);
    this._records = records;
  }
}

/**
 * Returns a matrix to place the bbox in the first quadrant of the coordinate
 * system (+x, +y).
 */
export function placementMatrix(
  bbox: BoundingBox2d,
  sx = 1.0,
  sy = 1.0,
  rotation = 0.0,
): Matrix44 {
  if (Math.abs(sx) < 1e-9) {
    sx = 1.0;
  }
  if (Math.abs(sy) < 1e-9) {
    sy = 1.0;
  }
  let m = Matrix44.scale(sx, sy, 1.0);
  if (rotation) {
    m = m.matmul(Matrix44.zRotate((rotation * Math.PI) / 180));
  }
  const corners = [...m.fast2dTransform(bbox.rectVertices())];
  const extmin = new BoundingBox2d(corners).extmin;
  const tx = extmin.x;
  const ty = extmin.y;
  return m.matmul(Matrix44.translate(-tx, -ty, 0));
}
