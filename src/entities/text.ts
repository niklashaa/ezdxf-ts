// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/text.py — the DXF TEXT entity. See CONVENTIONS.md and
// docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Two-subclass quirk — upstream splits the "AcDbText" subclass into TWO
//   `DefSubclass` objects, both named "AcDbText": `acdb_text` (most attributes)
//   and `acdb_text2` (only `valign`, group code 73). `DXFATTRIBS` is built from
//   BOTH so every attribute resolves, and the export writes TWO
//   `100/AcDbText` subclass markers — the first for the `acdb_text` attribute
//   block, the second before `valign`. This is faithfully replicated in
//   `exportAcdbText` / `exportAcdbText2`; do not merge them.
// * Loading merges the group-code maps of AcDbEntity + acdb_text + acdb_text2
//   (`mergedTextGroupCodes`) and uses `simpleDxfattribsLoader` — TEXT bypasses
//   `DXFGraphic.loadDxfAttribs` (no per-subclass AcDbEntity processing), calling
//   `DXFEntity.prototype.loadDxfAttribs` (base class only) then the flat loader,
//   exactly like `super(DXFGraphic, self).load_dxf_attribs(processor)` upstream.
// * alignment API — `getAlignEnum`/`setAlignEnum` use the halign/valign ↔
//   TextEntityAlignment mapping tables from enums.ts. The reverse table is keyed
//   by the stringified `(halign, valign)` pair via `alignFlagsKey` (JS Map has no
//   tuple-by-value keys).
// * `isBackward`/`isUpsideDown` — Python get/set `@property` → TS getter/setter.
// * `plainText()` uses tools/text.ts `plainText`.
// * `fontName()` needs the STYLE table (phase 4) — ported structurally; the
//   only exercised path (no document) returns the default "arial.ttf".
// * `removeDependencies`/`registerResources`/`mapResources` touch the STYLE
//   table and `xref` registry/mapper (phase 4/6); typed structurally like
//   dxfgfx.ts. Not exercised by the phase-3 tests.
// * No fonts are required by any TEXT method at this pin (font MEASUREMENT lives
//   in tools/text.ts TextLine, not used here), so there are no fonts stubs.
// ============================================================================

import {
  isGreaterZero,
  isValidOneLineText,
  fixOneLineText,
  isOneOf,
  isInIntegerRange,
  isNotNullVector,
} from "../lldxf/validator.js";
import {
  DXF12,
  SUBCLASS_MARKER,
  BACKWARD,
  UPSIDE_DOWN,
  DXFValueError,
} from "../lldxf/const.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
  mergeGroupCodeMappings,
} from "../lldxf/attributes.js";
import type { ValidatorFn, FixerFn } from "../lldxf/attributes.js";
import {
  TextEntityAlignment,
  MAP_TEXT_ENUM_TO_ALIGN_FLAGS,
  MAP_TEXT_ALIGN_FLAGS_TO_ENUM,
  alignFlagsKey,
} from "../enums.js";
import { Vec3, Matrix44, NULLVEC, Z_AXIS, OCSTransform } from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { Auditor } from "../audit.js";
import { plainText } from "../tools/text.js";

// PORT: `math.radians` — not exported by a shared module; inlined like other
// entity ports.
function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import {
  DXFGraphic,
  acdb_entity,
  elevationToZAxis,
  acdb_entity_group_codes,
} from "./dxfgfx.js";
import * as factory from "./factory.js";
import type { DrawingLike } from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: `xref.Registry` / `xref.ResourceMapper` surfaces TEXT touches (phase 6).
// Structural supersets of the graphic registry/mapper so the `super` calls stay
// assignable; add the text-style specific members.
interface TextRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLayer(name: string): void;
  addLinetype(name: string): void;
  addTextStyle(name: string): void;
}
interface TextResourceMapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  getTextStyle(name: string): string;
}

