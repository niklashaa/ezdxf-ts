// Copyright (c) 2018-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/mleader.py — the MULTILEADER subsystem:
// MultiLeader (+ MLeader alias) entity with its packed CONTEXT_DATA machinery
// (MLeaderContext / LeaderData / LeaderLine / MTextData / BlockData), the
// ArrowHeadData / AttribData records, and MLeaderStyle + MLeaderStyleCollection.
// See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `namedtuple("ArrowHeadData", ...)` / `AttribData` → small immutable classes
//   with a `replace()` helper mirroring `namedtuple._replace()`.
// * `copy.deepcopy(self.context / arrow_heads / block_attribs)` → explicit
//   `clone()` deep-copy methods (Vec3 is immutable and safely shared; the
//   mutable container objects are re-created).
// * `MLeaderContext.__setattr__(name, value)` dynamic sets (driven by the
//   code->name ATTRIBS maps) → indexed writes through a typed record cast.
// * `compile_context_tags` uses `next(tags)` raising `StopIteration`; ported
//   with a local `StopIteration` sentinel that `load_context` maps to
//   `DXFStructureError`, matching upstream.
// * The `VirtualEntities` dispatch (`__virtual_entities__`) and `ProxyGraphicError`
//   live in render/mleaderRenderer.ts — the proxygraphic loader is a phase-6
//   stub (always `undefined`), so the proxy branch is effectively dead but is
//   ported faithfully.
// ============================================================================

import {
  DXFStructureError,
  DXFValueError,
  EXT_MAX_STR_LEN,
  LINEWEIGHT_BYBLOCK,
  DXF2000,
  DXF2007,
  DXF2010,
  DXF2013,
  SUBCLASS_MARKER,
} from "../lldxf/const.js";
import { castValue } from "../lldxf/types.js";
import type { DXFTag } from "../lldxf/types.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import {
  Vec3,
  NULLVEC,
  X_AXIS,
  Y_AXIS,
  Z_AXIS,
  Matrix44,
  WCSTransform,
  OCSTransform,
  NonUniformScalingError,
} from "../math/index.js";
import * as colors from "../colors.js";
import { safeString, scaleMtextInlineCommands } from "../tools/text.js";
import { safeHandle } from "../tools/handle.js";
import { ARROWS } from "../render/arrows.js";
import { isClose as isCloseTo } from "../python.js";

import { base_class } from "./dxfentity.js";
import type { DXFEntity } from "./dxfentity.js";
import type { SubclassProcessor, DXFNamespace } from "./dxfns.js";
import { DXFObject } from "./dxfobj.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import * as factory from "./factory.js";
import { ObjectCollection, type ObjectCollectionDoc } from "./objectcollection.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import { explodeEntity } from "../explode.js";
import type { EntityQuery } from "../query.js";
import type { Auditor } from "../audit.js";
import { AuditError } from "../audit.js";
import {
  virtualEntities as renderVirtualEntities,
  ProxyGraphicError,
} from "../render/mleaderRenderer.js";

// PORT: `logging.getLogger("ezdxf")` — no ported test observes log output
// (default level WARNING); modelled as no-ops, matching the other ported modules.
const logger = {
  info(_msg: string): void {},
  warning(_msg: string): void {},
  debug(_msg: string): void {},
  error(_msg: string): void {},
};

// DXF Examples:
// "D:\source\dxftest\CADKitSamples\house design for two family with common staircasedwg.dxf"
// "D:\source\dxftest\CADKitSamples\house design.dxf"
//
// How to render MLEADER: https://atlight.github.io/formats/dxf-leader.html
// DXF reference:
// http://help.autodesk.com/view/OARX/2018/ENU/?guid=GUID-72D20B8C-0F5E-4993-BEB7-0FCF94F32BE0

export const acdb_mleader: DefSubclass = new DefSubclass("AcDbMLeader", {
  version: new DXFAttr(270, { default: 2 }),
  style_handle: new DXFAttr(340),
  // Theory: Take properties from MLEADERSTYLE, except explicit overridden here.
  property_override_flags: new DXFAttr(90),
  // Bit coded flags from ODA DWG specs pg.158 (see upstream for the table).
  // leader_type: 0=invisible, 1=straight line leader, 2=spline leader
  leader_type: new DXFAttr(170, { default: 1 }),
  leader_line_color: new DXFAttr(91, { default: colors.BY_BLOCK_RAW_VALUE }),
  leader_linetype_handle: new DXFAttr(341),
  leader_lineweight: new DXFAttr(171, { default: LINEWEIGHT_BYBLOCK }),
  has_landing: new DXFAttr(290, { default: 1 }),
  has_dogleg: new DXFAttr(291, { default: 1 }),
  dogleg_length: new DXFAttr(41, { default: 8 }), // depend on $MEASUREMENT?
  // no handle is default arrow 'closed filled':
  arrow_head_handle: new DXFAttr(342),
  // unscaled arrow head size:
  arrow_head_size: new DXFAttr(42, { default: 4 }), // depend on $MEASUREMENT?
  content_type: new DXFAttr(172, { default: 2 }),
  // 0=None, 1=Block content, 2=MTEXT content, 3=TOLERANCE content
  // Text Content:
  text_style_handle: new DXFAttr(343),
  text_left_attachment_type: new DXFAttr(173, { default: 1 }),
  text_right_attachment_type: new DXFAttr(95, { default: 1 }), // like 173
  text_angle_type: new DXFAttr(174, { default: 1 }),
  text_alignment_type: new DXFAttr(175, { default: 2 }),
  text_color: new DXFAttr(92, { default: colors.BY_BLOCK_RAW_VALUE }),
  has_text_frame: new DXFAttr(292, { default: 0 }),
  // Block Content:
  block_record_handle: new DXFAttr(344),
  block_color: new DXFAttr(93, { default: colors.BY_BLOCK_RAW_VALUE }), // raw color
  block_scale_vector: new DXFAttr(10, {
    xtype: XType.point3d,
    default: new Vec3(1, 1, 1),
  }),
  block_rotation: new DXFAttr(43, { default: 0 }), // in radians!!!
  block_connection_type: new DXFAttr(176, { default: 0 }),
  // 0 = center extents, 1 = insertion point
  is_annotative: new DXFAttr(293, { default: 0 }),
  // Text Content:
  is_text_direction_negative: new DXFAttr(294, { default: 0, dxfversion: DXF2007 }),
  text_IPE_align: new DXFAttr(178, { default: 0, dxfversion: DXF2007 }),
  text_attachment_point: new DXFAttr(179, { default: 1, dxfversion: DXF2007 }),
  // 1 = left, 2 = center, 3 = right
  scale: new DXFAttr(45, { default: 1, dxfversion: DXF2007 }),
  // 0 = horizontal, 1 = vertical
  text_attachment_direction: new DXFAttr(271, { default: 0, dxfversion: DXF2010 }),
  // like 173, but 9=center, 10=underline and center
  text_bottom_attachment_type: new DXFAttr(272, { default: 9, dxfversion: DXF2010 }),
  // like 173, but 9=center, 10=overline and center
  text_top_attachment_type: new DXFAttr(273, { default: 9, dxfversion: DXF2010 }),
  leader_extend_to_text: new DXFAttr(295, { default: 0, dxfversion: DXF2013 }),
});
// The text frame shape is stored in XDATA except for the default rectangle (see
// upstream for the type table).

const acdb_mleader_group_codes = groupCodeMapping(acdb_mleader);
const CONTEXT_STR = "CONTEXT_DATA{";
const LEADER_STR = "LEADER{";
const LEADER_LINE_STR = "LEADER_LINE{";
const START_CONTEXT_DATA = 300;
const END_CONTEXT_DATA = 301;
const START_LEADER = 302;
const END_LEADER = 303;
const START_LEADER_LINE = 304;
const END_LEADER_LINE = 305;

