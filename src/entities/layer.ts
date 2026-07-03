// Copyright (c) 2019-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/layer.py — the DXF LAYER entity plus the shared
// `acdb_symbol_table_record` DefSubclass (imported by every other table-entry
// module) and the VIEWPORT layer-override machinery (LayerOverrides). See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-A).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `acdb_symbol_table_record` — the empty "AcDbSymbolTableRecord" DefSubclass
//   is hoisted here (as upstream) and re-exported by ltype/textstyle/... so
//   there is a single shared instance.
// * `color`/`rgb` — Python `@property` on the class (distinct from the DXF
//   attribute `dxf.color`/`dxf.true_color`); ported as class getters/setters.
//   `rgb`'s getter returns an `RGB` (from colors.int2rgb) and its setter accepts
//   `RGB | readonly number[]` (TS permits divergent get/set types).
// * doc-coupled methods (`rename`, `set_required_attributes`, `get_vp_overrides`
//   and the LayerOverrides load/store helpers, `audit`, `register_resources`,
//   `map_resources`) reference tables/entitydb/xref/Viewport that land in later
//   phases. They are ported faithfully but typed structurally against the `doc`
//   (see `LayerDoc`), guarded by `doc` presence, and are not exercised by the
//   phase-3 tests. The Viewport-coupled bits (`is_layer_frozen_in_vp`,
//   `rename_frozen_layer`) are stubbed with "phase 5" PORT notes.
// ============================================================================

import {
  isValidLayerName,
  isValidTableName,
  isValidLineweight,
  fixLineweight,
  isIntegerBool,
  isValidRgb,
} from "../lldxf/validator.js";
import type { ValidatorFn, FixerFn } from "../lldxf/attributes.js";
import {
  DXF12,
  SUBCLASS_MARKER,
  DXF2000,
  DXF2007,
  DXF2004,
  INVALID_NAME_CHARACTERS,
  DXFValueError,
  LINEWEIGHT_BYBLOCK,
  LINEWEIGHT_BYLAYER,
  LINEWEIGHT_DEFAULT,
  OVR_ALPHA_KEY,
  OVR_COLOR_KEY,
  OVR_LTYPE_KEY,
  OVR_LW_KEY,
  OVR_ALPHA_CODE,
  OVR_COLOR_CODE,
  OVR_LTYPE_CODE,
  OVR_LW_CODE,
  OVR_VP_HANDLE_CODE,
  OVR_APP_ALPHA,
  OVR_APP_COLOR,
  OVR_APP_LTYPE,
  OVR_APP_LW,
} from "../lldxf/const.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import {
  int2rgb,
  rgb2int,
  transparency2float,
  float2transparency,
  decodeRawColor,
  encodeRawColor,
  COLOR_TYPE_ACI,
  COLOR_TYPE_RGB,
  RGB,
} from "../colors.js";
import { AuditError, type Auditor } from "../audit.js";
import { DXFTag } from "../lldxf/types.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: `logging.getLogger("ezdxf")` — no ported test observes log output;
// modelled as no-ops like the other ported modules.
const logger = {
  debug(_msg: string): void {},
};

export function isValidLayerColorIndex(aci: number): boolean {
  // BYBLOCK or BYLAYER is not valid a layer color!
  return -256 < aci && aci < 256 && aci !== 0;
}

export function fixLayerColor(aci: number): number {
  return isValidLayerColorIndex(aci) ? aci : 7;
}

export function isValidLayerLineweight(lw: number): boolean {
  if (isValidLineweight(lw)) {
    if (lw !== LINEWEIGHT_BYLAYER && lw !== LINEWEIGHT_BYBLOCK) {
      return true;
    }
  }
  return false;
}

export function fixLayerLineweight(lw: number): number {
  if (lw === LINEWEIGHT_BYLAYER || lw === LINEWEIGHT_BYBLOCK) {
    return LINEWEIGHT_DEFAULT;
  } else {
    return fixLineweight(lw);
  }
}

// The empty base DefSubclass shared by ALL table-entry records — exported here
// (as upstream) and imported by ltype/textstyle/dimstyle/appid/...
export const acdb_symbol_table_record: DefSubclass = new DefSubclass(
  "AcDbSymbolTableRecord",
  {},
);

