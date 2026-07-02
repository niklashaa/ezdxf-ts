// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/attrib.py — the DXF ATTDEF and ATTRIB entities (plus
// the shared `BaseAttrib` super class). Both extend the TEXT machinery
// (`Text`). See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Embedded MTEXT feature (issue #258) — ATTRIB/ATTDEF can carry an
//   "<Embedded Object>" MTEXT. That feature is implemented by `EmbeddedMText` /
//   `EmbeddedMTextNS`, which structurally require the MTEXT entity (`acdb_mtext`
//   group codes, `MText`, `export_mtext_content`, `load_mtext_content`). MTEXT is
//   ported by a concurrent agent, so — per the porting plan — this module does
//   NOT import `mtext.ts`. Instead:
//     - `_embeddedMtext` is typed against a minimal structural surface and stays
//       `null` (the only writer, `loadEmbeddedMtext`, throws loudly when a real
//       embedded object is encountered — matching the "unported paths fail
//       loudly" convention used elsewhere in phase 5).
//     - The MTEXT-consuming methods (`virtualMtextEntity`, `setMtext`,
//       `embedMtext`, and the embedded branch of `plainMtext`/`transform`) throw
//       a `PORT` error. Their code paths are only reachable once an embedded
//       MTEXT exists, i.e. once MTEXT lands.
//     - `EmbeddedMText` / `EmbeddedMTextNS` are exported as placeholder classes
//       (throw on construction) so the module and the upstream tests importing
//       them remain importable; the embedded-MTEXT tests are `it.skip`-ped with a
//       phase note.
//   When mtext.ts is available, replace the guards with the real implementation
//   (see the commented upstream structure) — no other module needs changes.
// * AttDef/Attrib bypass the Text loader (`super(Text, self)`), i.e. they call
//   `DXFGraphic.loadDxfAttribs` (per-subclass AcDbEntity processing) directly and
//   then `fastLoadDxfattribs` for the AcDbText + AcDbAttribute(Definition)
//   subclasses — see the load methods.
// * The DXF reference is wrong about ATTRIB: the `valign` field (group code 73 in
//   TEXT) is stored in the AcDbAttribute subclass as group code 74 here.
// ============================================================================

import {
  isValidAttribTag,
  fixAttribTag,
  isIntegerBool,
  isOneOf,
  isInIntegerRange,
  isValidOneLineText,
  fixOneLineText,
} from "../lldxf/validator.js";
import {
  DXF12,
  DXF2007,
  DXF2018,
  SUBCLASS_MARKER,
  ATTRIB_CONST,
  ATTRIB_INVISIBLE,
  ATTRIB_VERIFY,
  ATTRIB_IS_PRESET,
  ATTRIB_TYPE_SINGLE_LINE,
} from "../lldxf/const.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn, FixerFn } from "../lldxf/attributes.js";
import { NULLVEC } from "../math/index.js";
import type { Matrix44 } from "../math/index.js";
import type { Auditor } from "../audit.js";
import { AuditError } from "../audit.js";
import type { Tags } from "../lldxf/tags.js";

import { base_class, DXFEntity } from "./dxfentity.js";
import type { SubclassProcessor } from "./dxfns.js";
import type { DXFNamespace } from "./dxfns.js";
import {
  DXFGraphic,
  acdb_entity,
  elevationToZAxis,
} from "./dxfgfx.js";
import { Text, acdb_text, acdb_text_group_codes } from "./text.js";
import * as factory from "./factory.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: `logging.getLogger("ezdxf")` — modelled as a no-op like the other ported
// modules; no ported test observes log output.