/** PORT: sentinel for Python `StopIteration` used by {@link compileContextTags}. */
class StopIteration extends Error {}

/** A DXF tag or a nested list of tags/lists (the compiled CONTEXT_DATA tree). */
export type ContextTag = DXFTag | ContextTag[];

export function compileContextTags(
  data: readonly DXFTag[],
  stopCode: number,
): ContextTag[] {
  const it = data[Symbol.iterator]();
  const nextTag = (): DXFTag => {
    const r = it.next();
    if (r.done) {
      throw new StopIteration();
    }
    return r.value;
  };

  const buildStructure = (tag: DXFTag, stop: number): ContextTag[] => {
    const collector: ContextTag[] = [tag];
    tag = nextTag();
    while (tag.code !== stop) {
      if (tag.code === START_LEADER) {
        collector.push(buildStructure(tag, END_LEADER));
      } else if (tag.code === START_LEADER_LINE && tag.value === LEADER_LINE_STR) {
        // Group code 304 is used also for MTEXT content, therefore always test
        // for group code and value string:
        collector.push(buildStructure(tag, END_LEADER_LINE));
      } else {
        collector.push(tag);
      }
      tag = nextTag();
    }
    return collector;
  };

  return buildStructure(nextTag(), stopCode);
}

/** namedtuple("ArrowHeadData", "index, handle"). */
export class ArrowHeadData {
  constructor(
    readonly index: number,
    readonly handle: string,
  ) {}

  replace(changes: { index?: number; handle?: string }): ArrowHeadData {
    return new ArrowHeadData(
      changes.index ?? this.index,
      changes.handle ?? this.handle,
    );
  }
}

/** namedtuple("AttribData", "handle, index, width, text"). */
export class AttribData {
  constructor(
    readonly handle: string,
    readonly index: number,
    readonly width: number,
    readonly text: string,
  ) {}

  replace(changes: {
    handle?: string;
    index?: number;
    width?: number;
    text?: string;
  }): AttribData {
    return new AttribData(
      changes.handle ?? this.handle,
      changes.index ?? this.index,
      changes.width ?? this.width,
      changes.text ?? this.text,
    );
  }
}

/** PORT: helper for the Python `tag == (code, value)` assertions during load. */
function assertTag(tag: ContextTag, code: number, value: unknown): DXFTag {
  if (Array.isArray(tag) || tag.code !== code || tag.value !== value) {
    throw new DXFStructureError("invalid MULTILEADER context structure");
  }
  return tag;
}

