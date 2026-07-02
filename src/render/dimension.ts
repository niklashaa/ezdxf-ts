// Copyright (c) 2018-2022, Manfred Moitzi
// License: MIT License
//
// TypeScript port of ezdxf/render/dimension.py — the `DimensionRenderer`
// dispatch class. Slice 1 (W-F2) ports `dim_base.ts` (`BaseDimensionRenderer`
// and helpers). The concrete renderers — `dim_curved` (Angular/Angular3P/
// ArcLength), `dim_diameter`, `dim_linear`, `dim_ordinate`, `dim_radius` — are
// NOT ported yet (W-F2 slice 2), so every concrete dispatch method throws.
// The class shape is final so `document.ts` (which holds a `DimensionRenderer`)
// and `DimStyleOverride.get_renderer` keep working unchanged.
import { UCS } from "../math/ucs.js";
import { DXFValueError } from "../lldxf/const.js";
import { DimStyleOverride } from "../entities/dimstyleoverride.js";
import { BaseDimensionRenderer } from "./dimBase.js";
import { LinearDimension } from "./dimLinear.js";
import { OrdinateDimension } from "./dimOrdinate.js";
import {
  AngularDimension,
  Angular3PDimension,
  ArcLengthDimension,
} from "./dimCurved.js";
import { DiameterDimension } from "./dimDiameter.js";
import { RadiusDimension } from "./dimRadius.js";
import type { Dimension } from "../entities/dimension.js";

export class DimensionRenderer {
  dispatch(
    override: DimStyleOverride,
    ucs: UCS | null = null,
  ): BaseDimensionRenderer {
    const dimension = override.dimension;
    const dim_type = dimension.dimtype;
    const dxf_type = dimension.dxftype();
    if (dxf_type === "ARC_DIMENSION") {
      return this.arc_length(dimension, ucs, override);
    } else if (dxf_type === "LARGE_RADIAL_DIMENSION") {
      return this.large_radial(dimension, ucs, override);
    } else if (dim_type === 0 || dim_type === 1) {
      return this.linear(dimension, ucs, override);
    } else if (dim_type === 2) {
      return this.angular(dimension, ucs, override);
    } else if (dim_type === 3) {
      return this.diameter(dimension, ucs, override);
    } else if (dim_type === 4) {
      return this.radius(dimension, ucs, override);
    } else if (dim_type === 5) {
      return this.angular3p(dimension, ucs, override);
    } else if (dim_type === 6) {
      return this.ordinate(dimension, ucs, override);
    } else {
      throw new DXFValueError(`Unknown DIMENSION type: ${dim_type}`);
    }
  }

  /** Call renderer for linear dimension lines: horizontal, vertical and rotated */
  linear(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ): BaseDimensionRenderer {
    return new LinearDimension(dimension, ucs, override);
  }

  /** Call renderer for angular dimension defined by two lines. */
  angular(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ): BaseDimensionRenderer {
    return new AngularDimension(dimension, ucs, override);
  }

  /** Call renderer for diameter dimension */
  diameter(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ): BaseDimensionRenderer {
    return new DiameterDimension(dimension, ucs, override);
  }

  /** Call renderer for radius dimension */
  radius(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ): BaseDimensionRenderer {
    return new RadiusDimension(dimension, ucs, override);
  }

  /** Call renderer for large radial dimension */
  large_radial(
    _dimension: Dimension,
    _ucs: UCS | null = null,
    _override: DimStyleOverride | null = null,
  ): BaseDimensionRenderer {
    // PORT: upstream raises NotImplementedError() here regardless of slice.
    throw new Error("PORT: needs dim_radius (large_radial), W-F2 slice 2");
  }

  /** Call renderer for angular dimension defined by three points. */
  angular3p(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ): BaseDimensionRenderer {
    return new Angular3PDimension(dimension, ucs, override);
  }

  /** Call renderer for ordinate dimension. */
  ordinate(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ): BaseDimensionRenderer {
    return new OrdinateDimension(dimension, ucs, override);
  }

  /** Call renderer for arc length dimension. */
  arc_length(
    dimension: Dimension,
    ucs: UCS | null = null,
    override: DimStyleOverride | null = null,
  ): BaseDimensionRenderer {
    return new ArcLengthDimension(dimension, ucs, override);
  }
}