export const acdb_layer_table_record: DefSubclass = new DefSubclass(
  "AcDbLayerTableRecord",
  {
    // Layer name as string
    name: new DXFAttr(2, { validator: isValidLayerName as ValidatorFn }),
    flags: new DXFAttr(70, { default: 0 }),
    // ACI color index, color < 0 indicates layer status: off
    color: new DXFAttr(62, {
      default: 7,
      validator: isValidLayerColorIndex as ValidatorFn,
      fixer: fixLayerColor as FixerFn,
    }),
    // True color as 24 bit int value: 0x00RRGGBB
    true_color: new DXFAttr(420, { dxfversion: DXF2004, optional: true }),
    // Linetype name as string
    linetype: new DXFAttr(6, {
      default: "Continuous",
      validator: isValidTableName as ValidatorFn,
    }),
    // 0 = don't plot layer; 1 = plot layer
    plot: new DXFAttr(290, {
      default: 1,
      dxfversion: DXF2000,
      optional: true,
      validator: isIntegerBool as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    // Default lineweight 1/100 mm, min 0 = 0.0mm, max 211 = 2.11mm
    lineweight: new DXFAttr(370, {
      default: LINEWEIGHT_DEFAULT,
      dxfversion: DXF2000,
      validator: isValidLayerLineweight as ValidatorFn,
      fixer: fixLayerLineweight as FixerFn,
    }),
    // Handle to PlotStyleName, group code 390 is required by AutoCAD
    plotstyle_handle: new DXFAttr(390, { dxfversion: DXF2000 }),
    // Handle to Material object
    material_handle: new DXFAttr(347, { dxfversion: DXF2007 }),
    // Handle to ???
    unknown1: new DXFAttr(348, { dxfversion: DXF2007, optional: true }),
  },
);
// PORT: all group codes in acdb_layer_table_record are unique, so the mapping
// never contains string[] arrays — cast to the flat map the loader expects.
const acdb_layer_table_record_group_codes = groupCodeMapping(
  acdb_layer_table_record,
) as ReadonlyMap<number, string>;
const AcAecLayerStandard = "AcAecLayerStandard";
const AcCmTransparency = "AcCmTransparency";

// PORT: structural view of the (later-phase) Drawing document and the resources
// the doc-coupled Layer methods touch. Replace with the real Drawing type once
// tables/entitydb land.
interface TableLike {
  hasEntry(name: string): boolean;
  key(name: string): string;
  replace(name: string, entity: Layer): void;
  get(name: string): { dxf: { handle: string; name: string } } | null;
  contains(name: string): boolean;
  // PORT: property form so `new` is a plain member name, not a construct
  // signature (see tools/complexLtype.ts).
  new: (name: string) => unknown;
}
interface EntityDBWalk {
  values(): Iterable<DXFEntity>;
  get(handle: string): DXFEntity | null | undefined;
}
interface LayerDoc {
  layers: TableLike;
  linetypes: TableLike;
  styles: TableLike;
  appids: { contains(name: string): boolean; new: (name: string) => unknown };
  materials: { get(name: string): DXFEntity | string };
  plotstyles: { get(name: string): DXFEntity | string };
  entitydb: EntityDBWalk;
}

// PORT: `ezdxf.xref.Registry` / `ResourceMapper` are phase-6 modules; typed
// structurally with just the surface the LAYER register/map resources touch.
interface LayerRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLinetype(name: string): void;
}
interface LayerResourceMapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  mapExistingHandle(
    source: DXFEntity,
    clone: DXFEntity,
    name: string,
    opts: { optional: boolean },
  ): void;
}

