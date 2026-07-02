// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/underlay.py — the UNDERLAY entity cluster: the virtual
// base `Underlay` and its concrete graphic entities `PdfUnderlay` /
// `PdfReference` / `DwfUnderlay` / `DgnUnderlay`, plus the OBJECTS-section
// `UnderlayDefinition` base and its `PdfDefinition` / `DwfDefinition` /
// `DgnDefinition` companions. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `del self._boundary_path` in `destroy()` → TS has no attribute deletion, so
//   the private slot is set to `[]`; nothing reads it after destruction.
// * Boundary-path vertices are stored *raw* (unscaled drawing coordinates),
//   exactly like upstream `set_boundary_path` which does `list(vertices)` with
//   no Vec conversion — the ported `boundary_path` getter therefore returns the
//   input values verbatim (a test asserts equality against tuples).
// * `register_resources` / `map_resources` / `map_underlay_def` are xref
//   (phase 6) code paths with no ported test; the `xref.Registry` /
//   `ResourceMapper` / document surfaces are typed structurally (mirrors
//   image.ts / dimstyle.ts).
// * `logger` is a no-op like the other ported modules (CONVENTIONS: no ported
//   test observes log output).

import {
  isNotZero,
  isInIntegerRange,
  fitIntoIntegerRange,
  isNotNullVector,
} from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
  type ValidatorFn,
  type FixerFn,
} from "../lldxf/attributes.js";
import {
  SUBCLASS_MARKER,
  DXF2000,
  DXFStructureError,
  UNDERLAY_CLIPPING,
  UNDERLAY_ON,
  UNDERLAY_MONOCHROME,
  UNDERLAY_ADJUST_FOR_BG,
} from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import type { DXFTag } from "../lldxf/types.js";
import { Vec2, Vec3, NULLVEC, Z_AXIS, Matrix44 } from "../math/index.js";
import type { UVec } from "../math/index.js";
import {
  InsertTransformationError,
  InsertCoordinateSystem,
} from "../math/transformtools.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { DXFEntity, base_class, SubclassProcessor } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import { DXFObject } from "./dxfobj.js";
import type { DXFNamespace } from "./dxfns.js";
import type { DrawingLike } from "./factory.js";
import * as factory from "./factory.js";
import { default_copy, type CopyStrategy } from "./copy.js";

// PORT: `ezdxf.xref.Registry` / `ResourceMapper` are phase-6 modules; typed
// structurally with just the surface the UNDERLAY register/map resources touch
// (mirrors image.ts / dimstyle.ts).
interface UnderlayRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLayer(name: string): void;
  addLinetype(name: string): void;
}
interface UnderlayResourceMapperLike {
  // base DXFEntity/DXFGraphic mapResources surface (super call):
  getHandle(handle: string): string;
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  // UNDERLAY-specific:
  getReferenceOfCopy(handle: string | null | undefined): DXFEntity | undefined;
}