const attrib_fields = {
  // "version": DXFAttr(280, default=0, dxfversion=const.DXF2010),
  // The "version" tag has the same group code as the lock_position tag!!!!!
  // ezdxf stores the last group code 280 as "lock_position" attribute and does
  // not export a version tag for any DXF version.
  // Tag string (cannot contain spaces); mandatory by AutoCAD!
  tag: new DXFAttr(2, {
    default: "",
    validator: isValidAttribTag as ValidatorFn,
    fixer: fixAttribTag as FixerFn,
  }),
  // 1 = invisible, 2 = constant, 4 = verification required, 8 = preset
  flags: new DXFAttr(70, { default: 0 }),
  // Field length (optional) (not currently used)
  field_length: new DXFAttr(73, { default: 0, optional: true }),
  // Vertical text justification type (optional); see group code 73 in TEXT
  valign: new DXFAttr(74, {
    default: 0,
    optional: true,
    validator: isInIntegerRange(0, 4) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Lock position flag, example of double use of group codes in one subclass
  lock_position: new DXFAttr(280, {
    default: 0,
    dxfversion: DXF2007, // tested with BricsCAD 2023/TrueView 2023
    optional: true,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Attribute type: 1 = single line, 2 = multiline ATTRIB, 4 = multiline ATTDEF
  attribute_type: new DXFAttr(71, {
    default: ATTRIB_TYPE_SINGLE_LINE,
    dxfversion: DXF2018,
    optional: true,
    validator: isOneOf(new Set([1, 2, 4])) as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
};

// ATTDEF has an additional field: 'prompt'.
// DXF attribute definitions are immutable, a shallow copy is sufficient:
const attdef_fields = {
  ...attrib_fields,
  prompt: new DXFAttr(3, {
    default: "",
    validator: isValidOneLineText as ValidatorFn,
    fixer: fixOneLineText as FixerFn,
  }),
};

export const acdb_attdef: DefSubclass = new DefSubclass(
  "AcDbAttributeDefinition",
  attdef_fields,
);
const acdb_attdef_group_codes = groupCodeMapping(acdb_attdef);
export const acdb_attrib: DefSubclass = new DefSubclass(
  "AcDbAttribute",
  attrib_fields,
);
const acdb_attrib_group_codes = groupCodeMapping(acdb_attrib);

// --------------------------------------------------------------------------------------
// For XRECORD the tag order is important and group codes appear multiple times,
// therefore this attribute definition needs a special treatment!
// --------------------------------------------------------------------------------------
// PORT: upstream builds this from an ORDERED list of (name, DXFAttr) tuples
// because the group codes 280/70 appear multiple times. The TS `DefSubclass`
// takes only the object form (unique keys), but the only consumer here is
// `XRECORD_DEF.name` (used by `processor.findSubclass`) — the attribs mapping is
// never used to (re)build the xrecord tags (they are captured raw via
// `findSubclass` and re-exported verbatim via `writeTags`). So the object form
// with distinct names is faithful for every exercised path.
export const acdb_attdef_xrecord: DefSubclass = new DefSubclass("AcDbXrecord", {
  // Duplicate record cloning flag: 1 = Keep existing
  cloning: new DXFAttr(280, { default: 1 }),
  // MText flag: 2 = multiline attribute, 4 = constant multiline attribute def.
  mtext_flag: new DXFAttr(70, { default: 0 }),
  // isReallyLocked flag: 0 = unlocked, 1 = locked
  really_locked: new DXFAttr(70, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Number of secondary attributes or attribute definitions:
  secondary_attribs_count: new DXFAttr(70, { default: 0 }),
  // Hard-pointer id of secondary attribute(s) or attribute definition(s):
  secondary_attribs_handle: new DXFAttr(340, { default: "0" }),
  // Alignment point of attribute or attribute definition:
  align_point: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  current_annotation_scale: new DXFAttr(40, { default: 0 }),
  // attribute or attribute definition tag string
  tag: new DXFAttr(2, {
    default: "",
    validator: isValidAttribTag as ValidatorFn,
    fixer: fixAttribTag as FixerFn,
  }),
});

// PORT: structural surface of the (concurrent-port) EmbeddedMText — see PORT
// NOTES. `_embeddedMtext` is typed against this so BaseAttrib compiles without
// importing mtext.ts; at runtime it is always `null` at this pin.
interface EmbeddedMTextLike {
  text: string;
  virtualMtextEntity(): MTextLike;
  setMtext(mtext: MTextLike): void;
  copy(): EmbeddedMTextLike;
  exportDxfTags(tagwriter: AbstractTagWriter): void;
  registerResources(registry: unknown): void;
  mapResources(clone: EmbeddedMTextLike, mapping: unknown): void;
}
interface MTextLike {
  text: string;
  transform(m: Matrix44): unknown;
}

/**
 * Common super class of the ATTDEF and ATTRIB entities. Extends the TEXT
 * entity and adds the attribute flags plus the (embedded) MTEXT support.
 */
export class BaseAttrib extends Text {
  static readonly XRECORD_DEF: DefSubclass = acdb_attdef_xrecord;

  // Does subclass AcDbXrecord really exist? Only DXF-reference documentation.
  protected _xrecord: Tags | null = null;
  protected _embeddedMtext: EmbeddedMTextLike | null = null;

  /**
   * Copy entity data, xrecord data and embedded MTEXT are not stored in the
   * entity database. (internal API)
   */
  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    // assert isinstance(entity, BaseAttrib)
    entity._xrecord = this._xrecord === null ? null : this._xrecord.clone();
    // PORT: `copy.deepcopy(self._embedded_mtext)` — always null at this pin (see
    // PORT NOTES); `.copy()` guard preserved for when MTEXT lands.
    entity._embeddedMtext =
      this._embeddedMtext === null ? null : this._embeddedMtext.copy();
  }

  loadEmbeddedMtext(processor: SubclassProcessor): void {
    if (!processor.embeddedObjects || processor.embeddedObjects.length === 0) {
      return;
    }
    const embeddedObject = processor.embeddedObjects[0];
    if (embeddedObject) {
      // PORT: needs the MTEXT entity (concurrent port). See PORT NOTES.
      throw new Error(
        "PORT: embedded MTEXT in ATTRIB/ATTDEF needs the MTEXT entity " +
          "(concurrent port); see attrib.ts PORT NOTES.",
      );
    }
  }

  exportDxfR2018Features(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTag2(71, this.dxf.attribute_type as number);
    tagwriter.writeTag2(72, 0); // unknown tag
    if (this.dxf.hasattr("align_point")) {
      // duplicate align point - why?
      tagwriter.writeVertex(11, this.dxf.align_point);
    }
    if (this._xrecord) {
      tagwriter.writeTags(this._xrecord);
    }
    if (this._embeddedMtext) {
      this._embeddedMtext.exportDxfTags(tagwriter);
    }
  }

  /** This is a constant attribute if `true`. */
  get isConst(): boolean {
    return Boolean((this.dxf.flags as number) & ATTRIB_CONST);
  }
  set isConst(state: boolean) {
    this.setFlagState(ATTRIB_CONST, state);
  }

  /** Attribute is invisible if `true`. */
  get isInvisible(): boolean {
    return Boolean((this.dxf.flags as number) & ATTRIB_INVISIBLE);
  }
  set isInvisible(state: boolean) {
    this.setFlagState(ATTRIB_INVISIBLE, state);
  }

  /** Verification is required on input of this attribute. */
  get isVerify(): boolean {
    return Boolean((this.dxf.flags as number) & ATTRIB_VERIFY);
  }
  set isVerify(state: boolean) {
    this.setFlagState(ATTRIB_VERIFY, state);
  }

  /** No prompt during insertion. */
  get isPreset(): boolean {
    return Boolean((this.dxf.flags as number) & ATTRIB_IS_PRESET);
  }
  set isPreset(state: boolean) {
    this.setFlagState(ATTRIB_IS_PRESET, state);
  }

  /** Returns `true` if the entity has an embedded MTEXT entity. */
  get hasEmbeddedMtextEntity(): boolean {
    return Boolean(this._embeddedMtext);
  }

  /**
   * Returns the embedded MTEXT entity as a regular but virtual MTEXT entity
   * with the same graphical properties as the host entity.
   */
  virtualMtextEntity(): MTextLike {
    if (!this._embeddedMtext) {
      throw new TypeError("no embedded MTEXT entity exist");
    }
    // PORT: needs the MTEXT entity — unreachable at this pin. See PORT NOTES.
    throw new Error("PORT: virtualMtextEntity needs the MTEXT entity.");
  }

  /**
   * Returns the embedded MTEXT content without formatting codes. Returns an
   * empty string if no embedded MTEXT entity exist.
   */
  plainMtext(_fast = true): string {
    if (this._embeddedMtext) {
      // PORT: needs `fast_plain_mtext`/`plain_mtext` from tools/text (MTEXT).
      throw new Error("PORT: plainMtext needs the MTEXT entity.");
    }
    return "";
  }

  /** Set multi-line properties from a MTEXT entity. */
  setMtext(_mtext: MTextLike, _graphicProperties = true): void {
    // PORT: needs the MTEXT entity. See PORT NOTES.
    throw new Error("PORT: setMtext needs the MTEXT entity.");
  }

  /**
   * Set multi-line properties from a MTEXT entity and destroy the source
   * entity afterward.
   */
  embedMtext(mtext: MTextLike, graphicProperties = true): void {
    this.setMtext(mtext, graphicProperties);
    (mtext as unknown as { destroy(): void }).destroy();
  }

  /**
   * Discard multi-line feature. The embedded MTEXT will be removed and the
   * ATTRIB/ATTDEF will be converted to a single-line attribute.
   */
  discardMtext(): void {
    this._embeddedMtext = null;
    this.dxf.attribute_type = ATTRIB_TYPE_SINGLE_LINE;
  }

  /** Register required resources to the resource registry. */
  override registerResources(registry: RegistryLike): void {
    super.registerResources(registry);
    if (this._embeddedMtext) {
      this._embeddedMtext.registerResources(registry);
    }
  }

  /** Translate resources from self to the copied entity. */
  override mapResources(clone: this, mapping: MapperLike): void {
    // assert isinstance(clone, BaseAttrib)
    super.mapResources(clone, mapping);
    if (this._embeddedMtext && clone._embeddedMtext) {
      this._embeddedMtext.mapResources(clone._embeddedMtext, mapping);
    }
  }

  override transform(m: Matrix44): this {
    if (this._embeddedMtext === null) {
      super.transform(m);
    } else {
      // PORT: embedded-MTEXT transform needs the MTEXT entity. See PORT NOTES.
      const mtext = this._embeddedMtext.virtualMtextEntity();
      mtext.transform(m);
      this.setMtext(mtext, false);
      this.postTransform(m);
    }
    return this;
  }

  /** Validity check. */
  override audit(auditor: Auditor): void {
    super.audit(auditor);
    if (!this.dxf.hasattr("tag")) {
      auditor.fixedError(
        AuditError.TAG_ATTRIBUTE_MISSING,
        `Missing mandatory "tag" attribute, entity ${this.toString()} deleted.`,
      );
      auditor.trash(this);
    }
  }
}

// PORT: structural `xref.Registry`/`xref.ResourceMapper` surfaces (phase 6),
// supersets of Text's registry/mapper so the `super` calls stay assignable.
interface RegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLayer(name: string): void;
  addLinetype(name: string): void;
  addTextStyle(name: string): void;
}
interface MapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  getTextStyle(name: string): string;
}

/** DXF ATTDEF entity */
export class AttDef extends BaseAttrib {
  static override DXFTYPE = "ATTDEF";
  // Don't add acdb_attdef_xrecord here:
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_text,
    acdb_attdef,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // PORT: `super(Text, self).load_dxf_attribs` — start after Text, i.e.
    // DXFGraphic.loadDxfAttribs. Do not call the Text loader.
    const dxf = DXFGraphic.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_text_group_codes, 2, {
        recover: true,
      });
      processor.fastLoadDxfattribs(dxf, acdb_attdef_group_codes, 3, {
        recover: true,
      });
      this._xrecord = processor.findSubclass(AttDef.XRECORD_DEF.name as string) ?? null;
      this.loadEmbeddedMtext(processor);
      if (processor.r12) {
        elevationToZAxis(dxf, ["insert", "align_point"]);
      }
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    // Text writes 2x AcDbText which is not suitable for AttDef.
    this.exportAcdbEntity(tagwriter);
    this.exportAcdbText(tagwriter);
    this.exportAcdbAttdef(tagwriter);
    if (tagwriter.dxfversion >= DXF2018) {
      this.exportDxfR2018Features(tagwriter);
    }
  }

  exportAcdbAttdef(tagwriter: AbstractTagWriter): void {
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_attdef.name as string);
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      // write version tag (280, 0) here, if required in the future
      "prompt",
      "tag",
      "flags",
      "field_length",
      "valign",
      "lock_position",
    ]);
  }
}

