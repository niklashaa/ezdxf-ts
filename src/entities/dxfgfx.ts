// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dxfgfx.py — `DXFGraphic`, the common base class for all
// graphic entities (a subclass of `DXFEntity`), the `AcDbEntity` subclass
// definition (`acdb_entity` / `acdb_entity_group_codes`), the `SeqEnd` entity
// and the module-level helper functions. See CONVENTIONS.md and
// docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Python `@property` getters/setters → TS getters/setters (rgb, transparency,
//   isTransparencyByLayer, isTransparencyByBlock, isPostTransformRequired).
// * Python `@rgb.deleter` (`del entity.rgb`) has no TS accessor equivalent, so
//   the deleter is exposed as the explicit method `deleteRgb()`; the ported
//   test calls `entity.deleteRgb()` where upstream writes `del entity.rgb`.
// * `raise NotImplementedError()` (base `transform`) → `throw new Error(
//   "NotImplementedError")`; subclasses override it, the translate/scale/rotate
//   family delegate to it exactly like upstream.
// * `Drawing` / `BaseLayout` / `xref.Registry` / `xref.ResourceMapper` are
//   later-phase modules; the members touched here (linetypes/appids, layout
//   move/unlink, resource add/get) are typed structurally and not exercised by
//   the phase-3 tests (the cases needing a real `Drawing` are `it.skip`ped).
// ============================================================================