/** DXF LAYER entity */
export class Layer extends DXFEntity {
  static override DXFTYPE = "LAYER";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_symbol_table_record,
    acdb_layer_table_record,
  );
  static override DEFAULT_ATTRIBS: Record<string, unknown> = { name: "0" };
  static readonly FROZEN = 0b00000001;
  static readonly THAW = 0b11111110;
  static readonly LOCK = 0b00000100;
  static readonly UNLOCK = 0b11111011;

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, acdb_layer_table_record_group_codes);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_layer_table_record.name);
    }

    this.dxf.exportDxfAttribs(tagwriter, [
      "name",
      "flags",
      "color",
      "true_color",
      "linetype",
      "plot",
      "lineweight",
      "plotstyle_handle",
      "material_handle",
      "unknown1",
    ]);
  }

  setRequiredAttributes(): void {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    const doc = this.doc as unknown as LayerDoc;
    if (!this.dxf.hasattr("material_handle")) {
      const global_ = doc.materials.get("Global");
      const handle =
        global_ instanceof DXFEntity ? global_.dxf.handle : global_;
      this.dxf.set("material_handle", handle);
    }
    if (!this.dxf.hasattr("plotstyle_handle")) {
      const normal = doc.plotstyles.get("Normal");
      const handle = normal instanceof DXFEntity ? normal.dxf.handle : normal;
      this.dxf.set("plotstyle_handle", handle);
    }
  }

  /** Returns `true` if layer is frozen. */
  isFrozen(): boolean {
    return ((this.dxf.get("flags") as number) & Layer.FROZEN) > 0;
  }

  /** Freeze layer. */
  freeze(): void {
    this.dxf.set("flags", (this.dxf.get("flags") as number) | Layer.FROZEN);
  }

  /** Thaw layer. */
  thaw(): void {
    this.dxf.set("flags", (this.dxf.get("flags") as number) & Layer.THAW);
  }

  /** Returns `true` if layer is locked. */
  isLocked(): boolean {
    return ((this.dxf.get("flags") as number) & Layer.LOCK) > 0;
  }

  /** Lock layer, entities on this layer are not editable in CAD applications. */
  lock(): void {
    this.dxf.set("flags", (this.dxf.get("flags") as number) | Layer.LOCK);
  }

  /** Unlock layer, entities on this layer are editable in CAD applications. */
  unlock(): void {
    this.dxf.set("flags", (this.dxf.get("flags") as number) & Layer.UNLOCK);
  }

  /** Returns `true` if layer is off. */
  isOff(): boolean {
    return (this.dxf.get("color") as number) < 0;
  }

  /** Returns `true` if layer is on. */
  isOn(): boolean {
    return !this.isOff();
  }

  /** Switch layer `on` (visible). */
  on(): void {
    this.dxf.set("color", Math.abs(this.dxf.get("color") as number));
  }

  /** Switch layer `off` (invisible). */
  off(): void {
    this.dxf.set("color", -Math.abs(this.dxf.get("color") as number));
  }

  /**
   * Get layer color, safe method for getting the layer color, because
   * `dxf.color` is negative for layer status `off`.
   */
  getColor(): number {
    return Math.abs(this.dxf.get("color") as number);
  }

  /**
   * Set layer color, safe method for setting the layer color, because
   * `dxf.color` is negative for layer status `off`.
   */
  setColor(color: number): void {
    color = this.isOn() ? Math.abs(color) : -Math.abs(color);
    this.dxf.set("color", color);
  }

  /**
   * Returns RGB true color as `RGB` or `null` if attribute `dxf.true_color` is
   * not set.
   */
  get rgb(): RGB | null {
    if (this.dxf.hasattr("true_color")) {
      return int2rgb(this.dxf.get("true_color") as number);
    } else {
      return null;
    }
  }

  /** Set RGB true color as (r, g, b)-tuple e.g. (12, 34, 56). */
  set rgb(rgb: RGB | readonly number[]) {
    this.dxf.set("true_color", rgb2int(rgb));
  }

  /**
   * Get layer color, safe method for getting the layer color, because
   * `dxf.color` is negative for layer status `off`.
   */
  get color(): number {
    return this.getColor();
  }

  /**
   * Set layer color, safe method for setting the layer color, because
   * `dxf.color` is negative for layer status `off`.
   */
  set color(value: number) {
    this.setColor(value);
  }

  get description(): string {
    let xdata;
    try {
      xdata = this.getXdata(AcAecLayerStandard);
    } catch (e) {
      if (e instanceof DXFValueError) {
        return "";
      }
      throw e;
    }
    if (xdata.length > 1) {
      // this is the usual case in BricsCAD
      return xdata[1]!.value as string;
    } else {
      return "";
    }
  }

  set description(value: string) {
    // create AppID table entry if not present
    const doc = this.doc as unknown as LayerDoc | null;
    if (doc && !doc.appids.contains(AcAecLayerStandard)) {
      doc.appids.new(AcAecLayerStandard);
    }
    this.discardXdata(AcAecLayerStandard);
    this.setXdata(AcAecLayerStandard, [
      [1000, ""],
      [1000, value],
    ]);
  }

  get transparency(): number {
    let xdata;
    try {
      xdata = this.getXdata(AcCmTransparency);
    } catch (e) {
      if (e instanceof DXFValueError) {
        return 0.0;
      }
      throw e;
    }
    const t = xdata[0]!.value as number;
    if (t & 0x2000000) {
      // is this a real transparency value?
      // Transparency BYBLOCK (0x01000000) make no sense for a layer!?
      return transparency2float(t);
    }
    return 0.0;
  }

  set transparency(value: number) {
    // create AppID table entry if not present
    const doc = this.doc as unknown as LayerDoc | null;
    if (doc && !doc.appids.contains(AcCmTransparency)) {
      doc.appids.new(AcCmTransparency);
    }
    if (0 <= value && value <= 1) {
      this.discardXdata(AcCmTransparency);
      this.setXdata(AcCmTransparency, [[1071, float2transparency(value)]]);
    } else {
      // ValueError -> native Error
      throw new Error("Value out of range [0, 1].");
    }
  }

  /**
   * Rename layer and all known (documented) references to this layer.
   *
   * @throws Error if `name` contains invalid characters, if layer `name`
   *   already exists, or when renaming layers "0"/"DEFPOINTS".
   */
  rename(name: string): void {
    if (!isValidLayerName(name)) {
      throw new Error(
        `Name contains invalid characters: ${INVALID_NAME_CHARACTERS}.`,
      );
    }
    if (this.doc == null) {
      throw new Error("valid DXF document is required");
    }
    const doc = this.doc as unknown as LayerDoc;
    const layers = doc.layers;
    const currentName = this.dxf.get("name") as string;
    if (["0", "defpoints"].includes(currentName.toLowerCase())) {
      throw new Error(`Can not rename layer "${currentName}".`);
    }
    if (layers.hasEntry(name)) {
      throw new Error(`Layer "${name}" already exist.`);
    }
    const old = this.dxf.get("name") as string;
    this.dxf.set("name", name);
    layers.replace(old, this);
    this.renameLayerReferences(old, name);
  }

  private renameLayerReferences(oldName: string, newName: string): void {
    if (this.doc == null) {
      throw new Error("valid DXF document is required");
    }
    const doc = this.doc as unknown as LayerDoc;
    const key = doc.layers.key.bind(doc.layers);
    const oldKey = key(oldName);
    for (const e of doc.entitydb.values()) {
      if (e.dxf.hasattr("layer") && key(e.dxf.get("layer") as string) === oldKey) {
        e.dxf.set("layer", newName);
      }
      const entityType = e.dxftype();
      if (entityType === "VIEWPORT") {
        // PORT: needs Viewport.rename_frozen_layer — phase 5.
        (e as unknown as { renameFrozenLayer(o: string, n: string): void }).renameFrozenLayer(
          oldName,
          newName,
        );
      } else if (entityType === "LAYER_FILTER") {
        // todo: if LAYER_FILTER implemented, add support for renaming layers
        logger.debug(
          `renaming layer "${oldName}" - document contains LAYER_FILTER`,
        );
      } else if (entityType === "LAYER_INDEX") {
        // todo: if LAYER_INDEX implemented, add support for renaming layers
        logger.debug(
          `renaming layer "${oldName}" - document contains LAYER_INDEX`,
        );
      }
    }
  }

  /** Returns the `LayerOverrides` object for this layer. */
  getVpOverrides(): LayerOverrides {
    return new LayerOverrides(this);
  }

  override registerResources(registry: LayerRegistryLike): void {
    if (this.doc == null) {
      throw new Error("LAYER entity must be assigned to a document");
    }
    super.registerResources(registry as never);
    // PORT: upstream reads `dxf.linetype`, which resolves the DXF default
    // ("Continuous") when unset — use `getDefault`, not `get` (null would break
    // the registry).
    registry.addLinetype(this.dxf.getDefault("linetype") as string);
    registry.addHandle(this.dxf.get("material_handle") as string | undefined);
    // current plot style will be replaced by default plot style "Normal"
  }

  override mapResources(clone: this, mapping: LayerResourceMapperLike): void {
    super.mapResources(clone, mapping as never);
    this.dxf.set(
      "linetype",
      mapping.getLinetype(this.dxf.getDefault("linetype") as string),
    );

    mapping.mapExistingHandle(this, clone, "material_handle", { optional: true });
    // remove handles pointing to the source document:
    clone.dxf.discard("plotstyle_handle"); // replaced by plot style "Normal"
    clone.dxf.discard("unknown1");

    // create required handles to resources in the target document
    clone.setRequiredAttributes();
    // todo: map layer overrides
    // remove layer overrides
    clone.discardExtensionDict();
  }

  override audit(auditor: Auditor): void {
    super.audit(auditor);
    const linetype = this.dxf.linetype as string;
    if ((auditor.doc as unknown as { linetypes: TableLike }).linetypes.hasEntry(linetype)) {
      return;
    }
    this.dxf.linetype = "Continuous";
    auditor.fixedError(
      AuditError.UNDEFINED_LINETYPE,
      `Replaced undefined linetype ${linetype} in layer '${this.dxf.name}' by CONTINUOUS`,
      this,
      linetype,
    );
  }
}