export class MultiLeader extends DXFGraphic {
  static override DXFTYPE = "MULTILEADER";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_mleader,
  );
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;

  context: MLeaderContext;
  arrow_heads: ArrowHeadData[];
  block_attribs: AttribData[];

  constructor() {
    super();
    this.context = new MLeaderContext();
    this.arrow_heads = [];
    this.block_attribs = [];
  }

  /** `true` if MULTILEADER has MTEXT content. */
  get hasMtextContent(): boolean {
    return this.context.mtext !== null;
  }

  /** Get MTEXT content as string, "" if MULTILEADER has BLOCK content. */
  getMtextContent(): string {
    const mtext = this.context.mtext;
    if (mtext !== null) {
      return mtext.default_content;
    }
    return "";
  }

  /** Set MTEXT content as string, does nothing if MULTILEADER has BLOCK content. */
  setMtextContent(text: string): void {
    const mtext = this.context.mtext;
    if (mtext !== null) {
      mtext.default_content = safeString(text, EXT_MAX_STR_LEN);
    }
  }

  /** `true` if MULTILEADER has BLOCK content. */
  get hasBlockContent(): boolean {
    return this.context.block !== null;
  }

  /** Get BLOCK attributes as dictionary of (tag, value) pairs. */
  getBlockContent(): Record<string, string> {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    const entitydb = this.doc.entitydb as unknown as {
      get(handle: string): { dxf: { tag: unknown } } | undefined;
    };
    const tags: Record<string, string> = {};
    for (const attr of this.block_attribs) {
      const attdef = entitydb.get(attr.handle);
      if (attdef != null) {
        tags[attdef.dxf.tag as string] = attr.text;
      }
    }
    return tags;
  }

  /** Set BLOCK attributes by a dictionary of (tag, value) pairs. */
  setBlockContent(content: Record<string, string>): void {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    const entitydb = this.doc.entitydb as unknown as {
      get(handle: string): { dxf: { tag: unknown } } | undefined;
    };
    const blockAttribs = this.block_attribs;
    for (let index = 0; index < blockAttribs.length; index++) {
      const attr = blockAttribs[index]!;
      const attdef = entitydb.get(attr.handle);
      if (attdef != null) {
        const tag = attdef.dxf.tag as string;
        const newText = safeString(content[tag], EXT_MAX_STR_LEN);
        if (newText != null) {
          blockAttribs[index] = attr.replace({ text: newText });
        }
      }
    }
  }

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    // Copy leaders.
    entity.context = this.context.clone();
    entity.arrow_heads = this.arrow_heads.map((a) => a.replace({}));
    entity.block_attribs = this.block_attribs.map((a) => a.replace({}));
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor == null) {
      return dxf;
    }
    const tags = processor.subclassByIndex(2);
    if (tags && tags.length) {
      const context = MultiLeader.extractContextData(tags);
      if (context.length) {
        try {
          this.context = MultiLeader.loadContext(context);
        } catch (e) {
          if (e instanceof DXFStructureError) {
            logger.info(
              `Context structure error in entity MULTILEADER(#${dxf.handle})`,
            );
          } else {
            throw e;
          }
        }
      }
    } else {
      throw new DXFStructureError(
        `missing 'AcDbMLeader' subclass in MULTILEADER(#${dxf.handle})`,
      );
    }

    this.arrow_heads = MultiLeader.extractArrowHeads(tags!);
    this.block_attribs = MultiLeader.extractBlockAttribs(tags!);

    processor.fastLoadDxfattribs(dxf, acdb_mleader_group_codes, tags!, {
      recover: true,
    });
    return dxf;
  }

  static extractContextData(tags: Tags): DXFTag[] {
    let start: number | null = null;
    let end: number | null = null;
    let contextData: DXFTag[] = [];
    for (let index = 0; index < tags.length; index++) {
      const tag = tags[index]!;
      if (tag.code === START_CONTEXT_DATA) {
        start = index;
      } else if (tag.code === END_CONTEXT_DATA) {
        end = index + 1;
      }
    }

    if (start && end) {
      contextData = tags.slice(start, end) as DXFTag[];
      // Remove context data!
      tags.splice(start, end - start);
    }
    return contextData;
  }

  static loadContext(data: DXFTag[]): MLeaderContext {
    let context: ContextTag[];
    try {
      context = compileContextTags(data, END_CONTEXT_DATA);
    } catch (e) {
      if (e instanceof StopIteration) {
        throw new DXFStructureError();
      }
      throw e;
    }
    return MLeaderContext.load(context);
  }

  static extractArrowHeads(data: Tags): ArrowHeadData[] {
    const heads: ArrowHeadData[] = [];
    let start: number;
    try {
      start = data.tagIndex(94);
    } catch (e) {
      if (e instanceof DXFValueError) {
        return heads;
      }
      throw e;
    }

    let end = start;
    let collector = new Map<number, unknown>();
    const storeHead = (): void => {
      heads.push(
        new ArrowHeadData(
          (collector.get(94) as number | undefined) ?? 0, // arrow head index
          (collector.get(345) as string | undefined) ?? "0", // arrow head handle
        ),
      );
      collector = new Map<number, unknown>();
    };

    for (const tag of data.collectConsecutiveTags(new Set([94, 345]), start)) {
      const code = tag.code;
      end += 1;
      collector.set(code, tag.value);
      if (code === 345) {
        storeHead();
      }
    }

    // Remove processed tags:
    data.splice(start, end - start);
    return heads;
  }

  static extractBlockAttribs(data: Tags): AttribData[] {
    const attribs: AttribData[] = [];
    let start: number;
    try {
      start = data.tagIndex(330);
    } catch (e) {
      if (e instanceof DXFValueError) {
        return attribs;
      }
      throw e;
    }

    let end = start;
    let collector = new Map<number, unknown>();
    const storeAttrib = (): void => {
      attribs.push(
        new AttribData(
          (collector.get(330) as string | undefined) ?? "0", // ATTDEF handle
          (collector.get(177) as number | undefined) ?? 0, // ATTDEF index
          (collector.get(44) as number | undefined) ?? 1.0, // ATTDEF width
          (collector.get(302) as string | undefined) ?? "", // ATTDEF text (content)
        ),
      );
      collector = new Map<number, unknown>();
    };

    for (const tag of data.collectConsecutiveTags(
      new Set([330, 177, 44, 302]),
      start,
    )) {
      const code = tag.code;
      end += 1;
      if (code === 330 && collector.size) {
        storeAttrib();
      }
      collector.set(code, tag.value);
    }
    if (collector.size) {
      storeAttrib();
    }

    // Remove processed tags:
    data.splice(start, end - start);
    return attribs;
  }

  override preprocessExport(_tagwriter: AbstractTagWriter): boolean {
    if (this.context.isValid) {
      return true;
    }
    logger.debug(`Ignore ${this.toString()} at DXF export, invalid context data.`);
    return false;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    const dxf = this.dxf;
    const version = tagwriter.dxfversion;
    const writeTag2 = (code: number, value: unknown): void =>
      tagwriter.writeTag2(code, value);
    const writeHandleIfExist = (code: number, name: string): void => {
      const handle = dxf.get(name);
      if (handle != null) {
        writeTag2(code, handle);
      }
    };

    writeTag2(100, acdb_mleader.name);
    writeTag2(270, dxf.version);
    this.context.exportDxf(tagwriter);

    // Export common MLEADER tags:
    // Don't use dxf.export_dxf_attribs() - all attributes should be written even
    // if equal to the default value:
    writeTag2(340, dxf.style_handle);
    writeTag2(90, dxf.property_override_flags);
    writeTag2(170, dxf.leader_type);
    writeTag2(91, dxf.leader_line_color);
    writeTag2(341, dxf.leader_linetype_handle);
    writeTag2(171, dxf.leader_lineweight);
    writeTag2(290, dxf.has_landing);
    writeTag2(291, dxf.has_dogleg);
    writeTag2(41, dxf.dogleg_length);
    // arrow_head_handle is None for default arrow 'closed filled':
    writeHandleIfExist(342, "arrow_head_handle");
    writeTag2(42, dxf.arrow_head_size);
    writeTag2(172, dxf.content_type);
    writeTag2(343, dxf.text_style_handle); // mandatory!
    writeTag2(173, dxf.text_left_attachment_type);
    writeTag2(95, dxf.text_right_attachment_type);
    writeTag2(174, dxf.text_angle_type);
    writeTag2(175, dxf.text_alignment_type);
    writeTag2(92, dxf.text_color);
    writeTag2(292, dxf.has_text_frame);

    writeHandleIfExist(344, "block_record_handle");
    writeTag2(93, dxf.block_color);
    tagwriter.writeVertex(10, dxf.block_scale_vector as Iterable<number>);
    writeTag2(43, dxf.block_rotation);
    writeTag2(176, dxf.block_connection_type);
    writeTag2(293, dxf.is_annotative);
    if (version >= DXF2007) {
      this.exportArrowHeads(tagwriter);
      this.exportBlockAttribs(tagwriter);
      writeTag2(294, dxf.is_text_direction_negative);
      writeTag2(178, dxf.text_IPE_align);
      writeTag2(179, dxf.text_attachment_point);
      writeTag2(45, dxf.scale);
    }

    if (version >= DXF2010) {
      writeTag2(271, dxf.text_attachment_direction);
      writeTag2(272, dxf.text_bottom_attachment_type);
      writeTag2(273, dxf.text_top_attachment_type);
    }

    if (version >= DXF2013) {
      writeTag2(295, dxf.leader_extend_to_text);
    }
  }

  exportArrowHeads(tagwriter: AbstractTagWriter): void {
    for (const { index, handle } of this.arrow_heads) {
      tagwriter.writeTag2(94, index);
      tagwriter.writeTag2(345, handle);
    }
  }

  exportBlockAttribs(tagwriter: AbstractTagWriter): void {
    for (const attrib of this.block_attribs) {
      tagwriter.writeTag2(330, attrib.handle);
      tagwriter.writeTag2(177, attrib.index);
      tagwriter.writeTag2(44, attrib.width);
      tagwriter.writeTag2(302, safeString(attrib.text, EXT_MAX_STR_LEN));
    }
  }

  override registerResources(registry: unknown): void {
    super.registerResources(registry as never);
    const reg = registry as {
      addHandle(handle: string | null | undefined): void;
    };
    const dxf = this.dxf;
    reg.addHandle(dxf.style_handle as string);
    reg.addHandle(dxf.leader_linetype_handle as string);
    reg.addHandle(dxf.arrow_head_handle as string);
    reg.addHandle(dxf.text_style_handle as string);
    reg.addHandle(dxf.block_record_handle as string);
    for (const arrowHead of this.arrow_heads) {
      reg.addHandle(arrowHead.handle);
    }
    // block attdef entities are included in the block definition!
    this.context.registerResources(registry);
  }

  override mapResources(clone: this, mapping: unknown): void {
    super.mapResources(clone, mapping as never);
    const map = mapping as { getHandle(handle: unknown): string };
    const dxf = this.dxf;
    const cloneDxf = clone.dxf;
    cloneDxf.style_handle = map.getHandle(dxf.style_handle);
    cloneDxf.leader_linetype_handle = map.getHandle(dxf.leader_linetype_handle);
    cloneDxf.arrow_head_handle = map.getHandle(dxf.arrow_head_handle);
    cloneDxf.text_style_handle = map.getHandle(dxf.text_style_handle);
    cloneDxf.block_record_handle = map.getHandle(dxf.block_record_handle);
    clone.mapArrowHeadHandles(mapping);
    clone.mapBlockAttribHandles(mapping);
    clone.context.mapResources(mapping);
  }

  mapArrowHeadHandles(mapping: unknown): void {
    const map = mapping as { getHandle(handle: unknown): string };
    this.arrow_heads = this.arrow_heads.map((arrow) =>
      arrow.replace({ handle: map.getHandle(arrow.handle) }),
    );
  }

  mapBlockAttribHandles(mapping: unknown): void {
    const map = mapping as { getHandle(handle: unknown): string };
    this.block_attribs = this.block_attribs.map((attrib) =>
      attrib.replace({ handle: map.getHandle(attrib.handle) }),
    );
  }

  /**
   * Yields the graphical representation of MULTILEADER as virtual DXF
   * primitives, located at the original location but not stored in the entity
   * database, without a handle and not assigned to any layout.
   */
  virtualEntities(): IterableIterator<DXFGraphic> {
    return this.__virtualEntities__();
  }

  /**
   * Explode MULTILEADER as DXF primitives into `targetLayout` (default: the
   * layout of the source entity).
   */
  explode(targetLayout: unknown = null): EntityQuery {
    return explodeEntity(this, targetLayout as never);
  }

  /** Support for the "VirtualEntities" protocol. */
  __virtualEntities__(): IterableIterator<DXFGraphic> {
    try {
      return renderVirtualEntities(this, true);
    } catch (e) {
      if (e instanceof ProxyGraphicError) {
        return renderVirtualEntities(this, false);
      }
      throw e;
    }
  }

  /** Support for the "ReferencedBlocks" protocol. */
  *referencedBlocks(): IterableIterator<string> {
    // 1. overridden MLEADERSTYLE attributes
    for (const name of ["block_record_handle", "arrow_head_handle"]) {
      const handle = this.dxf.get(name, null) as string | null;
      if (handle != null) {
        yield handle;
      }
    }

    // 2. arrows heads
    for (const arrowHead of this.arrow_heads) {
      yield arrowHead.handle;
    }

    // 3. MLeader context
    if (this.context.block !== null) {
      const handle = this.context.block.block_record_handle;
      if (handle != null) {
        yield handle;
      }
    }
  }

  /**
   * Transform the MULTILEADER entity by transformation matrix `m` inplace.
   * Non-uniform scaling is not supported.
   *
   * @throws {NonUniformScalingError} for non-uniform scaling
   */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    const context = this.context;

    const wcs = new WCSTransform(m);
    if (!wcs.hasUniformXyScaling) {
      // caller has to catch this exception and explode the MULTILEADER
      throw new NonUniformScalingError(
        "MULTILEADER does not support non-uniform scaling",
      );
    }
    if (
      Math.abs(context.plane_x_axis.z) > 1e-12 ||
      Math.abs(context.plane_y_axis.z) > 1e-12
    ) {
      // check only if not parallel to xy-plane
      if (!wcs.hasUniformXyzScaling) {
        // caller has to catch this exception and explode the MULTILEADER
        throw new NonUniformScalingError(
          "MULTILEADER does not support non-uniform scaling",
        );
      }
    }
    context.transform(wcs);
    // copy redundant attributes from sub-structures:
    dxf.arrow_head_size = context.arrow_head_size;
    dxf.scale = context.scale;
    dxf.dogleg_length = (dxf.dogleg_length as number) * wcs.uniformScale;
    if (context.block) {
      dxf.block_rotation = context.block.rotation;
      dxf.block_scale_vector = context.block.scale;
    }

    // ArrowHeadData: no transformation needed
    // AttribData: no transformation needed
    this.postTransform(m);

    // The proxy graphic is stored in absolute WCS coordinates and does not
    // represent the new transformed geometry.
    this.updateProxyGraphic();
    return this;
  }

  updateProxyGraphic(): void {
    // Maybe this is supported in the future - its very unlikeLy!
    this.proxyGraphic = undefined;
  }
}