/** DXF ATTRIB entity */
export class Attrib extends BaseAttrib {
  static override DXFTYPE = "ATTRIB";
  // Don't add acdb_attdef_xrecord here:
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_text,
    acdb_attrib,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // PORT: `super(Text, self).load_dxf_attribs` — see AttDef.
    const dxf = DXFGraphic.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_text_group_codes, 2, {
        recover: true,
      });
      processor.fastLoadDxfattribs(dxf, acdb_attrib_group_codes, 3, {
        recover: true,
      });
      this._xrecord = processor.findSubclass(Attrib.XRECORD_DEF.name as string) ?? null;
      this.loadEmbeddedMtext(processor);
      if (processor.r12) {
        elevationToZAxis(dxf, ["insert", "align_point"]);
      }
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    this.exportAcdbEntity(tagwriter);
    this.exportAcdbAttribText(tagwriter);
    this.exportAcdbAttrib(tagwriter);
    if (tagwriter.dxfversion >= DXF2018) {
      this.exportDxfR2018Features(tagwriter);
    }
  }

  exportAcdbAttribText(tagwriter: AbstractTagWriter): void {
    // Despite the similarities to TEXT, it is different to Text.exportAcdbText:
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
      "halign",
      "align_point",
      "text_generation_flag",
      "extrusion",
    ]);
  }

  exportAcdbAttrib(tagwriter: AbstractTagWriter): void {
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_attrib.name as string);
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      // write version tag (280, 0) here, if required in the future
      "tag",
      "flags",
      "field_length",
      "valign",
      "lock_position",
    ]);
  }
}