import * as factory from "./factory.js";
import { options } from "../options.js";
import {
  isValidLayerName,
  isValidTableName,
  isValidAciColor,
  isIntegerBool,
  isValidLineweight,
  fixLineweight,
  isPositive,
  isTransparency,
} from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn, FixerFn } from "../lldxf/attributes.js";
import { int2rgb, rgb2int, transparency2float, float2transparency, RGB } from "../colors.js";
import {
  DXF12,
  DXF2000,
  DXF2004,
  DXF2007,
  DXF2013,
  SUBCLASS_MARKER,
  TRANSPARENCY_BYBLOCK,
  DEFAULT_TEXT_FONT,
  DEFAULT_TEXT_STYLE,
  DXFInvalidLineType,
  DXFValueError,
  DXFStructureError,
  DXFKeyError,
  DXFTableEntryError,
  DXFAttributeError,
} from "../lldxf/const.js";
import { OCS, Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import { loadProxyGraphic, exportProxyGraphic } from "../proxygraphic.js";
import {
  DXFEntity,
  base_class,
  SubclassProcessor,
  DXFTagStorage,
} from "./dxfentity.js";
import type { DrawingLike } from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { Auditor } from "../audit.js";

export const GRAPHIC_PROPERTIES: ReadonlySet<string> = new Set([
  "layer",
  "linetype",
  "color",
  "lineweight",
  "ltscale",
  "true_color",
  "color_name",
  "transparency",
]);

export const acdb_entity: DefSubclass = new DefSubclass("AcDbEntity", {
  // Layer name as string, no auto fix for invalid names!
  layer: new DXFAttr(8, { default: "0", validator: isValidLayerName as ValidatorFn }),
  // Linetype name as string, no auto fix for invalid names!
  linetype: new DXFAttr(6, {
    default: "BYLAYER",
    optional: true,
    validator: isValidTableName as ValidatorFn,
  }),
  // ACI color index, BYBLOCK=0, BYLAYER=256, BYOBJECT=257:
  color: new DXFAttr(62, {
    default: 256,
    optional: true,
    validator: isValidAciColor as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // modelspace=0, paperspace=1
  paperspace: new DXFAttr(67, {
    default: 0,
    optional: true,
    validator: isIntegerBool,
    fixer: RETURN_DEFAULT,
  }),
  // Lineweight in mm times 100 (e.g. 0.13mm = 13). Smallest line weight is 13
  // and biggest line weight is 200, values outside this range prevents AutoCAD
  // from loading the file.
  // Special values: BYLAYER=-1, BYBLOCK=-2, DEFAULT=-3
  lineweight: new DXFAttr(370, {
    default: -1,
    dxfversion: DXF2000,
    optional: true,
    validator: isValidLineweight as ValidatorFn,
    fixer: fixLineweight as FixerFn,
  }),
  ltscale: new DXFAttr(48, {
    default: 1.0,
    dxfversion: DXF2000,
    optional: true,
    validator: isPositive as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // visible=0, invisible=1
  invisible: new DXFAttr(60, { default: 0, dxfversion: DXF2000, optional: true }),
  // True color as 0x00RRGGBB 24-bit value
  // True color always overrides ACI "color"!
  true_color: new DXFAttr(420, { dxfversion: DXF2004, optional: true }),
  // Color name as string. Color books are stored in .stb config files?
  color_name: new DXFAttr(430, { dxfversion: DXF2004, optional: true }),
  // Transparency value 0x020000TT 0 = fully transparent / 255 = opaque
  // Special value 0x01000000 == ByBlock
  // unset value means ByLayer
  transparency: new DXFAttr(440, {
    dxfversion: DXF2004,
    optional: true,
    validator: isTransparency,
  }),
  // Shadow mode:
  // 0 = Casts and receives shadows
  // 1 = Casts shadows
  // 2 = Receives shadows
  // 3 = Ignores shadows
  shadow_mode: new DXFAttr(284, { dxfversion: DXF2007, optional: true }),
  material_handle: new DXFAttr(347, { dxfversion: DXF2007, optional: true }),
  visualstyle_handle: new DXFAttr(348, { dxfversion: DXF2007, optional: true }),
  // PlotStyleName type enum (AcDb::PlotStyleNameType). Stored and moved around
  // as a 16-bit integer. Custom non-entity
  plotstyle_enum: new DXFAttr(380, {
    dxfversion: DXF2007,
    default: 1,
    optional: true,
  }),
  // Handle value of the PlotStyleName object, basically a hard pointer, but
  // has a different range to make backward compatibility easier to deal with.
  plotstyle_handle: new DXFAttr(390, { dxfversion: DXF2007, optional: true }),
});
export const acdb_entity_group_codes: ReadonlyMap<number, string | string[]> =
  groupCodeMapping(acdb_entity);

// PORT: `xref.Registry` / `xref.ResourceMapper` surfaces DXFGraphic touches
// (phase 6). These are structural supersets of the base `DXFEntity`
// registry/mapper surfaces (they include `addAppid`/`addHandle` /
// `getHandle`/`mapPointers`) so the overrides stay assignable to the base
// methods and the `super` calls need no cast.
interface GraphicRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLayer(name: string): void;
  addLinetype(name: string): void;
}
interface GraphicResourceMapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
}

// PORT: `BaseLayout` surface used by the layout helpers (phase 4).
interface BaseLayoutLike {
  doc: DrawingLike | null;
  addEntity(entity: DXFEntity): void;
  moveToLayout(entity: DXFEntity, layout: BaseLayoutLike): void;
  unlinkEntity(entity: DXFEntity): void;
  deleteEntity(entity: DXFEntity): void;
}

export function elevationToZAxis(dxf: DXFNamespace, names: Iterable<string>): void {
  // The elevation group code (38) is only used for DXF R11 and prior and
  // ignored for DXF R2000 and later.
  // DXF R12 and later store the entity elevation in the z-axis of the
  // vertices, but AutoCAD supports elevation for R12 if no z-axis is present.
  // DXF types with legacy elevation support:
  // SOLID, TRACE, TEXT, CIRCLE, ARC, TEXT, ATTRIB, ATTDEF, INSERT, SHAPE

  // The elevation is only used for DXF R12 if no z-axis is stored in the DXF
  // file. This is a problem because ezdxf loads the vertices always as 3D
  // vertex including a z-axis even if no z-axis is present in DXF file.
  if (dxf.hasattr("elevation")) {
    const elevation = dxf.get("elevation") as number;
    // ezdxf does not export the elevation attribute for any DXF version
    dxf.discard("elevation");
    if (elevation === 0) {
      return;
    }

    for (const name of names) {
      const v = dxf.get(name) as { z: number; replace(x?: number, y?: number, z?: number): unknown } | null;
      // Only use elevation value if z-axis is 0, this will not work for
      // situations where an elevation and a z-axis=0 is present, but let's
      // assume if the elevation group code is used the z-axis is not
      // present if z-axis is 0.
      if (v != null && v.z === 0) {
        dxf.set(name, v.replace(undefined, undefined, elevation));
      }
    }
  }
}

/**
 * Common base class for all graphic entities, a subclass of {@link DXFEntity}.
 * These entities reside in entity spaces like modelspace, paperspace or block.
 */
export class DXFGraphic extends DXFEntity {
  static override DXFTYPE = "DXFGFX";
  static override DEFAULT_ATTRIBS: Record<string, unknown> = { layer: "0" };
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity);

  /**
   * Adds subclass processing for 'AcDbEntity', requires previous base class
   * processing by parent class. (internal API)
   */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // subclasses using simpleDxfattribsLoader() bypass this method!!!
    const dxf = super.loadDxfAttribs(processor);
    if (processor === undefined) {
      return dxf;
    }
    const r12 = processor.r12;
    // It is valid to mix up the base class with AcDbEntity class.
    processor.appendBaseClassToAcdbEntity();

    // Load proxy graphic data if requested
    if (options.loadProxyGraphics) {
      // length tag has group code 92 until DXF R2010
      let code: number;
      if (processor.dxfversion && processor.dxfversion < DXF2013) {
        code = 92;
      } else {
        code = 160;
      }
      this.proxyGraphic = loadProxyGraphic(processor.subclasses[r12 ? 0 : 1]!, {
        lengthCode: code,
      });
    }
    processor.fastLoadDxfattribs(dxf, acdb_entity_group_codes, 1);
    return dxf;
  }

  /**
   * Post-processing and integrity validation after entity creation.
   * (internal API)
   */
  override postNewHook(): void {
    if (this.doc) {
      const linetypes = (this.doc as unknown as { linetypes: { has(name: string): boolean } | Iterable<unknown> }).linetypes;
      // PORT: Python `self.dxf.linetype not in self.doc.linetypes`. Attribute
      // access (not `.get()`) applies the DXFAttr default ("BYLAYER") when the
      // linetype is unset — required for entities created via `factory.new`
      // without an explicit linetype (e.g. render/polyline virtual entities).
      const linetype = (this.dxf as unknown as { linetype: string }).linetype;
      if (!linetypesContains(linetypes, linetype)) {
        throw new DXFInvalidLineType(`Linetype "${linetype}" not defined.`);
      }
    }
  }

  /** Returns RGB true color as {@link RGB} or `null` if true_color is not set. */
  get rgb(): RGB | null {
    if (this.dxf.hasattr("true_color")) {
      return int2rgb(this.dxf.get("true_color") as number);
    }
    return null;
  }

  /**
   * Set RGB true color as (r, g, b) tuple e.g. [12, 34, 56].
   *
   * @throws {TypeError} input value `rgb` has invalid type
   */
  set rgb(rgb: RGB | readonly number[]) {
    this.dxf.set("true_color", rgb2int(rgb));
  }

  /**
   * PORT: Python `@rgb.deleter` — delete the RGB true color value. Exposed as an
   * explicit method because TS accessors have no deleter.
   */
  deleteRgb(): void {
    this.dxf.discard("true_color");
  }

  /**
   * Get transparency as float value between 0 and 1, 0 is opaque and 1 is 100%
   * transparent (invisible). Transparency by block returns always 0.
   */
  get transparency(): number {
    if (this.dxf.hasattr("transparency")) {
      const value = this.dxf.get("transparency") as number;
      if (isTransparency(value)) {
        if (value & TRANSPARENCY_BYBLOCK) {
          // just check flag state
          return 0.0;
        }
        return transparency2float(value);
      }
    }
    return 0.0;
  }

  /**
   * Set transparency as float value between 0 and 1, 0 is opaque and 1 is 100%
   * transparent (invisible).
   */
  set transparency(transparency: number) {
    this.dxf.set("transparency", float2transparency(transparency));
  }

  /** Returns `true` if entity inherits transparency from layer. */
  get isTransparencyByLayer(): boolean {
    return !this.dxf.hasattr("transparency");
  }

  /** Returns `true` if entity inherits transparency from block. */
  get isTransparencyByBlock(): boolean {
    return this.dxf.get("transparency", 0) === TRANSPARENCY_BYBLOCK;
  }

  /**
   * Returns the important common properties layer, color, linetype, lineweight,
   * ltscale, true_color and color_name as `dxfattribs` object.
   */
  graphicProperties(): Record<string, unknown> {
    const attribs: Record<string, unknown> = {};
    for (const key of GRAPHIC_PROPERTIES) {
      if (this.dxf.hasattr(key)) {
        attribs[key] = this.dxf.get(key);
      }
    }
    return attribs;
  }

  /**
   * Returns object coordinate system (OCS) for 2D entities like Text or Circle,
   * returns a pass-through OCS for entities without OCS support.
   */
  ocs(): OCS {
    // extrusion is only defined for 2D entities like Text, Circle, ...
    if (this.dxf.isSupported("extrusion")) {
      const extrusion = this.dxf.get("extrusion", [0, 0, 1]) as UVec;
      return new OCS(extrusion);
    } else {
      return new OCS();
    }
  }

  /** Set owner attribute and paperspace flag. (internal API) */
  setOwner(owner: string | null, paperspace = 0): void {
    this.dxf.owner = owner;
    if (paperspace) {
      this.dxf.paperspace = paperspace;
    } else {
      this.dxf.discard("paperspace");
    }
  }

  /**
   * Store linked or attached entities. Same API for both types of appended
   * data, because entities with linked entities (POLYLINE, INSERT) have no
   * attached entities and vice versa. (internal API)
   */
  linkEntity(_entity: DXFEntity): void {
    // pass
  }

  /** Export entity specific data as DXF tags. (internal API) */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    // Base class export is done by parent class.
    this.exportAcdbEntity(tagwriter);
    // XDATA and embedded objects export is also done by the parent class.
  }

  /** Export subclass 'AcDbEntity' as DXF tags. (internal API) */
  exportAcdbEntity(tagwriter: AbstractTagWriter): void {
    // Full control over tag order and YES, sometimes order matters
    const notR12 = tagwriter.dxfversion > DXF12;
    if (notR12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_entity.name as string);
    }

    this.dxf.exportDxfAttribs(tagwriter, [
      "paperspace",
      "layer",
      "linetype",
      "material_handle",
      "color",
      "lineweight",
      "ltscale",
      "invisible",
      "true_color",
      "color_name",
      "transparency",
      "plotstyle_enum",
      "plotstyle_handle",
      "shadow_mode",
      "visualstyle_handle",
    ]);

    if (this.proxyGraphic && notR12 && options.storeProxyGraphics) {
      // length tag has group code 92 until DXF R2010
      exportProxyGraphic(this.proxyGraphic, tagwriter, tagwriter.dxfversion < DXF2013 ? 92 : 160);
    }
  }

  /**
   * Returns the owner layout or `null` if entity is not assigned to any layout.
   */
  getLayout(): BaseLayoutLike | null {
    if (this.dxf.owner === null || this.doc === null) {
      // unlinked entity
      return null;
    }
    const doc = this.doc as unknown as {
      layouts: { getLayoutByKey(key: string): BaseLayoutLike };
      blocks: { getBlockLayoutByHandle(handle: string): BaseLayoutLike };
    };
    try {
      return doc.layouts.getLayoutByKey(this.dxf.owner as string);
    } catch (e) {
      if (!(e instanceof DXFKeyError)) {
        throw e;
      }
    }
    try {
      return doc.blocks.getBlockLayoutByHandle(this.dxf.owner as string);
    } catch (e) {
      if (e instanceof DXFTableEntryError) {
        return null;
      }
      throw e;
    }
  }

  /**
   * Unlink entity from associated layout. Does nothing if entity is already
   * unlinked.
   *
   * It is more efficient to call the `unlinkEntity` method of the associated
   * layout, especially if you have to unlink more than one entity.
   */
  unlinkFromLayout(): void {
    if (!this.isAlive) {
      throw new TypeError("Can not unlink destroyed entity.");
    }

    if (this.doc === null) {
      // no doc -> no layout
      this.dxf.owner = null;
      return;
    }

    const layout = this.getLayout();
    if (layout) {
      layout.unlinkEntity(this);
    }
  }

  /**
   * Move entity from model space or a paper space layout to another layout.
   * For block layout as source, the block layout has to be specified. Moving
   * between different DXF drawings is not supported.
   *
   * @throws {DXFStructureError} for moving between different DXF drawings
   */
  moveToLayout(layout: BaseLayoutLike, source: BaseLayoutLike | null = null): void {
    if (source === null) {
      source = this.getLayout();
      if (source === null) {
        throw new DXFValueError("Source layout for entity not found.");
      }
    }
    source.moveToLayout(this, layout);
  }

  /**
   * Copy entity to another `layout`, returns the new created entity. Copying
   * between different DXF drawings is not supported.
   *
   * @throws {DXFStructureError} for copying between different DXF drawings
   */
  copyToLayout(layout: BaseLayoutLike): this {
    if (this.doc !== layout.doc) {
      throw new DXFStructureError(
        "Copying between different DXF drawings is not supported.",
      );
    }

    const newEntity = this.copy();
    layout.addEntity(newEntity);
    return newEntity;
  }

  /**
   * Audit and repair graphical DXF entities.
   *
   * Important: Do not delete entities while auditing process, because this
   * would alter the entity database while iterating, instead use
   * `auditor.trash(entity)` to delete invalid entities after auditing
   * automatically.
   */
  override audit(auditor: Auditor): void {
    if (this.doc !== auditor.doc) {
      throw new Error("AssertionError: Auditor for different DXF document.");
    }
    if (!this.isAlive) {
      return;
    }

    super.audit(auditor);
    auditor.checkOwnerExist(this);
    const dxf = this.dxf;
    if (dxf.hasattr("layer")) {
      auditor.checkForValidLayerName(this);
    }
    if (dxf.hasattr("linetype")) {
      auditor.checkEntityLinetype(this);
    }
    if (dxf.hasattr("color")) {
      auditor.checkEntityColorIndex(this);
    }
    if (dxf.hasattr("lineweight")) {
      auditor.checkEntityLineweight(this);
    }
    if (dxf.hasattr("extrusion")) {
      auditor.checkExtrusionVector(this);
    }
    if (dxf.hasattr("transparency")) {
      auditor.checkTransparency(this);
    }
  }

  /**
   * Inplace transformation interface, returns `self` (floating interface).
   *
   * @param m 4x4 transformation matrix ({@link Matrix44})
   */
  transform(_m: Matrix44): this {
    throw new Error("NotImplementedError");
  }

  /** Should be called if the main entity transformation was successful. */
  postTransform(m: Matrix44): void {
    if (this.xdata !== undefined) {
      this.xdata.transform(m);
    }
  }

  /** Check if post transform call is required. */
  get isPostTransformRequired(): boolean {
    return this.xdata !== undefined;
  }

  /**
   * Translate entity inplace about `dx` in x-axis, `dy` in y-axis and `dz` in
   * z-axis, returns `self` (floating interface).
   *
   * Basic implementation uses the {@link transform} interface, subclasses may
   * have faster implementations.
   */
  translate(dx: number, dy: number, dz: number): this {
    return this.transform(Matrix44.translate(dx, dy, dz));
  }

  /**
   * Scale entity inplace about `sx` in x-axis, `sy` in y-axis and `sz` in
   * z-axis, returns `self` (floating interface).
   */
  scale(sx: number, sy: number, sz: number): this {
    return this.transform(Matrix44.scale(sx, sy, sz));
  }

  /**
   * Scale entity inplace uniform about `s` in x-axis, y-axis and z-axis,
   * returns `self` (floating interface).
   */
  scaleUniform(s: number): this {
    return this.transform(Matrix44.scale(s));
  }

  /**
   * Rotate entity inplace about vector `axis`, returns `self`
   * (floating interface).
   *
   * @param axis rotation axis as tuple or {@link Vec3}
   * @param angle rotation angle in radians
   */
  rotateAxis(axis: UVec, angle: number): this {
    return this.transform(Matrix44.axisRotate(axis, angle));
  }

  /**
   * Rotate entity inplace about x-axis, returns `self` (floating interface).
   *
   * @param angle rotation angle in radians
   */
  rotateX(angle: number): this {
    return this.transform(Matrix44.xRotate(angle));
  }

  /**
   * Rotate entity inplace about y-axis, returns `self` (floating interface).
   *
   * @param angle rotation angle in radians
   */
  rotateY(angle: number): this {
    return this.transform(Matrix44.yRotate(angle));
  }

  /**
   * Rotate entity inplace about z-axis, returns `self` (floating interface).
   *
   * @param angle rotation angle in radians
   */
  rotateZ(angle: number): this {
    return this.transform(Matrix44.zRotate(angle));
  }

  /** Returns `true` if entity has an attached hyperlink. */
  hasHyperlink(): boolean {
    return Boolean(this.xdata && this.xdata.length) && this.xdata!.has("PE_URL");
  }

  /** Set hyperlink of an entity. */
  setHyperlink(
    link: string,
    description: string | null = null,
    location: string | null = null,
  ): this {
    const xdata: Array<readonly [number, string]> = [
      [1001, "PE_URL"],
      [1000, String(link)],
    ];
    if (description) {
      xdata.push([1002, "{"]);
      xdata.push([1000, String(description)]);
      if (location) {
        xdata.push([1000, String(location)]);
      }
      xdata.push([1002, "}"]);
    }

    this.discardXdata("PE_URL");
    this.setXdata("PE_URL", xdata);
    const doc = this.doc as unknown as { appids: { has(name: string): boolean; new: (name: string) => unknown } } | null;
    if (doc && !doc.appids.has("PE_URL")) {
      doc.appids.new("PE_URL");
    }
    return this;
  }

  /** Returns hyperlink, description and location. */
  getHyperlink(): [string, string, string] {
    let link = "";
    let description = "";
    let location = "";
    if (this.xdata && this.xdata.has("PE_URL")) {
      const xdata = [...this.getXdata("PE_URL")]
        .filter((tag) => tag.code === 1000)
        .map((tag) => tag.value as string);
      if (xdata.length) {
        link = xdata[0]!;
      }
      if (xdata.length > 1) {
        description = xdata[1]!;
      }
      if (xdata.length > 2) {
        location = xdata[2]!;
      }
    }
    return [link, description, location];
  }

  /** Remove all dependencies from current document. (internal API) */
  override removeDependencies(other: DrawingLike | null = null): void {
    if (!this.isAlive) {
      return;
    }

    super.removeDependencies(other);
    // The layer attribute is preserved because layer doesn't need a layer
    // table entry, the layer attributes are reset to default attributes
    // like color is 7 and linetype is CONTINUOUS
    const otherLinetypes =
      other !== null
        ? (other as unknown as { linetypes: { has(name: string): boolean } | Iterable<unknown> }).linetypes
        : null;
    const hasLinetype =
      other !== null && linetypesContains(otherLinetypes!, this.dxf.get("linetype") as string);
    if (!hasLinetype) {
      this.dxf.linetype = "BYLAYER";
    }
    this.dxf.discard("material_handle");
    this.dxf.discard("visualstyle_handle");
    this.dxf.discard("plotstyle_enum");
    this.dxf.discard("plotstyle_handle");
  }

  /**
   * Create and bind a new entity with same layout settings as `self`.
   *
   * Used by INSERT & POLYLINE to create appended DXF entities, don't use it to
   * create new standalone entities. (internal API)
   */
  _newCompoundEntity(type_: string, dxfattribs: Record<string, unknown> | null): DXFEntity {
    dxfattribs = dxfattribs || {};

    // if layer is not deliberately set, set same layer as creator entity,
    // at least VERTEX should have the same layer as the POLYGON entity.
    // Don't know if that is also important for the ATTRIB & INSERT entity.
    if (!("layer" in dxfattribs)) {
      // PORT: upstream uses `self.dxf.layer` (attribute access → DXF default
      // "0" when unset), NOT `.get("layer")` (which returns None/null). For a
      // virtual creator entity `.get("layer")` is null and would fail layer
      // validation on the sub-entity.
      dxfattribs["layer"] = this.dxf.layer;
    }
    let entity: DXFEntity;
    if (this.doc) {
      entity = factory.createDbEntry(type_, dxfattribs, this.doc);
    } else {
      entity = factory.new(type_, dxfattribs);
    }
    entity.dxf.owner = this.dxf.owner;
    entity.dxf.paperspace = this.dxf.get("paperspace");
    return entity;
  }

  /** Register required resources to the resource registry. */
  override registerResources(registry: GraphicRegistryLike): void {
    super.registerResources(registry);
    const dxf = this.dxf;
    // PORT: upstream reads `dxf.layer` / `dxf.linetype`, which resolve the DXF
    // attribute default ("0" / "BYLAYER") when unset — use `getDefault`, not
    // `get` (which would return null and break the registry).
    registry.addLayer(dxf.getDefault("layer") as string);
    registry.addLinetype(dxf.getDefault("linetype") as string);
    registry.addHandle(dxf.get("material_handle") as string | null);
    // unsupported resource attributes:
    // - visualstyle_handle
    // - plotstyle_handle
  }

  /** Translate resources from self to the copied entity. */
  override mapResources(clone: this, mapping: GraphicResourceMapperLike): void {
    super.mapResources(clone, mapping);
    clone.dxf.layer = mapping.getLayer(this.dxf.get("layer") as string);
    const attribExist = (name: string): boolean => this.dxf.hasattr(name);
    if (attribExist("linetype")) {
      clone.dxf.linetype = mapping.getLinetype(this.dxf.get("linetype") as string);
    }
    if (attribExist("material_handle")) {
      clone.dxf.material_handle = mapping.getHandle(this.dxf.get("material_handle") as string);
    }

    // unsupported attributes:
    clone.dxf.discard("visualstyle_handle");
    clone.dxf.discard("plotstyle_handle");
  }
}