/**
 * The layer attribute values overridden in a single VIEWPORT (ported as a plain
 * data holder — upstream is a `@dataclass`).
 */
export class OverrideAttributes {
  constructor(
    public aci: number,
    public rgb: RGB | null,
    public transparency: number,
    public linetype: string,
    public lineweight: number,
  ) {}
}

/**
 * Stores the layer attributes overridden in VIEWPORT entities, where each
 * VIEWPORT can have individual layer attribute overrides (ACI color, true
 * color, linetype, lineweight, transparency).
 */
export class LayerOverrides {
  private _layer: Layer;
  private _overrides: Map<string, OverrideAttributes>;

  constructor(layer: Layer) {
    if (layer.doc == null) {
      throw new Error("valid DXF document required");
    }
    this._layer = layer;
    this._overrides = loadLayerOverrides(layer);
  }

  /**
   * Returns `true` if attribute overrides exist for the given VIEWPORT handle.
   * Returns `true` if `any` attribute overrides exist if the given handle is
   * `undefined`.
   */
  hasOverrides(vpHandle?: string): boolean {
    if (vpHandle === undefined) {
      return this._overrides.size > 0;
    }
    return this._overrides.has(vpHandle);
  }

  /**
   * Write VIEWPORT overrides back into the Layer entity. Without a commit() all
   * changes are lost!
   */
  commit(): void {
    storeLayerOverrides(this._layer, this._overrides);
  }

