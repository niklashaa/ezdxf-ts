// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/insert.py — the DXF INSERT (block reference) entity.
// INSERT extends `LinkedEntities` (subentity.ts): it owns a list of ATTRIB
// entities and a SEQEND. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `explode()` / `virtual_entities()` / `__virtual_entities__` need
//   `ezdxf.explode` (`explode_block_reference` / `virtual_block_reference_entities`),
//   which is a later phase. These methods throw a `PORT` error; the upstream
//   tests exercising them are `it.skip`-ped with a phase note. Everything else
//   (transform, matrix44, multi_insert, add/get/has/delete_attrib, audit) runs.
// * `transform()` uses `InsertCoordinateSystem` from math/transformtools; a
//   non-orthogonal target coordinate system raises `InsertTransformationError`.
// * The `Drawing`/`BlockLayout` document surfaces are typed structurally (the
//   real objects satisfy them at runtime), mirroring the approach in
//   dxfgfx.ts / subentity.ts.
// ============================================================================

import { isValidBlockName, isNotZero, isGreaterZero, isNotNullVector } from "../lldxf/validator.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
  mergeGroupCodeMappings,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import {
  DXF12,
  SUBCLASS_MARKER,
  DXFValueError,
  DXFKeyError,
  DXFStructureError,
} from "../lldxf/const.js";
import {
  Vec3,
  X_AXIS,
  Y_AXIS,
  Z_AXIS,
  Matrix44,
  UCS,
  NULLVEC,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import {
  InsertTransformationError,
  InsertCoordinateSystem,
} from "../math/transformtools.js";
import type { EntityQuery } from "../query.js";
import type { Auditor } from "../audit.js";
import { AuditError } from "../audit.js";
import { base_class } from "./dxfentity.js";
import type { SubclassProcessor } from "./dxfns.js";
import type { DXFNamespace } from "./dxfns.js";
import {
  DXFGraphic,
  acdb_entity,
  elevationToZAxis,
  acdb_entity_group_codes,
} from "./dxfgfx.js";
import { LinkedEntities } from "./subentity.js";
import type { Attrib, AttDef } from "./attrib.js";
import * as factory from "./factory.js";
import {
  explodeBlockReference,
  virtualBlockReferenceEntities,
} from "../explode.js";
import type { DXFEntity } from "./dxfentity.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like the other ported
// modules; no ported test observes log output.
const logger = {
  warning(_msg: string): void {},
};
const ABS_TOL = 1e-9;

// ---------------------------------------------------------------------------
// PORT: structural document/block-layout surfaces reached by INSERT. The real
// Drawing / BlockLayout objects satisfy these at runtime.
// ---------------------------------------------------------------------------
interface BlockLike {
  dxf: { base_point: UVec };
}
interface BlockRecordLike {
  isXref: boolean;
}
interface AttDefLike {
  hasEmbeddedMtextEntity: boolean;
  virtualMtextEntity(): { text: string };
  dxf: { tag?: string };
  dxfattribs(drop?: Set<string>): Record<string, unknown>;
}
interface BlockLayoutLike {
  readonly block: BlockLike | null;
  readonly blockRecord: BlockRecordLike;
  readonly blockRecordHandle: string | null;
  getConstAttdefs(): Iterable<AttDefLike>;
  attdefs(): Iterable<AttDefLike>;
}
interface InsertDocLike {
  blocks: {
    get(name: string): BlockLayoutLike | null;
    has(name: string): boolean;
    // PORT: `doc.blocks[name]` — subscript access maps to `get`.
  };
}

// PORT: phase-6 `xref.Registry`/`xref.ResourceMapper`, superset of the graphic
// registry/mapper so the `super` calls stay assignable.
interface InsertRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addLayer(name: string): void;
  addLinetype(name: string): void;
  addBlockName(name: string): void;
}
interface InsertMapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  getLinetype(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  getBlockName(name: string): string;
}

