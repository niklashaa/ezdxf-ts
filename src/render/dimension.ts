// Copyright (c) 2018-2022, Manfred Moitzi
// License: MIT License
//
// PORT: stub — the DimensionRenderer dispatches to the concrete dimension
// renderers (dim_base / dim_curved / dim_diameter / dim_linear / dim_ordinate /
// dim_radius), none of which are ported yet. The class shape is ported so the
// document/objects bootstrap can reference `DimensionRenderer`; every dispatch
// method throws until the render package lands in phase 5.

// PORT: `DimStyleOverride` / `UCS` / `Dimension` / `BaseDimensionRenderer` are
// phase-5 render modules — typed as `unknown` in this stub.
export class DimensionRenderer {
  dispatch(_override: unknown, _ucs?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }

  linear(_dimension: unknown, _ucs?: unknown, _override?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }

  angular(_dimension: unknown, _ucs?: unknown, _override?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }

  diameter(_dimension: unknown, _ucs?: unknown, _override?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }

  radius(_dimension: unknown, _ucs?: unknown, _override?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }

  large_radial(_dimension: unknown, _ucs?: unknown, _override?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }

  angular3p(_dimension: unknown, _ucs?: unknown, _override?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }

  ordinate(_dimension: unknown, _ucs?: unknown, _override?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }

  arc_length(_dimension: unknown, _ucs?: unknown, _override?: unknown): never {
    throw new Error("PORT: needs render, phase 5");
  }
}
