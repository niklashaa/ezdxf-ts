export declare const DXF9 = "AC1004";
export declare const DXF10 = "AC1006";
export declare const DXF12 = "AC1009";
export declare const DXF13 = "AC1012";
export declare const DXF14 = "AC1014";
export declare const DXF2000 = "AC1015";
export declare const DXF2004 = "AC1018";
export declare const DXF2007 = "AC1021";
export declare const DXF2010 = "AC1024";
export declare const DXF2013 = "AC1027";
export declare const DXF2018 = "AC1032";
export declare const acad_release: Record<string, string>;
export declare const acad_maint_ver: Record<string, number>;
export declare const versions_supported_by_new: readonly string[];
export declare const versions_supported_by_save: readonly string[];
export declare const LATEST_DXF_VERSION: string;
export declare const acad_release_to_dxf_version: Record<string, string>;
export declare class DXFError extends Error {
    constructor(message?: string);
}
export declare class InvalidGeoDataException extends DXFError {
}
export declare class DXFStructureError extends DXFError {
}
export declare class DXFLoadError extends DXFError {
}
export declare class DXFAppDataError extends DXFStructureError {
}
export declare class DXFXDataError extends DXFStructureError {
}
/** Errors related to features not supported by the chosen DXF Version. */
export declare class DXFVersionError extends DXFError {
}
/** Indicates internal errors - should be fixed by mozman. */
export declare class DXFInternalEzdxfError extends DXFError {
}
/**
 * Indicates unsupported features for DXFEntities e.g. translation for
 * ACIS data.
 */
export declare class DXFUnsupportedFeature extends DXFError {
}
export declare class DXFValueError extends DXFError {
}
export declare class DXFKeyError extends DXFError {
}
export declare class DXFAttributeError extends DXFError {
}
export declare class DXFIndexError extends DXFError {
}
export declare class DXFTypeError extends DXFError {
}
export declare class DXFTableEntryError extends DXFValueError {
}
export declare class DXFEncodingError extends DXFError {
}
export declare class DXFDecodingError extends DXFError {
}
export declare class DXFInvalidLineType extends DXFValueError {
}
export declare class DXFBlockInUseError extends DXFValueError {
}
export declare class DXFUndefinedBlockError extends DXFKeyError {
}
/**
 * Errors related to DXF "rendering" tasks.
 *
 * In this context "rendering" means creating the graphical representation of
 * complex DXF entities by DXF primitives (LINE, TEXT, ...) e.g. for DIMENSION
 * or LEADER entities.
 */
