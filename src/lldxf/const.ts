// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/const.py — DXF error hierarchy and module-level
// constants. See CONVENTIONS.md.

export const DXF9 = "AC1004";
export const DXF10 = "AC1006";
export const DXF12 = "AC1009";
export const DXF13 = "AC1012";
export const DXF14 = "AC1014";
export const DXF2000 = "AC1015";
export const DXF2004 = "AC1018";
export const DXF2007 = "AC1021";
export const DXF2010 = "AC1024";
export const DXF2013 = "AC1027";
export const DXF2018 = "AC1032";

// PORT: Python dicts keyed by string → plain Record objects. Insertion order is
// preserved by JS objects for string keys, matching Python dict ordering.
export const acad_release: Record<string, string> = {
  [DXF9]: "R9",
  [DXF10]: "R10",
  [DXF12]: "R12",
  [DXF13]: "R13",
  [DXF14]: "R14",
  [DXF2000]: "R2000",
  [DXF2004]: "R2004",
  [DXF2007]: "R2007",
  [DXF2010]: "R2010",
  [DXF2013]: "R2013",
  [DXF2018]: "R2018",
};

export const acad_maint_ver: Record<string, number> = {
  [DXF12]: 0,
  [DXF2000]: 6,
  [DXF2004]: 0,
  [DXF2007]: 25,
  [DXF2010]: 6,
  [DXF2013]: 105,
  [DXF2018]: 4,
};

export const versions_supported_by_new: readonly string[] = [
  DXF12,
  DXF2000,
  DXF2004,
  DXF2007,
  DXF2010,
  DXF2013,
  DXF2018,
];
export const versions_supported_by_save = versions_supported_by_new;
// PORT: Python `versions_supported_by_new[-1]` → `.at(-1)!`.
export const LATEST_DXF_VERSION = versions_supported_by_new.at(-1)!;

// PORT: `{acad: dxf for dxf, acad in acad_release.items()}` — invert acad_release.
export const acad_release_to_dxf_version: Record<string, string> =
  Object.fromEntries(
    Object.entries(acad_release).map(([dxf, acad]) => [acad, dxf]),
  );