export class MLeader extends MultiLeader {
  // same entity different name
  static override DXFTYPE = "MLEADER";
}

// PORT: type alias for the dynamic `__setattr__(name, value)` writes below.
type StringKeyed = Record<string, unknown>;

export class MLeaderContext {
  static readonly ATTRIBS: ReadonlyMap<number, string> = new Map([
    [40, "scale"],
    [10, "base_point"],
    [41, "char_height"],
    [140, "arrow_head_size"],
    [145, "landing_gap_size"],
    [174, "left_attachment"],
    [175, "right_attachment"],
    [176, "text_align_type"],
    [177, "attachment_type"],
    [110, "plane_origin"],
    [111, "plane_x_axis"],
    [112, "plane_y_axis"],
    [297, "plane_normal_reversed"],
    [272, "top_attachment"],
    [273, "bottom_attachment"],
  ]);
  // PORT: instance view so tests can read `ctx.ATTRIBS`.
  get ATTRIBS(): ReadonlyMap<number, string> {
    return MLeaderContext.ATTRIBS;
  }

  leaders: LeaderData[] = [];
  scale = 1.0; // overall scale
  // MTEXT/BLOCK base point (not the insertion point!) — see upstream for the
  // horizontal/vertical attachment semantics.
  base_point: Vec3 = NULLVEC;
  char_height = 4.0; // scaled char height!
  arrow_head_size = 4.0;
  landing_gap_size = 2.0;
  left_attachment = 1;
  right_attachment = 1;
  text_align_type = 0; // 0=left, 1=center, 2=right
  attachment_type = 0; // 0=content extents, 1=insertion point
  mtext: MTextData | null = null;
  block: BlockData | null = null;
  plane_origin: Vec3 = NULLVEC;
  plane_x_axis: Vec3 = X_AXIS;
  plane_y_axis: Vec3 = Y_AXIS;
  plane_normal_reversed = 0;
  top_attachment = 9;
  bottom_attachment = 9;

  static load(context: ContextTag[]): MLeaderContext {
    assertTag(context[0]!, START_CONTEXT_DATA, CONTEXT_STR);
    const ctx = new MLeaderContext();
    let content: MTextData | BlockData | null = null;
    for (const tag of context) {
      if (Array.isArray(tag)) {
        // Leader()
        ctx.leaders.push(LeaderData.load(tag));
        continue;
      }
      // parse context tags
      const code = tag.code;
      const value = tag.value;
      if (content) {
        if (content.parse(code, value)) {
          continue;
        } else {
          content = null;
        }
      }

      if (code === 290 && value === 1) {
        content = new MTextData();
        ctx.mtext = content;
      } else if (code === 296 && value === 1) {
        content = new BlockData();
        ctx.block = content;
      } else {
        const name = MLeaderContext.ATTRIBS.get(code);
        if (name) {
          (ctx as unknown as StringKeyed)[name] = castValue(code, value);
        }
      }
    }
    return ctx;
  }

  registerResources(registry: unknown): void {
    if (this.mtext !== null) {
      this.mtext.registerResources(registry);
    }
    if (this.block !== null) {
      this.block.registerResources(registry);
    }
  }

  mapResources(mapping: unknown): void {
    if (this.mtext !== null) {
      this.mtext.mapResources(mapping);
    }
    if (this.block !== null) {
      this.block.mapResources(mapping);
    }
  }

  get isValid(): boolean {
    return true;
  }

  get plane_z_axis(): Vec3 {
    let zAxis = this.plane_x_axis.cross(this.plane_y_axis).normalize();
    if (this.plane_normal_reversed) {
      zAxis = zAxis.negate();
    }
    return zAxis;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    const writeTag2 = (code: number, value: unknown): void =>
      tagwriter.writeTag2(code, value);
    const writeVertex = (code: number, vertex: Iterable<number>): void =>
      tagwriter.writeVertex(code, vertex);
    writeTag2(START_CONTEXT_DATA, CONTEXT_STR);
    // All MLeaderContext tags:
    writeTag2(40, this.scale);
    writeVertex(10, this.base_point);
    writeTag2(41, this.char_height);
    writeTag2(140, this.arrow_head_size);
    writeTag2(145, this.landing_gap_size);
    writeTag2(174, this.left_attachment);
    writeTag2(175, this.right_attachment);
    writeTag2(176, this.text_align_type);
    writeTag2(177, this.attachment_type);

    if (this.mtext) {
      writeTag2(290, 1); // has mtext content
      this.mtext.exportDxf(tagwriter);
    } else {
      writeTag2(290, 0);
    }

    if (this.block) {
      writeTag2(296, 1); // has block content
      this.block.exportDxf(tagwriter);
    } else {
      writeTag2(296, 0);
    }

    writeVertex(110, this.plane_origin);
    writeVertex(111, this.plane_x_axis);
    writeVertex(112, this.plane_y_axis);
    writeTag2(297, this.plane_normal_reversed);

    // Export Leader and LeaderLine objects:
    for (const leader of this.leaders) {
      leader.exportDxf(tagwriter);
    }

    // Additional MLeaderContext tags:
    if (tagwriter.dxfversion >= DXF2010) {
      writeTag2(272, this.top_attachment);
      writeTag2(273, this.bottom_attachment);
    }
    writeTag2(END_CONTEXT_DATA, "}");
  }