// Multi-INSERT has subclass id AcDbMInsertBlock
export const acdb_block_reference: DefSubclass = new DefSubclass(
  "AcDbBlockReference",
  {
    attribs_follow: new DXFAttr(66, { default: 0, optional: true }),
    name: new DXFAttr(2, { validator: isValidBlockName as ValidatorFn }),
    insert: new DXFAttr(10, { xtype: XType.any_point }),
    // Elevation is a legacy feature from R11 and prior; ezdxf does not export it!
    elevation: new DXFAttr(38, { default: 0, optional: true }),
    xscale: new DXFAttr(41, {
      default: 1,
      optional: true,
      validator: isNotZero as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    yscale: new DXFAttr(42, {
      default: 1,
      optional: true,
      validator: isNotZero as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    zscale: new DXFAttr(43, {
      default: 1,
      optional: true,
      validator: isNotZero as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    rotation: new DXFAttr(50, { default: 0, optional: true }),
    column_count: new DXFAttr(70, {
      default: 1,
      optional: true,
      validator: isGreaterZero as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    row_count: new DXFAttr(71, {
      default: 1,
      optional: true,
      validator: isGreaterZero as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    column_spacing: new DXFAttr(44, { default: 0, optional: true }),
    row_spacing: new DXFAttr(45, { default: 0, optional: true }),
    extrusion: new DXFAttr(210, {
      xtype: XType.point3d,
      default: Z_AXIS,
      optional: true,
      validator: isNotNullVector as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
  },
);
const acdb_block_reference_group_codes = groupCodeMapping(acdb_block_reference);
const merged_insert_group_codes = mergeGroupCodeMappings(
  acdb_entity_group_codes,
  acdb_block_reference_group_codes,
);

/**
 * DXF INSERT entity — the INSERT entity is hard owner of its ATTRIB entities
 * and the SEQEND entity.
 */
export class Insert extends LinkedEntities {
  static override DXFTYPE = "INSERT";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_block_reference,
  );

  get attribs(): Attrib[] {
    return this._sub_entities as unknown as Attrib[];
  }

  get attribs_follow(): boolean {
    return Boolean(this.attribs.length);
  }

  /** Loading interface. (internal API) */
  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // PORT: bypass DXFGraphic, loading proxy graphic is skipped!
    const dxf = DXFGraphic.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, merged_insert_group_codes);
      if (processor.r12) {
        elevationToZAxis(dxf, ["insert"]);
      }
    }
    return dxf;
  }

  /** Export entity specific data as DXF tags. */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      if (
        (this.dxf.column_count as number) > 1 ||
        (this.dxf.row_count as number) > 1
      ) {
        tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbMInsertBlock");
      } else {
        tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbBlockReference");
      }
    }
    if (this.attribs_follow) {
      tagwriter.writeTag2(66, 1);
    }
    this.dxf.exportDxfAttribs(tagwriter, [
      "name",
      "insert",
      "xscale",
      "yscale",
      "zscale",
      "rotation",
      "column_count",
      "row_count",
      "column_spacing",
      "row_spacing",
      "extrusion",
    ]);
  }

  override exportDxf(tagwriter: AbstractTagWriter): void {
    super.exportDxf(tagwriter);
    // Do not export SEQEND if no ATTRIBS attached:
    if (this.attribs_follow) {
      this.processSubEntities((e) => e.exportDxf(tagwriter));
    }
  }

  override registerResources(registry: InsertRegistryLike): void {
    // Attached ATTRIB entities are registered by the parent LinkedEntities.
    super.registerResources(registry);
    registry.addBlockName(this.dxf.name as string);
  }

  override mapResources(clone: this, mapping: InsertMapperLike): void {
    // Attached ATTRIB entities are mapped by the parent LinkedEntities.
    super.mapResources(clone, mapping);
    clone.dxf.name = mapping.getBlockName(this.dxf.name as string);
  }

  /** Returns `true` if scaling is applied to any axis. */
  get hasScaling(): boolean {
    if (this.dxf.hasattr("xscale") && this.dxf.xscale !== 1) {
      return true;
    }
    if (this.dxf.hasattr("yscale") && this.dxf.yscale !== 1) {
      return true;
    }
    if (this.dxf.hasattr("zscale") && this.dxf.zscale !== 1) {
      return true;
    }
    return false;
  }

  /**
   * Returns `true` if the scale factor is uniform for x-, y- and z-axis,
   * ignoring reflections e.g. (1, 1, -1) is uniform scaling.
   */
  get hasUniformScaling(): boolean {
    const x = Math.abs(this.dxf.xscale as number);
    const y = Math.abs(this.dxf.yscale as number);
    const z = Math.abs(this.dxf.zscale as number);
    return x === y && y === z;
  }

  /** Set a uniform scale factor. */
  setScale(factor: number): this {
    if (factor === 0) {
      throw new DXFValueError("Invalid scale factor.");
    }
    this.dxf.xscale = factor;
    this.dxf.yscale = factor;
    this.dxf.zscale = factor;
    return this;
  }

  /** Returns the associated `BlockLayout`. */
  block(): BlockLayoutLike | null {
    if (this.doc) {
      return (this.doc as unknown as InsertDocLike).blocks.get(
        this.dxf.name as string,
      );
    }
    return null;
  }

  /** Return `true` if the INSERT entity represents a XREF or XREF_OVERLAY. */
  isXref(): boolean {
    const block = this.block();
    if (block !== null) {
      return block.blockRecord.isXref;
    }
    return false;
  }

  /**
   * Set the location, scaling and rotation attributes. Arguments which are
   * `null` are ignored.
   */
  place(
    insert: UVec | null = null,
    scale: [number, number, number] | null = null,
    rotation: number | null = null,
  ): Insert {
    if (insert !== null) {
      this.dxf.insert = insert;
    }
    if (scale !== null) {
      if (scale.length !== 3) {
        throw new DXFValueError("Argument scale has to be a (x, y[, z]) tuple.");
      }
      const [x, y, z] = scale;
      this.dxf.xscale = x;
      this.dxf.yscale = y;
      this.dxf.zscale = z;
    }
    if (rotation !== null) {
      this.dxf.rotation = rotation;
    }
    return this;
  }

  /**
   * Place block reference in a grid layout, grid `size` defines the row- and
   * column count, `spacing` defines the distance between two block references.
   */
  grid(
    size: [number, number] = [1, 1],
    spacing: [number, number] = [1, 1],
  ): Insert {
    const [rows, cols] = size;
    this.dxf.row_count = rows;
    this.dxf.column_count = cols;
    const [rowSpacing, colSpacing] = spacing;
    this.dxf.row_spacing = rowSpacing;
    this.dxf.column_spacing = colSpacing;
    return this;
  }

  /**
   * Get an attached ATTRIB entity with the given `tag`, returns `null` if not
   * found. Set `search_const` to `true` to also get the associated const
   * AttDef entity.
   */
  getAttrib(tag: string, searchConst = false): Attrib | AttDef | null {
    for (const attrib of this.attribs) {
      if (tag === attrib.dxf.tag) {
        return attrib;
      }
    }
    if (searchConst && this.doc !== null) {
      const block = (this.doc as unknown as InsertDocLike).blocks.get(
        this.dxf.name as string,
      );
      if (block) {
        for (const attdef of block.getConstAttdefs()) {
          if (tag === attdef.dxf.tag) {
            return attdef as unknown as AttDef;
          }
        }
      }
    }
    return null;
  }

  /**
   * Get content text of an attached ATTRIB entity with the given `tag`,
   * returns the `default` value if not found.
   */
  getAttribText(tag: string, defaultValue = "", searchConst = false): string {
    const attrib = this.getAttrib(tag, searchConst);
    if (attrib === null) {
      return defaultValue;
    }
    return attrib.dxf.text as string;
  }

  /** Returns `true` if the INSERT entity has an attached ATTRIB with `tag`. */
  hasAttrib(tag: string, searchConst = false): boolean {
    return this.getAttrib(tag, searchConst) !== null;
  }

  /** Attach an ATTRIB entity to the block reference. */
  addAttrib(
    tag: string,
    text: string,
    insert: UVec = [0, 0],
    dxfattribs?: Record<string, unknown> | null,
  ): Attrib {
    const attribs: Record<string, unknown> = { ...(dxfattribs ?? {}) };
    attribs["tag"] = tag;
    attribs["text"] = text;
    attribs["insert"] = insert;
    const attrib = this._newCompoundEntity(
      "ATTRIB",
      attribs,
    ) as unknown as Attrib;
    this.attribs.push(attrib);

    // Only possible if the INSERT was read from a file without ATTRIBS:
    if (this.seqend === null) {
      this.newSeqend();
    }
    return attrib;
  }

  /**
   * Delete an attached ATTRIB entity from INSERT. Raises `DXFKeyError` if no
   * ATTRIB for the given `tag` exists and `ignore` is `false`.
   */
  deleteAttrib(tag: string, ignore = false): void {
    for (let index = 0; index < this.attribs.length; index++) {
      const attrib = this.attribs[index]!;
      if (attrib.dxf.tag === tag) {
        this._sub_entities.splice(index, 1);
        attrib.destroy();
        return;
      }
    }
    if (!ignore) {
      throw new DXFKeyError(tag);
    }
  }

  /** Delete all ATTRIB entities attached to the INSERT entity. */
  deleteAllAttribs(): void {
    if (!this.isAlive) {
      return;
    }
    for (const attrib of this.attribs) {
      attrib.destroy();
    }
    this._sub_entities = [];
  }

  /**
   * Transform INSERT entity by transformation matrix `m` inplace. The INSERT
   * entity can not represent a non-orthogonal target coordinate system and an
   * `InsertTransformationError` will be raised in that case.
   */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    const sourceSystem = new InsertCoordinateSystem(
      new Vec3(dxf.insert),
      [dxf.xscale as number, dxf.yscale as number, dxf.zscale as number],
      dxf.rotation as number,
      dxf.extrusion,
    );
    let targetSystem: InsertCoordinateSystem;
    try {
      targetSystem = sourceSystem.transform(m, ABS_TOL);
    } catch (e) {
      if (e instanceof InsertTransformationError) {
        throw new InsertTransformationError(
          "INSERT entity can not represent a non-orthogonal target coordinate system.",
        );
      }
      throw e;
    }
    dxf.insert = targetSystem.insert;
    dxf.rotation = targetSystem.rotation;
    dxf.extrusion = targetSystem.extrusion;
    dxf.xscale = targetSystem.scaleFactorX;
    dxf.yscale = targetSystem.scaleFactorY;
    dxf.zscale = targetSystem.scaleFactorZ;

    for (const attrib of this.attribs) {
      attrib.transform(m);
    }
    this.postTransform(m);
    return this;
  }

  /**
   * Optimized INSERT translation about `dx` in x-axis, `dy` in y-axis and `dz`
   * in z-axis.
   */
  override translate(dx: number, dy: number, dz: number): this {
    const ocs = this.ocs();
    this.dxf.insert = ocs.fromWcs(
      new Vec3(dx, dy, dz).add(ocs.toWcs(this.dxf.insert)),
    );
    for (const attrib of this.attribs) {
      attrib.translate(dx, dy, dz);
    }
    return this;
  }

  /**
   * Returns a transformation matrix to transform the block entities from the
   * block reference coordinate system into the WCS.
   */
  matrix44(): Matrix44 {
    const dxf = this.dxf;
    const sx = dxf.xscale as number;
    const sy = dxf.yscale as number;
    const sz = dxf.zscale as number;

    const ocs = this.ocs();
    const extrusion = ocs.uz;
    const ux = new Vec3(ocs.toWcs(X_AXIS));
    const uy = new Vec3(ocs.toWcs(Y_AXIS));
    let m = Matrix44.ucs(ux.mul(sx), uy.mul(sy), extrusion.mul(sz));
    // same as Matrix44.ucs(ux, uy, extrusion) * Matrix44.scale(sx, sy, sz)

    const angle = radians(dxf.rotation as number);
    if (angle) {
      m = m.mul(Matrix44.axisRotate(extrusion, angle));
    }

    let insert = ocs.toWcs(dxf.get("insert", NULLVEC) as UVec);

    const blockLayout = this.block();
    if (blockLayout !== null && blockLayout.block !== null) {
      // transform block base point into WCS without translation
      insert = insert.sub(
        m.transformDirection(blockLayout.block.dxf.base_point),
      );
    }

    // set translation
    m.setRow(3, insert.xyz);
    return m;
  }

  /** Returns the block reference coordinate system as `UCS` object. */
  ucs(): UCS {
    const m = this.matrix44();
    const ucs = new UCS();
    ucs.matrix = m;
    return ucs;
  }

  /**
   * Reset block reference attributes location, rotation angle and the
   * extrusion vector but preserves the scale factors.
   */
  resetTransformation(): void {
    this.dxf.insert = NULLVEC;
    this.dxf.discard("rotation");
    this.dxf.discard("extrusion");
  }

  /**
   * Explodes the block reference entities into the target layout, if target
   * layout is undefined, the layout of the block reference will be used. This
   * method destroys the source block reference entity.
   */
  explode(targetLayout?: unknown, opts: { redrawOrder?: boolean } = {}): EntityQuery {
    let layout = targetLayout as never;
    if (layout == null) {
      layout = this.getLayout() as never;
      if (layout == null) {
        throw new DXFStructureError(
          "INSERT without layout assignment, specify target layout",
        );
      }
    }
    return explodeBlockReference(this, layout, {
      redrawOrder: opts.redrawOrder ?? false,
    });
  }

  /**
   * Yields the transformed referenced block content as virtual entities.
   *
   * These entities are not stored in the entity database, have no handle and
   * are not assigned to any layout.
   */
  *virtualEntities(opts: {
    skippedEntityCallback?: (e: DXFGraphic, reason: string) => void;
    redrawOrder?: boolean;
  } = {}): IterableIterator<DXFGraphic> {
    yield* virtualBlockReferenceEntities(this, {
      skippedEntityCallback: opts.skippedEntityCallback,
      redrawOrder: opts.redrawOrder ?? false,
    });
  }

  /**
   * Returns the multi-insert count, MINSERT (multi-insert) processing is
   * required if `mcount` > 1.
   */
  get mcount(): number {
    const rows = this.dxf.row_spacing ? (this.dxf.row_count as number) : 1;
    const cols = this.dxf.column_spacing
      ? (this.dxf.column_count as number)
      : 1;
    return rows * cols;
  }

  /**
   * Yields a virtual INSERT entity for each grid element of a MINSERT entity
   * (multi-insert).
   */
  *multiInsert(): IterableIterator<Insert> {
    const transformAttachedAttribEntities = (
      insert: Insert,
      offset: Vec3,
    ): void => {
      for (const attrib of insert.attribs) {
        attrib.dxf.insert = new Vec3(attrib.dxf.insert).add(offset);
      }
    };

    const adjustDxfAttribs = (insert: Insert, offset: Vec3): void => {
      const dxf = insert.dxf;
      dxf.insert = new Vec3(dxf.insert).add(offset);
      dxf.discard("row_count");
      dxf.discard("column_count");
      dxf.discard("row_spacing");
      dxf.discard("column_spacing");
    };

    // PORT: `done` is a Python set of Vec3 (value equality / hashing). JS `Set`
    // uses reference identity, so use an array + value-equality membership.
    const done: Vec3[] = [];
    const rowSpacing = this.dxf.row_spacing as number;
    const colSpacing = this.dxf.column_spacing as number;
    const rotation = this.dxf.rotation as number;
    for (let row = 0; row < (this.dxf.row_count as number); row++) {
      for (let col = 0; col < (this.dxf.column_count as number); col++) {
        // All transformations in OCS:
        let offset = new Vec3(col * colSpacing, row * rowSpacing);
        // If any spacing is 0, yield only unique locations:
        if (!done.some((v) => v.isEqual(offset))) {
          done.push(offset);
          if (rotation) {
            // Apply rotation to the grid.
            offset = offset.rotateDeg(rotation);
          }
          // Do not apply scaling to the grid!
          const insert = this.copy() as Insert;
          adjustDxfAttribs(insert, offset);
          transformAttachedAttribEntities(insert, offset);
          yield insert;
        }
      }
    }
  }

  /**
   * Attach for each AttDef entity defined in the block definition automatically
   * an ATTRIB entity to the block reference and set tag/value DXF attributes.
   */
  addAutoAttribs(values: Record<string, string>): Insert {
    const unpack = (
      dxfattribs: Record<string, unknown>,
    ): [string, string, UVec] => {
      const tag = dxfattribs["tag"] as string;
      delete dxfattribs["tag"];
      let text = values[tag];
      if (text === undefined) {
        // get default value from ATTDEF
        text = (dxfattribs["text"] as string) ?? "";
      }
      const location = dxfattribs["insert"] as UVec;
      delete dxfattribs["insert"];
      return [tag, text, location];
    };

    const blockLayout = this.block();
    if (blockLayout === null) {
      return this;
    }
    const m = this.matrix44();
    for (const attdef of blockLayout.attdefs()) {
      const dxfattribs = attdef.dxfattribs(new Set(["prompt", "handle"]));
      // Caution! Some mandatory values may not exist! (DXF structure errors in
      // loaded files.)
      if (!("tag" in dxfattribs)) {
        logger.warning("Skipping ATTDEF: missing mandatory 'tag' attribute");
        continue;
      }
      if (!("insert" in dxfattribs)) {
        logger.warning("Skipping ATTDEF: missing mandatory 'insert' attribute");
        continue;
      }
      const [tag, text, location] = unpack(dxfattribs);
      const attrib = this.addAttrib(tag, text, location, dxfattribs);
      if (attdef.hasEmbeddedMtextEntity) {
        const mtext = attdef.virtualMtextEntity();
        mtext.text = text;
        attrib.embedMtext(mtext as never);
      }
      attrib.transform(m);
    }
    return this;
  }

  /** Validity check. */
  override audit(auditor: Auditor): void {
    super.audit(auditor);
    const doc = auditor.doc as unknown as
      | { blocks: { has(name: string): boolean } | null }
      | null;
    if (doc && doc.blocks) {
      const name = this.dxf.name as string | null | undefined;
      if (name === null || name === undefined) {
        auditor.fixedError(
          AuditError.UNDEFINED_BLOCK_NAME,
          `Deleted entity ${this.toString()} without a BLOCK name`,
        );
        auditor.trash(this);
      } else if (!doc.blocks.has(name)) {
        auditor.fixedError(
          AuditError.UNDEFINED_BLOCK,
          `Deleted entity ${this.toString()} without required BLOCK definition.`,
        );
        auditor.trash(this);
      }
    }
  }

  /** Support for the "ReferencedBlocks" protocol. (internal API) */
  referencedBlocks(): readonly string[] {
    const block = this.block();
    if (block !== null && block.blockRecordHandle !== null) {
      return [block.blockRecordHandle];
    }
    return [];
  }
}

// PORT: `math.radians` — inlined like other entity ports.
function radians(deg: number): number {
  return (deg * Math.PI) / 180;
}

// PORT: `@register_entity` for Insert (mirrors upstream insert.py).
factory.registerEntity(Insert as unknown as typeof DXFEntity);
