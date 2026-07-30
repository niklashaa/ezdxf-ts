/**
 * A DXF subclass definition: an optional subclass marker name plus its ordered
 * map of attribute-name → `DXFAttr`.
 *
 * PORT: Python `NamedTuple(name, attribs)` → a small immutable class. The
 * attribute map is a plain object (mirroring the upstream `dict` literal); its
 * keys are attribute identifiers (never integer-like), so JS preserves the
 * upstream insertion order that `groupCodeMapping` depends on.
 */
export declare class DefSubclass {
    readonly name: string | null;
    readonly attribs: Record<string, DXFAttr>;
    constructor(name: string | null, attribs: Record<string, DXFAttr>);
}
export declare const VIRTUAL_TAG = -666;
/** Extended Attribute Types. */
export declare enum XType {
    point2d = 1,// 2D points only
    point3d = 2,// 3D points only
    any_point = 3,// 2D or 3D points
    callback = 4
}
export type ValidatorFn = (value: unknown) => boolean;
export type FixerFn = (value: unknown) => unknown;
export declare const RETURN_DEFAULT: unique symbol;
export type ReturnDefault = typeof RETURN_DEFAULT;
/** Constructor options for {@link DXFAttr} (everything except the group code). */
export interface DXFAttrOptions {
    xtype?: XType;
    default?: unknown;
    optional?: boolean;
    dxfversion?: string;
    getter?: string;
    setter?: string;
    alias?: string;
    validator?: ValidatorFn;
    fixer?: FixerFn | ReturnDefault;
}
/**
 * Represents a DXF attribute for a DXF entity, accessible by the DXF namespace
 * `DXFEntity.dxf` like `entity.dxf.color = 7`. These definitions are immutable
 * by design (not by implementation).
 *
 * Extended Attribute Types
 * ------------------------
 * - XType.point2d:   2D points only
 * - XType.point3d:   3D point only
 * - XType.any_point: mixed 2D/3D point
 * - XType.callback:  Calls getCallbackValue(entity) to get the value of DXF
 *   attribute 'name', and calls setCallbackValue(entity, value) to set it.
 *
 * See example definition: ezdxf.entities.dxfgfx.acdb_entity.
 */
export declare class DXFAttr {
    /** Attribute name, set by {@link DXFAttributes} construction. */
    name: string;
    /** DXF group code. */
    code: number;
    /** Extended attribute type. */
    xtype: XType | undefined;
    /** DXF default value. */
    default: unknown;
    /**
     * If true, this attribute is exported to DXF files only if the given value
     * differs from the default value.
     */
    optional: boolean;
    /**
     * Valid for all DXF versions starting from the specified DXF version, default
     * is DXF12 = 'AC1009'.
     */
    dxfversion: string;
    /** DXF entity getter method name for callback attributes. */
    getter: string;
    /** DXF entity setter method name for callback attributes. */
    setter: string;
    /** Alternative name for this attribute. */
    alias: string;
    /**
     * Returns true if given value is valid - the validator should be as fast as
     * possible!
     */
    validator: ValidatorFn | undefined;
    /**
     * Returns a fixed value for invalid attributes; the fixer is called only if
     * the validator returns false.
     */
    fixer: FixerFn | undefined;
    constructor(code: number, options?: DXFAttrOptions);
    private _returnDefault;
    toString(): string;
    /**
     * Shallow copy — mirrors Python `copy.copy(dxfattr)`, used to build alias
     * attributes. All field references are copied as-is (including `fixer`).
     */
    clone(): DXFAttr;
    /**
     * Executes a callback function in `entity` to get a DXF value. The callback
     * function is named by `this.getter`.
     *
     * PORT: entity-callback dispatch; the full descriptor/namespace semantics land
     * in phase 3. Python raised `DXFAttributeError` for both a missing getter
     * method (AttributeError) and a null getter (TypeError); a non-callable lookup
     * here maps to the "invalid getter" message.
     *
     * @throws {DXFAttributeError} getter method does not exist / is not callable.
     */
    getCallbackValue(entity: unknown): unknown;
    /**
     * Executes a callback function in `entity` to set a DXF value. The callback
     * function is named by `this.setter`.
     *
     * PORT: see {@link getCallbackValue}.
     *
     * @throws {DXFAttributeError} setter method does not exist / is not callable.
     */
    setCallbackValue(entity: unknown, value: unknown): void;
    isValidValue(value: unknown): boolean;
}
/**
 * Builds a group-code → name mapping for a subclass.
 *
 * - Unique group codes are stored as `code -> name`.
 * - Duplicate group codes are stored as `code -> [name1, name2, ...]`.
 *
 * The order of appearance is important, therefore callback attributes are
 * included too (marked with a leading `*`), but they should not be loaded into
 * the DXF namespace.
 *
 * PORT: Python `dict[int, str | list[str]]` → `Map<number, string | string[]>`
 * (Map guarantees the insertion order upstream relies on).
 */
export declare function groupCodeMapping(subclass: DefSubclass, { ignore }?: {
    ignore?: Iterable<number>;
}): Map<number, string | string[]>;
/**
 * Merges several unique group-code mappings into one.
 *
 * PORT: Python raised `TypeError` (native, non-DXF context per CONVENTIONS) if a
 * mapping has non-string values or overlapping group codes.
 */
export declare function mergeGroupCodeMappings(...mappings: ReadonlyMap<number, unknown>[]): Map<number, string>;
/**
 * Registry of all `DXFAttr` definitions of an entity, aggregated across its
 * subclass definitions and keyed by attribute name (aliases included).
 */
export declare class DXFAttributes {
    private _attribs;
    constructor(...subclassdefs: DefSubclass[]);
    has(name: string): boolean;
    get(key: string): DXFAttr | undefined;
    /**
     * Yields `[group code, name]` tuples for all attributes with a positive group
     * code, optionally filtered by `func(name)`.
     */
    buildGroupCodeItems(func?: (name: string) => boolean): Generator<[number, string]>;
}
