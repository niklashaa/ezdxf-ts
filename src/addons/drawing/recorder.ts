// Port of upstream/src/ezdxf/addons/drawing/recorder.py
// Copyright (c) 2023-2024, Manfred Moitzi
// License: MIT License
import {
  BoundingBox2d,
  Matrix44,
  Vec2,
  type UVec,
} from "../../math/index.js";
import {
  NumpyPath2d,
  NumpyPoints2d,
  EmptyShapeError,
} from "../../npshapes.js";
import { take2 } from "../../tools/utils.js";
import { ClippingRect } from "../../tools/clippingPortal.js";
import { BackendInterface, type ImageData } from "./backend.js";
import { Configuration } from "./config.js";
import { BackendProperties } from "./properties.js";
import type { Color } from "./typeHints.js";
import type { DXFGraphic } from "../../entities/dxfgfx.js";

export { BackendProperties };

/** A recorded drawing primitive. */
export abstract class DataRecord {
  propertyHash = "";
  handle = "";

  abstract bbox(): BoundingBox2d;
  abstract transformInplace(m: Matrix44): void;
  abstract deepcopy(): DataRecord;

  protected copyMetaTo(record: DataRecord): void {
    record.propertyHash = this.propertyHash;
    record.handle = this.handle;
  }
}

/** n=1 point; n=2 line; n>2 filled polygon. */
export class PointsRecord extends DataRecord {
  points: NumpyPoints2d;

  constructor(points: NumpyPoints2d) {
    super();
    this.points = points;
  }

  bbox(): BoundingBox2d {
    try {
      return this.points.bbox();
    } catch (e) {
      if (!(e instanceof EmptyShapeError)) throw e;
    }
    return new BoundingBox2d();
  }

  transformInplace(m: Matrix44): void {
    this.points.transformInplace(m);
  }

  deepcopy(): PointsRecord {
    const r = new PointsRecord(this.points.clone());
    this.copyMetaTo(r);
    return r;
  }
}

export class SolidLinesRecord extends DataRecord {
  lines: NumpyPoints2d;

  constructor(lines: NumpyPoints2d) {
    super();
    this.lines = lines;
  }

  bbox(): BoundingBox2d {
    try {
      return this.lines.bbox();
    } catch (e) {
      if (!(e instanceof EmptyShapeError)) throw e;
    }
    return new BoundingBox2d();
  }

  transformInplace(m: Matrix44): void {
    this.lines.transformInplace(m);
  }

  deepcopy(): SolidLinesRecord {
    const r = new SolidLinesRecord(this.lines.clone());
    this.copyMetaTo(r);
    return r;
  }
}

export class PathRecord extends DataRecord {
  path: NumpyPath2d;

  constructor(path: NumpyPath2d) {
    super();
    this.path = path;
  }

  bbox(): BoundingBox2d {
    try {
      return this.path.bbox();
    } catch (e) {
      if (!(e instanceof EmptyShapeError)) throw e;
    }
    return new BoundingBox2d();
  }

  transformInplace(m: Matrix44): void {
    this.path.transformInplace(m);
  }

  deepcopy(): PathRecord {
    const r = new PathRecord(this.path.clone());
    this.copyMetaTo(r);
    return r;
  }
}

export class FilledPathsRecord extends DataRecord {
  paths: readonly NumpyPath2d[];

  constructor(paths: readonly NumpyPath2d[]) {
    super();
    this.paths = paths;
  }

  bbox(): BoundingBox2d {
    const bbox = new BoundingBox2d();
    for (const path of this.paths) {
      if (path.length) {
        bbox.extend(path.extents());
      }
    }
    return bbox;
  }

  transformInplace(m: Matrix44): void {
    for (const path of this.paths) {
      path.transformInplace(m);
    }
  }

  deepcopy(): FilledPathsRecord {
    const r = new FilledPathsRecord(this.paths.map((p) => p.clone()));
    this.copyMetaTo(r);
    return r;
  }
}

export class ImageRecord extends DataRecord {
  boundary: NumpyPoints2d;
  imageData: ImageData;

  constructor(boundary: NumpyPoints2d, imageData: ImageData) {
    super();
    this.boundary = boundary;
    this.imageData = imageData;
  }

  bbox(): BoundingBox2d {
    try {
      return this.boundary.bbox();
    } catch (e) {
      if (!(e instanceof EmptyShapeError)) throw e;
    }
    return new BoundingBox2d();
  }

  transformInplace(m: Matrix44): void {
    this.boundary.transformInplace(m);
    this.imageData.transform = this.imageData.transform.mul(m);
  }

  deepcopy(): ImageRecord {
    const r = new ImageRecord(this.boundary.clone(), this.imageData);
    this.copyMetaTo(r);
    return r;
  }
}

/** Records the output of the Frontend class. */
export class Recorder extends BackendInterface {
  config: Configuration = new Configuration();
  background: Color = "#000000";
  records: DataRecord[] = [];
  properties: Map<string, BackendProperties> = new Map();