  transform(wcs: WCSTransform): void {
    const m = wcs.m;
    const scale = wcs.uniformScale;
    this.scale *= scale;
    this.base_point = m.transform(this.base_point);
    this.char_height *= scale;
    this.arrow_head_size *= scale;
    this.landing_gap_size *= scale;
    this.plane_origin = m.transform(this.plane_origin); // confirmed by BricsCAD
    this.plane_x_axis = m.transformDirection(this.plane_x_axis, true);
    this.plane_y_axis = m.transformDirection(this.plane_y_axis, true);
    this.plane_normal_reversed = 0;
    const zAxis = m.transformDirection(Z_AXIS, true);
    if (zAxis.isclose(this.plane_z_axis.negate())) {
      // reversed z-axis?
      this.plane_normal_reversed = 1;
    }

    for (const leader of this.leaders) {
      leader.transform(wcs);
    }
    if (this.mtext !== null) {
      this.mtext.transform(wcs);
    }
    if (this.block !== null) {
      this.block.transform(wcs);
    }
  }

  setScale(value: number): void {
    if (this.scale === 0) {
      return; // Python ZeroDivisionError -> early return
    }
    const conversionFactor = value / this.scale;
    this.scale = value;
    this.char_height *= conversionFactor;
    this.arrow_head_size *= conversionFactor;
    this.landing_gap_size *= conversionFactor;
  }

  /** PORT: `copy.deepcopy` — Vec3 is immutable and safely shared. */
  clone(): MLeaderContext {
    const ctx = new MLeaderContext();
    ctx.scale = this.scale;
    ctx.base_point = this.base_point;
    ctx.char_height = this.char_height;
    ctx.arrow_head_size = this.arrow_head_size;
    ctx.landing_gap_size = this.landing_gap_size;
    ctx.left_attachment = this.left_attachment;
    ctx.right_attachment = this.right_attachment;
    ctx.text_align_type = this.text_align_type;
    ctx.attachment_type = this.attachment_type;
    ctx.plane_origin = this.plane_origin;
    ctx.plane_x_axis = this.plane_x_axis;
    ctx.plane_y_axis = this.plane_y_axis;
    ctx.plane_normal_reversed = this.plane_normal_reversed;
    ctx.top_attachment = this.top_attachment;
    ctx.bottom_attachment = this.bottom_attachment;
    ctx.leaders = this.leaders.map((l) => l.clone());
    ctx.mtext = this.mtext ? this.mtext.clone() : null;
    ctx.block = this.block ? this.block.clone() : null;
    return ctx;
  }
}

export class MTextData {
  static readonly ATTRIBS: ReadonlyMap<number, string> = new Map([
    [304, "default_content"],
    [11, "extrusion"],
    [340, "style_handle"],
    [12, "insert"],
    [13, "text_direction"],
    [42, "rotation"],
    [43, "width"],
    [44, "defined_height"],
    [45, "line_spacing_factor"],
    [170, "line_spacing_style"],
    [90, "color"],
    [171, "alignment"],
    [172, "flow_direction"],
    [91, "bg_color"],
    [141, "bg_scale_factor"],
    [92, "bg_transparency"],
    [291, "use_window_bg_color"],
    [292, "has_bg_fill"],
    [173, "column_type"],
    [293, "use_auto_height"],
    [142, "column_width"],
    [143, "column_gutter_width"],
    [294, "column_flow_reversed"],
    [144, "column_sizes"], // multiple values
    [295, "use_word_break"],
  ]);
  get ATTRIBS(): ReadonlyMap<number, string> {
    return MTextData.ATTRIBS;
  }

  default_content = "";
  extrusion: Vec3 = Z_AXIS;
  style_handle = "0"; // handle of TextStyle() table entry
  insert: Vec3 = NULLVEC;
  text_direction: Vec3 = X_AXIS; // text direction
  rotation = 0.0; // in radians!
  width = 0.0; // MTEXT width, not scaled
  defined_height = 0.0; // defined column height, not scaled
  line_spacing_factor = 1.0;
  line_spacing_style = 1; // 1=at least, 2=exactly
  color: number = colors.BY_BLOCK_RAW_VALUE;
  alignment = 1; // 1=left, 2=center, 3=right
  flow_direction = 1; // 1=horiz, 3=vert, 6=by style
  bg_color: number = colors.WINDOW_BG_RAW_VALUE;
  bg_scale_factor = 1.5;
  bg_transparency = 0;
  use_window_bg_color = 0;
  has_bg_fill = 0;
  column_type = 0; // unknown values
  use_auto_height = 0;
  column_width = 0.0; // not scaled
  column_gutter_width = 0.0; // not scaled
  column_flow_reversed = 0;
  column_sizes: number[] = []; // heights?, not scaled
  use_word_break = 1;

  registerResources(registry: unknown): void {
    (registry as { addHandle(h: string): void }).addHandle(this.style_handle);
  }

  mapResources(mapping: unknown): void {
    this.style_handle = (mapping as { getHandle(h: string): string }).getHandle(
      this.style_handle,
    );
  }

  /** return `true` if data belongs to mtext else `false` (end of mtext section) */
  parse(code: number, value: unknown): boolean {
    if (code === 144) {
      this.column_sizes.push(Number(value));
      return true;
    }
    const attrib = MTextData.ATTRIBS.get(code);
    if (attrib) {
      (this as unknown as StringKeyed)[attrib] = castValue(code, value);
    }
    return Boolean(attrib);
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    const writeTag2 = (code: number, v: unknown): void => tagwriter.writeTag2(code, v);
    const writeVertex = (code: number, v: Iterable<number>): void =>
      tagwriter.writeVertex(code, v);
    writeTag2(304, safeString(this.default_content, EXT_MAX_STR_LEN));
    writeVertex(11, this.extrusion);
    writeTag2(340, safeHandle(this.style_handle));
    writeVertex(12, this.insert);
    writeVertex(13, this.text_direction);
    writeTag2(42, this.rotation);
    writeTag2(43, this.width);
    writeTag2(44, this.defined_height);
    writeTag2(45, this.line_spacing_factor);
    writeTag2(170, this.line_spacing_style);
    writeTag2(90, this.color);
    writeTag2(171, this.alignment);
    writeTag2(172, this.flow_direction);
    writeTag2(91, this.bg_color);
    writeTag2(141, this.bg_scale_factor);
    writeTag2(92, this.bg_transparency);
    writeTag2(291, this.use_window_bg_color);
    writeTag2(292, this.has_bg_fill);
    writeTag2(173, this.column_type);
    writeTag2(293, this.use_auto_height);
    writeTag2(142, this.column_width);
    writeTag2(143, this.column_gutter_width);
    writeTag2(294, this.column_flow_reversed);
    for (const size of this.column_sizes) {
      writeTag2(144, size);
    }
    writeTag2(295, this.use_word_break);
  }