/**
 * SEQEND entity, terminates the linked entities of POLYLINE and INSERT.
 * Registered with the factory at the bottom of this module (mirrors upstream's
 * `@register_entity`).
 */
export class SeqEnd extends DXFGraphic {
  static override DXFTYPE = "SEQEND";

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(
        dxf,
        acdb_entity_group_codes as ReadonlyMap<number, string>,
      );
    }
    return dxf;
  }
}

/** Add `entity` to the entity database and to the given `layout`. */
export function addEntity(entity: DXFGraphic, layout: BaseLayoutLike): void {
  if (entity.dxf.handle !== null) {
    throw new Error("AssertionError: entity.dxf.handle is None");
  }
  if (layout == null) {
    throw new Error("AssertionError: layout is not None");
  }
  if (layout.doc) {
    factory.bind(entity, layout.doc);
  }
  layout.addEntity(entity);
}

/**
 * Add `target` to the entity database and to the given `layout` and replace the
 * `source` entity by the `target` entity.
 */
export function replaceEntity(
  source: DXFGraphic,
  target: DXFGraphic,
  layout: BaseLayoutLike,
): void {
  if (target.dxf.handle !== null) {
    throw new Error("AssertionError: target.dxf.handle is None");
  }
  if (layout == null) {
    throw new Error("AssertionError: layout is not None");
  }
  target.dxf.handle = source.dxf.handle;
  // PORT: Python `source in layout` — the layout `__contains__` check, ported
  // as `has()` on Layout / BlockLayout.
  if ((layout as unknown as { has(e: DXFEntity): boolean }).has(source)) {
    layout.deleteEntity(source);
    if (layout.doc) {
      factory.bind(target, layout.doc);
    }
    layout.addEntity(target);
  } else {
    source.destroy();
  }
}

