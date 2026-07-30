import type { DXFEntity } from "./entities/dxfentity.js";
import type { Drawing } from "./document.js";
export declare const __all__: readonly ["Auditor", "AuditError", "audit", "BlockCycleDetector"];
export declare enum AuditError {
    MISSING_REQUIRED_ROOT_DICT_ENTRY = 1,
    DUPLICATE_TABLE_ENTRY_NAME = 2,
    POINTER_TARGET_NOT_EXIST = 3,
    TABLE_NOT_FOUND = 4,
    MISSING_SECTION_TAG = 5,
    MISSING_SECTION_NAME_TAG = 6,
    MISSING_ENDSEC_TAG = 7,
    FOUND_TAG_OUTSIDE_SECTION = 8,
    REMOVED_UNSUPPORTED_SECTION = 9,
    REMOVED_UNSUPPORTED_TABLE = 10,
    REMOVED_INVALID_GRAPHIC_ENTITY = 11,
    REMOVED_INVALID_DXF_OBJECT = 12,
    REMOVED_STANDALONE_ATTRIB_ENTITY = 13,
    MISPLACED_ROOT_DICT = 14,
    ROOT_DICT_NOT_FOUND = 15,
    REMOVED_ENTITY_WITH_INVALID_OWNER_HANDLE = 16,
    MODELSPACE_NOT_FOUND = 17,
    ACTIVE_PAPERSPACE_LAYOUT_NOT_FOUND = 18,
    UNDEFINED_LINETYPE = 100,
    UNDEFINED_DIMENSION_STYLE = 101,
    UNDEFINED_TEXT_STYLE = 102,
    UNDEFINED_BLOCK = 103,
    INVALID_BLOCK_REFERENCE_CYCLE = 104,
    REMOVE_EMPTY_GROUP = 105,
    GROUP_ENTITIES_IN_DIFFERENT_LAYOUTS = 106,
    MISSING_REQUIRED_SEQEND = 107,
    ORPHANED_LAYOUT_ENTITY = 108,
    ORPHANED_PAPER_SPACE_BLOCK_RECORD_ENTITY = 109,
    INVALID_TABLE_HANDLE = 110,
    DECODING_ERROR = 111,
    CREATED_MISSING_OBJECT = 112,
    RESET_MLINE_STYLE = 113,
    INVALID_GROUP_ENTITIES = 114,
    UNDEFINED_BLOCK_NAME = 115,
    INVALID_INTEGER_VALUE = 116,
    INVALID_FLOATING_POINT_VALUE = 117,
    MISSING_PERSISTENT_REACTOR = 118,
    BLOCK_NAME_MISMATCH = 119,
    INVALID_ENTITY_HANDLE = 201,
    INVALID_OWNER_HANDLE = 202,
    INVALID_LAYER_NAME = 203,
    INVALID_COLOR_INDEX = 204,
    INVALID_LINEWEIGHT = 205,
    INVALID_MLINESTYLE_HANDLE = 206,
    INVALID_DIMSTYLE = 207,
    INVALID_EXTRUSION_VECTOR = 210,
    INVALID_MAJOR_AXIS = 211,
    INVALID_VERTEX_COUNT = 212,
    INVALID_DICTIONARY_ENTRY = 213,
    INVALID_CHARACTER = 214,
    INVALID_MLINE_VERTEX = 215,
    INVALID_MLINESTYLE_ELEMENT_COUNT = 216,
    INVALID_SPLINE_DEFINITION = 217,
    INVALID_SPLINE_CONTROL_POINT_COUNT = 218,
    INVALID_SPLINE_FIT_POINT_COUNT = 219,
    INVALID_SPLINE_KNOT_VALUE_COUNT = 220,
    INVALID_SPLINE_WEIGHT_COUNT = 221,
    INVALID_DIMENSION_GEOMETRY_LOCATION = 222,
    INVALID_TRANSPARENCY = 223,
    INVALID_CREASE_VALUE_COUNT = 224,
    INVALID_ELLIPSE_RATIO = 225,
    INVALID_HATCH_BOUNDARY_PATH = 226,
    TAG_ATTRIBUTE_MISSING = 227,
    INVALID_MESH_DATA = 228
}
export declare const REQUIRED_ROOT_DICT_ENTRIES: readonly ["ACAD_GROUP", "ACAD_PLOTSTYLENAME"];
/** Minimal text stream: only `write` is required (like Python `TextIO`). */
export interface TextStream {
    write(s: string): void;
}
export declare class ErrorEntry {
    code: number;
    entity: DXFEntity | null;
    message: string;
    data: unknown;
    constructor(code: number, message?: string, dxfEntity?: DXFEntity | null, data?: unknown);
}
export declare class Auditor {
    doc: Drawing;
    private _rootdictHandle;
    errors: ErrorEntry[];
    fixes: ErrorEntry[];
    private _trashcan;
    private _postAuditJobs;
    constructor(doc: Drawing);
    reset(): void;
    /** PORT: `__len__` — count of unfixed errors. */
    get length(): number;
    /** PORT: `__iter__` — iterate over all unfixed errors. */
    [Symbol.iterator](): IterableIterator<ErrorEntry>;
    get entitydb(): Drawing["entitydb"] | null;
    /** `true` if any unrecoverable errors were detected. */
    get hasErrors(): boolean;
    /** `true` if any recoverable errors were fixed while auditing. */
    get hasFixes(): boolean;
    /** `true` if the DXF document has any errors or fixes. */
    get hasIssues(): boolean;
    printErrorReport(errors?: ErrorEntry[] | null, stream?: TextStream): void;
    printFixedErrors(stream?: TextStream): void;
    addError(code: number, message?: string, dxfEntity?: DXFEntity | null, data?: unknown): void;
    fixedError(code: number, message?: string, dxfEntity?: DXFEntity | null, data?: unknown): void;
    /**
     * Remove error messages NOT defined by integer error `codes`.
     *
     * This is useful to remove errors which are not important for a specific file
     * usage.
     */
    purge(codes: Set<number>): void;
    run(): ErrorEntry[];
    emptyTrashcan(): void;
    trash(entity: DXFEntity | null | undefined): void;
    get hasTrashcan(): boolean;
    addPostAuditJob(job: () => void): void;
    checkRootDict(): boolean;
    checkRootDictEntries(): void;
    checkModelspaceExist(): void;
    checkActiveLayoutExist(): void;
    checkTables(): void;
    /** Audit all entities stored in the entity database. */
    auditAllDatabaseEntities(): void;
    execPostAuditJobs(): void;
    /**
     * Check for usage of undefined line types. AutoCAD does not load DXF files
     * with undefined line types.
     */
    checkEntityLinetype(entity: DXFEntity): void;
    /** Check for usage of undefined text styles. */
    checkTextStyle(entity: DXFEntity): void;
    /** Check for usage of undefined dimension styles. */
    checkDimensionStyle(entity: DXFEntity): void;
    /** Check layer names for invalid characters: <>/\":;?*|=' */
    checkForValidLayerName(entity: DXFEntity): void;
    checkEntityColorIndex(entity: DXFEntity): void;
    checkEntityLineweight(entity: DXFEntity): void;
    checkOwnerExist(entity: DXFEntity): void;
    checkExtrusionVector(entity: DXFEntity): void;
    checkTransparency(entity: DXFEntity): void;
    checkBlockReferenceCycles(): void;
}
export declare class BlockCycleDetector {
    key: (name: string) => string;
    blocks: Record<string, Set<string>>;
    constructor(doc: Drawing);
    private _buildBlockLedger;
    hasCycle(blockName: string): boolean;
}
/**
 * Setup an `Auditor` object, run the audit process for `entity` and return the
 * result as `Auditor` object.
 *
 * @param entity DXF entity to validate
 * @param doc bounded DXF document of `entity`
 */
export declare function audit(entity: DXFEntity, doc: Drawing): Auditor;