  transform(wcs: WCSTransform): void {
    // MTEXT is not really an OCS entity!
    const m = wcs.m;
    const ocs = new OCSTransform(this.extrusion, m); // source extrusion!
    this.extrusion = ocs.newExtrusion; // process like an OCS entity!
    this.insert = m.transform(this.insert); // WCS
    this.text_direction = m.transformDirection(this.text_direction, true); // WCS
    // don't use rotation ;)
    this.rotation = ocs.transformAngle(this.rotation);
    const scale = wcs.uniformScale;
    if (isCloseTo(scale, 1.0) || Math.abs(scale) <= 1e-12) {
      return;
    }
    this.width *= scale;
    this.defined_height *= scale;
    this.column_width *= scale;
    this.column_gutter_width *= scale;
    this.column_sizes = this.column_sizes.map((size) => size * scale);
    this.default_content = scaleMtextInlineCommands(this.default_content, scale);
  }

  applyConversionFactor(conversionFactor: number): void {
    // conversion_factor: convert from an old scaling to a new scaling
    if (isCloseTo(conversionFactor, 1.0) || Math.abs(conversionFactor) <= 1e-12) {
      return;
    }
    this.width *= conversionFactor;
    this.defined_height *= conversionFactor;
    this.column_width *= conversionFactor;
    this.column_gutter_width *= conversionFactor;
    this.column_sizes = this.column_sizes.map((h) => h * conversionFactor);
    this.default_content = scaleMtextInlineCommands(
      this.default_content,
      conversionFactor,
    );
  }

  clone(): MTextData {
    const c = new MTextData();
    c.default_content = this.default_content;
    c.extrusion = this.extrusion;
    c.style_handle = this.style_handle;
    c.insert = this.insert;
    c.text_direction = this.text_direction;
    c.rotation = this.rotation;
    c.width = this.width;
    c.defined_height = this.defined_height;
    c.line_spacing_factor = this.line_spacing_factor;
    c.line_spacing_style = this.line_spacing_style;
    c.color = this.color;
    c.alignment = this.alignment;
    c.flow_direction = this.flow_direction;
    c.bg_color = this.bg_color;
    c.bg_scale_factor = this.bg_scale_factor;
    c.bg_transparency = this.bg_transparency;
    c.use_window_bg_color = this.use_window_bg_color;
    c.has_bg_fill = this.has_bg_fill;
    c.column_type = this.column_type;
    c.use_auto_height = this.use_auto_height;
    c.column_width = this.column_width;
    c.column_gutter_width = this.column_gutter_width;
    c.column_flow_reversed = this.column_flow_reversed;
    c.column_sizes = [...this.column_sizes];
    c.use_word_break = this.use_word_break;
    return c;
  }
}

export class BlockData {
  static readonly ATTRIBS: ReadonlyMap<number, string> = new Map([
    [341, "block_record_handle"],
    [14, "extrusion"],
    [15, "insert"],
    [16, "scale"],
    [46, "rotation"],
    [93, "color"],
  ]);
  get ATTRIBS(): ReadonlyMap<number, string> {
    return BlockData.ATTRIBS;
  }

  block_record_handle: string | null = null;
  extrusion: Vec3 = Z_AXIS;
  insert: Vec3 = NULLVEC;
  scale: Vec3 = new Vec3(1, 1, 1);
  rotation = 0; // in radians!
  color: number = colors.BY_BLOCK_RAW_VALUE;
  // The transformation matrix is stored in transposed order of Matrix44()!
  _matrix: number[] = []; // group code 47 x 16

  registerResources(registry: unknown): void {
    (registry as { addHandle(h: string | null): void }).addHandle(
      this.block_record_handle,
    );
  }

  mapResources(mapping: unknown): void {
    if (this.block_record_handle == null) {
      throw new Error("assert block_record_handle is not None");
    }
    this.block_record_handle = (
      mapping as { getHandle(h: string): string }
    ).getHandle(this.block_record_handle);
  }

  get matrix44(): Matrix44 {
    let m: Matrix44;
    if (this._matrix.length === 16) {
      m = new Matrix44(this._matrix);
    } else {
      m = new Matrix44();
    }
    m.transpose();
    return m;
  }

  set matrix44(m: Matrix44) {
    const copy = m.copy();
    copy.transpose();
    this._matrix = [...copy];
  }

  /** return `true` if data belongs to block else `false` (end of block section) */
  parse(code: number, value: unknown): boolean {
    const attrib = BlockData.ATTRIBS.get(code);
    if (attrib) {
      (this as unknown as StringKeyed)[attrib] = castValue(code, value);
    } else if (code === 47) {
      this._matrix.push(Number(value));
    } else {
      return false;
    }
    return true;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    const writeTag2 = (code: number, v: unknown): void => tagwriter.writeTag2(code, v);
    const writeVertex = (code: number, v: Iterable<number>): void =>
      tagwriter.writeVertex(code, v);
    if (this.block_record_handle) {
      writeTag2(341, this.block_record_handle);
    } else {
      // Do not write None, but "0" is also not valid! DXF structure error
      // should be detected before export.
      writeTag2(341, "0");
    }
    writeVertex(14, this.extrusion);
    writeVertex(15, this.insert);
    writeVertex(16, this.scale);
    writeTag2(46, this.rotation);
    writeTag2(93, this.color);
    let m = this._matrix;
    if (m.length !== 16) {
      // The content of this matrix is not used for block transformation, not by
      // AutoCAD nor by BricsCAD, but BricsCAD gets irritated if this matrix is
      // missing. AutoCAD is fine without the presence of this matrix.
      m = [...new Matrix44()]; // identity matrix
    }
    for (const value of m) {
      writeTag2(47, value);
    }
  }

  transform(wcs: WCSTransform): void {
    // INSERT is an OCS entity, but the insert point is WCS!!!
    const m = wcs.m;
    const ocs = new OCSTransform(this.extrusion, m); // source extrusion!
    this.extrusion = ocs.newExtrusion;
    this.insert = m.transform(this.insert); // WCS coordinates!!!
    this.scale = ocs.transformScaleVector(this.scale);
    this.rotation = ocs.transformAngle(this.rotation);
    this.matrix44 = this.matrix44.mul(m);
  }

  applyConversionFactor(conversionFactor: number): void {
    // conversion_factor: convert from an old scaling to a new scaling
    this.scale = this.scale.mul(conversionFactor);
  }

  clone(): BlockData {
    const c = new BlockData();
    c.block_record_handle = this.block_record_handle;
    c.extrusion = this.extrusion;
    c.insert = this.insert;
    c.scale = this.scale;
    c.rotation = this.rotation;
    c.color = this.color;
    c._matrix = [...this._matrix];
    return c;
  }
}

export class LeaderData {
  lines: LeaderLine[] = [];
  // has_last_leader_line: in AutoCAD the leader is invisible if set to 0,
  // BricsCAD ignores this flag
  has_last_leader_line = 0; // group code 290
  has_dogleg_vector = 0; // group code 291
  last_leader_point: Vec3 = NULLVEC; // group code (10, 20, 30) in WCS
  dogleg_vector: Vec3 = X_AXIS; // group code (11, 21, 31) in WCS
  dogleg_length = 1.0; // group code 40
  index = 0; // group code 90
  // 0=horizontal; 1=vertical
  attachment_direction = 0; // group code 271, R2010+
  breaks: Vec3[] = []; // group code 12, 13 - multiple breaks possible!

  get has_horizontal_attachment(): boolean {
    return !this.attachment_direction;
  }

