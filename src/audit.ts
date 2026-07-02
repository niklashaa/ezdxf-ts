// PORT: stub — real port in phase 6 (ezdxf/audit.py).
//
// Only the `AuditError` codes referenced by entity code (grep of
// entities/*.py + entitydb.py for `AuditError.<CODE>`) and the `Auditor`
// members that entity code calls are declared here — no audit logic. Integer
// values mirror upstream `audit.AuditError(IntEnum)` so entity error reporting
// stays faithful when the real Auditor lands.

export enum AuditError {
  REMOVED_INVALID_DXF_OBJECT = 12,
  UNDEFINED_LINETYPE = 100,
  INVALID_TABLE_HANDLE = 110,
  UNDEFINED_TEXT_STYLE = 102,
  UNDEFINED_BLOCK = 103,
  REMOVE_EMPTY_GROUP = 105,
  GROUP_ENTITIES_IN_DIFFERENT_LAYOUTS = 106,
  MISSING_REQUIRED_SEQEND = 107,
  RESET_MLINE_STYLE = 113,
  INVALID_GROUP_ENTITIES = 114,
  UNDEFINED_BLOCK_NAME = 115,
  MISSING_PERSISTENT_REACTOR = 118,
  BLOCK_NAME_MISMATCH = 119,
  CREATED_MISSING_OBJECT = 112,
  INVALID_ENTITY_HANDLE = 201,
  INVALID_MLINESTYLE_HANDLE = 206,
  INVALID_DIMSTYLE = 207,
  INVALID_MAJOR_AXIS = 211,
  INVALID_VERTEX_COUNT = 212,
  INVALID_DICTIONARY_ENTRY = 213,
  INVALID_MLINE_VERTEX = 215,
  INVALID_MLINESTYLE_ELEMENT_COUNT = 216,
  INVALID_SPLINE_DEFINITION = 217,
  INVALID_SPLINE_CONTROL_POINT_COUNT = 218,
  INVALID_SPLINE_FIT_POINT_COUNT = 219,
  INVALID_SPLINE_KNOT_VALUE_COUNT = 220,
  INVALID_SPLINE_WEIGHT_COUNT = 221,
  INVALID_CREASE_VALUE_COUNT = 224,
  INVALID_ELLIPSE_RATIO = 225,
  INVALID_HATCH_BOUNDARY_PATH = 226,
  TAG_ATTRIBUTE_MISSING = 227,
}

// PORT: stub — types only the members entity/entitydb code calls on an Auditor.
// Signatures are intentionally loose; the real interface lands in phase 6.
export interface Auditor {
  doc: unknown;
  entitydb: unknown;
  addError(code: number, message?: string, dxfEntity?: unknown, data?: unknown): void;
  fixedError(code: number, message?: string, dxfEntity?: unknown, data?: unknown): void;
  trash(entity: unknown): void;
  addPostAuditJob(job: unknown): void;
  checkOwnerExist(entity: unknown): void;
  checkForValidLayerName(entity: unknown): void;
  checkEntityColorIndex(entity: unknown): void;
  checkEntityLinetype(entity: unknown): void;
  checkEntityLineweight(entity: unknown): void;
  checkExtrusionVector(entity: unknown): void;
  checkTextStyle(entity: unknown): void;
  checkTransparency(entity: unknown): void;
}