export const acdb_text: DefSubclass = new DefSubclass("AcDbText", {
  // First alignment point (in OCS):
  insert: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // Text height
  height: new DXFAttr(40, {
    default: 2.5,
    validator: isGreaterZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Text content as string:
  text: new DXFAttr(1, {
    default: "",
    validator: isValidOneLineText as ValidatorFn,
    fixer: fixOneLineText as FixerFn,
  }),
  // Text rotation in degrees (optional)
  rotation: new DXFAttr(50, { default: 0, optional: true }),
  // Oblique angle in degrees, vertical = 0 deg (optional)
  oblique: new DXFAttr(51, { default: 0, optional: true }),
  // Text style name (optional), given text style must have an entry in the
  // text-styles tables.
  style: new DXFAttr(7, { default: "Standard", optional: true }),
  // Relative X scale factor—width (optional)
  // This value is also adjusted when fit-type text is used
  width: new DXFAttr(41, {
    default: 1,
    optional: true,
    validator: isGreaterZero as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Text generation flags (optional)
  // 2 = backward (mirror-x),
  // 4 = upside down (mirror-y)
  text_generation_flag: new DXFAttr(71, {
    default: 0,
    optional: true,
    validator: isOneOf(new Set([0, 2, 4, 6])) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Horizontal text justification type (optional) horizontal justification
  // 0 = Left
  // 1 = Center
  // 2 = Right
  // 3 = Aligned (if vertical alignment = 0)
  // 4 = Middle (if vertical alignment = 0)
  // 5 = Fit (if vertical alignment = 0)
  // This value is meaningful only if the value of a 72 or 73 group is nonzero
  // (if the justification is anything other than baseline/left)
  halign: new DXFAttr(72, {
    default: 0,
    optional: true,
    validator: isInIntegerRange(0, 6) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Second alignment point (in OCS) (optional)
  align_point: new DXFAttr(11, { xtype: XType.point3d, optional: true }),
  // Elevation is a legacy feature from R11 and prior, do not use this
  // attribute, store the entity elevation in the z-axis of the vertices.
  // ezdxf does not export the elevation attribute!
  elevation: new DXFAttr(38, { default: 0, optional: true }),
  // Thickness in extrusion direction, only supported for SHX font in
  // AutoCAD/BricsCAD (optional), can be negative
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  // Extrusion direction (optional)
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});
export const acdb_text_group_codes: ReadonlyMap<number, string | string[]> =
  groupCodeMapping(acdb_text);
const acdb_text2: DefSubclass = new DefSubclass("AcDbText", {
  // Vertical text justification type (optional)
  // 0 = Baseline
  // 1 = Bottom
  // 2 = Middle
  // 3 = Top
  valign: new DXFAttr(73, {
    default: 0,
    optional: true,
    validator: isInIntegerRange(0, 4) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});
const acdb_text2_group_codes = groupCodeMapping(acdb_text2);
const merged_text_group_codes = mergeGroupCodeMappings(
  acdb_entity_group_codes,
  acdb_text_group_codes,
  acdb_text2_group_codes,
);

// Formatting codes:
// %%d: '°'
// %%u in TEXT start underline formatting until next %%u or until end of line

/** DXF TEXT entity */
export class Text extends DXFGraphic {
  static override DXFTYPE = "TEXT";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_text,
    acdb_text2,
  );

  // horizontal align values
  static readonly LEFT = 0;
  static readonly CENTER = 1;
  static readonly RIGHT = 2;
  // vertical align values
  static readonly BASELINE = 0;
  static readonly BOTTOM = 1;
  static readonly MIDDLE = 2;
  static readonly TOP = 3;
  // text generation flags
  static readonly MIRROR_X = 2;
  static readonly MIRROR_Y = 4;
  static readonly BACKWARD = Text.MIRROR_X;
  static readonly UPSIDE_DOWN = Text.MIRROR_Y;

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // PORT: `super(DXFGraphic, self).load_dxf_attribs(processor)` bypasses
    // DXFGraphic (no per-subclass AcDbEntity processing) and calls the base
    // DXFEntity loader (handle/owner only).
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, merged_text_group_codes);
      if (processor.r12) {
        // Transform elevation attribute from R11 to z-axis values:
        elevationToZAxis(dxf, ["insert", "align_point"]);
      }
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. (internal API) */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    this.exportAcdbText(tagwriter);
    this.exportAcdbText2(tagwriter);
  }

  /** Export TEXT data as DXF tags. (internal API) */
  exportAcdbText(tagwriter: AbstractTagWriter): void {
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_text.name as string);
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      "insert",
      "height",
      "text",
      "thickness",
      "rotation",
      "oblique",
      "style",
      "width",
      "text_generation_flag",
      "halign",
      "align_point",
      "extrusion",
    ]);
  }

  /** Export TEXT data as DXF tags. (internal API) */
  exportAcdbText2(tagwriter: AbstractTagWriter): void {
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_text2.name as string);
    }
    this.dxf.exportDxfAttribs(tagwriter, "valign");
  }

  /**
   * Set text alignment and location.
   *
   * The alignments ALIGNED and FIT are special, they require a second alignment
   * point, the text is aligned on the virtual line between these two points and
   * sits vertically at the baseline.
   *
   * @param p1 first alignment point as (x, y[, z])
   * @param p2 second alignment point as (x, y[, z]), required for ALIGNED and
   *   FIT else ignored
   * @param align new alignment as {@link TextEntityAlignment}, `null`/`undefined`
   *   to preserve the existing alignment.
   */
  setPlacement(
    p1: UVec,
    p2: UVec | null = null,
    align: TextEntityAlignment | null = null,
  ): Text {
    if (align === null) {
      align = this.getAlignEnum();
    } else {
      this.setAlignEnum(align);
    }
    this.dxf.insert = p1;
    if (
      align === TextEntityAlignment.ALIGNED ||
      align === TextEntityAlignment.FIT
    ) {
      if (p2 === null) {
        throw new DXFValueError(
          `Alignment '${String(align)}' requires a second alignment point.`,
        );
      }
    } else {
      p2 = p1;
    }
    this.dxf.align_point = p2;
    return this;
  }

  /**
   * Returns a tuple (`align`, `p1`, `p2`), `align` is the alignment enum
   * {@link TextEntityAlignment}, `p1` is the alignment point, `p2` is only
   * relevant if `align` is ALIGNED or FIT, otherwise it is `null`.
   */
  getPlacement(): [TextEntityAlignment, Vec3, Vec3 | null] {
    const p1 = new Vec3(this.dxf.insert);
    // Except for "LEFT" is the "align point" the real insert point:
    // If the required "align point" is not present use "insert"!
    const p2 = new Vec3(this.dxf.get("align_point", p1) as UVec);
    const align = this.getAlignEnum();
    if (align === TextEntityAlignment.LEFT) {
      return [align, p1, null];
    }
    if (
      align === TextEntityAlignment.FIT ||
      align === TextEntityAlignment.ALIGNED
    ) {
      return [align, p1, p2];
    }
    return [align, p2, null];
  }

  /**
   * Just for experts: Sets the text alignment without setting the alignment
   * points, set adjustment points `dxf.insert` and `dxf.align_point` manually.
   */
  setAlignEnum(align: TextEntityAlignment = TextEntityAlignment.LEFT): Text {
    const [halign, valign] = MAP_TEXT_ENUM_TO_ALIGN_FLAGS.get(align)!;
    this.dxf.halign = halign;
    this.dxf.valign = valign;
    return this;
  }

  /**
   * Returns the current text alignment as {@link TextEntityAlignment}, see also
   * {@link setPlacement}.
   */
  getAlignEnum(): TextEntityAlignment {
    const halign = this.dxf.get("halign", 0) as number;
    let valign = this.dxf.get("valign", 0) as number;
    if (halign > 2) {
      valign = 0;
    }
    return (
      MAP_TEXT_ALIGN_FLAGS_TO_ENUM.get(alignFlagsKey(halign, valign)) ??
      TextEntityAlignment.LEFT
    );
  }

  /** Transform the TEXT entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    if (!dxf.hasattr("align_point")) {
      dxf.align_point = dxf.insert;
    }
    const ocs = new OCSTransform(this.dxf.extrusion, m);
    dxf.insert = ocs.transformVertex(dxf.insert);
    dxf.align_point = ocs.transformVertex(dxf.align_point);
    const oldRotation = dxf.rotation as number;
    const newRotation = ocs.transformDegAngle(oldRotation);
    const xScale = ocs.transformLength(Vec3.fromDegAngle(oldRotation));
    let yScale = ocs.transformLength(Vec3.fromDegAngle(oldRotation + 90.0));

    if (!ocs.scaleUniform) {
      const obliqueVec = Vec3.fromDegAngle(oldRotation + 90.0 - dxf.oblique);
      const newObliqueDeg =
        newRotation + 90.0 - ocs.transformDirection(obliqueVec).angleDeg;
      dxf.oblique = newObliqueDeg;
      yScale *= Math.cos(radians(newObliqueDeg));
    }

    dxf.width *= xScale / yScale;
    dxf.height *= yScale;
    dxf.rotation = newRotation;

    if (dxf.hasattr("thickness")) {
      // can be negative
      dxf.thickness = ocs.transformThickness(dxf.thickness);
    }
    dxf.extrusion = ocs.newExtrusion;
    this.postTransform(m);
    return this;
  }

  /**
   * Optimized TEXT/ATTRIB/ATTDEF translation about `dx` in x-axis, `dy` in
   * y-axis and `dz` in z-axis, returns `self`.
   */
  override translate(dx: number, dy: number, dz: number): this {
    const ocs = this.ocs();
    const dxf = this.dxf;
    const vec = new Vec3(dx, dy, dz);

    dxf.insert = ocs.fromWcs(vec.add(ocs.toWcs(dxf.insert)));
    if (dxf.hasattr("align_point")) {
      dxf.align_point = ocs.fromWcs(vec.add(ocs.toWcs(dxf.align_point)));
    }
    // Avoid Matrix44 instantiation if not required:
    if (this.isPostTransformRequired) {
      this.postTransform(Matrix44.translate(dx, dy, dz));
    }
    return this;
  }

  /** Remove all dependencies from actual document. (internal API) */
  override removeDependencies(other: DrawingLike | null = null): void {
    if (!this.isAlive) {
      return;
    }

    super.removeDependencies(other);
    const styles =
      other !== null
        ? (other as unknown as { styles: { has(name: string): boolean } | Iterable<unknown> }).styles
        : null;
    const hasStyle = other !== null && stylesContains(styles!, this.dxf.style);
    if (!hasStyle) {
      this.dxf.style = "Standard";
    }
  }

  /** Register required resources to the resource registry. */
  override registerResources(registry: TextRegistryLike): void {
    super.registerResources(registry);
    if (this.dxf.hasattr("style")) {
      registry.addTextStyle(this.dxf.style);
    }
  }

  /** Translate resources from self to the copied entity. */
  override mapResources(clone: this, mapping: TextResourceMapperLike): void {
    super.mapResources(clone, mapping);
    if (clone.dxf.hasattr("style")) {
      clone.dxf.style = mapping.getTextStyle(clone.dxf.style);
    }
  }

  /** Returns text content without formatting codes. */
  plainText(): string {
    return plainText(this.dxf.text);
  }

  /** Validity check. */
  override audit(auditor: Auditor): void {
    super.audit(auditor);
    auditor.checkTextStyle(this);
  }

  /**
   * Get/set text generation flag BACKWARDS, for mirrored text along the x-axis.
   */
  get isBackward(): boolean {
    return Boolean((this.dxf.text_generation_flag as number) & BACKWARD);
  }

  set isBackward(state: boolean) {
    this.setFlagState(BACKWARD, state, "text_generation_flag");
  }

  /**
   * Get/set text generation flag UPSIDE_DOWN, for mirrored text along the
   * y-axis.
   */
  get isUpsideDown(): boolean {
    return Boolean((this.dxf.text_generation_flag as number) & UPSIDE_DOWN);
  }

  set isUpsideDown(state: boolean) {
    this.setFlagState(UPSIDE_DOWN, state, "text_generation_flag");
  }

  wcsTransformationMatrix(): Matrix44 {
    return textTransformationMatrix(this);
  }

  /** Returns the font name of the associated Textstyle. */
  fontName(): string {
    let fontName = "arial.ttf";
    const styleName = this.dxf.style;
    const doc = this.doc as unknown as {
      styles: { get(name: string): { dxf: { font: string } } };
    } | null;
    if (doc) {
      try {
        const style = doc.styles.get(styleName);
        fontName = style.dxf.font;
      } catch {
        // PORT: Python `except ValueError: pass`.
      }
    }
    return fontName;
  }

  /**
   * Returns the text length for alignments FIT and ALIGNED, defined by the
   * distance from the insertion point to the align point or 0 for all other
   * alignments.
   */
  fitLength(): number {
    let length = 0.0;
    const [align, p1, p2] = this.getPlacement();
    if (
      align === TextEntityAlignment.FIT ||
      align === TextEntityAlignment.ALIGNED
    ) {
      // text is stretch between p1 and p2
      length = p1.distance(p2 as Vec3);
    }
    return length;
  }
}

/**
 * Apply rotation, width factor, translation to the insertion point and if
 * necessary transformation from OCS to WCS.
 */
export function textTransformationMatrix(entity: Text): Matrix44 {
  let angle = radians(entity.dxf.rotation as number);
  let widthFactor = entity.dxf.width as number;
  const [align, p1, p2] = entity.getPlacement();
  const mirrorX = entity.isBackward ? -1 : 1;
  const mirrorY = entity.isUpsideDown ? -1 : 1;
  const oblique = radians(entity.dxf.oblique as number);
  let location = p1;
  if (
    align === TextEntityAlignment.ALIGNED ||
    align === TextEntityAlignment.FIT
  ) {
    widthFactor = 1.0; // text goes from p1 to p2, no stretching applied
    location = p1.lerp(p2 as Vec3, 0.5);
    angle = (p2 as Vec3).sub(p1).angle; // override stored angle
  }

  let m = new Matrix44();
  if (oblique) {
    m = m.mul(Matrix44.shearXy(oblique));
  }
  const sx = widthFactor * mirrorX;
  const sy = mirrorY;
  if (sx !== 1 || sy !== 1) {
    m = m.mul(Matrix44.scale(sx, sy, 1));
  }
  if (angle) {
    m = m.mul(Matrix44.zRotate(angle));
  }
  if (location.toBool()) {
    m = m.mul(Matrix44.translate(location.x, location.y, location.z));
  }

  const ocs = entity.ocs();
  if (ocs.transform) {
    // to WCS
    m = m.mul(ocs.matrix);
  }
  return m;
}

// PORT: `style in doc.styles` — the styles table (phase 4) supports membership
// either as a `has()` table method or as an iterable of names.
function stylesContains(
  styles: { has(name: string): boolean } | Iterable<unknown>,
  name: string,
): boolean {
  if (typeof (styles as { has?: unknown }).has === "function") {
    return (styles as { has(name: string): boolean }).has(name);
  }
  for (const s of styles as Iterable<unknown>) {
    if (s === name) {
      return true;
    }
  }
  return false;
}

// PORT: `@register_entity` for Text (mirrors upstream text.py).
factory.registerEntity(Text as unknown as typeof DXFEntity);
