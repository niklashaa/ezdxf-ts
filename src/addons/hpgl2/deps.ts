//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Central import location of frontend dependencies.
// Port of upstream/src/ezdxf/addons/hpgl2/deps.py
//
// 1 plot unit (plu) = 0.025mm; 40 plu = 1mm; 1016 plu = 1 inch; 3.39 plu = 1 dot @300 dpi

export {
  Vec2,
  ConstructionCircle,
  BoundingBox2d,
  Bezier4P,
  Matrix44,
} from "../../math/index.js";
export { Path } from "../../path/index.js";
export { bbox as pathBbox, transformPaths } from "../../path/tools.js";
export { PAGE_SIZES } from "../../tools/standards.js";
export * as colors from "../../colors.js";

import { Vec2 } from "../../math/index.js";

export const NULLVEC2 = new Vec2(0, 0);