  private acquireOverrides(vpHandle: string): OverrideAttributes {
    let ovr = this._overrides.get(vpHandle);
    if (ovr === undefined) {
      ovr = defaultOvrSettings(this._layer);
      this._overrides.set(vpHandle, ovr);
    }
    return ovr;
  }

  private getOverrides(vpHandle: string): OverrideAttributes {
    const ovr = this._overrides.get(vpHandle);
    if (ovr === undefined) {
      return defaultOvrSettings(this._layer);
    }
    return ovr;
  }

  /** Override the ACI color. @throws Error on invalid color value. */
  setColor(vpHandle: string, value: number): void {
    // BYBLOCK or BYLAYER is not valid a layer color
    if (!isValidLayerColorIndex(value)) {
      throw new Error(`invalid ACI value: ${value}`);
    }
    this.acquireOverrides(vpHandle).aci = value;
  }

  /** Returns the ACI override or the original layer value if none exists. */
  getColor(vpHandle: string): number {
    return this.getOverrides(vpHandle).aci;
  }

  /**
   * Set the RGB override as (red, green, blue) tuple or `null` to remove the
   * true color setting. @throws Error on invalid RGB value.
   */
  setRgb(vpHandle: string, value: RGB | null): void {
    if (value !== null && !isValidRgb(value)) {
      throw new Error(`invalid RGB value: ${value}`);
    }
    this.acquireOverrides(vpHandle).rgb = value;
  }