  static load(context: ContextTag[]): LeaderData {
    assertTag(context[0]!, START_LEADER, LEADER_STR);
    const leader = new LeaderData();
    for (const tag of context) {
      if (Array.isArray(tag)) {
        // LeaderLine()
        leader.lines.push(LeaderLine.load(tag));
        continue;
      }

      const code = tag.code;
      const value = tag.value;
      if (code === 290) {
        leader.has_last_leader_line = value as number;
      } else if (code === 291) {
        leader.has_dogleg_vector = value as number;
      } else if (code === 10) {
        leader.last_leader_point = new Vec3(value as never);
      } else if (code === 11) {
        leader.dogleg_vector = new Vec3(value as never);
      } else if (code === 40) {
        leader.dogleg_length = value as number;
      } else if (code === 90) {
        leader.index = value as number;
      } else if (code === 271) {
        leader.attachment_direction = value as number;
      } else if (code === 12 || code === 13) {
        leader.breaks.push(new Vec3(value as never));
      }
    }
    return leader;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    const writeTag2 = (code: number, v: unknown): void => tagwriter.writeTag2(code, v);
    const writeVertex = (code: number, v: Iterable<number>): void =>
      tagwriter.writeVertex(code, v);

    writeTag2(START_LEADER, LEADER_STR);
    writeTag2(290, this.has_last_leader_line);
    writeTag2(291, this.has_dogleg_vector);
    writeVertex(10, this.last_leader_point);
    writeVertex(11, this.dogleg_vector);

    let code = 0;
    for (const vertex of this.breaks) {
      // write alternate group code 12 and 13
      writeVertex(12 + code, vertex);
      code = 1 - code;
    }
    writeTag2(90, this.index);
    writeTag2(40, this.dogleg_length);

    // Export leader lines:
    for (const line of this.lines) {
      line.exportDxf(tagwriter);
    }

    if (tagwriter.dxfversion >= DXF2010) {
      writeTag2(271, this.attachment_direction);
    }
    writeTag2(END_LEADER, "}");
  }

  transform(wcs: WCSTransform): void {
    const m = wcs.m;
    this.last_leader_point = m.transform(this.last_leader_point);
    let dogLeg: Vec3;
    try {
      dogLeg = m.transformDirection(this.dogleg_vector.normalize(this.dogleg_length));
    } catch {
      // dogleg_vector is NULL (Python ZeroDivisionError)
      dogLeg = m.transformDirection(new Vec3(this.dogleg_length, 0, 0));
    }
    this.dogleg_vector = dogLeg.normalize();
    this.dogleg_length = dogLeg.magnitude;
    this.breaks = [...m.transformVertices(this.breaks)];
    for (const leaderLine of this.lines) {
      leaderLine.transform(wcs);
    }
  }

  clone(): LeaderData {
    const c = new LeaderData();
    c.has_last_leader_line = this.has_last_leader_line;
    c.has_dogleg_vector = this.has_dogleg_vector;
    c.last_leader_point = this.last_leader_point;
    c.dogleg_vector = this.dogleg_vector;
    c.dogleg_length = this.dogleg_length;
    c.index = this.index;
    c.attachment_direction = this.attachment_direction;
    c.breaks = [...this.breaks];
    c.lines = this.lines.map((l) => l.clone());
    return c;
  }
}

export class LeaderLine {
  vertices: Vec3[] = []; // WCS coordinates
  // Breaks: 90, 11, 12, [11, 12, ...] [, 90, 11, 12 [11, 12, ...]]
  // group code 90 = break index, 11 = start vertex, 12 = end vertex
  breaks: Array<number | Vec3> = [];
  index = 0; // group code 91
  color: number = colors.BY_BLOCK_RAW_VALUE; // group code 92
  // R2010+: override properties see ODA DWG pg. 214-215

  static load(tags: ContextTag[]): LeaderLine {
    assertTag(tags[0]!, START_LEADER_LINE, LEADER_LINE_STR);
    const line = new LeaderLine();
    const vertices = line.vertices;
    const breaks: Array<number | Vec3> = [];
    for (const tag of tags) {
      if (Array.isArray(tag)) {
        continue;
      }
      const code = tag.code;
      const value = tag.value;
      if (code === 10) {
        vertices.push(new Vec3(value as never));
      } else if (code === 90 || code === 11 || code === 12) {
        breaks.push(castValue(code, value) as number | Vec3);
      } else if (code === 91) {
        line.index = value as number;
      } else if (code === 92) {
        line.color = value as number;
      }
    }
    if (breaks.length) {
      line.breaks = breaks;
    }
    return line;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    const writeTag2 = (code: number, v: unknown): void => tagwriter.writeTag2(code, v);
    const writeVertex = (code: number, v: Iterable<number>): void =>
      tagwriter.writeVertex(code, v);

    writeTag2(START_LEADER_LINE, LEADER_LINE_STR);
    for (const vertex of this.vertices) {
      writeVertex(10, vertex);
    }
    if (this.breaks.length) {
      let code = 0;
      for (const value of this.breaks) {
        if (typeof value === "number" && Number.isInteger(value)) {
          // break index
          writeTag2(90, value);
        } else {
          // 11 .. start vertex of break, 12 .. end vertex of break
          writeVertex(11 + code, value as Vec3);
          code = 1 - code;
        }
      }
    }
    writeTag2(91, this.index);
    writeTag2(92, this.color);
    writeTag2(END_LEADER_LINE, "}");
  }

  transform(wcs: WCSTransform): void {
    const m = wcs.m;
    this.vertices = [...m.transformVertices(this.vertices)];
    if (this.breaks.length) {
      const breaks: Array<number | Vec3> = [];
      for (const value of this.breaks) {
        if (value instanceof Vec3) {
          breaks.push(m.transform(value));
        } else {
          // break index
          breaks.push(value);
        }
      }
      this.breaks = breaks;
    }
  }

  clone(): LeaderLine {
    const c = new LeaderLine();
    c.vertices = [...this.vertices];
    c.breaks = [...this.breaks];
    c.index = this.index;
    c.color = this.color;
    return c;
  }
}

export const acdb_mleader_style: DefSubclass = new DefSubclass("AcDbMLeaderStyle", {
  unknown1: new DXFAttr(179, { default: 2 }),
  content_type: new DXFAttr(170, { default: 2 }),
  draw_mleader_order_type: new DXFAttr(171, { default: 1 }),
  draw_leader_order_type: new DXFAttr(172, { default: 0 }),
  max_leader_segments_points: new DXFAttr(90, { default: 2 }),
  first_segment_angle_constraint: new DXFAttr(40, { default: 0.0 }),
  second_segment_angle_constraint: new DXFAttr(41, { default: 0.0 }),
  // leader_type: 0=invisible, 1=straight line leader, 2=spline leader
  leader_type: new DXFAttr(173, { default: 1 }),
  leader_line_color: new DXFAttr(91, { default: colors.BY_BLOCK_RAW_VALUE }),
  leader_linetype_handle: new DXFAttr(340),
  leader_lineweight: new DXFAttr(92, { default: -2 }),
  has_landing: new DXFAttr(290, { default: 1 }),
  landing_gap_size: new DXFAttr(42, { default: 2.0 }),
  has_dogleg: new DXFAttr(291, { default: 1 }),
  dogleg_length: new DXFAttr(43, { default: 8 }),
  name: new DXFAttr(3, { default: "Standard" }), // description text
  // no handle is default arrow 'closed filled':
  arrow_head_handle: new DXFAttr(341),
  arrow_head_size: new DXFAttr(44, { default: 4 }),
  default_text_content: new DXFAttr(300, { default: "" }),
  text_style_handle: new DXFAttr(342),
  text_left_attachment_type: new DXFAttr(174, { default: 1 }),
  text_angle_type: new DXFAttr(175, { default: 1 }),
  text_alignment_type: new DXFAttr(176, { default: 0 }),
  text_right_attachment_type: new DXFAttr(178, { default: 1 }),
  text_color: new DXFAttr(93, { default: colors.BY_BLOCK_RAW_VALUE }),
  char_height: new DXFAttr(45, { default: 4 }),
  has_text_frame: new DXFAttr(292, { default: 0 }),
  text_align_always_left: new DXFAttr(297, { default: 0 }),
  align_space: new DXFAttr(46, { default: 4 }),
  has_block_scaling: new DXFAttr(293),
  block_record_handle: new DXFAttr(343),
  block_color: new DXFAttr(94, { default: colors.BY_BLOCK_RAW_VALUE }),
  block_scale_x: new DXFAttr(47, { default: 1 }),
  block_scale_y: new DXFAttr(49, { default: 1 }),
  block_scale_z: new DXFAttr(140, { default: 1 }),
  has_block_rotation: new DXFAttr(294, { default: 1 }),
  block_rotation: new DXFAttr(141, { default: 0 }),
  block_connection_type: new DXFAttr(177, { default: 0 }),
  scale: new DXFAttr(142, { default: 1 }),
  overwrite_property_value: new DXFAttr(295, { default: 0 }),
  is_annotative: new DXFAttr(296, { default: 0 }),
  break_gap_size: new DXFAttr(143, { default: 3.75 }),
  // 0 = Horizontal; 1 = Vertical:
  text_attachment_direction: new DXFAttr(271, { default: 0 }),
  // 9 = Center; 10 = Underline and Center:
  text_bottom_attachment_type: new DXFAttr(272, { default: 9 }),
  // 9 = Center; 10 = Overline and Center:
  text_top_attachment_type: new DXFAttr(273, { default: 9 }),
  unknown2: new DXFAttr(298, { optional: true }), // boolean flag ?
});
const acdb_mleader_style_group_codes = groupCodeMapping(acdb_mleader_style);

