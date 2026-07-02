import { describe, it, expect } from "vitest";
import {
  DXFError,
  DXFStructureError,
  DXFValueError,
  DXFTableEntryError,
  DXFVersionError,
  DXFIndexError,
  DXFUndefinedBlockError,
  DXFKeyError,
  STRUCTURE_MARKER,
  acad_release,
  acad_release_to_dxf_version,
  LATEST_DXF_VERSION,
  DXF2018,
  normalizeDxfversion,
  BoundaryPathState,
  boundaryPathFlagNames,
  BOUNDARY_PATH_EXTERNAL,
  BOUNDARY_PATH_OUTERMOST,
  GRADIENT_TYPES,
  REVERSE_RASTER_UNITS,
  STD_SCALES,
} from "../../src/lldxf/const.js";

describe("DXF error hierarchy", () => {
  it("DXFError is an Error subclass with its name set", () => {
    const err = new DXFError("boom");
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(DXFError);
    expect(err.name).toBe("DXFError");
    expect(err.message).toBe("boom");
  });

  it("subclasses are instanceof Error and DXFError with own names", () => {
    const err = new DXFStructureError("bad structure");
    expect(err).toBeInstanceOf(Error);
    expect(err).toBeInstanceOf(DXFError);
    expect(err).toBeInstanceOf(DXFStructureError);
    expect(err.name).toBe("DXFStructureError");
  });

  it("preserves multi-level inheritance (DXFTableEntryError → DXFValueError)", () => {
    const err = new DXFTableEntryError();
    expect(err).toBeInstanceOf(DXFValueError);
    expect(err).toBeInstanceOf(DXFError);
    expect(err.name).toBe("DXFTableEntryError");
  });

  it("DXFUndefinedBlockError extends DXFKeyError", () => {
    const err = new DXFUndefinedBlockError();
    expect(err).toBeInstanceOf(DXFKeyError);
    expect(err).toBeInstanceOf(DXFError);
  });

  it("works with expect().toThrow(SubClass)", () => {
    expect(() => {
      throw new DXFIndexError("idx");
    }).toThrow(DXFIndexError);
    expect(() => {
      throw new DXFIndexError("idx");
    }).toThrow(DXFError);
  });
});

describe("constants and maps", () => {
  it("STRUCTURE_MARKER is 0", () => {
    expect(STRUCTURE_MARKER).toBe(0);
  });

  it("acad_release maps DXF version handles to release names", () => {
    expect(acad_release["AC1032"]).toBe("R2018");
    expect(acad_release["AC1015"]).toBe("R2000");
  });

  it("acad_release_to_dxf_version is the inverse", () => {
    expect(acad_release_to_dxf_version["R2018"]).toBe("AC1032");
    expect(acad_release_to_dxf_version["R2000"]).toBe("AC1015");
  });

  it("LATEST_DXF_VERSION is DXF2018", () => {
    expect(LATEST_DXF_VERSION).toBe(DXF2018);
    expect(LATEST_DXF_VERSION).toBe("AC1032");
  });

  it("GRADIENT_TYPES contains LINEAR", () => {
    expect(GRADIENT_TYPES.has("LINEAR")).toBe(true);
    expect(GRADIENT_TYPES.has("INVCURVED")).toBe(true);
    expect(GRADIENT_TYPES.has("NOPE")).toBe(false);
  });

  it("REVERSE_RASTER_UNITS inverts RASTER_UNITS", () => {
    expect(REVERSE_RASTER_UNITS[1]).toBe("mm");
    expect(REVERSE_RASTER_UNITS[3]).toBe("m");
  });

  it("STD_SCALES holds 2-tuples", () => {
    expect(STD_SCALES[12]).toEqual([1.0, 12.0]);
    expect(STD_SCALES[16]).toEqual([1.0, 1.0]);
  });
});

describe("normalizeDxfversion", () => {
  it("normalizes release name to AC10xx", () => {
    expect(normalizeDxfversion("R2018")).toBe("AC1032");
    expect(normalizeDxfversion("r2000")).toBe("AC1015");
  });

  it("passes through a supported version handle", () => {
    expect(normalizeDxfversion("AC1032")).toBe("AC1032");
  });

  it("throws DXFVersionError for unsupported versions when checking save", () => {
    expect(() => normalizeDxfversion("AC1004")).toThrow(DXFVersionError);
  });

  it("skips the save check when checkSave is false", () => {
    expect(normalizeDxfversion("AC1004", false)).toBe("AC1004");
  });
});

describe("BoundaryPathState", () => {
  it("defaults to all false and default=true", () => {
    const state = new BoundaryPathState();
    expect(state.external).toBe(false);
    expect(state.default).toBe(true);
  });

  it("fromFlags decodes bit flags", () => {
    const state = BoundaryPathState.fromFlags(
      BOUNDARY_PATH_EXTERNAL | BOUNDARY_PATH_OUTERMOST,
    );
    expect(state.external).toBe(true);
    expect(state.outermost).toBe(true);
    expect(state.derived).toBe(false);
    expect(state.default).toBe(false);
  });
});

describe("boundaryPathFlagNames", () => {
  it("returns ['default'] for 0", () => {
    expect(boundaryPathFlagNames(0)).toEqual(["default"]);
  });

  it("names each set flag", () => {
    expect(
      boundaryPathFlagNames(BOUNDARY_PATH_EXTERNAL | BOUNDARY_PATH_OUTERMOST),
    ).toEqual(["external", "outermost"]);
  });
});