  /**
   * Returns the RGB override or the original layer value if none exists.
   * Returns `null` if no true color value is set.
   */
  getRgb(vpHandle: string): RGB | null {
    return this.getOverrides(vpHandle).rgb;
  }

  /**
   * Set the transparency override. 0.0 is opaque and 1.0 is fully transparent.
   * @throws Error on invalid transparency value.
   */
  setTransparency(vpHandle: string, value: number): void {
    if (!(0.0 <= value && value <= 1.0)) {
      throw new Error(
        `invalid transparency: ${value}, has to be in the range [0, 1]`,
      );
    }
    this.acquireOverrides(vpHandle).transparency = value;
  }

  /**
   * Returns the transparency override or the original layer value if none
   * exists. Returns 0.0 for opaque and 1.0 for fully transparent.
   */
  getTransparency(vpHandle: string): number {
    return this.getOverrides(vpHandle).transparency;
  }

  /** Set the linetype override. @throws Error without a LTYPE table entry. */
  setLinetype(vpHandle: string, value: string): void {
    const doc = this._layer.doc as unknown as LayerDoc;
    if (!doc.linetypes.contains(value)) {
      throw new Error(
        `invalid linetype: ${value}, a linetype table entry is required`,
      );
    }
    this.acquireOverrides(vpHandle).linetype = value;
  }

  /** Returns the linetype override or the original layer value if none exists. */
  getLinetype(vpHandle: string): string {
    return this.getOverrides(vpHandle).linetype;
  }

  /** Returns the lineweight override or the original layer value if none exists. */
  getLineweight(vpHandle: string): number {
    return this.getOverrides(vpHandle).lineweight;
  }

  /** Set the lineweight override. @throws Error on invalid lineweight value. */
  setLineweight(vpHandle: string, value: number): void {
    if (!isValidLayerLineweight(value)) {
      throw new Error(
        `invalid lineweight: ${value}, a linetype table entry is required`,
      );
    }
    this.acquireOverrides(vpHandle).lineweight = value;
  }

  /**
   * Discard all attribute overrides for the given VIEWPORT handle or for all
   * VIEWPORT entities if the handle is `undefined`.
   */
  discard(vpHandle?: string): void {
    if (vpHandle === undefined) {
      this._overrides.clear();
      return;
    }
    this._overrides.delete(vpHandle);
  }
}

/** Returns the default settings of the layer. */
export function defaultOvrSettings(layer: Layer): OverrideAttributes {
  return new OverrideAttributes(
    layer.color,
    layer.rgb,
    layer.transparency,
    layer.dxf.get("linetype") as string,
    layer.dxf.get("lineweight") as number,
  );
}

/**
 * Returns `true` if layer is frozen in the VIEWPORT defined by the vp_handle.
 */
export function isLayerFrozenInVp(layer: Layer, vpHandle: string): boolean {
  const doc = layer.doc as unknown as LayerDoc;
  // PORT: needs Viewport.frozen_layers — phase 5.
  const vp = doc.entitydb.get(vpHandle) as
    | (DXFEntity & { frozenLayers: string[] })
    | null
    | undefined;
  if (vp != null) {
    return vp.frozenLayers.includes(layer.dxf.get("name") as string);
  }
  return false;
}

// PORT: structural surfaces for the extension-dict / XRECORD storage the layer
// override load/store helpers use. XRecord/ExtensionDict are ported, but the
// override machinery is untested at this pin and its `doc`/`entitydb` couplings
// land in phase 4/5, so these are typed loosely with PORT notes.
interface XRecordLike {
  tags: {
    findAll(code: number): Iterable<DXFTag>;
  };
  dxf: { set(k: string, v: unknown): void };
  reset(tags: DXFTag[]): void;
  destroy(): void;
}
interface XDictLike {
  get(key: string): unknown;
  addXrecord(key: string): XRecordLike;
  discard(key: string): void;
}

