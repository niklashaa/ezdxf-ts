// Copyright (c) 2020-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/linetypes.py (thin shim over `_linetypes._LineTypeRenderer`).
// PORT: upstream conditionally swaps in the Cython `_LineTypeRenderer`
// (`ezdxf.acc.linetypes`) when `options.use_c_ext` is set; there is no C
// extension here, so the pure implementation is always used.
import { LineTypeRendererImpl } from "./linetypesRenderer.js";
import type { LineSegment } from "./linetypesRenderer.js";
import type { UVec } from "../math/index.js";

export type { LineSegment } from "./linetypesRenderer.js";

export class LineTypeRenderer extends LineTypeRendererImpl {
  *lineSegments(vertices: Iterable<UVec>): IterableIterator<LineSegment> {
    let last: UVec | null = null;
    for (const vertex of vertices) {
      if (last !== null) {
        yield* this.lineSegment(last, vertex);
      }
      last = vertex;
    }
  }
}