/** DXF UNDERLAY base entity — virtual, shared base of the concrete underlays. */
export const acdb_underlay: DefSubclass = new DefSubclass("AcDbUnderlayReference", {
  // Hard reference to underlay definition object
  underlay_def_handle: new DXFAttr(340),
  insert: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  // Scale x factor:
  scale_x: new DXFAttr(41, { default: 1, validator: isNotZero as ValidatorFn, fixer: RETURN_DEFAULT }),
  // Scale y factor:
  scale_y: new DXFAttr(42, { default: 1, validator: isNotZero as ValidatorFn, fixer: RETURN_DEFAULT }),
  // Scale z factor:
  scale_z: new DXFAttr(43, { default: 1, validator: isNotZero as ValidatorFn, fixer: RETURN_DEFAULT }),
  // Rotation angle in degrees:
  rotation: new DXFAttr(50, { default: 0 }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Underlay display properties:
  // 1 = Clipping is on
  // 2 = Underlay is on
  // 4 = Monochrome
  // 8 = Adjust for background
  flags: new DXFAttr(280, { default: 10 }),
  // Contrast value (20-100; default = 100)
  contrast: new DXFAttr(281, {
    default: 100,
    validator: isInIntegerRange(20, 101) as ValidatorFn,
    fixer: fitIntoIntegerRange(20, 101) as FixerFn,
  }),
  // Fade value (0-80; default = 0)
  fade: new DXFAttr(282, {
    default: 0,
    validator: isInIntegerRange(0, 81) as ValidatorFn,
    fixer: fitIntoIntegerRange(0, 81) as FixerFn,
  }),
});
export const acdb_underlay_group_codes = groupCodeMapping(acdb_underlay);

/** Virtual UNDERLAY entity. */
export class Underlay extends DXFGraphic {
  static override DXFTYPE = "UNDERLAY";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_underlay);
  static override MIN_DXF_VERSION_FOR_EXPORT: string = DXF2000;

  // Boundary path coordinates as *raw* drawing coordinates but unscaled.
  protected _boundaryPath: UVec[] = [];
  protected _underlayDef: UnderlayDefinition | null = null;

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity._boundaryPath = [...this._boundaryPath];
    entity._underlayDef = this._underlayDef;
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    let dxf = super.loadDxfAttribs(processor);
    if (processor) {
      let tags = processor.subclassByIndex(2);
      if (tags) {
        tags = new Tags(this.loadBoundaryPath(tags));
        processor.fastLoadDxfattribs(dxf, acdb_underlay_group_codes, tags);
        if (this.boundaryPath.length < 2) {
          this.dxf = dxf;
          this.resetBoundaryPath();
        }
      } else {
        throw new DXFStructureError(
          `missing 'AcDbUnderlayReference' subclass in ${this.DXFTYPE}(#${dxf.handle})`,
        );
      }
    }
    return dxf;
  }

  *loadBoundaryPath(tags: Tags): IterableIterator<DXFTag> {
    const path: UVec[] = [];
    for (const tag of tags) {
      if (tag.code === 11) {
        path.push(tag.value as UVec);
      } else {
        yield tag;
      }
    }
    this._boundaryPath = path;
  }

  override postLoadHook(doc: DrawingLike): (() => void) | null {
    super.postLoadHook(doc);
    const db = (doc as unknown as {
      entitydb: { get(h: string | null | undefined): DXFEntity | undefined };
    }).entitydb;
    this._underlayDef =
      (db.get(this.dxf.get("underlay_def_handle", null) as string | null) as
        | UnderlayDefinition
        | undefined) ?? null;
    return null;
  }

  override postBindHook(): void {
    const underlayDef = this._underlayDef;
    if (
      underlayDef instanceof UnderlayDefinition &&
      this.doc === underlayDef.doc // it's not a xref copy!
    ) {
      underlayDef.appendReactorHandle(this.dxf.handle as string);
    }
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_underlay.name as string);
    this.dxf.exportDxfAttribs(tagwriter, [
      "underlay_def_handle",
      "insert",
      "scale_x",
      "scale_y",
      "scale_z",
      "rotation",
      "extrusion",
      "flags",
      "contrast",
      "fade",
    ]);
    this.exportBoundaryPath(tagwriter);
  }

  exportBoundaryPath(tagwriter: AbstractTagWriter): void {
    for (const vertex of this.boundaryPath) {
      // PORT: upstream writes `vertex[:2]` on the raw tuple; a Vec2 yields the
      // first two coordinates identically.
      const v = new Vec2(vertex);
      tagwriter.writeVertex(11, [v.x, v.y]);
    }
  }

  /** Register required resources to the resource registry. */
  override registerResources(registry: UnderlayRegistryLike): void {
    super.registerResources(registry as never);
    if (this._underlayDef instanceof UnderlayDefinition) {
      registry.addHandle(this._underlayDef.dxf.handle);
    }
  }

  /** Translate resources from self to the copied entity. */
  override mapResources(clone: this, mapping: UnderlayResourceMapperLike): void {
    super.mapResources(clone, mapping as never);
    const underlayDefCopy = this.mapUnderlayDef(clone, mapping);
    clone._underlayDef = underlayDefCopy;
    clone.dxf.underlay_def_handle = underlayDefCopy.dxf.handle;
    underlayDefCopy.appendReactorHandle(clone.dxf.handle as string);
  }

  mapUnderlayDef(clone: Underlay, mapping: UnderlayResourceMapperLike): UnderlayDefinition {
    const underlayDef = this._underlayDef;
    if (!(underlayDef instanceof UnderlayDefinition)) {
      throw new Error("UnderlayDefinition required");
    }
    const underlayDefCopy = mapping.getReferenceOfCopy(underlayDef.dxf.handle);
    if (!(underlayDefCopy instanceof UnderlayDefinition)) {
      throw new Error("UnderlayDefinition copy required");
    }
    const doc = clone.doc as unknown as {
      rootdict: { getRequiredDict(name: string): UnderlayMapDict };
      objects: { nextUnderlayKey(check: (k: string) => boolean): string };
    };
    const underlayDict = doc.rootdict.getRequiredDict(underlayDef.acadDictName);
    if (underlayDict.findKey(underlayDefCopy)) {
      // entry already exists
      return underlayDefCopy;
    }
    // create required dictionary entry
    const key = doc.objects.nextUnderlayKey((k: string) => !underlayDict.has(k));
    underlayDict.takeOwnership(key, underlayDefCopy);
    return underlayDefCopy;
  }

  setUnderlayDef(underlayDef: UnderlayDefinition): void {
    this._underlayDef = underlayDef;
    this.dxf.underlay_def_handle = underlayDef.dxf.handle;
    underlayDef.appendReactorHandle(this.dxf.handle as string);
  }

  getUnderlayDef(): UnderlayDefinition | null {
    return this._underlayDef;
  }

  get boundaryPath(): UVec[] {
    return this._boundaryPath;
  }

  set boundaryPath(vertices: Iterable<UVec>) {
    this.setBoundaryPath(vertices);
  }

  get clipping(): boolean {
    return Boolean((this.dxf.flags as number) & UNDERLAY_CLIPPING);
  }

  set clipping(state: boolean) {
    this.setFlagState(UNDERLAY_CLIPPING, state);
  }

  get on(): boolean {
    return Boolean((this.dxf.flags as number) & UNDERLAY_ON);
  }

  set on(state: boolean) {
    this.setFlagState(UNDERLAY_ON, state);
  }

  get monochrome(): boolean {
    return Boolean((this.dxf.flags as number) & UNDERLAY_MONOCHROME);
  }

  set monochrome(state: boolean) {
    this.setFlagState(UNDERLAY_MONOCHROME, state);
  }

  get adjustForBackground(): boolean {
    return Boolean((this.dxf.flags as number) & UNDERLAY_ADJUST_FOR_BG);
  }

  set adjustForBackground(state: boolean) {
    this.setFlagState(UNDERLAY_ADJUST_FOR_BG, state);
  }

  get scaling(): [number, number, number] {
    return [this.dxf.scale_x as number, this.dxf.scale_y as number, this.dxf.scale_z as number];
  }

  set scaling(scale: number | readonly [number, number, number]) {
    let x: number, y: number, z: number;
    if (typeof scale === "number") {
      x = scale;
      y = scale;
      z = scale;
    } else {
      [x, y, z] = scale;
    }
    this.dxf.scale_x = x;
    this.dxf.scale_y = y;
    this.dxf.scale_z = z;
  }

  setBoundaryPath(vertices: Iterable<UVec>): void {
    // path coordinates as drawing coordinates but unscaled
    const _vertices = [...vertices];
    if (_vertices.length) {
      this._boundaryPath = _vertices;
      this.clipping = true;
    } else {
      this.resetBoundaryPath();
    }
  }

  /** Removes the clipping path. */
  resetBoundaryPath(): void {
    this._boundaryPath = [];
    this.clipping = false;
  }

  override destroy(): void {
    if (!this.isAlive) {
      return;
    }
    if (this._underlayDef) {
      this._underlayDef.discardReactorHandle(this.dxf.handle as string);
    }
    this._boundaryPath = [];
    super.destroy();
  }

  /**
   * Transform UNDERLAY entity by transformation matrix `m` inplace.
   *
   * Unlike the transformation matrix `m`, the UNDERLAY entity can not represent
   * a non-orthogonal target coordinate system and an
   * {@link InsertTransformationError} will be raised in that case.
   */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    const sourceSystem = new InsertCoordinateSystem(
      new Vec3(dxf.getDefault("insert") as UVec),
      [dxf.scale_x as number, dxf.scale_y as number, dxf.scale_z as number],
      dxf.rotation as number,
      dxf.getDefault("extrusion") as UVec,
    );
    let targetSystem: InsertCoordinateSystem;
    try {
      targetSystem = sourceSystem.transform(m);
    } catch (e) {
      if (e instanceof InsertTransformationError) {
        throw new InsertTransformationError(
          "UNDERLAY entity can not represent a non-orthogonal target coordinate system.",
        );
      }
      throw e;
    }
    dxf.insert = targetSystem.insert;
    dxf.rotation = targetSystem.rotation;
    dxf.extrusion = targetSystem.extrusion;
    dxf.scale_x = targetSystem.scaleFactorX;
    dxf.scale_y = targetSystem.scaleFactorY;
    dxf.scale_z = targetSystem.scaleFactorZ;
    this.postTransform(m);
    return this;
  }
}