/** Load all VIEWPORT overrides from the layer extension dictionary. */
export function loadLayerOverrides(
  layer: Layer,
): Map<string, OverrideAttributes> {
  const overrides: Map<string, OverrideAttributes> = new Map();

  const getOvr = (vpHandle: string): OverrideAttributes => {
    let ovr = overrides.get(vpHandle);
    if (ovr === undefined) {
      ovr = defaultOvrSettings(layer);
      overrides.set(vpHandle, ovr);
    }
    return ovr;
  };

  const setAlpha = (vpHandle: string, value: number): void => {
    getOvr(vpHandle).transparency = transparency2float(value);
  };

  const setColor = (vpHandle: string, value: number): void => {
    const ovr = getOvr(vpHandle);
    const [type_, data] = decodeRawColor(value);
    if (type_ === COLOR_TYPE_ACI) {
      ovr.aci = data as number;
    } else if (type_ === COLOR_TYPE_RGB) {
      ovr.rgb = data as RGB;
    }
  };

  const setLtype = (vpHandle: string, ltHandle: string): void => {
    const ltype = entitydb.get(ltHandle);
    if (ltype != null) {
      getOvr(vpHandle).linetype = ltype.dxf.get("name") as string;
    }
  };

  const setLw = (vpHandle: string, value: number): void => {
    getOvr(vpHandle).lineweight = value;
  };

  const setXdictState = (): void => {
    const xdict = layer.getExtensionDict() as unknown as XDictLike;
    const entries: [string, number, (vp: string, v: never) => void][] = [
      [OVR_ALPHA_KEY, OVR_ALPHA_CODE, setAlpha as never],
      [OVR_COLOR_KEY, OVR_COLOR_CODE, setColor as never],
      [OVR_LTYPE_KEY, OVR_LTYPE_CODE, setLtype as never],
      [OVR_LW_KEY, OVR_LW_CODE, setLw as never],
    ];
    for (const [key, code, setter] of entries) {
      const xrec = xdict.get(key) as XRecordLike | null;
      if (xrec != null) {
        for (const [vpHandle, value] of loadOvrValues(xrec, code)) {
          setter(vpHandle, value as never);
        }
      }
    }
  };

  if (layer.doc == null) {
    throw new Error("valid DXF document required");
  }
  const doc = layer.doc as unknown as LayerDoc;
  const entitydb = doc.entitydb;

  if (!layer.hasExtensionDict) {
    return overrides;
  }

  setXdictState();
  return overrides;
}

function loadOvrValues(
  xrec: XRecordLike,
  groupCode: number,
): Array<[string, unknown]> {
  const tags = xrec.tags;
  const handles = [...tags.findAll(OVR_VP_HANDLE_CODE)].map((t) => t.value as string);
  const values = [...tags.findAll(groupCode)].map((t) => t.value);
  const result: Array<[string, unknown]> = [];
  const n = Math.min(handles.length, values.length);
  for (let i = 0; i < n; i++) {
    result.push([handles[i]!, values[i]]);
  }
  return result;
}

/**
 * Store all VIEWPORT overrides in the layer extension dictionary. Replaces all
 * existing overrides!
 */