// PORT: Python's DXF errors multiply-inherit from a builtin too, e.g.
// `DXFValueError(DXFError, ValueError)`. TypeScript has single inheritance, so
// only the DXFError chain is kept; the builtin (ValueError/KeyError/...) side is
// dropped. Callers that relied on `instanceof ValueError` in Python should use
// the native JS equivalent semantics from CONVENTIONS.md.
//
// The base sets `this.name = new.target.name` so every subclass reports its own
// class name (readable vitest `toThrow` output) without needing a constructor.
export class DXFError extends Error {
  constructor(message?: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidGeoDataException extends DXFError {}

export class DXFStructureError extends DXFError {}

export class DXFLoadError extends DXFError {}

export class DXFAppDataError extends DXFStructureError {}

export class DXFXDataError extends DXFStructureError {}

/** Errors related to features not supported by the chosen DXF Version. */
export class DXFVersionError extends DXFError {}

/** Indicates internal errors - should be fixed by mozman. */
export class DXFInternalEzdxfError extends DXFError {}

/**
 * Indicates unsupported features for DXFEntities e.g. translation for
 * ACIS data.
 */
export class DXFUnsupportedFeature extends DXFError {}

// PORT: `DXFValueError(DXFError, ValueError)` — builtin ValueError side dropped.
export class DXFValueError extends DXFError {}

// PORT: `DXFKeyError(DXFError, KeyError)` — builtin KeyError side dropped.
export class DXFKeyError extends DXFError {}

// PORT: `DXFAttributeError(DXFError, AttributeError)` — builtin side dropped.
export class DXFAttributeError extends DXFError {}

// PORT: `DXFIndexError(DXFError, IndexError)` — builtin IndexError side dropped.
export class DXFIndexError extends DXFError {}

// PORT: `DXFTypeError(DXFError, TypeError)` — builtin TypeError side dropped.
export class DXFTypeError extends DXFError {}

export class DXFTableEntryError extends DXFValueError {}

export class DXFEncodingError extends DXFError {}

export class DXFDecodingError extends DXFError {}

export class DXFInvalidLineType extends DXFValueError {}

export class DXFBlockInUseError extends DXFValueError {}

export class DXFUndefinedBlockError extends DXFKeyError {}

/**
 * Errors related to DXF "rendering" tasks.
 *
 * In this context "rendering" means creating the graphical representation of
 * complex DXF entities by DXF primitives (LINE, TEXT, ...) e.g. for DIMENSION
 * or LEADER entities.
 */
export class DXFRenderError extends DXFError {}

/** Missing required definition points in the DIMENSION entity. */
export class DXFMissingDefinitionPoint extends DXFRenderError {}

/** Normalizes the DXF version string to "AC10xx". */
export function normalizeDxfversion(
  dxfversion: string,
  checkSave = true,
): string {
  dxfversion = dxfversion.toUpperCase();
  dxfversion = acad_release_to_dxf_version[dxfversion] ?? dxfversion;
  if (checkSave && !versions_supported_by_save.includes(dxfversion)) {
    throw new DXFVersionError(`Invalid DXF version: ${dxfversion}`);
  }
  return dxfversion;
}

// PORT: Python `set(...)` literal → JS Set.
export const MANAGED_SECTIONS: ReadonlySet<string> = new Set([
  "HEADER",
  "CLASSES",
  "TABLES",
  "BLOCKS",
  "ENTITIES",
  "OBJECTS",
  "ACDSDATA",
]);

export const TABLE_NAMES_ACAD_ORDER: readonly string[] = [
  "VPORT",
  "LTYPE",
  "LAYER",
  "STYLE",
  "VIEW",
  "UCS",
  "APPID",
  "DIMSTYLE",
  "BLOCK_RECORD",
];

export const DEFAULT_TEXT_STYLE = "Standard";
export const DEFAULT_TEXT_FONT = "txt";
export const APP_DATA_MARKER = 102;
export const SUBCLASS_MARKER = 100;
export const XDATA_MARKER = 1001;
export const COMMENT_MARKER = 999;
export const STRUCTURE_MARKER = 0;
export const HEADER_VAR_MARKER = 9;
export const ACAD_REACTORS = "{ACAD_REACTORS";
export const ACAD_XDICTIONARY = "{ACAD_XDICTIONARY";
export const XDICT_HANDLE_CODE = 360;
export const REACTOR_HANDLE_CODE = 330;
export const OWNER_CODE = 330;

// https://help.autodesk.com/view/OARX/2018/ENU/?guid=GUID-2553CF98-44F6-4828-82DD-FE3BC7448113
export const MAX_STR_LEN = 255; // DXF R12 without line endings
export const EXT_MAX_STR_LEN = 2049; // DXF R2000+ without line endings

// Special tag codes for internal purpose:
// -1 to -5 id reserved by AutoCAD for internal use, but this tags will never be
// saved to file.
// Same approach here, the following tags have to be converted/transformed into
// normal tags before saved to file.
export const COMPRESSED_TAGS = -10;

// All color related constants are located in colors.py
export const BYBLOCK = 0;
export const BYLAYER = 256;
export const BYOBJECT = 257;
export const RED = 1;
export const YELLOW = 2;
export const GREEN = 3;
export const CYAN = 4;
export const BLUE = 5;
export const MAGENTA = 6;
export const BLACK = 7;
export const WHITE = 7;

// All transparency related constants are located in colors.py
export const TRANSPARENCY_BYBLOCK = 0x01000000;

export const LINEWEIGHT_BYLAYER = -1;
export const LINEWEIGHT_BYBLOCK = -2;
export const LINEWEIGHT_DEFAULT = -3;

export const VALID_DXF_LINEWEIGHTS: readonly number[] = [
  0, 5, 9, 13, 15, 18, 20, 25, 30, 35, 40, 50, 53, 60, 70, 80, 90, 100, 106,
  120, 140, 158, 200, 211,
];
export const MAX_VALID_LINEWEIGHT = VALID_DXF_LINEWEIGHTS.at(-1)!;
// PORT: `set(VALID_DXF_LINEWEIGHTS) | {...}` → JS Set union.
export const VALID_DXF_LINEWEIGHT_VALUES: ReadonlySet<number> = new Set([
  ...VALID_DXF_LINEWEIGHTS,
  LINEWEIGHT_DEFAULT,
  LINEWEIGHT_BYLAYER,
  LINEWEIGHT_BYBLOCK,
]);

// Entity: Polyline, Polymesh
// 70 flags
export const POLYLINE_CLOSED = 1;
export const POLYLINE_MESH_CLOSED_M_DIRECTION = POLYLINE_CLOSED;
export const POLYLINE_CURVE_FIT_VERTICES_ADDED = 2;
export const POLYLINE_SPLINE_FIT_VERTICES_ADDED = 4;
export const POLYLINE_3D_POLYLINE = 8;
export const POLYLINE_3D_POLYMESH = 16;
export const POLYLINE_MESH_CLOSED_N_DIRECTION = 32;
export const POLYLINE_POLYFACE = 64;
export const POLYLINE_GENERATE_LINETYPE_PATTERN = 128;

// Entity: Polymesh
// 75 surface smooth type
export const POLYMESH_NO_SMOOTH = 0;
export const POLYMESH_QUADRATIC_BSPLINE = 5;
export const POLYMESH_CUBIC_BSPLINE = 6;
export const POLYMESH_BEZIER_SURFACE = 8;

// Entity: Vertex
// 70 flags
export const VERTEXNAMES: readonly [string, string, string, string] = [
  "vtx0",
  "vtx1",
  "vtx2",
  "vtx3",
];
export const VTX_EXTRA_VERTEX_CREATED = 1; // Extra vertex created by curve-fitting
export const VTX_CURVE_FIT_TANGENT = 2; // Curve-fit tangent defined for this vertex.
// A curve-fit tangent direction of 0 may be omitted from the DXF output, but is
// significant if this bit is set.
// 4 = unused, never set in dxf files
export const VTX_SPLINE_VERTEX_CREATED = 8; // Spline vertex created by spline-fitting
export const VTX_SPLINE_FRAME_CONTROL_POINT = 16;
export const VTX_3D_POLYLINE_VERTEX = 32;
export const VTX_3D_POLYGON_MESH_VERTEX = 64;
export const VTX_3D_POLYFACE_MESH_VERTEX = 128;

export const VERTEX_FLAGS: Record<string, number> = {
  AcDb2dPolyline: 0,
  AcDb3dPolyline: VTX_3D_POLYLINE_VERTEX,
  AcDbPolygonMesh: VTX_3D_POLYGON_MESH_VERTEX,
  AcDbPolyFaceMesh: VTX_3D_POLYGON_MESH_VERTEX | VTX_3D_POLYFACE_MESH_VERTEX,
};
export const POLYLINE_FLAGS: Record<string, number> = {
  AcDb2dPolyline: 0,
  AcDb3dPolyline: POLYLINE_3D_POLYLINE,
  AcDbPolygonMesh: POLYLINE_3D_POLYMESH,
  AcDbPolyFaceMesh: POLYLINE_POLYFACE,
};

// block-type flags (bit coded values, may be combined):
// Entity: BLOCK
// 70 flags

// This is an anonymous block generated by hatching, associative dimensioning,
// other internal operations, or an application:
export const BLK_ANONYMOUS = 1;

// This block has non-constant attribute definitions (this bit is not set if the
// block has any attribute definitions that are constant, or has no attribute
// definitions at all)
export const BLK_NON_CONSTANT_ATTRIBUTES = 2;

// This block is an external reference (xref):
export const BLK_XREF = 4;

// This block is an xref overlay:
export const BLK_XREF_OVERLAY = 8;

// This block is externally dependent:
export const BLK_EXTERNAL = 16;

// This is a resolved external reference, or dependent of an external reference
// (ignored on input):
export const BLK_RESOLVED = 32;

// This definition is a referenced external reference (ignored on input):
export const BLK_REFERENCED = 64;

export const LWPOLYLINE_CLOSED = 1;
export const LWPOLYLINE_PLINEGEN = 128;

export const DEFAULT_TTF = "DejaVuSans.ttf";

// TextHAlign enum
export const LEFT = 0;
export const CENTER = 1;
export const RIGHT = 2;
export const ALIGNED = 3;
export const FIT = 5;

export const BASELINE = 0;
export const BOTTOM = 1;
export const MIDDLE = 2;
export const TOP = 3;
export const MIRROR_X = 2;
export const BACKWARD = MIRROR_X;
export const MIRROR_Y = 4;
export const UPSIDE_DOWN = MIRROR_Y;

export const VERTICAL_STACKED = 4; // only stored in TextStyle.dxf.flags!

// Special char and encodings used in TEXT, ATTRIB and ATTDEF:
// "%%d" -> "°"
export const SPECIAL_CHAR_ENCODING: Record<string, string> = {
  c: "Ø", // alt-0216
  d: "°", // alt-0176
  p: "±", // alt-0177
};
// Inline codes for strokes in TEXT, ATTRIB and ATTDEF
// %%u underline
// %%o overline
// %%k strike through
// Formatting will be applied until the same code appears again or the end
// of line.
// Special codes and formatting is case insensitive: d=D, u=U

// MTextEntityAlignment enum
export const MTEXT_TOP_LEFT = 1;
export const MTEXT_TOP_CENTER = 2;
export const MTEXT_TOP_RIGHT = 3;
export const MTEXT_MIDDLE_LEFT = 4;
export const MTEXT_MIDDLE_CENTER = 5;
export const MTEXT_MIDDLE_RIGHT = 6;
export const MTEXT_BOTTOM_LEFT = 7;
export const MTEXT_BOTTOM_CENTER = 8;
export const MTEXT_BOTTOM_RIGHT = 9;

// MTextFlowDirection enum
export const MTEXT_LEFT_TO_RIGHT = 1;
export const MTEXT_TOP_TO_BOTTOM = 3;
export const MTEXT_BY_STYLE = 5;

// MTextLineSpacing enum
export const MTEXT_AT_LEAST = 1;
export const MTEXT_EXACT = 2;

export const MTEXT_COLOR_INDEX: Record<string, number> = {
  red: RED,
  yellow: YELLOW,
  green: GREEN,
  cyan: CYAN,
  blue: BLUE,
  magenta: MAGENTA,
  white: WHITE,
};

// MTextBackgroundColor enum
export const MTEXT_BG_OFF = 0;
export const MTEXT_BG_COLOR = 1;
export const MTEXT_BG_WINDOW_COLOR = 2;
export const MTEXT_BG_CANVAS_COLOR = 3;
export const MTEXT_TEXT_FRAME = 16;

export const CLOSED_SPLINE = 1;
export const PERIODIC_SPLINE = 2;
export const RATIONAL_SPLINE = 4;
export const PLANAR_SPLINE = 8;
export const LINEAR_SPLINE = 16;

// Hatch constants
export const HATCH_TYPE_USER_DEFINED = 0;
export const HATCH_TYPE_PREDEFINED = 1;
export const HATCH_TYPE_CUSTOM = 2;
export const HATCH_PATTERN_TYPE: readonly string[] = [
  "user-defined",
  "predefined",
  "custom",
];

export const ISLAND_DETECTION: readonly string[] = [
  "nested",
  "outermost",
  "ignore",
];
export const HATCH_STYLE_NORMAL = 0;
export const HATCH_STYLE_NESTED = 0;
export const HATCH_STYLE_OUTERMOST = 1;
export const HATCH_STYLE_IGNORE = 2;

export const BOUNDARY_PATH_DEFAULT = 0;
export const BOUNDARY_PATH_EXTERNAL = 1;
export const BOUNDARY_PATH_POLYLINE = 2;
export const BOUNDARY_PATH_DERIVED = 4;
export const BOUNDARY_PATH_TEXTBOX = 8;
export const BOUNDARY_PATH_OUTERMOST = 16;

export function boundaryPathFlagNames(flags: number): string[] {
  if (flags === 0) {
    return ["default"];
  }
  const types: string[] = [];
  if (flags & BOUNDARY_PATH_EXTERNAL) {
    types.push("external");
  }
  if (flags & BOUNDARY_PATH_POLYLINE) {
    types.push("polyline");
  }
  if (flags & BOUNDARY_PATH_DERIVED) {
    types.push("derived");
  }
  if (flags & BOUNDARY_PATH_TEXTBOX) {
    types.push("textbox");
  }
  if (flags & BOUNDARY_PATH_OUTERMOST) {
    types.push("outermost");
  }
  return types;
}

// PORT: `@dataclass(frozen=True)` → class with readonly fields, a static factory
// mirroring `from_flags`, and a `default` getter. Frozen defaults preserved.
export class BoundaryPathState {
  readonly external: boolean;
  readonly derived: boolean;
  readonly textbox: boolean;
  readonly outermost: boolean;

  constructor(
    {
      external = false,
      derived = false,
      textbox = false,
      outermost = false,
    }: {
      external?: boolean;
      derived?: boolean;
      textbox?: boolean;
      outermost?: boolean;
    } = {},
  ) {
    this.external = external;
    this.derived = derived;
    this.textbox = textbox;
    this.outermost = outermost;
  }

  static fromFlags(flag: number): BoundaryPathState {
    return new BoundaryPathState({
      external: Boolean(flag & BOUNDARY_PATH_EXTERNAL),
      derived: Boolean(flag & BOUNDARY_PATH_DERIVED),
      textbox: Boolean(flag & BOUNDARY_PATH_TEXTBOX),
      outermost: Boolean(flag & BOUNDARY_PATH_OUTERMOST),
    });
  }

  get default(): boolean {
    return !(this.external || this.derived || this.outermost || this.textbox);
  }
}

// PORT: Python `frozenset(...)` → JS Set (immutability by convention).
export const GRADIENT_TYPES: ReadonlySet<string> = new Set([
  "LINEAR",
  "CYLINDER",
  "INVCYLINDER",
  "SPHERICAL",
  "INVSPHERICAL",
  "HEMISPHERICAL",
  "INVHEMISPHERICAL",
  "CURVED",
  "INVCURVED",
]);

// Viewport Status Flags (VSF) group code=90
export const VSF_PERSPECTIVE_MODE = 0x1; // enabled if set
export const VSF_FRONT_CLIPPING = 0x2; // enabled if set
export const VSF_BACK_CLIPPING = 0x4; // enabled if set
export const VSF_USC_FOLLOW = 0x8; // enabled if set
export const VSF_FRONT_CLIPPING_NOT_AT_EYE = 0x10; // enabled if set
export const VSF_UCS_ICON_VISIBILITY = 0x20; // enabled if set
export const VSF_UCS_ICON_AT_ORIGIN = 0x40; // enabled if set
export const VSF_FAST_ZOOM = 0x80; // enabled if set
export const VSF_SNAP_MODE = 0x100; // enabled if set
export const VSF_GRID_MODE = 0x200; // enabled if set
export const VSF_ISOMETRIC_SNAP_STYLE = 0x400; // enabled if set
export const VSF_HIDE_PLOT_MODE = 0x800; // enabled if set

// If set and kIsoPairRight is not set, then isopair top is enabled.
// If both kIsoPairTop and kIsoPairRight are set, then isopair left is enabled:
export const VSF_KISOPAIR_TOP = 0x1000;

// If set and kIsoPairTop is not set, then isopair right is enabled:
export const VSF_KISOPAIR_RIGHT = 0x2000;
export const VSF_VIEWPORT_ZOOM_LOCKING = 0x4000; // enabled if set
export const VSF_LOCK_ZOOM = 0x4000; // enabled if set
export const VSF_CURRENTLY_ALWAYS_ENABLED = 0x8000; // always set without a meaning :)
export const VSF_NON_RECTANGULAR_CLIPPING = 0x10000; // enabled if set
export const VSF_TURN_VIEWPORT_OFF = 0x20000;
export const VSF_NO_GRID_LIMITS = 0x40000;
export const VSF_ADAPTIVE_GRID_DISPLAY = 0x80000;
export const VSF_SUBDIVIDE_GRID = 0x100000;
export const VSF_GRID_FOLLOW_WORKPLANE = 0x200000;

// Viewport Render Mode (VRM) group code=281
export const VRM_2D_OPTIMIZED = 0;
export const VRM_WIREFRAME = 1;
export const VRM_HIDDEN_LINE = 2;
export const VRM_FLAT_SHADED = 3;
export const VRM_GOURAUD_SHADED = 4;
export const VRM_FLAT_SHADED_WITH_WIREFRAME = 5;
export const VRM_GOURAUD_SHADED_WITH_WIREFRAME = 6;

export const IMAGE_SHOW = 1;
export const IMAGE_SHOW_WHEN_NOT_ALIGNED = 2;
export const IMAGE_USE_CLIPPING_BOUNDARY = 4;
export const IMAGE_TRANSPARENCY_IS_ON = 8;

export const UNDERLAY_CLIPPING = 1;
export const UNDERLAY_ON = 2;
export const UNDERLAY_MONOCHROME = 4;
export const UNDERLAY_ADJUST_FOR_BG = 8;

export const DIM_LINEAR = 0;
export const DIM_ALIGNED = 1;
export const DIM_ANGULAR = 2;
export const DIM_DIAMETER = 3;
export const DIM_RADIUS = 4;
export const DIM_ANGULAR_3P = 5;
export const DIM_ORDINATE = 6;
export const DIM_ARC = 8;
export const DIM_BLOCK_EXCLUSIVE = 32;
export const DIM_ORDINATE_TYPE = 64; // unset for x-type, set for y-type
export const DIM_USER_LOCATION_OVERRIDE = 128;

export const DIMZIN_SUPPRESS_ZERO_FEET_AND_PRECISELY_ZERO_INCHES = 0;
export const DIMZIN_INCLUDES_ZERO_FEET_AND_PRECISELY_ZERO_INCHES = 1;
export const DIMZIN_INCLUDES_ZERO_FEET_AND_SUPPRESSES_ZERO_INCHES = 2;
export const DIMZIN_INCLUDES_ZERO_INCHES_AND_SUPPRESSES_ZERO_FEET = 3;
export const DIMZIN_SUPPRESSES_LEADING_ZEROS = 4; // only decimal dimensions
export const DIMZIN_SUPPRESSES_TRAILING_ZEROS = 8; // only decimal dimensions

// ATTRIB & ATTDEF flags
export const ATTRIB_INVISIBLE = 1; // Attribute is invisible (does not appear)
export const ATTRIB_CONST = 2; // This is a constant attribute
export const ATTRIB_VERIFY = 4; // Verification is required on input of this attribute
export const ATTRIB_IS_PRESET = 8; // no prompt during insertion

export const ATTRIB_TYPE_SINGLE_LINE = 1;
export const ATTRIB_TYPE_MULTI_LINE = 2;
export const ATTDEF_TYPE_MULTI_LINE = 4;

// '|' is allowed in layer name, as ltype name ...
export const INVALID_NAME_CHARACTERS = '<>/\\":;?*=`';
// PORT: Python `set(str)` iterates characters → Set of single-char strings.
export const INVALID_LAYER_NAME_CHARACTERS: ReadonlySet<string> = new Set(
  INVALID_NAME_CHARACTERS,
);

// PORT: dict values are Python 2-tuples → readonly [number, number].
export const STD_SCALES: Record<number, readonly [number, number]> = {
  1: [1.0 / 128.0, 12.0],
  2: [1.0 / 64.0, 12.0],
  3: [1.0 / 32.0, 12.0],
  4: [1.0 / 16.0, 12.0],
  5: [3.0 / 32.0, 12.0],
  6: [1.0 / 8.0, 12.0],
  7: [3.0 / 16.0, 12.0],
  8: [1.0 / 4.0, 12.0],
  9: [3.0 / 8.0, 12.0],
  10: [1.0 / 2.0, 12.0],
  11: [3.0 / 4.0, 12.0],
  12: [1.0, 12.0],
  13: [3.0, 12.0],
  14: [6.0, 12.0],
  15: [12.0, 12.0],
  16: [1.0, 1.0],
  17: [1.0, 2.0],
  18: [1.0, 4.0],
  19: [1.0, 8.0],
  20: [1.0, 10.0],
  21: [1.0, 16.0],
  22: [1.0, 20.0],
  23: [1.0, 30.0],
  24: [1.0, 40.0],
  25: [1.0, 50.0],
  26: [1.0, 100.0],
  27: [2.0, 1.0],
  28: [4.0, 1.0],
  29: [8.0, 1.0],
  30: [10.0, 1.0],
  31: [100.0, 1.0],
  32: [1000.0, 1.0],
};

export const RASTER_UNITS: Record<string, number> = {
  none: 0,
  mm: 1,
  cm: 2,
  m: 3,
  km: 4,
  in: 5,
  ft: 6,
  yd: 7,
  mi: 8,
};
// PORT: `{value: name for name, value in RASTER_UNITS.items()}` — invert.
export const REVERSE_RASTER_UNITS: Record<number, string> = Object.fromEntries(
  Object.entries(RASTER_UNITS).map(([name, value]) => [value, name]),
);

export const MODEL_SPACE_R2000 = "*Model_Space";
export const MODEL_SPACE_R12 = "$Model_Space";
export const PAPER_SPACE_R2000 = "*Paper_Space";
export const PAPER_SPACE_R12 = "$Paper_Space";
export const TMP_PAPER_SPACE_NAME = "*Paper_Space999999";

export const MODEL_SPACE: ReadonlySet<string> = new Set([
  MODEL_SPACE_R2000.toLowerCase(),
  MODEL_SPACE_R12.toLowerCase(),
]);

export const PAPER_SPACE: ReadonlySet<string> = new Set([
  PAPER_SPACE_R2000.toLowerCase(),
  PAPER_SPACE_R12.toLowerCase(),
]);

export const LAYOUT_NAMES: ReadonlySet<string> = new Set([
  PAPER_SPACE_R2000.toLowerCase(),
  PAPER_SPACE_R12.toLowerCase(),
  MODEL_SPACE_R2000.toLowerCase(),
  MODEL_SPACE_R12.toLowerCase(),
]);

// TODO: make enum
export const DIMJUST: Record<string, number> = {
  center: 0,
  left: 1,
  right: 2,
  above1: 3,
  above2: 4,
};

// TODO: make enum
export const DIMTAD: Record<string, number> = {
  above: 1,
  center: 0,
  below: 4,
};

export const DEFAULT_ENCODING = "cp1252";

export const MLINE_TOP = 0;
export const MLINE_ZERO = 1;
export const MLINE_BOTTOM = 2;
export const MLINE_HAS_VERTICES = 1;
export const MLINE_CLOSED = 2;
export const MLINE_SUPPRESS_START_CAPS = 4;
export const MLINE_SUPPRESS_END_CAPS = 8;

export const MLINESTYLE_FILL = 1;
export const MLINESTYLE_MITER = 2;
export const MLINESTYLE_START_SQUARE = 16;
export const MLINESTYLE_START_INNER_ARC = 32;
export const MLINESTYLE_START_ROUND = 64;
export const MLINESTYLE_END_SQUARE = 256;
export const MLINESTYLE_END_INNER_ARC = 512;
export const MLINESTYLE_END_ROUND = 1024;

// VP Layer Overrides

export const OVR_ALPHA_KEY = "ADSK_XREC_LAYER_ALPHA_OVR";
export const OVR_COLOR_KEY = "ADSK_XREC_LAYER_COLOR_OVR";
export const OVR_LTYPE_KEY = "ADSK_XREC_LAYER_LINETYPE_OVR";
export const OVR_LW_KEY = "ADSK_XREC_LAYER_LINEWT_OVR";

export const OVR_ALPHA_CODE = 440;
export const OVR_COLOR_CODE = 420;
export const OVR_LTYPE_CODE = 343;
export const OVR_LW_CODE = 91;
export const OVR_VP_HANDLE_CODE = 335;

export const OVR_APP_ALPHA = "{ADSK_LYR_ALPHA_OVERRIDE";
export const OVR_APP_COLOR = "{ADSK_LYR_COLOR_OVERRIDE";
export const OVR_APP_LTYPE = "{ADSK_LYR_LINETYPE_OVERRIDE";
export const OVR_APP_LW = "{ADSK_LYR_LINEWT_OVERRIDE";