/**
 * Returns `true` if the `entity` has a graphical representation and can reside
 * in the model space, a paper space or a block layout, otherwise the entity is
 * a table or class entry or a DXF object from the OBJECTS section.
 */
export function isGraphicEntity(entity: DXFEntity): boolean {
  if (entity instanceof DXFGraphic) {
    return true;
  }
  if (entity instanceof DXFTagStorage && entity.isGraphicEntity) {
    return true;
  }
  return false;
}

/**
 * Returns the font name of any DXF entity.
 *
 * This function always returns a font name even if the entity doesn't support
 * text styles. The default font name is "txt".
 */
export function getFontName(entity: DXFEntity): string {
  const fontName = DEFAULT_TEXT_FONT;
  const doc = entity.doc as unknown as {
    styles: { get(name: string): { dxf: { font: string } } };
  } | null;
  if (doc === null) {
    return fontName;
  }
  let styleName: string;
  try {
    styleName = entity.dxf.get("style", DEFAULT_TEXT_STYLE) as string;
  } catch (e) {
    if (e instanceof DXFAttributeError) {
      return fontName;
    }
    throw e;
  }
  try {
    const style = doc.styles.get(styleName);
    return style.dxf.font;
  } catch (e) {
    if (e instanceof DXFTableEntryError) {
      return fontName;
    }
    throw e;
  }
}

