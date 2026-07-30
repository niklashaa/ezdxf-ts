import type { DXFEntity } from "./entities/index.js";
import { Layout } from "./layouts/index.js";
import { Vec2, type UVec } from "./math/index.js";
/**
 * Resets the active viewport center of `layout` to the given `point`, argument
 * `size` defines the width and height of the viewport. Replaces the current
 * viewport configuration by a single window configuration.
 */
export declare function center(layout: Layout, point: UVec, size: UVec): void;
export declare function guessHeight(size: Vec2): number;
/**
 * Resets the active viewport limits of `layout` to the extents of the given
 * `entities`. Only entities in the given `layout` are taken into account. The
 * argument `factor` scales the viewport limits. Replaces the current viewport
 * configuration by a single window configuration.
 */
export declare function objects(layout: Layout, entities: Iterable<DXFEntity>, factor?: number): void;
/**
 * Resets the active viewport limits of `layout` to the extents of all entities
 * in this `layout`. The argument `factor` scales the viewport limits. Replaces
 * the current viewport configuration by a single window configuration.
 */
export declare function extents(layout: Layout, factor?: number): void;
/**
 * Resets the active viewport limits of `layout` to the lower left corner `p1`
 * and the upper right corner `p2`. Replaces the current viewport configuration
 * by a single window configuration.
 */
export declare function window(layout: Layout, p1: UVec, p2: UVec): void;
