// Copyright (c) 2010-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/addons/mtextsurrogate.py

import {
  MTextEntityAlignment,
  MAP_MTEXT_ALIGN_TO_FLAGS,
} from "../enums.js";
import * as const_ from "../lldxf/const.js";
import { Vec3, type UVec } from "../math/index.js";
import { SubscriptAttributes } from "./mixins.js";
import { pyRound } from "../python.js";

const TOP_ALIGN = new Set<MTextEntityAlignment>([
  MTextEntityAlignment.TOP_LEFT,
  MTextEntityAlignment.TOP_RIGHT,
  MTextEntityAlignment.TOP_CENTER,
]);
const MIDDLE_ALIGN = new Set<MTextEntityAlignment>([
  MTextEntityAlignment.MIDDLE_LEFT,
  MTextEntityAlignment.MIDDLE_CENTER,
  MTextEntityAlignment.MIDDLE_RIGHT,
]);

export enum Mirror {
  NONE = 0,
  MIRROR_X = 2,
  MIRROR_Y = 4,
}

/**
 * Minimal layout protocol used by {@link MTextSurrogate.render} — any layout
 * (modelspace, paperspace, block) exposes `addText`. PORT: `GenericLayoutType`.
 */
export interface TextLayout {
  addText(
    text: string,
    opts: { dxfattribs?: Record<string, unknown> },
  ): unknown;
}

/**
 * MTEXT surrogate for DXF R12 build up by TEXT Entities. This add-on was
 * added to simplify the transition from `dxfwrite` to `ezdxf`.
 *
 * The rich-text formatting capabilities for the regular MTEXT entity are not
 * supported, if these features are required use the regular MTEXT entity and
 * the `MTextExplode` add-on to explode the MTEXT entity into DXF primitives.
 *
 * The align-point is always the insert-point, there is no need for a second
 * align-point because the horizontal alignments FIT, ALIGN, BASELINE_MIDDLE
 * are not supported.
 */
export class MTextSurrogate extends SubscriptAttributes {
  static readonly MIRROR_NONE = Mirror.NONE;
  static readonly MIRROR_X = Mirror.MIRROR_X;
  static readonly MIRROR_Y = Mirror.MIRROR_Y;

  content: string[];
  insert: Vec3;
  line_spacing: number;
  align: MTextEntityAlignment;
  char_height: number;
  style: string;
  oblique: number;
  rotation: number;
  width_factor: number;
  mirror: number; // renamed to text_generation_flag in ezdxf
  layer: string;
  color: number;

  /**
   * @param text content as string
   * @param insert insert location in drawing units
   * @param opts.line_spacing line spacing in percent of height, 1.5 = 150%
   * @param opts.align text alignment as `MTextEntityAlignment`
   * @param opts.char_height text height in drawing units
   * @param opts.style `Textstyle` name as string
   * @param opts.oblique oblique angle in degrees, where 0 is vertical
   * @param opts.rotation text rotation angle in degrees
   * @param opts.width_factor text width factor
   * @param opts.mirror `Mirror.MIRROR_X`/`Mirror.MIRROR_Y`
   * @param opts.layer layer name as string
   * @param opts.color ACI color
   */
  constructor(
    text: string,
    insert: UVec,
    opts: {
      line_spacing?: number;
      align?: MTextEntityAlignment;
      char_height?: number;
      style?: string;
      oblique?: number;
      rotation?: number;
      width_factor?: number;
      mirror?: Mirror | number;
      layer?: string;
      color?: number;
    } = {},
  ) {
    super();
    this.content = text.split("\n");
    this.insert = new Vec3(insert);
    this.line_spacing = opts.line_spacing ?? 1.5;
    const align = opts.align ?? MTextEntityAlignment.TOP_LEFT;
    this.align = align;
    this.char_height = opts.char_height ?? 1.0;
    this.style = String(opts.style ?? "STANDARD");
    this.oblique = opts.oblique ?? 0.0; // in degree
    this.rotation = opts.rotation ?? 0.0; // in degree
    this.width_factor = opts.width_factor ?? 1.0;
    this.mirror = Math.trunc(opts.mirror ?? Mirror.NONE);
    this.layer = String(opts.layer ?? "0");
    this.color = Math.trunc(opts.color ?? const_.BYLAYER);
  }

  /** Absolute line spacing in drawing units. */
  get line_height(): number {
    return this.char_height * this.line_spacing;
  }

  /**
   * Render the multi-line content as separated TEXT entities into the given
   * `layout` instance.
   */
  render(layout: TextLayout): void {
    const text_lines = this.content;
    if (text_lines.length > 1) {
      if (this.mirror & const_.MIRROR_Y) {
        text_lines.reverse();
      }
      for (let line_number = 0; line_number < text_lines.length; line_number++) {
        const align_point = this._get_align_point(line_number);
        layout.addText(text_lines[line_number]!, {
          dxfattribs: this._dxfattribs(align_point),
        });
      }
    } else if (text_lines.length === 1) {
      layout.addText(text_lines[0]!, {
        dxfattribs: this._dxfattribs(this.insert),
      });
    }
  }

  /** Calculate the align-point depending on the line number. */
  private _get_align_point(line_number: number): Vec3 {
    const x = this.insert.x;
    let y = this.insert.y;
    const z = this.insert.z;
    // rotation not respected

    if (TOP_ALIGN.has(this.align)) {
      y -= line_number * this.line_height;
    } else if (MIDDLE_ALIGN.has(this.align)) {
      const y0 = line_number * this.line_height;
      const full_height = (this.content.length - 1) * this.line_height;
      y += full_height / 2 - y0;
    } else {
      // BOTTOM ALIGN
      y += (this.content.length - 1 - line_number) * this.line_height;
    }
    return this._rotate(new Vec3(x, y, z));
  }

  /** Rotate `alignpoint` around insert-point about rotation degrees. */
  private _rotate(alignpoint: Vec3): Vec3 {
    const dx = alignpoint.x - this.insert.x;
    const dy = alignpoint.y - this.insert.y;
    const beta = (this.rotation * Math.PI) / 180;
    const x = this.insert.x + dx * Math.cos(beta) - dy * Math.sin(beta);
    const y = this.insert.y + dy * Math.cos(beta) + dx * Math.sin(beta);
    return new Vec3(pyRound(x, 6), pyRound(y, 6), alignpoint.z);
  }

  /** Build keyword arguments for TEXT entity creation. */
  private _dxfattribs(align_point: Vec3): Record<string, unknown> {
    const [halign, valign] = MAP_MTEXT_ALIGN_TO_FLAGS.get(this.align)!;
    return {
      insert: align_point,
      align_point: align_point,
      layer: this.layer,
      color: this.color,
      style: this.style,
      height: this.char_height,
      width: this.width_factor,
      text_generation_flag: this.mirror,
      rotation: this.rotation,
      oblique: this.oblique,
      halign,
      valign,
    };
  }
}