// PORT: structural view of the OBJECTS dictionary surface `map_underlay_def`
// touches (xref phase 6, untested).
interface UnderlayMapDict {
  has(key: string): boolean;
  findKey(entity: DXFObject): string | undefined;
  takeOwnership(key: string, entity: DXFObject): void;
}

/** DXF PDFUNDERLAY entity */
export class PdfUnderlay extends Underlay {
  static override DXFTYPE = "PDFUNDERLAY";
}

/**
 * PDFREFERENCE is a synonym for PDFUNDERLAY, ezdxf always creates PDFUNDERLAY
 * entities.
 */
export class PdfReference extends Underlay {
  static override DXFTYPE = "PDFREFERENCE";
}

/** DXF DWFUNDERLAY entity */
export class DwfUnderlay extends Underlay {
  static override DXFTYPE = "DWFUNDERLAY";
}

/** DXF DGNUNDERLAY entity */
export class DgnUnderlay extends Underlay {
  static override DXFTYPE = "DGNUNDERLAY";
}

export const acdb_underlay_def: DefSubclass = new DefSubclass("AcDbUnderlayDefinition", {
  filename: new DXFAttr(1), // File name of underlay
  name: new DXFAttr(2),
  // underlay name - pdf=page number to display; dgn=default; dwf=????
});
export const acdb_underlay_def_group_codes = groupCodeMapping(acdb_underlay_def);

