// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/mleader.py — the MULTILEADER render engine and the
// MultiLeaderBuilder construction-tool hierarchy (MTEXT + BLOCK builders),
// connection machinery and leader-line rendering. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `ProxyGraphicError` is re-exported here from `proxygraphic.ts` (its real
//   home). `MultiLeader.__virtualEntities__` imports it from this module; the
//   re-export keeps that path working while unifying the error identity with
//   the one `ProxyGraphic.__virtualEntities__` throws.
// * `text_size.estimate_mtext_extents` is not ported (the `text_size` module
//   depends on the phase-6 abstract_mtext_renderer). The upstream
//   `tools/text.py:estimate_mtext_extents` logic only needs the (ported) fonts
//   shim + `estimateMtextContentExtents`, so it is inlined here as
//   `estimateMtextExtents`. `text_size.mtext_size` (only reached for MTEXT with
//   inline formatting codes) stays a phase-6 throwing stub `mtextSize`.
// * `defaultdict(list)` → a `Map<ConnectionSide, Vec2[][]>` with a get-or-create
//   helper.
// ============================================================================

import * as colors from "../colors.js";
import {
  BoundingBox,
  Matrix44,
  NULLVEC,
  OCS,
  UCS,
  Vec2,
  Vec3,
  X_AXIS,
  Z_AXIS,
  fitPointsToCadCv,
  isPointLeftOfLine,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import * as factory from "../entities/factory.js";
import { DXFError } from "../lldxf/const.js";
import { DEFAULT_TTF, LINEWEIGHT_BYBLOCK } from "../lldxf/const.js";
import { ProxyGraphic, ProxyGraphicError } from "../proxygraphic.js";
import { ARROWS, arrowLength } from "./arrows.js";
import {
  estimateMtextContentExtents,
  escapeDxfLineEndings,
  hasInlineFormattingCodes,
  type AbstractFont,
} from "../tools/text.js";
import { makeFont } from "../fonts/fonts.js";
import { mtextSize as textSizeMtextSize } from "../tools/textSize.js";
import * as bbox from "../bboxRoot.js";
import {
  AttribData,
  BlockData,
  LeaderData,
  LeaderLine,
  MTextData,
  acdb_mleader_style,
} from "../entities/mleader.js";
import type {
  MLeaderContext,
  MLeaderStyle,
  MultiLeader,
} from "../entities/mleader.js";
import type { DXFGraphic } from "../entities/dxfgfx.js";
import type { MText } from "../entities/mtext.js";
import type { Insert } from "../entities/insert.js";
import type { Spline } from "../entities/spline.js";
import type { Textstyle } from "../entities/textstyle.js";

// PORT: no ported test observes log output; modelled as no-ops.
const logger = {
  info(_msg: string): void {},
  warning(_msg: string): void {},
  error(_msg: string): void {},
};

// PORT: `ProxyGraphicError`'s real home is `proxygraphic.ts`; re-exported here
// for the callers (`mleader.ts`) that import it from this module.
export { ProxyGraphicError };

// PORT: minimal structural view of the `Drawing` surface the render engine and
// builders reach into (avoids a Drawing import cycle).
interface EntityDBLike {
  get(handle: string | null | undefined): DXFGraphic | undefined;
  has(handle: string | null | undefined): boolean;
}
interface TableEntryLike {
  dxf: { handle: string; name?: string; get(name: string, def?: unknown): unknown };
}
interface TableLike {
  get(name: string, def?: unknown): TableEntryLike | null | undefined;
}
interface BlockLayoutLike extends Iterable<DXFGraphic> {
  basePoint: Vec3;
  attdefs(): Iterable<{ dxf: { tag: string; handle: string } }>;
  blockRecordHandle: string;
}
interface BlocksLike {
  get(name: string): BlockLayoutLike | null | undefined;
  has(name: string): boolean;
  new(name: string): unknown;
}
interface Drawing {
  entitydb: EntityDBLike;
  styles: TableLike;
  linetypes: TableLike;
  blocks: BlocksLike;
  mleader_styles: { get(name: string): MLeaderStyle | null | undefined };
}

// How to render MLEADER: https://atlight.github.io/formats/dxf-leader.html

// AutoCAD and BricsCAD always (?) use values stored in the MULTILEADER entity,
// even if the override flag isn't set!
const IGNORE_OVERRIDE_FLAGS = true;

// Distance between baseline and underline as factor of cap-height. Just guessing
// but the descender height is too much!
const UNDERLINE_DISTANCE_FACTOR = 0.2;

export class ConnectionTypeError extends DXFError {}

export const OVERRIDE_FLAG: Record<string, number> = {
  leader_type: 1 << 0,
  leader_line_color: 1 << 1,
  leader_linetype_handle: 1 << 2,
  leader_lineweight: 1 << 3,
  has_landing: 1 << 4,
  landing_gap: 1 << 5, // ??? not in MultiLeader
  has_dogleg: 1 << 6,
  dogleg_length: 1 << 7,
  arrow_head_handle: 1 << 8,
  arrow_head_size: 1 << 9,
  content_type: 1 << 10,
  text_style_handle: 1 << 11,
  text_left_attachment_type: 1 << 12,
  text_angle_type: 1 << 13,
  text_alignment_type: 1 << 14,
  text_color: 1 << 15,
  char_height: 1 << 16, // stored in MultiLeader.context.char_height
  has_text_frame: 1 << 17,
  // 1 << 18 # use default content stored in MultiLeader.mtext.default_content
  block_record_handle: 1 << 19,
  block_color: 1 << 20,
  block_scale_vector: 1 << 21, // 3 values in MLeaderStyle
  block_rotation: 1 << 22,
  block_connection_type: 1 << 23,
  scale: 1 << 24,
  text_right_attachment_type: 1 << 25,
  text_switch_alignment: 1 << 26, // ??? not in MultiLeader/MLeaderStyle
  text_attachment_direction: 1 << 27, // this flag is not set by BricsCAD
  text_top_attachment_type: 1 << 28,
  text_bottom_attachment_type: 1 << 29,
};

export class MLeaderStyleOverride {
  private _style_dxf: MLeaderStyle["dxf"];
  private _mleader_dxf: MultiLeader["dxf"];
  private _context: MLeaderContext;
  private _property_override_flags: number;
  private _block_scale_vector: Vec3;
  use_mtext_default_content: boolean;

  constructor(style: MLeaderStyle, mleader: MultiLeader) {
    this._style_dxf = style.dxf;
    this._mleader_dxf = mleader.dxf;
    this._context = mleader.context;
    this._property_override_flags = (mleader.dxf.get(
      "property_override_flags",
      0,
    ) as number);
    this._block_scale_vector = new Vec3(
      style.dxf.get("block_scale_x", 1.0) as number,
      style.dxf.get("block_scale_y", 1.0) as number,
      style.dxf.get("block_scale_z", 1.0) as number,
    );
    // if False, what MTEXT content is used?
    this.use_mtext_default_content = Boolean(
      this._property_override_flags & (1 << 18),
    );
  }

  get(attribName: string): unknown {
    // Set MLEADERSTYLE value as default value:
    let value: unknown;
    if (attribName === "block_scale_vector") {
      value = this._block_scale_vector;
    } else {
      value = this._style_dxf.getDefault(attribName);
    }
    if (IGNORE_OVERRIDE_FLAGS || this.isOverridden(attribName)) {
      // Get overridden value from MULTILEADER:
      if (attribName === "char_height") {
        value = this._context.char_height;
      } else {
        value = this._mleader_dxf.get(attribName, value);
      }
    }
    return value;
  }

  isOverridden(attribName: string): boolean {
    const flag = OVERRIDE_FLAG[attribName] ?? 0;
    return Boolean(flag & this._property_override_flags);
  }
}

export function virtualEntities(
  mleader: MultiLeader,
  proxyGraphic = false,
): IterableIterator<DXFGraphic> {
  const doc = mleader.doc as unknown as Drawing | null;
  if (doc == null) {
    throw new Error("valid DXF document required");
  }
  if (proxyGraphic && mleader.proxyGraphic != null) {
    return new ProxyGraphic(
      mleader.proxyGraphic,
      doc,
    ).virtualEntities() as IterableIterator<DXFGraphic>;
  }
  return new RenderEngine(mleader, doc).run()[Symbol.iterator]();
}

function getStyle(mleader: MultiLeader, doc: Drawing): MLeaderStyleOverride {
  const handle = mleader.dxf.style_handle as string;
  let style = doc.entitydb.get(handle) as unknown as MLeaderStyle | undefined;
  if (style == null) {
    logger.warning(
      `referenced MLEADERSTYLE(#${handle}) does not exist, replaced by 'Standard'`,
    );
    style = doc.mleader_styles.get("Standard") as MLeaderStyle;
  }
  if (style == null) {
    throw new Error("mandatory MLEADERSTYLE 'Standard' does not exist");
  }
  return new MLeaderStyleOverride(style, mleader);
}

function getTextStyle(handle: string, doc: Drawing): Textstyle {
  let textStyle = doc.entitydb.get(handle) as unknown as Textstyle | undefined;
  if (textStyle == null) {
    logger.warning(
      `referenced STYLE(#${handle}) does not exist, replaced by 'Standard'`,
    );
    textStyle = doc.styles.get("Standard") as unknown as Textstyle;
  }
  if (textStyle == null) {
    throw new Error("mandatory STYLE 'Standard' does not exist");
  }
  return textStyle;
}

function getArrowDirection(vertices: Vec3[]): Vec3 {
  if (vertices.length < 2) {
    return X_AXIS;
  }
  const direction = vertices[1]!.sub(vertices[0]!);
  return direction.normalize();
}

const ACI_COLOR_TYPES = new Set([
  colors.COLOR_TYPE_BY_BLOCK,
  colors.COLOR_TYPE_BY_LAYER,
  colors.COLOR_TYPE_ACI,
]);

function decodeRawColor(rawColor: number): [number, number | null] {
  let aciColor = colors.BYBLOCK;
  let trueColor: number | null = null;
  const [colorType, color] = colors.decodeRawColorInt(rawColor);
  if (ACI_COLOR_TYPES.has(colorType)) {
    aciColor = color;
  } else if (colorType === colors.COLOR_TYPE_RGB) {
    trueColor = color;
  }
  // COLOR_TYPE_WINDOW_BG: not supported as entity color
  return [aciColor, trueColor];
}

function copyMtextData(mtext: MText, mtextData: MTextData, scale: number): void {
  // MLEADERSTYLE has a flag "use_mtext_default_content", what else should be
  // used as content if this flag is false?
  mtext.text = mtextData.default_content;
  const dxf = mtext.dxf;
  const [aciColor, trueColor] = decodeRawColor(mtextData.color);
  dxf.color = aciColor;
  if (trueColor !== null) {
    dxf.true_color = trueColor;
  }
  dxf.insert = mtextData.insert;
  if (mtext.doc == null) {
    throw new Error("assert mtext.doc is not None");
  }
  dxf.style = getTextStyle(
    mtextData.style_handle,
    mtext.doc as unknown as Drawing,
  ).dxf.name;
  if (!mtextData.extrusion.isclose(Z_AXIS)) {
    dxf.extrusion = mtextData.extrusion;
  }
  dxf.text_direction = mtextData.text_direction;
  // ignore rotation!
  dxf.width = mtextData.width * scale;
  dxf.line_spacing_factor = mtextData.line_spacing_factor;
  dxf.line_spacing_style = mtextData.line_spacing_style;
  dxf.flow_direction = mtextData.flow_direction;
  // alignment=attachment_point: 1=top left, 2=top center, 3=top right
  dxf.attachment_point = mtextData.alignment;
}

function makeMtext(mleader: MultiLeader): MText {
  const mtext = factory.new("MTEXT", undefined, mleader.doc) as unknown as MText;
  mtext.dxf.layer = mleader.dxf.layer;
  const context = mleader.context;
  const mtextData = context.mtext;
  if (mtextData === null) {
    throw new TypeError("MULTILEADER has no MTEXT content");
  }
  const scale = context.scale;
  // !char_height is the final already scaled value!
  mtext.dxf.char_height = context.char_height;
  copyMtextData(mtext, mtextData, scale);
  if (mtextData.has_bg_fill) {
    setMtextBgFill(mtext, mtextData);
  }
  setMtextColumns(mtext, mtextData, scale);
  return mtext;
}

function setMtextBgFill(mtext: MText, mtextData: MTextData): void {
  // Note: the "text frame" flag (16) in "bg_fill" is never set by BricsCAD!
  mtext.dxf.box_fill_scale = mtextData.bg_scale_factor;
  mtext.dxf.bg_fill = 1;
  mtext.dxf.bg_fill_color = colors.BYBLOCK;
  mtext.dxf.bg_fill_transparency = mtextData.bg_transparency;
  const [colorType, color] = colors.decodeRawColorInt(mtextData.bg_color);
  if (ACI_COLOR_TYPES.has(colorType)) {
    mtext.dxf.bg_fill_color = color;
  } else if (colorType === colors.COLOR_TYPE_RGB) {
    mtext.dxf.bg_fill_true_color = color;
  }

  if (
    mtextData.use_window_bg_color ||
    colorType === colors.COLOR_TYPE_WINDOW_BG
  ) {
    // override fill mode, but keep stored colors
    mtext.dxf.bg_fill = 3;
  }
}

function setMtextColumns(
  _mtext: MText,
  _mtextData: MTextData,
  _scale: number,
): void {
  // BricsCAD does not support columns for MTEXT content, so exploring MLEADER
  // with columns was not possible!
}

// PORT: inlined `ezdxf.tools.text.estimate_mtext_extents` (the `text_size`
// module is phase-6). Uses the ported fonts shim + estimateMtextContentExtents.
function estimateMtextExtents(mtext: MText): [number, number] {
  const makeFont_ = (): AbstractFont => {
    const capHeight = mtext.dxf.getDefault("char_height") as number;
    const doc = mtext.doc as unknown as Drawing | null;
    // PORT: upstream calls `style.make_font(cap_height)`, but the ported
    // Textstyle.makeFont still routes through a phase-6 fonts stub that throws.
    // The standalone fonts shim (src/fonts/fonts.ts) is functional and ignores
    // the font-file name (always returns a MonospaceFont), so resolve the font
    // directly here using the style's width factor. Replace with
    // `style.makeFont(capHeight)` once Textstyle is wired to the real shim.
    let widthFactor = 1.0;
    if (doc) {
      const style = doc.styles.get(mtext.dxf.getDefault("style") as string);
      if (style != null) {
        widthFactor = (style.dxf.get("width", 1.0) as number) || 1.0;
      }
    }
    return makeFont(DEFAULT_TTF, capHeight, widthFactor) as unknown as AbstractFont;
  };

  return estimateMtextContentExtents(
    mtext.text,
    makeFont_(),
    mtext.dxf.get("width", 0.0) as number,
    mtext.dxf.getDefault("line_spacing_factor") as number,
  );
}

// Wired to the ported text-layout engine (`text_size.mtext_size`). Only reached
// for MTEXT content with inline formatting codes.
function mtextSize(mtext: MText): { totalWidth: number; totalHeight: number } {
  return textSizeMtextSize(mtext);
}

function getInsert(entity: MultiLeader): Vec3 {
  const context = entity.context;
  if (context.mtext !== null) {
    return context.mtext.insert;
  } else if (context.block !== null) {
    return context.block.insert;
  }
  return context.plane_origin;
}

function getExtrusion(entity: MultiLeader): Vec3 {
  const context = entity.context;
  if (context.mtext !== null) {
    return context.mtext.extrusion;
  } else if (context.block !== null) {
    return context.block.extrusion;
  }
  return context.plane_z_axis;
}

function getDoglegVector(leader: LeaderData, def: Vec3 = X_AXIS): Vec3 {
  // All leader vertices and directions in WCS!
  if (leader.has_dogleg_vector) {
    // what else?
    const v = leader.dogleg_vector.normalize(leader.dogleg_length);
    if (Number.isFinite(v.x)) {
      return v;
    }
    // dogleg_vector is NULL (Python ZeroDivisionError)
  }
  return def.normalize(leader.dogleg_length);
}

function getBlockName(handle: string, doc: Drawing): string | null {
  const blockRecord = doc.entitydb.get(handle);
  if (blockRecord == null) {
    logger.error(`required BLOCK_RECORD entity #${handle} does not exist`);
    return null;
  }
  return (blockRecord.dxf.get("name") as string | undefined) ?? null; // has no default value
}

export class RenderEngine {
  entities: DXFGraphic[] = []; // result container
  mleader: MultiLeader;
  doc: Drawing;
  style: MLeaderStyleOverride;
  context: MLeaderContext;
  insert: Vec3;
  extrusion: Vec3;
  ocs: OCS | null = null;
  elevation: number;
  scale: number;
  layer: string;
  linetype: string;
  lineweight: number;
  leader_aci_color: number;
  leader_true_color: number | null;
  leader_type: number;
  has_text_frame = false;
  has_dogleg: boolean;
  arrow_heads: Map<number, string>;
  arrow_head_handle: unknown;
  dxf_mtext_entity: MText | null = null;
  private _dxf_mtext_extents: [number, number] | null = null;
  has_horizontal_attachment: boolean;
  left_attachment_type: number;
  right_attachment_type: number;
  top_attachment_type: number;
  bottom_attachment_type: number;

  constructor(mleader: MultiLeader, doc: Drawing) {
    this.mleader = mleader;
    this.doc = doc;
    this.style = getStyle(mleader, doc);
    this.context = mleader.context;
    this.insert = getInsert(mleader);
    this.extrusion = getExtrusion(mleader);
    if (!this.extrusion.isclose(Z_AXIS)) {
      this.ocs = new OCS(this.extrusion);
    }
    this.elevation = this.insert.z;

    // Gather final parameters from various places:
    // This is the actual entity scaling, ignore scale in MLEADERSTYLE!
    this.scale = this.context.scale;
    this.layer = mleader.dxf.layer as string;
    this.linetype = this.linetypeName();
    this.lineweight = this.style.get("leader_lineweight") as number;
    const [aciColor, trueColor] = decodeRawColor(
      this.style.get("leader_line_color") as number,
    );
    this.leader_aci_color = aciColor;
    this.leader_true_color = trueColor;
    this.leader_type = this.style.get("leader_type") as number;
    this.has_dogleg = Boolean(this.style.get("has_dogleg"));
    this.arrow_heads = new Map<number, string>();
    for (const head of mleader.arrow_heads) {
      this.arrow_heads.set(head.index, head.handle);
    }
    this.arrow_head_handle = this.style.get("arrow_head_handle");
    this.has_horizontal_attachment = Boolean(
      this.style.get("text_attachment_direction"),
    );
    this.left_attachment_type = this.style.get(
      "text_left_attachment_type",
    ) as number;
    this.right_attachment_type = this.style.get(
      "text_right_attachment_type",
    ) as number;
    this.top_attachment_type = this.style.get(
      "text_top_attachment_type",
    ) as number;
    this.bottom_attachment_type = this.style.get(
      "text_bottom_attachment_type",
    ) as number;
  }

  get has_extrusion(): boolean {
    return this.ocs !== null;
  }

  get has_text_content(): boolean {
    return this.context.mtext !== null;
  }

  get has_block_content(): boolean {
    return this.context.block !== null;
  }

  /** Calculate MTEXT width on demand. */
  get mtext_extents(): [number, number] {
    if (this._dxf_mtext_extents !== null) {
      return this._dxf_mtext_extents;
    }
    let width = 0.0;
    let height = 0.0;
    if (this.dxf_mtext_entity !== null) {
      // TODO: this is very inaccurate if using inline codes.
      [width, height] = estimateMtextExtents(this.dxf_mtext_entity);
    }
    this._dxf_mtext_extents = [width, height];
    return this._dxf_mtext_extents;
  }

  /** Entry point to render MLEADER entities. */
  run(): DXFGraphic[] {
    this.entities.length = 0;
    if (Math.abs(this.scale) > 1e-9) {
      this.addContent();
      this.addLeaders();
    }
    // otherwise it vanishes by scaling down to almost "nothing"
    return this.entities;
  }

  linetypeName(): string {
    const handle = this.style.get("leader_linetype_handle") as string;
    const ltype = this.doc.entitydb.get(handle);
    if (ltype != null) {
      return ltype.dxf.name as string;
    }
    logger.warning(`invalid linetype handle #${handle} in ${this.mleader}`);
    return "Continuous";
  }

  arrowBlockName(index: number): string {
    const closedFilled = "_CLOSED_FILLED";
    const handle = this.arrow_heads.get(index) ?? (this.arrow_head_handle as string);
    if (handle == null || handle === "0") {
      return closedFilled;
    }
    const blockRecord = this.doc.entitydb.get(handle);
    if (blockRecord == null) {
      logger.warning(
        `arrow block #${handle} in ${this.mleader} does not exist, ` +
          `replaced by closed filled arrow`,
      );
      return closedFilled;
    }
    return blockRecord.dxf.name as string;
  }

  leaderLineAttribs(rawColor: number | null = null): Record<string, unknown> {
    let aciColor = this.leader_aci_color;
    let trueColor = this.leader_true_color;

    // Ignore color override value BYBLOCK!
    if (rawColor && rawColor !== colors.BY_BLOCK_RAW_VALUE) {
      [aciColor, trueColor] = decodeRawColor(rawColor);
    }

    const attribs: Record<string, unknown> = {
      layer: this.layer,
      color: aciColor,
      linetype: this.linetype,
      lineweight: this.lineweight,
    };
    if (trueColor !== null) {
      attribs["true_color"] = trueColor;
    }
    return attribs;
  }

  addContent(): void {
    // also check self.style.get("content_type") ?
    if (this.has_text_content) {
      this.addMtextContent();
    } else if (this.has_block_content) {
      this.addBlockContent();
    }
  }

  addMtextContent(): void {
    const mtext = makeMtext(this.mleader);
    this.entities.push(mtext as unknown as DXFGraphic);
    this.dxf_mtext_entity = mtext;
    if (this.has_text_frame) {
      this.addTextFrame();
    }
  }

  addTextFrame(): void {
    // not supported - yet? (requires a full MTEXT height calculation)
  }

  addBlockContent(): void {
    const block = this.context.block;
    if (block == null) {
      throw new Error("assert block is not None");
    }
    const blockName = getBlockName(block.block_record_handle as string, this.doc);
    if (blockName === null) {
      return;
    }
    let location = block.insert; // in WCS, really funny for an OCS entity!
    const rotation = (block.rotation * 180) / Math.PI;
    if (this.ocs !== null) {
      location = this.ocs.fromWcs(location);
    }
    const [aciColor, trueColor] = decodeRawColor(block.color);
    const scale = block.scale;

    const attribs: Record<string, unknown> = {
      name: blockName,
      insert: location,
      rotation,
      color: aciColor,
      extrusion: block.extrusion,
      xscale: scale.x,
      yscale: scale.y,
      zscale: scale.z,
    };
    if (trueColor !== null) {
      attribs["true_color"] = trueColor;
    }
    const insert = factory.new(
      "INSERT",
      attribs,
      this.doc as never,
    ) as unknown as Insert;
    this.entities.push(insert as unknown as DXFGraphic);
    if (this.mleader.block_attribs.length) {
      this.addBlockAttributes(insert);
    }
  }

  addBlockAttributes(insert: Insert): void {
    const entitydb = this.doc.entitydb;
    const values: Record<string, string> = {};
    for (const attrib of this.mleader.block_attribs) {
      const attdef = entitydb.get(attrib.handle);
      if (attdef == null) {
        logger.error(`required ATTDEF entity #${attrib.handle} does not exist`);
        continue;
      }
      const tag = attdef.dxf.tag as string;
      values[tag] = attrib.text;
    }
    if (Object.keys(values).length) {
      insert.addAutoAttribs(values);
    }
  }

  addLeaders(): void {
    if (this.leader_type === 0) {
      return;
    }

    for (const leader of this.context.leaders) {
      for (const line of leader.lines) {
        this.addLeaderLine(leader, line);
      }

      if (this.has_text_content) {
        if (leader.has_horizontal_attachment) {
          // add text underlines for horizontal attachment styles 5, 6
          this.addTextUnderline(leader);
        } else {
          // text with vertical attachment may have an extra "overline"
          this.addOverline(leader);
        }
      }
    }
  }

  addTextUnderline(leader: LeaderData): void {
    const mtext = this.context.mtext;
    if (mtext === null) {
      return;
    }
    const hasLeftUnderline = [5, 6, 8].includes(this.left_attachment_type);
    const hasRightUnderline = [5, 6, 8].includes(this.right_attachment_type);
    if (!(hasLeftUnderline || hasRightUnderline)) {
      return;
    }
    const connectionPoint = leader.last_leader_point.add(getDoglegVector(leader));
    const [width] = this.mtext_extents;
    const length = width + this.context.landing_gap_size;
    if (length < 1e-9) {
      return;
    }
    // The connection point is on the "left" or "right" side of the detection
    // line, which is a "vertical" line through the text insertion point.
    const start = mtext.insert;
    let start2d: Vec2;
    let up2d: Vec2;
    let cp2d: Vec2;
    if (this.ocs === null) {
      // text plane is parallel to the xy-plane
      start2d = start.vec2;
      up2d = mtext.text_direction.vec2.orthogonal();
      cp2d = connectionPoint.vec2;
    } else {
      // project points into the text plane
      const fromWcs = (v: Vec3): Vec3 => this.ocs!.fromWcs(v);
      start2d = new Vec2(fromWcs(start));
      up2d = new Vec2(fromWcs(mtext.text_direction)).orthogonal();
      cp2d = new Vec2(fromWcs(connectionPoint));
    }
    const isLeft = isPointLeftOfLine(cp2d, start2d, start2d.add(up2d));
    const isRight = !isLeft;
    const line = mtext.text_direction.normalize(isLeft ? length : -length);
    if ((isLeft && hasLeftUnderline) || (isRight && hasRightUnderline)) {
      this.addDxfLine(connectionPoint, connectionPoint.add(line));
    }
  }

  addOverline(leader: LeaderData): void {
    const mtext = this.context.mtext;
    if (mtext === null) {
      return;
    }
    const hasBottomLine = this.bottom_attachment_type === 10;
    const hasTopLine = this.top_attachment_type === 10;
    if (!(hasBottomLine || hasTopLine)) {
      return;
    }
    const [length] = this.mtext_extents;
    if (length < 1e-9) {
      return;
    }

    // The end of the leader is the center of the "overline". The leader is on
    // the bottom of the text if the insertion point of the text is left of
    // "overline" (start -> end).
    const center = leader.last_leader_point;
    const insert = mtext.insert;
    const line2 = mtext.text_direction.normalize(length / 2);
    const start = center.sub(line2);
    const end = center.add(line2);

    let bottom: boolean;
    if (this.ocs === null) {
      // z-axis is ignored
      bottom = isPointLeftOfLine(insert.vec2, start.vec2, end.vec2);
    } else {
      // project points into the text plane, z-axis is ignored
      const fromWcs = (v: Vec3): Vec2 => new Vec2(this.ocs!.fromWcs(v));
      bottom = isPointLeftOfLine(fromWcs(insert), fromWcs(start), fromWcs(end));
    }
    const top = !bottom;
    if ((bottom && hasBottomLine) || (top && hasTopLine)) {
      this.addDxfLine(start, end);
    }
  }

  leaderVertices(
    leader: LeaderData,
    lineVertices: Vec3[],
    hasDogleg = false,
  ): Vec3[] {
    // All leader vertices and directions in WCS!
    const vertices = [...lineVertices];
    const endPoint = leader.last_leader_point;
    if (leader.has_horizontal_attachment) {
      if (hasDogleg) {
        vertices.push(endPoint);
      }
      vertices.push(endPoint.add(getDoglegVector(leader)));
    } else {
      vertices.push(endPoint);
    }
    return vertices;
  }

  addLeaderLine(leader: LeaderData, line: LeaderLine): void {
    // All leader vertices and directions in WCS!
    const leaderType = this.leader_type;
    if (leaderType === 0) {
      // invisible leader lines
      return;
    }
    let hasDogleg = this.has_dogleg;
    if (leaderType === 2) {
      // splines do not have a dogleg!
      hasDogleg = false;
    }
    const vertices = this.leaderVertices(leader, line.vertices, hasDogleg);
    if (vertices.length < 2) {
      // at least 2 vertices required
      return;
    }

    const lastLineSegment = vertices[1]!.sub(vertices[0]!);
    const length = lastLineSegment.magnitude;
    let arrowDirection = X_AXIS;

    if (length > 0.0) {
      arrowDirection = lastLineSegment.normalize();
    }

    const rawColor = line.color;
    const arrowSize = this.context.arrow_head_size;

    // AutoCAD does not render the arrow-head, if the last distance is less than
    // 2 times the size of the arrow-head.
    if (length * arrowSize > 0 && length > arrowSize * 2.0) {
      const index = line.index;
      const blockName = this.createArrowBlock(this.arrowBlockName(index));
      this.addArrow(
        blockName,
        vertices[0]!,
        arrowDirection,
        arrowSize,
        rawColor,
      );
      const arrowOffset = arrowDirection.mul(arrowLength(blockName, arrowSize));
      vertices[0] = vertices[0]!.add(arrowOffset);
    }

    if (leaderType === 1) {
      // add straight lines
      for (let i = 0; i + 1 < vertices.length; i++) {
        this.addDxfLine(vertices[i]!, vertices[i + 1]!, rawColor);
      }
    } else if (leaderType === 2) {
      // add spline
      let endTangent: Vec3;
      if (leader.has_horizontal_attachment) {
        endTangent = getDoglegVector(leader);
      } else {
        endTangent = vertices[vertices.length - 1]!.sub(
          vertices[vertices.length - 2]!,
        );
      }
      this.addDxfSpline(
        vertices,
        // tangent normalization is not required
        [arrowDirection, endTangent],
        rawColor,
      );
    }
  }

  createArrowBlock(name: string): string {
    if (!this.doc.blocks.has(name)) {
      // create predefined arrows
      let arrowName = ARROWS.arrowName(name);
      if (!ARROWS.contains(arrowName)) {
        arrowName = ARROWS.closed_filled;
      }
      name = ARROWS.createBlock(this.doc.blocks as never, arrowName);
    }
    return name;
  }

  addDxfSpline(
    fitPoints: Vec3[],
    tangents: Iterable<UVec> | null = null,
    color: number | null = null,
  ): void {
    const attribs = this.leaderLineAttribs(color);
    const spline = factory.new(
      "SPLINE",
      attribs,
      this.doc as never,
    ) as unknown as Spline;
    spline.applyConstructionTool(
      fitPointsToCadCv(fitPoints, tangents ?? undefined),
    );
    this.entities.push(spline as unknown as DXFGraphic);
  }

  addDxfLine(start: Vec3, end: Vec3, color: number | null = null): void {
    const attribs = this.leaderLineAttribs(color);
    attribs["start"] = start;
    attribs["end"] = end;
    this.entities.push(
      factory.new("LINE", attribs, this.doc as never) as unknown as DXFGraphic,
    );
  }

  addArrow(
    name: string,
    location: Vec3,
    direction: Vec3,
    scale: number,
    color: number,
  ): void {
    const attribs = this.leaderLineAttribs(color);
    attribs["name"] = name;
    if (this.ocs !== null) {
      location = this.ocs.fromWcs(location);
      direction = this.ocs.fromWcs(direction);
      attribs["extrusion"] = this.extrusion;
    }

    attribs["insert"] = location;
    attribs["rotation"] = direction.angleDeg + 180.0;
    attribs["xscale"] = scale;
    attribs["yscale"] = scale;
    attribs["zscale"] = scale;
    this.entities.push(
      factory.new("INSERT", attribs, this.doc as never) as unknown as DXFGraphic,
    );
  }
}

export enum LeaderType {
  none = 0,
  straight_lines = 1,
  splines = 2,
}

/**
 * The leader connection side. Vertical (top, bottom) and horizontal attachment
 * sides (left, right) can not be mixed in a single entity.
 */
export enum ConnectionSide {
  left = 1,
  right = 2,
  top = 3,
  bottom = 4,
}

const DOGLEG_DIRECTIONS: Record<ConnectionSide, Vec3> = {
  [ConnectionSide.left]: X_AXIS,
  [ConnectionSide.right]: X_AXIS.negate(),
  [ConnectionSide.top]: X_AXIS.negate(), // ???
  [ConnectionSide.bottom]: X_AXIS, // ???
};

export enum HorizontalConnection {
  by_style = -1,
  top_of_top_line = 0,
  middle_of_top_line = 1,
  middle_of_text = 2,
  middle_of_bottom_line = 3,
  bottom_of_bottom_line = 4,
  bottom_of_bottom_line_underline = 5,
  bottom_of_top_line_underline = 6,
  bottom_of_top_line = 7,
  bottom_of_top_line_underline_all = 8,
}

export enum VerticalConnection {
  by_style = 0,
  center = 9,
  center_overline = 10,
}

export enum TextAlignment {
  left = 1,
  center = 2,
  right = 3,
}

export enum BlockAlignment {
  center_extents = 0,
  insertion_point = 1,
}

/**
 * Contains the connection points for all 4 sides of the content, the landing
 * gap is included.
 */
export class ConnectionBox {
  constructor(
    readonly left: Vec2,
    readonly right: Vec2,
    readonly top: Vec2,
    readonly bottom: Vec2,
  ) {}

  get(side: ConnectionSide): Vec2 {
    if (side === ConnectionSide.left) {
      return this.left;
    } else if (side === ConnectionSide.right) {
      return this.right;
    } else if (side === ConnectionSide.top) {
      return this.top;
    }
    return this.bottom;
  }
}

/** Returns the ocs rotation angle of the UCS. */
export function ocsRotation(ucs: UCS): number {
  if (!Z_AXIS.isclose(ucs.uz)) {
    const ocs = new OCS(ucs.uz);
    const xAxisInOcs = new Vec2(ocs.fromWcs(ucs.ux));
    return xAxisInOcs.angle; // in radians!
  }
  return 0.0;
}

export abstract class MultiLeaderBuilder {
  protected _doc: Drawing;
  protected _mleader_style: MLeaderStyle;
  protected _multileader: MultiLeader;
  protected _leaders: Map<ConnectionSide, Vec2[][]>;

  constructor(multileader: MultiLeader) {
    const doc = multileader.doc as unknown as Drawing | null;
    if (doc == null) {
      throw new Error("valid DXF document required");
    }
    const handle = multileader.dxf.style_handle as string;
    const style = doc.entitydb.get(handle) as unknown as MLeaderStyle | undefined;
    if (style == null) {
      throw new Error(`invalid MLEADERSTYLE handle #${handle}`);
    }
    this._doc = doc;
    this._mleader_style = style;
    this._multileader = multileader;
    this._leaders = new Map<ConnectionSide, Vec2[][]>();
    this.setMleaderStyle(style);
    this._multileader.context.landing_gap_size = this._mleader_style.dxf
      .landing_gap_size as number;
  }

  protected abstract _initContent(): void;

  protected _resetCache(): void {}

  /**
   * Returns the connection box with the connection points on all 4 sides in
   * build UCS coordinates.
   */
  protected abstract _buildConnectionBox(): ConnectionBox;

  protected abstract _transformContentToRenderUcs(
    insert: Vec2,
    rotation: number,
  ): void;

  protected abstract _applyConversionFactor(conversionFactor: number): void;

  protected abstract _setBasePoint(left: Vec3, bottom: Vec3): void;

  /** Returns the MultiLeader entity. */
  get multileader(): MultiLeader {
    return this._multileader;
  }

  /** Returns the context entity MLeaderContext. */
  get context(): MLeaderContext {
    return this._multileader.context;
  }

  protected get _landing_gap_size(): number {
    return this._multileader.context.landing_gap_size;
  }

  protected getLeaders(side: ConnectionSide): Vec2[][] {
    let lines = this._leaders.get(side);
    if (lines === undefined) {
      lines = [];
      this._leaders.set(side, lines);
    }
    return lines;
  }

  /**
   * Reset base properties by MLeaderStyle properties. This also resets the
   * content!
   */
  setMleaderStyle(style: MLeaderStyle): void {
    this._mleader_style = style;
    const multileaderDxf = this._multileader.dxf;
    const styleDxf = style.dxf;
    const keys = Object.keys(acdb_mleader_style.attribs);
    for (const key of keys) {
      if (multileaderDxf.isSupported(key)) {
        multileaderDxf.set(key, styleDxf.getDefault(key));
      }
    }
    // copy_style_to_context:
    this.context.char_height = styleDxf.char_height as number;
    this.context.landing_gap_size = styleDxf.landing_gap_size as number;
    multileaderDxf.block_scale_vector = new Vec3(
      styleDxf.block_scale_x as number,
      styleDxf.block_scale_y as number,
      styleDxf.block_scale_z as number,
    );
    // MLEADERSTYLE contains unscaled values
    this.context.setScale(multileaderDxf.scale as number);
    this._initContent();
  }

  /** Set the properties how to connect the leader line to the content. */
  setConnectionProperties(landingGap = 0.0, doglegLength = 0.0): void {
    const multileader = this.multileader;
    const scale = multileader.dxf.scale as number;
    if (doglegLength) {
      multileader.dxf.has_dogleg = 1;
      multileader.dxf.dogleg_length = doglegLength * scale;
    } else {
      multileader.dxf.has_dogleg = 0;
    }
    multileader.context.landing_gap_size = landingGap * scale;
  }

  /** Set the connection type for each connection side. */
  setConnectionTypes(
    left: HorizontalConnection = HorizontalConnection.by_style,
    right: HorizontalConnection = HorizontalConnection.by_style,
    top: VerticalConnection = VerticalConnection.by_style,
    bottom: VerticalConnection = VerticalConnection.by_style,
  ): void {
    const context = this.context;
    const style = this._mleader_style;
    if (left === HorizontalConnection.by_style) {
      context.left_attachment = style.dxf.text_left_attachment_type as number;
    } else {
      context.left_attachment = left as number;
    }

    if (right === HorizontalConnection.by_style) {
      context.right_attachment = style.dxf.text_right_attachment_type as number;
    } else {
      context.right_attachment = right as number;
    }

    if (top === VerticalConnection.by_style) {
      context.top_attachment = style.dxf.text_top_attachment_type as number;
    } else {
      context.top_attachment = top as number;
    }

    if (bottom === VerticalConnection.by_style) {
      context.bottom_attachment = style.dxf.text_bottom_attachment_type as number;
    } else {
      context.bottom_attachment = bottom as number;
    }

    const dxf = this._multileader.dxf;
    dxf.text_left_attachment_type = context.left_attachment;
    dxf.text_right_attachment_type = context.right_attachment;
    dxf.text_top_attachment_type = context.top_attachment;
    dxf.text_bottom_attachment_type = context.bottom_attachment;
  }

  /**
   * Set the overall scaling factor for the whole entity, except for the leader
   * line vertices!
   */
  setOverallScaling(scale: number): void {
    const newScale = Number(scale);
    if (newScale <= 0.0) {
      throw new Error(`invalid scaling factor: ${scale}`);
    }
    const context = this.context;
    const multileader = this.multileader;
    const oldScale = multileader.dxf.scale as number;
    let conversionFactor: number;
    if (oldScale === 0) {
      conversionFactor = newScale;
    } else {
      // convert from existing scaling to new scale factor
      conversionFactor = newScale / oldScale;
    }

    multileader.dxf.scale = newScale;
    multileader.dxf.dogleg_length =
      (multileader.dxf.dogleg_length as number) * conversionFactor;
    context.setScale(newScale);
    this._applyConversionFactor(conversionFactor);
  }

  /** Set leader line properties. */
  setLeaderProperties(
    color: number | colors.RGB = colors.BYBLOCK,
    linetype = "BYBLOCK",
    lineweight: number = LINEWEIGHT_BYBLOCK,
    leaderType: LeaderType = LeaderType.straight_lines,
  ): void {
    const mleader = this._multileader;
    mleader.dxf.leader_line_color = colors.encodeRawColor(color);
    const linetype_ = this._doc.linetypes.get(linetype);
    if (linetype_ == null) {
      throw new Error(`invalid linetype name '${linetype}'`);
    }
    mleader.dxf.leader_linetype_handle = linetype_.dxf.handle;
    mleader.dxf.leader_lineweight = lineweight;
    mleader.dxf.leader_type = leaderType as number;
  }

  /** Set leader arrow properties; all leader lines have the same arrow type. */
  setArrowProperties(name = "", size = 0.0): void {
    if (size === 0.0) {
      size = this._mleader_style.dxf.arrow_head_size as number;
    }
    this._multileader.dxf.arrow_head_size = size;
    this.context.arrow_head_size = size;
    if (name) {
      this._multileader.dxf.arrow_head_handle = ARROWS.arrowHandle(
        this._doc.blocks as never,
        name,
      );
    } else {
      // empty string is the default "closed filled" arrow, no handle needed
      this._multileader.dxf.discard("arrow_head_handle");
    }
  }

  /** Add leader as iterable of vertices in render UCS coordinates. */
  addLeaderLine(side: ConnectionSide, vertices: Iterable<Vec2>): void {
    this.getLeaders(side).push([...vertices]);
  }

  /**
   * Compute the required geometry data. The construction plane is the xy-plane
   * of the given render UCS.
   */
  build(insert: Vec2, rotation = 0.0, ucs: UCS | null = null): void {
    if (!(insert instanceof Vec2)) {
      throw new Error("insert has to be a Vec2() object");
    }
    rotation = (rotation * Math.PI) / 180;
    // transformation matrix from build ucs to render ucs
    const m = Matrix44.zRotate(rotation);
    const connectionBox = this._buildConnectionBox();
    m.setRow(3, [insert.x, insert.y]); // fast translation

    this._setRequiredMultileaderAttributes();
    this._transformContentToRenderUcs(insert, rotation);
    this._setAttachmentDirection();
    this._setBasePoint(
      // MTEXT requires "text_attachment_direction"
      m.transform(connectionBox.left.vec3),
      m.transform(connectionBox.bottom.vec3),
    );
    this.context.leaders.length = 0;

    for (const [side, leaderLines] of this._leaders) {
      this._buildLeader(leaderLines, side, connectionBox.get(side), m);
    }
    if (ucs !== null) {
      this._transformToWcs(ucs);
    }
    this.multileader.updateProxyGraphic();
  }

  protected _setAttachmentDirection(): void {
    const leaders = this._leaders;
    if (leaders.size) {
      const horizontal =
        leaders.has(ConnectionSide.left) || leaders.has(ConnectionSide.right);
      const vertical =
        leaders.has(ConnectionSide.top) || leaders.has(ConnectionSide.bottom);
      if (horizontal && vertical) {
        throw new ConnectionTypeError(
          "invalid mix of horizontal and vertical connection types",
        );
      }
      this._multileader.dxf.text_attachment_direction = horizontal ? 0 : 1;
      if (vertical) {
        this._multileader.dxf.has_dogleg = 0;
      }
    }
    // else MULTILEADER without any leader lines!
  }

  protected _transformToWcs(ucs: UCS): void {
    // transformation from render UCS into WCS
    this.multileader.transform(ucs.matrix);
  }

  protected _setRequiredMultileaderAttributes(): void {
    const dxf = this.multileader.dxf;
    const doc = this._doc;
    const handle = dxf.get("leader_linetype_handle") as string | undefined;
    if (handle == null || !doc.entitydb.has(handle)) {
      const linetype = doc.linetypes.get("BYLAYER");
      if (linetype == null) {
        throw new Error("required linetype 'BYLAYER' does not exist");
      }
      dxf.leader_linetype_handle = linetype.dxf.handle;
    }
    dxf.property_override_flags = 0x7fffffff;
  }

  protected _buildLeader(
    leaderLines: Vec2[][],
    side: ConnectionSide,
    connectionPoint: Vec2,
    m: Matrix44,
  ): void {
    // The content is always aligned to the x- and y-axis of the build UCS!
    // The dogleg vector points to the content:
    const doglegDirection = DOGLEG_DIRECTIONS[side];
    const leader = new LeaderData();
    leader.index = this.context.leaders.length;

    // dogleg_length is the already scaled length!
    leader.dogleg_length = Number(this._multileader.dxf.dogleg_length);
    leader.has_dogleg_vector = 1; // ignored by AutoCAD/BricsCAD
    leader.has_last_leader_line = 1; // leader is invisible in AutoCAD if 0 ...
    // flag is ignored by BricsCAD
    leader.dogleg_vector = doglegDirection;
    if (side === ConnectionSide.left || side === ConnectionSide.right) {
      leader.attachment_direction = 0;
    } else {
      leader.attachment_direction = 1;
    }

    // setting last leader point (landing gap is already included in connection box):
    if (this.multileader.dxf.has_dogleg) {
      leader.last_leader_point = connectionPoint.vec3.add(
        doglegDirection.mul(-leader.dogleg_length),
      );
    } else {
      leader.last_leader_point = connectionPoint.vec3;
    }

    // transform leader from build ucs to user UCS
    leader.last_leader_point = m.transform(leader.last_leader_point);
    leader.dogleg_vector = m.transformDirection(leader.dogleg_vector);

    // leader line vertices in user UCS coordinates!
    MultiLeaderBuilder._appendLeaderLines(leader, leaderLines);
    this.context.leaders.push(leader);
  }

  protected static _appendLeaderLines(
    leader: LeaderData,
    leaderLines: Vec2[][],
  ): void {
    leaderLines.forEach((vertices, index) => {
      const line = new LeaderLine();
      line.index = index;
      line.vertices = Vec3.list(vertices);
      leader.lines.push(line);
    });
  }
}

export class MultiLeaderMTextBuilder extends MultiLeaderBuilder {
  protected override _initContent(): void {
    this._resetCache();
    const context = this.context;
    const style = this._mleader_style;
    const mleader = this._multileader;

    // reset content type
    mleader.dxf.content_type = 2;
    context.block = null;

    // create default mtext content
    const mtext = new MTextData();
    context.mtext = mtext;

    mtext.default_content = style.dxf.default_text_content as string;
    mtext.style_handle = mleader.dxf.text_style_handle as string;
    mtext.color = mleader.dxf.text_color as number;
    mtext.alignment = mleader.dxf.text_attachment_point as number;

    // The char height is stored in MLeader Context()! The content dimensions
    // (width, height) are not calculated yet, therefore scaling is not necessary!
  }

  /** Set MTEXT content. */
  setContent(
    content: string,
    color: number | colors.RGB | null = null, // None = uses MLEADERSTYLE value
    charHeight = 0.0, // unscaled char height, 0.0 is by style
    alignment: TextAlignment = TextAlignment.left,
    style = "",
  ): void {
    const mleader = this._multileader;
    const context = this.context;
    // update MULTILEADER DXF namespace
    if (color !== null) {
      mleader.dxf.text_color = colors.encodeRawColor(color);
    }
    mleader.dxf.text_attachment_point = alignment as number;
    this._initContent();
    // following attributes are not stored in the MULTILEADER DXF namespace
    if (context.mtext == null) {
      throw new Error("assert context.mtext is not None");
    }
    context.mtext.default_content = escapeDxfLineEndings(content);
    if (charHeight) {
      context.char_height = charHeight * (this.multileader.dxf.scale as number);
    }
    if (style) {
      this._setMtextStyle(style);
    }
  }

  private _setMtextStyle(name: string): void {
    const style = this._doc.styles.get(name);
    if (style != null) {
      this._multileader.dxf.text_style_handle = style.dxf.handle;
      if (this.context.mtext == null) {
        throw new Error("assert context.mtext is not None");
      }
      this.context.mtext.style_handle = style.dxf.handle;
    } else {
      throw new Error(`text style '${name}' does not exist`);
    }
  }

  protected override _buildConnectionBox(): ConnectionBox {
    const context = this.context;
    const mtext = context.mtext;
    if (!(mtext instanceof MTextData)) {
      throw new Error("undefined MTEXT content");
    }
    const leftAttachment = context.left_attachment as HorizontalConnection;
    const rightAttachment = context.right_attachment as HorizontalConnection;
    const charHeight = context.char_height; // scaled value!
    const gap = context.landing_gap_size; // scaled value!

    let width: number;
    let height: number;
    // required data: context.scale, context.char_height
    const entity = makeMtext(this._multileader);
    if (hasInlineFormattingCodes(entity.text)) {
      const size = mtextSize(entity);
      width = size.totalWidth;
      height = size.totalHeight;
    } else {
      [width, height] = estimateMtextExtents(entity);
    }

    const getLeftX = (): number => {
      // relative to the attachment point
      let x = -gap; // left
      if (mtext.alignment === 2) {
        // center
        x = -width * 0.5 - gap;
      } else if (mtext.alignment === 3) {
        // right
        x = -width - gap;
      }
      return x;
    };

    const verticalConnectionHeight = (
      connection: HorizontalConnection,
    ): number => {
      const underlineDistance = charHeight * UNDERLINE_DISTANCE_FACTOR;
      if (connection === HorizontalConnection.middle_of_top_line) {
        return -charHeight * 0.5;
      } else if (connection === HorizontalConnection.middle_of_text) {
        return -height * 0.5;
      } else if (connection === HorizontalConnection.middle_of_bottom_line) {
        return -height + charHeight * 0.5;
      } else if (
        connection === HorizontalConnection.bottom_of_bottom_line ||
        connection === HorizontalConnection.bottom_of_bottom_line_underline
      ) {
        return -height - underlineDistance;
      } else if (
        connection === HorizontalConnection.bottom_of_top_line ||
        connection === HorizontalConnection.bottom_of_top_line_underline ||
        connection === HorizontalConnection.bottom_of_top_line_underline_all
      ) {
        return -charHeight - underlineDistance;
      }
      return 0.0;
    };

    const leftX = getLeftX();
    const rightX = leftX + width + 2.0 * gap;
    const centerX = (leftX + rightX) * 0.5;

    // Connection box in build UCS coordinates:
    return new ConnectionBox(
      new Vec2(leftX, verticalConnectionHeight(leftAttachment)),
      new Vec2(rightX, verticalConnectionHeight(rightAttachment)),
      new Vec2(centerX, gap),
      new Vec2(centerX, -height - gap),
    );
  }

  protected override _transformContentToRenderUcs(
    insert: Vec2,
    rotation: number,
  ): void {
    const mtext = this.context.mtext;
    if (mtext == null) {
      throw new Error("assert mtext is not None");
    }
    mtext.extrusion = Z_AXIS;
    mtext.insert = insert.vec3;
    mtext.text_direction = X_AXIS.rotate(rotation);
    // todo: text_angle_type?
    mtext.rotation = rotation;
  }

  protected override _applyConversionFactor(conversionFactor: number): void {
    const mtext = this.context.mtext;
    if (mtext == null) {
      throw new Error("assert mtext is not None");
    }
    mtext.applyConversionFactor(conversionFactor);
  }

  /** Creates a quick MTEXT leader. */
  quickLeader(
    content: string,
    target: Vec2,
    segment1: Vec2,
    segment2: Vec2 | null = null,
    connectionType: HorizontalConnection | VerticalConnection = HorizontalConnection.middle_of_top_line,
    ucs: UCS | null = null,
  ): void {
    let offset = segment1;
    if (segment2 !== null) {
      offset = offset.add(segment2);
    }
    // PORT: the enum values overlap (HorizontalConnection vs VerticalConnection),
    // so the "isinstance" checks are ported via the caller-supplied enum member
    // identity — see the `isVertical` flag derived from the connection value.
    const isVertical = isVerticalConnection(connectionType);
    let alignment: TextAlignment;
    if (isVertical) {
      alignment = TextAlignment.center;
    } else {
      alignment = offset.x <= 0.0 ? TextAlignment.right : TextAlignment.left;
    }
    // Use text color and char height defined by the associated MLEADERSTYLE.
    this.setContent(content, null, 0.0, alignment);

    // Build a connection box to compute the required MTEXT movement.
    let moveTextX: number;
    let moveTextY: number;
    let side: ConnectionSide;
    let hasDogleg = Boolean(this.multileader.dxf.has_dogleg);
    const connectionBox = this._buildConnectionBox();
    if (!isVertical) {
      moveTextX = 0.0; // MTEXT is aligned to the insert location
      if (offset.x <= 0.0) {
        side = ConnectionSide.right;
        moveTextY = -connectionBox.right.y; // opposite direction
      } else {
        side = ConnectionSide.left;
        moveTextY = -connectionBox.left.y; // opposite direction
      }
      this.setConnectionTypes(
        connectionType as HorizontalConnection,
        connectionType as HorizontalConnection,
      );
    } else {
      // vertical connection never have doglegs!
      hasDogleg = false;
      moveTextX = 0.0; // MTEXT is centered to the insert location
      if (offset.y >= 0.0) {
        side = ConnectionSide.bottom;
        moveTextY = -connectionBox.bottom.y; // opposite direction
      } else {
        side = ConnectionSide.top;
        moveTextY = -connectionBox.top.y; // opposite direction
      }
      this.setConnectionTypes(
        undefined,
        undefined,
        connectionType as VerticalConnection,
        connectionType as VerticalConnection,
      );
    }

    // Build the leader lines.
    const points = [target];
    if (segment2 !== null) {
      points.push(target.add(segment1));
    }
    this.addLeaderLine(side, points);

    // The dogleg_length and gap are already scaled!
    const doglegLength = Number(this._multileader.dxf.dogleg_length);
    const gap = this._landing_gap_size;
    const lastLeaderPoint = target.add(offset);
    const doglegDirection = DOGLEG_DIRECTIONS[side];
    let lastSegment: Vec2;
    if (hasDogleg) {
      lastSegment = new Vec2(doglegDirection.mul(doglegLength + gap));
    } else {
      lastSegment = new Vec2();
    }
    const insert = lastLeaderPoint
      .add(lastSegment)
      .add(new Vec2(moveTextX, moveTextY));
    this.build(insert, 0.0, ucs);
  }

  protected override _setBasePoint(left: Vec3, bottom: Vec3): void {
    if (this._multileader.dxf.text_attachment_direction === 0) {
      // horizontal
      this.context.base_point = left;
    } else {
      // vertical
      this.context.base_point = bottom;
    }
  }
}

export class MultiLeaderBlockBuilder extends MultiLeaderBuilder {
  private _block_layout: BlockLayoutLike | null = null; // cache
  private _extents: BoundingBox = new BoundingBox(); // cache

  protected override _initContent(): void {
    this._resetCache();

    const context = this.context;
    const multileader = this._multileader;

    // set content type
    multileader.dxf.content_type = 1;
    context.mtext = null;

    // create default block content
    const block = new BlockData();
    context.block = block;

    block.block_record_handle = multileader.dxf.block_record_handle as string;
    // final scaling factors for the INSERT entity:
    block.scale = (multileader.dxf.block_scale_vector as Vec3).mul(context.scale);
    block.rotation = multileader.dxf.block_rotation as number;
    block.color = multileader.dxf.block_color as number;
  }

  protected override _resetCache(): void {
    super._resetCache();
    this._block_layout = null;
    this._extents = new BoundingBox();
  }

  /** Returns the block layout. */
  get block_layout(): BlockLayoutLike {
    if (this._block_layout !== null) {
      return this._block_layout;
    }

    const block = this.context.block;
    if (!(block instanceof BlockData)) {
      throw new Error("undefined BLOCK content");
    }

    const handle = block.block_record_handle as string;
    const blockRecord = this._doc.entitydb.get(handle);
    if (blockRecord == null) {
      throw new Error(`invalid BLOCK_RECORD handle #${handle}`);
    }
    const name = blockRecord.dxf.name as string;
    const blockLayout = this._doc.blocks.get(name);
    if (blockLayout == null) {
      throw new Error(`BLOCK '${name}' defined by ${blockRecord} not found`);
    }
    this._block_layout = blockLayout;
    return blockLayout;
  }

  /** Returns the bounding box of the block. */
  get extents(): BoundingBox {
    if (!this._extents.hasData) {
      const blockLayout = this.block_layout;
      const extents = bbox.extents(
        (function* filterAttdefs(): IterableIterator<DXFGraphic> {
          for (const e of blockLayout) {
            if ((e as DXFGraphic).dxftype() !== "ATTDEF") {
              yield e as DXFGraphic;
            }
          }
        })(),
      );
      if (!extents.hasData) {
        extents.extend([NULLVEC]);
      }
      this._extents = extents;
    }
    return this._extents;
  }

  protected override _buildConnectionBox(): ConnectionBox {
    // ignore the landing gap for BLOCK content
    const block = this.context.block;
    if (!(block instanceof BlockData)) {
      throw new Error("undefined BLOCK content");
    }

    const blockConnectionType = this._multileader.dxf.block_connection_type;
    const blockLayout = this.block_layout;
    const extents = this.extents;
    const sx = block.scale.x;
    const sy = block.scale.y;
    const width2 = extents.size.x * 0.5 * sx;
    const height2 = extents.size.y * 0.5 * sx;
    const baseX = blockLayout.basePoint.x * sx;
    const baseY = blockLayout.basePoint.y * sy;
    let centerX = extents.center.x * sx - baseX;
    let centerY = extents.center.y * sy - baseY;

    if (blockConnectionType === BlockAlignment.center_extents) {
      // adjustment of the insert point is required!
      block.insert = new Vec3(-centerX, -centerY, 0);
      centerX = 0.0;
      centerY = 0.0;
    }
    return new ConnectionBox(
      new Vec2(centerX - width2, centerY),
      new Vec2(centerX + width2, centerY),
      new Vec2(centerX, centerY + height2),
      new Vec2(centerX, centerY - height2),
    );
  }

  protected override _transformContentToRenderUcs(
    insert: Vec2,
    rotation: number,
  ): void {
    const block = this.context.block;
    if (!(block instanceof BlockData)) {
      throw new Error("undefined BLOCK content");
    }
    block.extrusion = Z_AXIS;
    block.insert = block.insert.rotate(rotation).add(insert.vec3);
    block.rotation = rotation;
  }

  protected override _applyConversionFactor(conversionFactor: number): void {
    const block = this.context.block;
    if (!(block instanceof BlockData)) {
      throw new Error("undefined BLOCK content");
    }
    block.applyConversionFactor(conversionFactor);
  }

  /** Set BLOCK content. */
  setContent(
    name: string,
    color: number | colors.RGB = colors.BYBLOCK,
    scale = 1.0,
    alignment: BlockAlignment = BlockAlignment.center_extents,
  ): void {
    const mleader = this._multileader;
    // update MULTILEADER DXF namespace
    const block = this._doc.blocks.get(name);
    if (block == null) {
      throw new Error(`undefined BLOCK '${name}'`);
    }
    // All angles in MultiLeader are radians!
    mleader.dxf.block_record_handle = block.blockRecordHandle;
    mleader.dxf.block_color = colors.encodeRawColor(color);
    mleader.dxf.block_scale_vector = new Vec3(scale, scale, scale);
    mleader.dxf.block_connection_type = alignment as number;
    this._initContent();
  }

  /** Add BLOCK attributes based on an ATTDEF entity in the block definition. */
  setAttribute(tag: string, text: string, width = 1.0): void {
    const blockLayout = this.block_layout;
    const blockAttribs = this._multileader.block_attribs;
    let index = 0;
    for (const attdef of blockLayout.attdefs()) {
      if (tag === attdef.dxf.tag) {
        blockAttribs.push(
          new AttribData(
            attdef.dxf.handle,
            index,
            Number(width), // width factor, do not scale!
            String(text),
          ),
        );
        break;
      }
      index += 1;
    }
  }

  protected override _setBasePoint(left: Vec3, _bottom: Vec3): void {
    // BricsCAD does not support vertical attached leaders
    this.context.base_point = left;
  }
}

// PORT: the HorizontalConnection / VerticalConnection enums have overlapping
// integer values, so upstream distinguishes them by Python `isinstance`. TS enum
// members are plain numbers; `quickLeader` callers pass a member of one enum, so
// membership is decided by value range (0, 9, 10 are the VerticalConnection
// values; only 9 and 10 are unambiguous, `by_style` 0 collides with
// HorizontalConnection.top_of_top_line). Default `quickLeader` uses a horizontal
// member, and vertical usage passes `center`/`center_overline`.
function isVerticalConnection(
  value: HorizontalConnection | VerticalConnection,
): boolean {
  return value === VerticalConnection.center || value === VerticalConnection.center_overline;
}