const MLEADER_STYLE_HANDLE_ATTRIBS = [
  "leader_linetype_handle",
  "arrow_head_handle",
  "text_style_handle",
  "block_record_handle",
];

export class MLeaderStyle extends DXFObject {
  static override DXFTYPE = "MLEADERSTYLE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_mleader_style);
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_mleader_style_group_codes, 1);
    }
    return dxf;
  }

  override registerResources(registry: unknown): void {
    super.registerResources(registry as never);
    const reg = registry as { addHandle(h: string): void };
    const dxf = this.dxf;
    for (const attribName of MLEADER_STYLE_HANDLE_ATTRIBS) {
      reg.addHandle(dxf.get(attribName, "0") as string);
    }
  }

  override mapResources(clone: this, mapping: unknown): void {
    super.mapResources(clone, mapping as never);
    const map = mapping as { getHandle(h: unknown): string };
    const dxf = this.dxf;
    for (const attribName of MLEADER_STYLE_HANDLE_ATTRIBS) {
      if (dxf.hasattr(attribName)) {
        clone.dxf.set(attribName, map.getHandle(dxf.get(attribName)));
      } else {
        clone.dxf.discard(attribName);
      }
    }
  }

  setMtextStyle(name: string): void {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    const style = (this.doc as unknown as DocLike).styles.get(name);
    if (style != null) {
      this.dxf.text_style_handle = style.dxf.handle;
    } else {
      throw new Error(`text style '${name}' does not exist`);
    }
  }

  setLeaderProperties(
    color: number | colors.RGB = colors.BYBLOCK,
    linetype = "BYBLOCK",
    lineweight: number = LINEWEIGHT_BYBLOCK,
    leaderType = 1,
  ): void {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    this.dxf.leader_line_color = colors.encodeRawColor(color);
    const linetype_ = (this.doc as unknown as DocLike).linetypes.get(linetype);
    if (linetype_ == null) {
      throw new Error(`invalid linetype name '${linetype}'`);
    }
    this.dxf.leader_linetype_handle = linetype_.dxf.handle;
    this.dxf.leader_lineweight = Math.trunc(lineweight);
    this.dxf.leader_type = Math.trunc(leaderType);
  }

  setArrowHead(name = ""): void {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    if (name) {
      this.dxf.arrow_head_handle = ARROWS.arrowHandle(
        (this.doc as unknown as DocLike).blocks as never,
        name,
      );
    } else {
      // empty string is the default "closed filled" arrow, no handle needed
      this.dxf.discard("arrow_head_handle");
    }
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_mleader_style.name);
    this.dxf.exportDxfAttribs(tagwriter, Object.keys(acdb_mleader_style.attribs));
  }

  /** Support for the "ReferencedBlocks" protocol. */
  *referencedBlocks(): IterableIterator<string> {
    for (const name of ["block_record_handle", "arrow_head_handle"]) {
      const handle = this.dxf.get(name, null) as string | null;
      if (handle != null) {
        yield handle;
      }
    }
  }

  override audit(auditor: Auditor): void {
    if (!this.isAlive) {
      return;
    }
    super.audit(auditor);
    const entitydb = auditor.entitydb as {
      has(h: string): boolean;
      get(h: string): DXFEntity | undefined;
    };
    const dxf = this.dxf;
    const name = this.toString();
    let handle = dxf.get("text_style_handle", null) as string | null;
    if (handle != null && !entitydb.has(handle)) {
      const standard = (auditor.doc as unknown as DocLike).styles.get("Standard");
      if (standard != null) {
        this.dxf.text_style_handle = standard.dxf.handle;
        auditor.fixedError(
          AuditError.UNDEFINED_TEXT_STYLE,
          `${name}: text_style_handle=${handle} is not valid, replaced by ` +
            `'Standard' text style`,
          this,
        );
      } else {
        logger.warning("required text style 'Standard' does not exist");
        this.dxf.discard("text_style_handle");
        auditor.fixedError(
          AuditError.UNDEFINED_TEXT_STYLE,
          `${name}: removed invalid text_style_handle=${handle}`,
          this,
        );
      }
    }
    for (const attrib of ["arrow_head_handle", "block_record_handle"]) {
      handle = dxf.get(attrib) as string | null;
      if (handle == null || handle === "0") {
        // legit "undefined values"
        continue;
      }
      if (!entitydb.has(handle)) {
        dxf.discard(attrib);
        auditor.fixedError(
          AuditError.UNDEFINED_BLOCK,
          `${name}: removed invalid ${attrib}=${handle}`,
          this,
        );
      }
    }
  }
}

// PORT: structural view of the document surface reached by MLeaderStyle helpers
// and MLeaderStyleCollection (avoids a Drawing import cycle).
interface StyleEntryLike {
  dxf: { handle: string };
}
interface TableLike {
  get(name: string): StyleEntryLike | null | undefined;
}
interface DocLike {
  styles: TableLike;
  linetypes: TableLike;
  blocks: unknown;
}

export class MLeaderStyleCollection extends ObjectCollection<MLeaderStyle> {
  constructor(doc: ObjectCollectionDoc) {
    super(doc, "ACAD_MLEADERSTYLE", "MLEADERSTYLE");
    this.createRequiredEntries();
  }

  override createRequiredEntries(): void {
    if (!this.has("Standard")) {
      const mleaderStyle = this.new("Standard");
      // set standard text style
      const textStyle = (this.doc as unknown as DocLike).styles.get("Standard")!;
      mleaderStyle.dxf.text_style_handle = textStyle.dxf.handle;
    }
  }
}

// PORT: `@register_entity` — self-register at module load (mirrors upstream).
factory.registerEntity(MultiLeader as unknown as typeof DXFEntity);
factory.registerEntity(MLeader as unknown as typeof DXFEntity);
factory.registerEntity(MLeaderStyle as unknown as typeof DXFEntity);