// (PDF|DWF|DGN)DEFINITION - requires entry in objects table
// ACAD_(PDF|DWF|DGN)DEFINITIONS, which do not exist by default.
/** Virtual UNDERLAY DEFINITION entity. */
export class UnderlayDefinition extends DXFObject {
  static override DXFTYPE = "UNDERLAYDEFINITION";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_underlay_def);
  static override MIN_DXF_VERSION_FOR_EXPORT: string = DXF2000;

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_underlay_def_group_codes, 1);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_underlay_def.name as string);
    this.dxf.exportDxfAttribs(tagwriter, ["filename", "name"]);
  }

  get fileFormat(): string {
    return this.DXFTYPE.slice(0, 3);
  }

  get entityName(): string {
    return this.fileFormat + "UNDERLAY";
  }

  get acadDictName(): string {
    return `ACAD_${this.fileFormat}DEFINITIONS`;
  }

  override postNewHook(): void {
    this.setReactors([this.dxf.owner as string]);
  }
}

/** DXF PDFDEFINITION entity */
export class PdfDefinition extends UnderlayDefinition {
  static override DXFTYPE = "PDFDEFINITION";
}

/** DXF DWFDEFINITION entity */
export class DwfDefinition extends UnderlayDefinition {
  static override DXFTYPE = "DWFDEFINITION";
}

/** DXF DGNDEFINITION entity */
export class DgnDefinition extends UnderlayDefinition {
  static override DXFTYPE = "DGNDEFINITION";
}

// PORT: `@register_entity` — self-register the decorated classes at module load
// (mirrors upstream underlay.py decorators, in declaration order).
factory.registerEntity(PdfUnderlay as unknown as typeof DXFEntity);
factory.registerEntity(PdfReference as unknown as typeof DXFEntity);
factory.registerEntity(DwfUnderlay as unknown as typeof DXFEntity);
factory.registerEntity(DgnUnderlay as unknown as typeof DXFEntity);
factory.registerEntity(PdfDefinition as unknown as typeof DXFEntity);
factory.registerEntity(DwfDefinition as unknown as typeof DXFEntity);
factory.registerEntity(DgnDefinition as unknown as typeof DXFEntity);
