// Port of upstream/src/ezdxf/addons/drawing/debug_backend.py
// Copyright (c) 2021-2023, Manfred Moitzi
// License: MIT License
import type { Vec2 } from "../../math/index.js";
import type { BackendProperties } from "./properties.js";
import { Backend, type BkPath2d, type BkPoints2d, type ImageData } from "./backend.js";
import { Configuration } from "./config.js";

/** One recorded backend call, as a heterogeneous tuple keyed by its first item. */
export type CollectorRecord = unknown[];

/**
 * The basic backend has no drawPath() support and approximates all curves by
 * lines.
 */
export class BasicBackend extends Backend {
  collector: CollectorRecord[] = [];

  constructor() {
    super();
    this.configure(new Configuration());
  }

  drawPoint(pos: Vec2, properties: BackendProperties): void {
    this.collector.push(["point", pos, properties]);
  }

  drawLine(start: Vec2, end: Vec2, properties: BackendProperties): void {
    this.collector.push(["line", start, end, properties]);
  }

  drawFilledPolygon(points: BkPoints2d, properties: BackendProperties): void {
    this.collector.push(["filled_polygon", points, properties]);
  }

  drawImage(imageData: ImageData, properties: BackendProperties): void {
    this.collector.push(["image", imageData, properties]);
  }

  setBackground(color: string): void {
    this.collector.push(["bgcolor", color]);
  }

  clear(): void {
    this.collector = [];
  }
}

export class PathBackend extends BasicBackend {
  override drawPath(path: BkPath2d, properties: BackendProperties): void {
    this.collector.push(["path", path, properties]);
  }

  override drawFilledPaths(
    paths: Iterable<BkPath2d>,
    properties: BackendProperties,
  ): void {
    this.collector.push(["filled_path", [...paths], properties]);
  }
}
