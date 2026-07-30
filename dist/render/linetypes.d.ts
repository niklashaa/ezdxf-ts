import { LineTypeRendererImpl } from "./linetypesRenderer.js";
import type { LineSegment } from "./linetypesRenderer.js";
import type { UVec } from "../math/index.js";
export type { LineSegment } from "./linetypesRenderer.js";
export declare class LineTypeRenderer extends LineTypeRendererImpl {
    lineSegments(vertices: Iterable<UVec>): IterableIterator<LineSegment>;
}
