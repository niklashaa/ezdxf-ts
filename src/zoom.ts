// Port of upstream/src/ezdxf/zoom.py
// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License

import type { DXFEntity } from "./entities/index.js";
import { Layout, Paperspace } from "./layouts/index.js";
import { Vec2, Vec3, type UVec, BoundingBox2d } from "./math/index.js";
import * as bbox from "./bboxRoot.js";

/**
 * Resets the active viewport center of `layout` to the given `point`, argument
 * `size` defines the width and height of the viewport. Replaces the current
 * viewport configuration by a single window configuration.
 */
export function center(layout: Layout, point: UVec, size: UVec): void {
  const doc = layout.doc;
  if (doc) {
    if (layout.isModelspace) {
      const height = guessHeight(new Vec2(size));
      (
        doc as unknown as {
          setModelspaceVport(height: number, center: UVec): unknown;
        }
      ).setModelspaceVport(height, new Vec2(point));
    } else if (layout.isAnyPaperspace) {
      const psp = layout as Paperspace;
      const sizeVec = new Vec2(size);
      psp.resetMainViewport(new Vec2(point), [sizeVec.x, sizeVec.y]);
    } else {
      throw new TypeError("unsupported layout type");
    }
  }
}

export function guessHeight(size: Vec2): number {
  const width = size.x;
  const height = size.y;
  // expected aspect ratio: 16:10
  return Math.max(width / 2.0, height);
}

function zoomToEntities(
  layout: Layout,
  entities: Iterable<DXFEntity>,
  factor: number,
): void {
  if (layout instanceof Paperspace) {
    // filter main viewport
    const mainViewport = layout.mainViewport();
    if (mainViewport !== null) {
      const source = entities;
      entities = (function* () {
        for (const e of source) {
          if (e !== (mainViewport as unknown as DXFEntity)) {
            yield e;
          }
        }
      })();
    }
  }
  const extents_ = bbox.extents(entities, { fast: true });
  if (extents_.hasData) {
    center(layout, extents_.center, (extents_.size as Vec3).mul(factor));
  }
}

/**
 * Resets the active viewport limits of `layout` to the extents of the given
 * `entities`. Only entities in the given `layout` are taken into account. The
 * argument `factor` scales the viewport limits. Replaces the current viewport
 * configuration by a single window configuration.
 */
export function objects(
  layout: Layout,
  entities: Iterable<DXFEntity>,
  factor = 1,
): void {
  const owner = layout.layoutKey;
  const content = (function* () {
    for (const e of entities) {
      if (e.dxf.get("owner") === owner) {
        yield e;
      }
    }
  })();
  zoomToEntities(layout, content, factor);
}

/**
 * Resets the active viewport limits of `layout` to the extents of all entities
 * in this `layout`. The argument `factor` scales the viewport limits. Replaces
 * the current viewport configuration by a single window configuration.
 */
export function extents(layout: Layout, factor = 1): void {
  zoomToEntities(layout, layout as unknown as Iterable<DXFEntity>, factor);
}

/**
 * Resets the active viewport limits of `layout` to the lower left corner `p1`
 * and the upper right corner `p2`. Replaces the current viewport configuration
 * by a single window configuration.
 */
export function window(layout: Layout, p1: UVec, p2: UVec): void {
  const extents_ = new BoundingBox2d([p1, p2]);
  center(layout, extents_.center, extents_.size);
}