  /**
   * Returns a Player with the original recordings. Make a copy of this player
   * to protect the original recordings from being modified.
   */
  player(): Player {
    const player = new Player();
    player.config = this.config;
    player.background = this.background;
    player.records = this.records;
    player.properties = this.properties;
    player.hasSharedRecordings = true;
    return player;
  }

  override configure(config: Configuration): void {
    this.config = config;
  }

  override setBackground(color: Color): void {
    this.background = color;
  }

  store(record: DataRecord, properties: BackendProperties): void {
    // exclude top-level entity handle to reduce the variance:
    const propHash = properties.key4();
    record.propertyHash = propHash;
    record.handle = properties.handle;
    this.records.push(record);
    this.properties.set(propHash, properties);
  }

  override drawPoint(pos: Vec2, properties: BackendProperties): void {
    this.store(new PointsRecord(new NumpyPoints2d([pos])), properties);
  }

  override drawLine(
    start: Vec2,
    end: Vec2,
    properties: BackendProperties,
  ): void {
    this.store(new PointsRecord(new NumpyPoints2d([start, end])), properties);
  }

  override drawSolidLines(
    lines: Iterable<readonly [Vec2, Vec2]>,
    properties: BackendProperties,
  ): void {
    const flat: Vec2[] = [];
    for (const [s, e] of lines) {
      flat.push(s, e);
    }
    this.store(new SolidLinesRecord(new NumpyPoints2d(flat)), properties);
  }

  override drawPath(path: NumpyPath2d, properties: BackendProperties): void {
    this.store(new PathRecord(path), properties);
  }

  override drawFilledPolygon(
    points: NumpyPoints2d,
    properties: BackendProperties,
  ): void {
    this.store(new PointsRecord(points), properties);
  }

  override drawFilledPaths(
    paths: Iterable<NumpyPath2d>,
    properties: BackendProperties,
  ): void {
    const list = [...paths];
    if (list.length === 0) {
      return;
    }
    this.store(new FilledPathsRecord(list), properties);
  }

  override drawImage(
    imageData: ImageData,
    properties: BackendProperties,
  ): void {
    // preserve the boundary in image_data in pixel coordinates
    const boundary = imageData.pixelBoundaryPath.clone();
    boundary.transformInplace(imageData.transform);
    this.store(new ImageRecord(boundary, imageData), properties);
  }

  override enterEntity(_entity: DXFGraphic, _properties: unknown): void {}

  override exitEntity(_entity: DXFGraphic): void {}

  override clear(): void {
    throw new Error("NotImplementedError");
  }

  override finalize(): void {}
}

/** The override state for a data record during replay. */
export class Override {
  constructor(
    readonly properties: BackendProperties,
    readonly isVisible: boolean = true,
  ) {}
}

export type OverrideFunc = (properties: BackendProperties) => Override;

/** Plays the recordings of the Recorder backend on another backend. */
export class Player {
  config: Configuration = new Configuration();
  background: Color = "#000000";
  records: DataRecord[] = [];
  properties: Map<string, BackendProperties> = new Map();
  private _bbox = new BoundingBox2d();
  hasSharedRecordings = false;

  /** Returns a copy of the player with non-shared recordings. */
  copy(): Player {
    const player = new Player();
    player.config = this.config;
    player.background = this.background;
    // recordings are mutable: transform and crop inplace
    player.records = this.records.map((r) => r.deepcopy());
    // the properties dict may grow, but entries will never be removed:
    player.properties = this.properties;
    player.hasSharedRecordings = false;
    return player;
  }

  /** Yields all recordings as [DataRecord, BackendProperties] tuples. */
  *recordings(): IterableIterator<[DataRecord, BackendProperties]> {
    const props = this.properties;
    for (const record of this.records) {
      const base = props.get(record.propertyHash)!;
      const properties = new BackendProperties(
        base.color,
        base.lineweight,
        base.layer,
        base.pen,
        record.handle,
      );
      yield [record, properties];
    }
  }

  /**
   * Replay the recording on another backend. The optional `override` function
   * can override the properties and visibility of data records.
   */
  replay(backend: BackendInterface, override?: OverrideFunc): void {
    backend.configure(this.config);
    backend.setBackground(this.background);
    for (let [record, properties] of this.recordings()) {
      if (override) {
        const state = override(properties);
        if (!state.isVisible) {
          continue;
        }
        properties = state.properties;
      }
      if (record instanceof PointsRecord) {
        const count = record.points.length;
        if (count === 0) {
          continue;
        }
        if (count > 2) {
          backend.drawFilledPolygon(record.points, properties);
          continue;
        }
        const vertices = record.points.vertices();
        if (vertices.length === 1) {
          backend.drawPoint(vertices[0]!, properties);
        } else {
          backend.drawLine(vertices[0]!, vertices[1]!, properties);
        }
      } else if (record instanceof SolidLinesRecord) {
        backend.drawSolidLines(take2(record.lines.vertices()), properties);
      } else if (record instanceof PathRecord) {
        backend.drawPath(record.path, properties);
      } else if (record instanceof FilledPathsRecord) {
        backend.drawFilledPaths(record.paths, properties);
      } else if (record instanceof ImageRecord) {
        backend.drawImage(record.imageData, properties);
      }
    }
    backend.finalize();
  }