export function storeLayerOverrides(
  layer: Layer,
  overrides: Map<string, OverrideAttributes>,
): void {
  const getXdict = (): XDictLike => {
    if (layer.hasExtensionDict) {
      return layer.getExtensionDict() as unknown as XDictLike;
    } else {
      return layer.newExtensionDict() as unknown as XDictLike;
    }
  };

  const setXdictTags = (key: string, tags: DXFTag[]): void => {
    const xdict = getXdict();
    let xrec = xdict.get(key) as XRecordLike | null;
    // PORT: upstream checks `isinstance(xrec, XRecord)`; the concrete XRecord
    // type is not imported here to avoid coupling — a non-null non-XRECORD entry
    // is logged and replaced upstream. Structural check kept minimal.
    if (xrec != null && !("reset" in xrec)) {
      logger.debug(
        `Found entity as override storage in ${String(layer)} but expected XRECORD`,
      );
      xrec = null;
    }
    if (xrec == null) {
      xrec = xdict.addXrecord(key);
      xrec.dxf.set("cloning", 1);
    }
    xrec.reset(tags);
  };

  const delXdictTags = (key: string): void => {
    if (!layer.hasExtensionDict) {
      return;
    }
    const xdict = layer.getExtensionDict() as unknown as XDictLike;
    const xrec = xdict.get(key) as XRecordLike | null;
    if (xrec != null) {
      xrec.destroy();
      xdict.discard(key);
    }
  };

  const makeTags = (
    data: Array<[unknown, string]>,
    name: string,
    code: number,
  ): DXFTag[] => {
    const tags: DXFTag[] = [];
    for (const [value, vpHandle] of data) {
      tags.push(
        new DXFTag(102, name),
        new DXFTag(OVR_VP_HANDLE_CODE, vpHandle),
        new DXFTag(code, value),
        new DXFTag(102, "}"),
      );
    }
    return tags;
  };

  const collectAlphas = (): Array<[unknown, string]> => {
    const out: Array<[unknown, string]> = [];
    for (const [vpHandle, ovr] of vpExist) {
      if (ovr.transparency !== def.transparency) {
        out.push([float2transparency(ovr.transparency), vpHandle]);
      }
    }
    return out;
  };

  const collectColors = (): Array<[unknown, string]> => {
    const out: Array<[unknown, string]> = [];
    for (const [vpHandle, ovr] of vpExist) {
      if (ovr.aci !== def.aci || !rgbEquals(ovr.rgb, def.rgb)) {
        const rawColor =
          ovr.rgb === null ? encodeRawColor(ovr.aci) : encodeRawColor(ovr.rgb);
        out.push([rawColor, vpHandle]);
      }
    }
    return out;
  };

  const collectLinetypes = (): Array<[unknown, string]> => {
    const out: Array<[unknown, string]> = [];
    for (const [vpHandle, ovr] of vpExist) {
      if (ovr.linetype !== def.linetype) {
        const ltype = doc.linetypes.get(ovr.linetype);
        if (ltype != null) {
          out.push([ltype.dxf.handle, vpHandle]);
        }
      }
    }
    return out;
  };

  const collectLineweights = (): Array<[unknown, string]> => {
    const out: Array<[unknown, string]> = [];
    for (const [vpHandle, ovr] of vpExist) {
      if (ovr.lineweight !== def.lineweight) {
        out.push([ovr.lineweight, vpHandle]);
      }
    }
    return out;
  };

  if (layer.doc == null) {
    throw new Error("valid DXF document required");
  }
  const doc = layer.doc as unknown as LayerDoc;
  const entitydb = doc.entitydb;
  const vpExist = new Map<string, OverrideAttributes>();
  for (const [vpHandle, ovr] of overrides) {
    const e = entitydb.get(vpHandle);
    if (e != null && e.isAlive) {
      vpExist.set(vpHandle, ovr);
    }
  }
  const def = defaultOvrSettings(layer);

  const alphas = collectAlphas();
  if (alphas.length) {
    setXdictTags(OVR_ALPHA_KEY, makeTags(alphas, OVR_APP_ALPHA, OVR_ALPHA_CODE));
  } else {
    delXdictTags(OVR_ALPHA_KEY);
  }

  const colors = collectColors();
  if (colors.length) {
    setXdictTags(OVR_COLOR_KEY, makeTags(colors, OVR_APP_COLOR, OVR_COLOR_CODE));
  } else {
    delXdictTags(OVR_COLOR_KEY);
  }

  const linetypes = collectLinetypes();
  if (linetypes.length) {
    setXdictTags(OVR_LTYPE_KEY, makeTags(linetypes, OVR_APP_LTYPE, OVR_LTYPE_CODE));
  } else {
    delXdictTags(OVR_LTYPE_KEY);
  }

  const lineweights = collectLineweights();
  if (lineweights.length) {
    setXdictTags(OVR_LW_KEY, makeTags(lineweights, OVR_APP_LW, OVR_LW_CODE));
  } else {
    delXdictTags(OVR_LW_KEY);
  }
}

// PORT: Python compares `RGB` tuples with `==`; RGB here is a class, so compare
// componentwise (both null counts as equal).
function rgbEquals(a: RGB | null, b: RGB | null): boolean {
  if (a === null || b === null) {
    return a === b;
  }
  return a.r === b.r && a.g === b.g && a.b === b.b;
}

factory.registerEntity(Layer as unknown as typeof DXFEntity);