const IGNORE_FROM_ATTRIB: Set<string> = new Set([
  "handle",
  "owner",
  "version",
  "prompt",
  "tag",
  "flags",
  "field_length",
  "lock_position",
]);

/**
 * Returns the content of the ATTRIB/ATTDEF entity as a new virtual TEXT or
 * MTEXT entity.
 */
export function copyAttribAsText(attrib: BaseAttrib): Text | MTextLike {
  if (attrib.hasEmbeddedMtextEntity) {
    return attrib.virtualMtextEntity();
  }
  const dxfattribs = attrib.dxfattribs(IGNORE_FROM_ATTRIB);
  return Text.new({ dxfattribs, doc: attrib.doc }) as unknown as Text;
}

// PORT: `EmbeddedMTextNS` / `EmbeddedMText` structurally require the MTEXT entity
// (concurrent port). Exported as placeholder classes so this module and the
// upstream tests importing them stay importable; the embedded-MTEXT tests are
// skipped with a phase note. Replace with the real port once mtext.ts lands.
export class EmbeddedMTextNS {
  constructor() {
    throw new Error("PORT: EmbeddedMTextNS needs the MTEXT entity.");
  }
}
export class EmbeddedMText {
  constructor() {
    throw new Error("PORT: EmbeddedMText needs the MTEXT entity.");
  }
}

// PORT: `@register_entity` for AttDef and Attrib (mirrors upstream attrib.py).
factory.registerEntity(AttDef as unknown as typeof DXFEntity);
factory.registerEntity(Attrib as unknown as typeof DXFEntity);