  /** Transforms the recordings inplace by a transformation matrix `m`. */
  transform(m: Matrix44): void {
    for (const record of this.records) {
      record.transformInplace(m);
    }
    if (this._bbox.hasData) {
      // works for 90-, 180- and 270-degree rotation
      this._bbox = new BoundingBox2d([
        ...m.fast2dTransform(this._bbox.rectVertices()),
      ]);
    }
  }

  /** Returns the bounding box of all records. */
  bbox(): BoundingBox2d {
    if (!this._bbox.hasData) {
      this.updateBbox();
    }
    return this._bbox;
  }

  updateBbox(): void {
    const bbox = new BoundingBox2d();
    for (const record of this.records) {
      bbox.extend(record.bbox());
    }
    this._bbox = bbox;
  }

  /** Crop recorded shapes inplace by a rectangle defined by two points. */
  cropRect(p1: UVec, p2: UVec, distance: number): void {
    const cropRect = new BoundingBox2d([new Vec2(p1), new Vec2(p2)]);
    this.records = cropRecordsRect(this.records, cropRect, distance);
    this._bbox = new BoundingBox2d(); // determine new bounding box on demand
  }
}

/** Crop recorded shapes by a rectangle. */
export function cropRecordsRect(
  records: DataRecord[],
  cropRect: BoundingBox2d,
  distance: number,
): DataRecord[] {
  // an undefined crop box crops nothing:
  if (!cropRect.hasData) {
    return records;
  }
  const cropped: DataRecord[] = [];
  const size = cropRect.size;
  // a crop box size of zero in any dimension crops everything:
  if (size.x < 1e-12 || size.y < 1e-12) {
    return cropped;
  }

  const clipper = new ClippingRect(cropRect.rectVertices());

  const sortPaths = (
    npPaths: readonly NumpyPath2d[],
  ): [NumpyPath2d[], NumpyPath2d[]] => {
    const inside: NumpyPath2d[] = [];
    const crop: NumpyPath2d[] = [];
    for (const npPath of npPaths) {
      const bbox = new BoundingBox2d(npPath.extents());
      if (!cropRect.hasIntersection(bbox)) {
        // path is complete outside the cropping rectangle
      } else if (cropRect.inside(bbox.extmin) && cropRect.inside(bbox.extmax)) {
        inside.push(npPath);
      } else {
        crop.push(npPath);
      }
    }
    return [crop, inside];
  };

  for (const record of records) {
    const recordBox = record.bbox();
    if (!cropRect.hasIntersection(recordBox)) {
      // record is complete outside the cropping rectangle
      continue;
    }
    if (
      cropRect.inside(recordBox.extmin) &&
      cropRect.inside(recordBox.extmax)
    ) {
      // record is complete inside the cropping rectangle
      cropped.push(record);
      continue;
    }

    if (record instanceof FilledPathsRecord) {
      const [pathsToCrop, inside] = sortPaths(record.paths);
      const croppedPaths = [
        ...clipper.clipFilledPaths(pathsToCrop, distance),
        ...inside,
      ];
      if (croppedPaths.length) {
        record.paths = croppedPaths;
        cropped.push(record);
      }
    } else if (record instanceof PathRecord) {
      // could be split into multiple parts
      for (const p of clipper.clipPaths([record.path], distance)) {
        const pathRecord = new PathRecord(p);
        pathRecord.propertyHash = record.propertyHash;
        pathRecord.handle = record.handle;
        cropped.push(pathRecord);
      }
    } else if (record instanceof PointsRecord) {
      const count = record.points.length;
      if (count === 1) {
        cropped.push(record);
      } else if (count === 2) {
        const [s, e] = record.points.vertices();
        for (const segment of clipper.clipLine(s!, e!)) {
          if (!segment) continue;
          const r = new PointsRecord(new NumpyPoints2d(segment));
          r.propertyHash = record.propertyHash;
          r.handle = record.handle;
          cropped.push(r);
        }
      } else {
        for (const polygon of clipper.clipPolygon(record.points)) {
          if (!polygon.length) continue;
          const r = new PointsRecord(polygon);
          r.propertyHash = record.propertyHash;
          r.handle = record.handle;
          cropped.push(r);
        }
      }
    } else if (record instanceof SolidLinesRecord) {
      const points: Vec2[] = [];
      for (const [s, e] of take2(record.lines.vertices())) {
        for (const segment of clipper.clipLine(s, e)) {
          points.push(...segment);
        }
      }
      record.lines = new NumpyPoints2d(points);
      cropped.push(record);
    } else if (record instanceof ImageRecord) {
      // TODO: Image cropping not supported
    } else {
      throw new Error("invalid record type");
    }
  }
  return cropped;
}