// PORT: `linetype in doc.linetypes` — the linetypes table (phase 4) supports
// membership either as a `has()` table method or as an iterable of names.
function linetypesContains(
  linetypes: { has(name: string): boolean } | Iterable<unknown>,
  name: string,
): boolean {
  // PORT: Python `name in doc.linetypes`. The LineTypeTable exposes membership
  // as `contains`/`hasEntry` (there is no `has`); fall back to iterating the
  // entries by name.
  const table = linetypes as {
    contains?: (name: string) => boolean;
    hasEntry?: (name: string) => boolean;
    has?: (name: string) => boolean;
  };
  // The table membership methods (`key(name)`) require a string; a
  // non-string/undefined name is never a table entry.
  if (typeof name === "string") {
    if (typeof table.contains === "function") {
      return table.contains(name);
    }
    if (typeof table.hasEntry === "function") {
      return table.hasEntry(name);
    }
    if (typeof table.has === "function") {
      return table.has(name);
    }
  }
  for (const lt of linetypes as Iterable<unknown>) {
    const ltName =
      typeof lt === "string" ? lt : (lt as { dxf?: { name?: string } })?.dxf?.name;
    if (ltName === name) {
      return true;
    }
  }
  return false;
}

// PORT: `@factory.register_entity` for SeqEnd (mirrors upstream dxfgfx.py).
factory.registerEntity(SeqEnd as unknown as typeof DXFEntity);