export declare class DXFRenderError extends DXFError {
}
/** Missing required definition points in the DIMENSION entity. */
export declare class DXFMissingDefinitionPoint extends DXFRenderError {
}
/** Normalizes the DXF version string to "AC10xx". */
export declare function normalizeDxfversion(dxfversion: string, checkSave?: boolean): string;
export declare const MANAGED_SECTIONS: ReadonlySet<string>;
export declare const TABLE_NAMES_ACAD_ORDER: readonly string[];
export declare const DEFAULT_TEXT_STYLE = "Standard";
export declare const DEFAULT_TEXT_FONT = "txt";
export declare const APP_DATA_MARKER = 102;
export declare const SUBCLASS_MARKER = 100;
export declare const XDATA_MARKER = 1001;
export declare const COMMENT_MARKER = 999;
export declare const STRUCTURE_MARKER = 0;
export declare const HEADER_VAR_MARKER = 9;
export declare const ACAD_REACTORS = "{ACAD_REACTORS";
export declare const ACAD_XDICTIONARY = "{ACAD_XDICTIONARY";
export declare const XDICT_HANDLE_CODE = 360;
export declare const REACTOR_HANDLE_CODE = 330;
export declare const OWNER_CODE = 330;
export declare const MAX_STR_LEN = 255;
export declare const EXT_MAX_STR_LEN = 2049;
export declare const COMPRESSED_TAGS = -10;
export declare const BYBLOCK = 0;
export declare const BYLAYER = 256;
export declare const BYOBJECT = 257;
export declare const RED = 1;
export declare const YELLOW = 2;
export declare const GREEN = 3;
export declare const CYAN = 4;
export declare const BLUE = 5;
export declare const MAGENTA = 6;
export declare const BLACK = 7;
export declare const WHITE = 7;
export declare const TRANSPARENCY_BYBLOCK = 16777216;
export declare const LINEWEIGHT_BYLAYER = -1;
export declare const LINEWEIGHT_BYBLOCK = -2;
export declare const LINEWEIGHT_DEFAULT = -3;
export declare const VALID_DXF_LINEWEIGHTS: readonly number[];
export declare const MAX_VALID_LINEWEIGHT: number;
export declare const VALID_DXF_LINEWEIGHT_VALUES: ReadonlySet<number>;
export declare const POLYLINE_CLOSED = 1;
export declare const POLYLINE_MESH_CLOSED_M_DIRECTION = 1;
export declare const POLYLINE_CURVE_FIT_VERTICES_ADDED = 2;
export declare const POLYLINE_SPLINE_FIT_VERTICES_ADDED = 4;
export declare const POLYLINE_3D_POLYLINE = 8;
export declare const POLYLINE_3D_POLYMESH = 16;
export declare const POLYLINE_MESH_CLOSED_N_DIRECTION = 32;
export declare const POLYLINE_POLYFACE = 64;
export declare const POLYLINE_GENERATE_LINETYPE_PATTERN = 128;
export declare const POLYMESH_NO_SMOOTH = 0;
export declare const POLYMESH_QUADRATIC_BSPLINE = 5;
export declare const POLYMESH_CUBIC_BSPLINE = 6;
export declare const POLYMESH_BEZIER_SURFACE = 8;
export declare const VERTEXNAMES: readonly [string, string, string, string];
export declare const VTX_EXTRA_VERTEX_CREATED = 1;
export declare const VTX_CURVE_FIT_TANGENT = 2;
export declare const VTX_SPLINE_VERTEX_CREATED = 8;
export declare const VTX_SPLINE_FRAME_CONTROL_POINT = 16;
export declare const VTX_3D_POLYLINE_VERTEX = 32;
export declare const VTX_3D_POLYGON_MESH_VERTEX = 64;
export declare const VTX_3D_POLYFACE_MESH_VERTEX = 128;
export declare const VERTEX_FLAGS: Record<string, number>;
export declare const POLYLINE_FLAGS: Record<string, number>;
export declare const BLK_ANONYMOUS = 1;
export declare const BLK_NON_CONSTANT_ATTRIBUTES = 2;
export declare const BLK_XREF = 4;
export declare const BLK_XREF_OVERLAY = 8;
export declare const BLK_EXTERNAL = 16;
export declare const BLK_RESOLVED = 32;
export declare const BLK_REFERENCED = 64;
export declare const LWPOLYLINE_CLOSED = 1;
export declare const LWPOLYLINE_PLINEGEN = 128;
export declare const DEFAULT_TTF = "DejaVuSans.ttf";
export declare const LEFT = 0;
export declare const CENTER = 1;
export declare const RIGHT = 2;
export declare const ALIGNED = 3;
export declare const FIT = 5;
export declare const BASELINE = 0;
export declare const BOTTOM = 1;
export declare const MIDDLE = 2;
export declare const TOP = 3;
export declare const MIRROR_X = 2;
export declare const BACKWARD = 2;
export declare const MIRROR_Y = 4;
export declare const UPSIDE_DOWN = 4;
export declare const VERTICAL_STACKED = 4;
export declare const SPECIAL_CHAR_ENCODING: Record<string, string>;
export declare const MTEXT_TOP_LEFT = 1;
export declare const MTEXT_TOP_CENTER = 2;
export declare const MTEXT_TOP_RIGHT = 3;
export declare const MTEXT_MIDDLE_LEFT = 4;
export declare const MTEXT_MIDDLE_CENTER = 5;
export declare const MTEXT_MIDDLE_RIGHT = 6;
export declare const MTEXT_BOTTOM_LEFT = 7;
export declare const MTEXT_BOTTOM_CENTER = 8;
export declare const MTEXT_BOTTOM_RIGHT = 9;
export declare const MTEXT_LEFT_TO_RIGHT = 1;
export declare const MTEXT_TOP_TO_BOTTOM = 3;
export declare const MTEXT_BY_STYLE = 5;
export declare const MTEXT_AT_LEAST = 1;
export declare const MTEXT_EXACT = 2;
export declare const MTEXT_COLOR_INDEX: Record<string, number>;
export declare const MTEXT_BG_OFF = 0;
export declare const MTEXT_BG_COLOR = 1;
export declare const MTEXT_BG_WINDOW_COLOR = 2;
export declare const MTEXT_BG_CANVAS_COLOR = 3;
export declare const MTEXT_TEXT_FRAME = 16;
export declare const CLOSED_SPLINE = 1;
export declare const PERIODIC_SPLINE = 2;
export declare const RATIONAL_SPLINE = 4;
export declare const PLANAR_SPLINE = 8;
export declare const LINEAR_SPLINE = 16;
export declare const HATCH_TYPE_USER_DEFINED = 0;
export declare const HATCH_TYPE_PREDEFINED = 1;
export declare const HATCH_TYPE_CUSTOM = 2;
export declare const HATCH_PATTERN_TYPE: readonly string[];
export declare const ISLAND_DETECTION: readonly string[];
export declare const HATCH_STYLE_NORMAL = 0;
export declare const HATCH_STYLE_NESTED = 0;
export declare const HATCH_STYLE_OUTERMOST = 1;
export declare const HATCH_STYLE_IGNORE = 2;
export declare const BOUNDARY_PATH_DEFAULT = 0;
export declare const BOUNDARY_PATH_EXTERNAL = 1;
export declare const BOUNDARY_PATH_POLYLINE = 2;
export declare const BOUNDARY_PATH_DERIVED = 4;
export declare const BOUNDARY_PATH_TEXTBOX = 8;
export declare const BOUNDARY_PATH_OUTERMOST = 16;
export declare function boundaryPathFlagNames(flags: number): string[];
export declare class BoundaryPathState {
    readonly external: boolean;
    readonly derived: boolean;
    readonly textbox: boolean;
    readonly outermost: boolean;
    constructor({ external, derived, textbox, outermost, }?: {
        external?: boolean;
        derived?: boolean;
        textbox?: boolean;
        outermost?: boolean;
    });
    static fromFlags(flag: number): BoundaryPathState;
    get default(): boolean;
}
export declare const GRADIENT_TYPES: ReadonlySet<string>;
export declare const VSF_PERSPECTIVE_MODE = 1;
export declare const VSF_FRONT_CLIPPING = 2;
export declare const VSF_BACK_CLIPPING = 4;
export declare const VSF_USC_FOLLOW = 8;
export declare const VSF_FRONT_CLIPPING_NOT_AT_EYE = 16;
export declare const VSF_UCS_ICON_VISIBILITY = 32;
export declare const VSF_UCS_ICON_AT_ORIGIN = 64;
export declare const VSF_FAST_ZOOM = 128;
export declare const VSF_SNAP_MODE = 256;
export declare const VSF_GRID_MODE = 512;
export declare const VSF_ISOMETRIC_SNAP_STYLE = 1024;
export declare const VSF_HIDE_PLOT_MODE = 2048;
export declare const VSF_KISOPAIR_TOP = 4096;
export declare const VSF_KISOPAIR_RIGHT = 8192;
export declare const VSF_VIEWPORT_ZOOM_LOCKING = 16384;
export declare const VSF_LOCK_ZOOM = 16384;
export declare const VSF_CURRENTLY_ALWAYS_ENABLED = 32768;
export declare const VSF_NON_RECTANGULAR_CLIPPING = 65536;
export declare const VSF_TURN_VIEWPORT_OFF = 131072;
export declare const VSF_NO_GRID_LIMITS = 262144;
export declare const VSF_ADAPTIVE_GRID_DISPLAY = 524288;
export declare const VSF_SUBDIVIDE_GRID = 1048576;
export declare const VSF_GRID_FOLLOW_WORKPLANE = 2097152;
export declare const VRM_2D_OPTIMIZED = 0;
export declare const VRM_WIREFRAME = 1;
export declare const VRM_HIDDEN_LINE = 2;
export declare const VRM_FLAT_SHADED = 3;
export declare const VRM_GOURAUD_SHADED = 4;
export declare const VRM_FLAT_SHADED_WITH_WIREFRAME = 5;
export declare const VRM_GOURAUD_SHADED_WITH_WIREFRAME = 6;
export declare const IMAGE_SHOW = 1;
export declare const IMAGE_SHOW_WHEN_NOT_ALIGNED = 2;
export declare const IMAGE_USE_CLIPPING_BOUNDARY = 4;
export declare const IMAGE_TRANSPARENCY_IS_ON = 8;
export declare const UNDERLAY_CLIPPING = 1;
export declare const UNDERLAY_ON = 2;
export declare const UNDERLAY_MONOCHROME = 4;
export declare const UNDERLAY_ADJUST_FOR_BG = 8;
export declare const DIM_LINEAR = 0;
export declare const DIM_ALIGNED = 1;
export declare const DIM_ANGULAR = 2;
export declare const DIM_DIAMETER = 3;
export declare const DIM_RADIUS = 4;
export declare const DIM_ANGULAR_3P = 5;
export declare const DIM_ORDINATE = 6;
export declare const DIM_ARC = 8;
export declare const DIM_BLOCK_EXCLUSIVE = 32;
export declare const DIM_ORDINATE_TYPE = 64;
export declare const DIM_USER_LOCATION_OVERRIDE = 128;
export declare const DIMZIN_SUPPRESS_ZERO_FEET_AND_PRECISELY_ZERO_INCHES = 0;
export declare const DIMZIN_INCLUDES_ZERO_FEET_AND_PRECISELY_ZERO_INCHES = 1;
export declare const DIMZIN_INCLUDES_ZERO_FEET_AND_SUPPRESSES_ZERO_INCHES = 2;
export declare const DIMZIN_INCLUDES_ZERO_INCHES_AND_SUPPRESSES_ZERO_FEET = 3;
export declare const DIMZIN_SUPPRESSES_LEADING_ZEROS = 4;
export declare const DIMZIN_SUPPRESSES_TRAILING_ZEROS = 8;
export declare const ATTRIB_INVISIBLE = 1;
export declare const ATTRIB_CONST = 2;
export declare const ATTRIB_VERIFY = 4;
export declare const ATTRIB_IS_PRESET = 8;
export declare const ATTRIB_TYPE_SINGLE_LINE = 1;
export declare const ATTRIB_TYPE_MULTI_LINE = 2;
export declare const ATTDEF_TYPE_MULTI_LINE = 4;
export declare const INVALID_NAME_CHARACTERS = "<>/\\\":;?*=`";
export declare const INVALID_LAYER_NAME_CHARACTERS: ReadonlySet<string>;
export declare const STD_SCALES: Record<number, readonly [number, number]>;
export declare const RASTER_UNITS: Record<string, number>;
export declare const REVERSE_RASTER_UNITS: Record<number, string>;
export declare const MODEL_SPACE_R2000 = "*Model_Space";
export declare const MODEL_SPACE_R12 = "$Model_Space";
export declare const PAPER_SPACE_R2000 = "*Paper_Space";
export declare const PAPER_SPACE_R12 = "$Paper_Space";
export declare const TMP_PAPER_SPACE_NAME = "*Paper_Space999999";
export declare const MODEL_SPACE: ReadonlySet<string>;
export declare const PAPER_SPACE: ReadonlySet<string>;
export declare const LAYOUT_NAMES: ReadonlySet<string>;
export declare const DIMJUST: Record<string, number>;
export declare const DIMTAD: Record<string, number>;
export declare const DEFAULT_ENCODING = "cp1252";
export declare const MLINE_TOP = 0;
export declare const MLINE_ZERO = 1;
export declare const MLINE_BOTTOM = 2;
export declare const MLINE_HAS_VERTICES = 1;
export declare const MLINE_CLOSED = 2;
export declare const MLINE_SUPPRESS_START_CAPS = 4;
export declare const MLINE_SUPPRESS_END_CAPS = 8;
export declare const MLINESTYLE_FILL = 1;
export declare const MLINESTYLE_MITER = 2;
export declare const MLINESTYLE_START_SQUARE = 16;
export declare const MLINESTYLE_START_INNER_ARC = 32;
export declare const MLINESTYLE_START_ROUND = 64;
export declare const MLINESTYLE_END_SQUARE = 256;
export declare const MLINESTYLE_END_INNER_ARC = 512;
export declare const MLINESTYLE_END_ROUND = 1024;
export declare const OVR_ALPHA_KEY = "ADSK_XREC_LAYER_ALPHA_OVR";
export declare const OVR_COLOR_KEY = "ADSK_XREC_LAYER_COLOR_OVR";
export declare const OVR_LTYPE_KEY = "ADSK_XREC_LAYER_LINETYPE_OVR";
export declare const OVR_LW_KEY = "ADSK_XREC_LAYER_LINEWT_OVR";
export declare const OVR_ALPHA_CODE = 440;
export declare const OVR_COLOR_CODE = 420;
export declare const OVR_LTYPE_CODE = 343;
export declare const OVR_LW_CODE = 91;
export declare const OVR_VP_HANDLE_CODE = 335;
export declare const OVR_APP_ALPHA = "{ADSK_LYR_ALPHA_OVERRIDE";
export declare const OVR_APP_COLOR = "{ADSK_LYR_COLOR_OVERRIDE";
export declare const OVR_APP_LTYPE = "{ADSK_LYR_LINETYPE_OVERRIDE";
export declare const OVR_APP_LW = "{ADSK_LYR_LINEWT_OVERRIDE";
