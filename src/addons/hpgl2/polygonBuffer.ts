//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/polygon_buffer.py

import { Backend } from "./backend.js";
import { Vec2, Path } from "./deps.js";
import { Properties } from "./properties.js";

export class PolygonBuffer extends Backend {
  path: Path = new Path();
  startNewSubPolygon = false;

  override drawPolyline(_properties: Properties, points: readonly Vec2[]): void {
    if (points.length === 0) {
      return;
    }
    let index = 0;
    if (this.startNewSubPolygon) {
      this.startNewSubPolygon = false;
      const count = points.length;
      while (this.path.end.isclose(points[index]!)) {
        index += 1;
        if (index === count) {
          return;
        }
      }
      this.path.moveTo(points[index]!);
    }
    for (const p of points.slice(index + 1)) {
      this.path.lineTo(p);
    }
  }

  override drawPaths(
    _properties: Properties,
    paths: readonly Path[],
    filled: boolean,
  ): void {
    if (filled) {
      throw new Error("NotImplementedError");
    }
    for (const p of paths) {
      if (p.length === 0) {
        continue;
      }
      if (this.startNewSubPolygon) {
        this.startNewSubPolygon = false;
        this.path.moveTo(p.start);
      }
      this.path.appendPath(p);
    }
  }

  getPaths(): Path[] {
    return [...this.path.subPaths()];
  }

  closePath(): void {
    if (this.path.length) {
      this.path.closeSubPath();
      this.startNewSubPolygon = true;
    }
  }

  reset(location: Vec2): void {
    this.path = new Path(location);
    this.startNewSubPolygon = false;
  }
}
