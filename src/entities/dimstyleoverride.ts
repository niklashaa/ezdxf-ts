// Copyright (c) 2019-2023 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dimstyleoverride.py — `DimStyleOverride`, the XDATA-based
// per-DIMENSION override machinery. It reads the base DIMSTYLE table entry plus the
// ACAD:DSTYLE XDATA override dict and exposes typed helpers (arrows, text
// alignment, tolerance/limits, text/dimension/extension line formatting, user text
// location) that write into the override dict, plus commit()/render(). See
// CONVENTIONS.md and docs/PLAN_PHASE5.md (wave W-F).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `dimstyle_attribs` (the override dict) is a `Map<string, unknown>`; Python
//   dict operations map to Map operations (`in` → has, `del` → delete, `.update`
//   → set-loop, `len(...)` → .size). Besides the DXF DIMSTYLE attributes it also
//   holds ezdxf-only rendering keys (`user_location`, `relative_user_location`,
//   `text_shift_h`, `text_shift_v`) that are filtered out again by
//   `Dimension.set_acad_dstyle` because they are not in DXFATTRIBS.
// * `__getitem__`/`__setitem__`/`__delitem__` → `getItem`/`setItem`/`delItem`
//   (string keys, so CONVENTIONS' numeric `at()` does not apply).
// * `get_renderer` needs the dim_* render machinery (`doc.dimension_renderer`
//   dispatch → dim_base/linear/curved/…), which is not ported yet — it throws
//   "PORT: needs render dim machinery, W-F2". `render()` is ported faithfully;
//   its first statement is `getRenderer()`, so it currently throws transitively.
//   The W-F2 agent only needs to wire `getRenderer`.
// * `Drawing` / `DimStyle` / `Dimension` / `UCS` are typed against structural
//   interfaces or type-only imports to keep this module a leaf at eval time
//   (dimension.ts imports `DimStyleOverride` as a value for `override()`; the
//   reverse edge here is type-only).
// ============================================================================

import { MTextLineAlignment } from "../enums.js";
import {
  DXF12,
  DIMJUST,
  DIMTAD,
  DIMZIN_SUPPRESSES_LEADING_ZEROS,
  DIMZIN_SUPPRESSES_TRAILING_ZEROS,
  DXFAttributeError,
} from "../lldxf/const.js";
import { Vec3 } from "../math/index.js";
import type { UVec, UCS } from "../math/index.js";
import { ARROWS } from "../render/arrows.js";
import type { Dimension } from "./dimension.js";
import type { DimStyle } from "./dimstyle.js";

// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like the other ported
// modules; no ported test observes log output.
// (kept for parity, presently unused)

// PORT: structural view of the (phase-6) xref Registry / ResourceMapper surfaces
// used by the R12 override resource helpers.
interface OverrideRegistryLike {
  addBlockName(name: string): void;
}
interface OverrideResourceMapperLike {
  getBlockName(name: string): string;
}

/** PORT: `SupportsOverride` Protocol — anything exposing `override()`. */
export interface SupportsOverride {
  override(): DimStyleOverride;
}

// PORT: structural view of the Drawing surface reached through
// `dimension.doc`. The real Drawing object satisfies this at runtime.
interface OverrideDoc {
  dxfversion: string;
  dimstyles: { get(name: string): DimStyle };
  dimensionRenderer: { dispatch(override: DimStyleOverride, ucs?: UCS): unknown };
  blocks: { newAnonymousBlock(typeChar?: string): { name: string } };
  addAcadIncompatibilityMessage(msg: string): void;
}

export class DimStyleOverride {
  dimension: Dimension;
  dimstyle: DimStyle;
  dimstyle_attribs: Map<string, unknown>;

  constructor(dimension: Dimension, override?: Map<string, unknown> | null) {
    this.dimension = dimension;
    const dim_style_name = dimension.getDxfAttrib("dimstyle", "STANDARD") as string;
    this.dimstyle = this.doc.dimstyles.get(dim_style_name);
    this.dimstyle_attribs = this.get_dstyle_dict();

    // Special ezdxf attributes beyond the DXF reference, therefore not
    // stored in the DSTYLE data. These are only rendering effects or data
    // transfer objects:
    //   user_location: Vec3 - user location override if not None
    //   relative_user_location: bool - user location override relative to
    //     dimline center if True
    //   text_shift_h: float - shift text in text direction, relative to
    //     standard text location
    //   text_shift_v: float - shift text perpendicular to text direction,
    //     relative to standard text location
    this.update(override ?? new Map());
  }

  /** Drawing object (internal API) */
  get doc(): OverrideDoc {
    return this.dimension.doc as unknown as OverrideDoc;
  }

  /** DXF version (internal API) */
  get dxfversion(): string {
    return this.doc.dxfversion;
  }

  /**
   * Get XDATA section ACAD:DSTYLE, to override DIMSTYLE attributes for this
   * DIMENSION entity. Returns a Map with DIMSTYLE attribute names as keys.
   * (internal API)
   */
  get_dstyle_dict(): Map<string, unknown> {
    return this.dimension.get_acad_dstyle(this.dimstyle);
  }

  /**
   * Returns DIMSTYLE `attribute` from override dict `dimstyle_attribs` or base
   * `DimStyle`.
   *
   * Returns `default` value for attributes not supported by DXF R12. This is a
   * hack to use the same algorithm to render DXF R2000 and DXF R12 DIMENSION
   * entities. But the DXF R2000 attributes are not stored in the DXF R12 file!
   * This method does not catch invalid attribute names!
   */
  get(attribute: string, def: unknown = null): unknown {
    let result: unknown;
    if (this.dimstyle_attribs.has(attribute)) {
      result = this.dimstyle_attribs.get(attribute);
    } else {
      try {
        result = this.dimstyle.getDxfAttrib(attribute, def);
      } catch (e) {
        if (e instanceof DXFAttributeError) {
          result = def;
        } else {
          throw e;
        }
      }
    }
    return result;
  }

  /**
   * Returns DIMSTYLE `attribute` from override dict `dimstyle_attribs` and
   * removes this `attribute` from the override dict.
   */
  pop(attribute: string, def: unknown = null): unknown {
    const value = this.get(attribute, def);
    // delete just from override dict
    this.delItem(attribute);
    return value;
  }

  /** Update override dict `dimstyle_attribs`. */
  update(attribs: Map<string, unknown>): void {
    for (const [key, value] of attribs) {
      this.dimstyle_attribs.set(key, value);
    }
  }

  /** PORT: `__getitem__` — returns DIMSTYLE attribute `key`, see also `get`. */
  getItem(key: string): unknown {
    return this.get(key);
  }

  /** PORT: `__setitem__` — set DIMSTYLE attribute `key` in `dimstyle_attribs`. */
  setItem(key: string, value: unknown): void {
    this.dimstyle_attribs.set(key, value);
  }

  /**
   * PORT: `__delitem__` — deletes DIMSTYLE attribute `key` from
   * `dimstyle_attribs`, ignores missing keys silently.
   */
  delItem(key: string): void {
    this.dimstyle_attribs.delete(key);
  }

  register_resources_r12(registry: OverrideRegistryLike): void {
    // DXF R2000+ references overridden resources by group code 1005 handles in
    // the XDATA section, which are automatically mapped by the parent class
    // DXFEntity!
    if (this.doc.dxfversion !== DXF12) {
      throw new Error("assert self.doc.dxfversion == const.DXF12");
    }
    // register arrow heads
    for (const attrib_name of ["dimblk", "dimblk1", "dimblk2", "dimldrblk"]) {
      const arrow_name = this.get(attrib_name, "") as string;
      if (arrow_name) {
        // arrow head names will be renamed like user blocks
        // e.g. "_DOT" -> "xref$0$_DOT"
        registry.addBlockName(ARROWS.blockName(arrow_name));
      }
    }
    // linetype and text style attributes are not supported by DXF R12!
  }

  map_resources_r12(copy: SupportsOverride, mapping: OverrideResourceMapperLike): void {
    // DXF R2000+ references overridden resources by group code 1005 handles in
    // the XDATA section, which are automatically mapped by the parent class
    // DXFEntity!
    if (this.doc.dxfversion !== DXF12) {
      throw new Error("assert self.doc.dxfversion == const.DXF12");
    }
    const copy_override = copy.override();
    // map arrow heads
    for (const attrib_name of ["dimblk", "dimblk1", "dimblk2", "dimldrblk"]) {
      const arrow_name = this.get(attrib_name, "") as string;
      if (arrow_name) {
        const block_name = mapping.getBlockName(ARROWS.blockName(arrow_name));
        copy_override.setItem(attrib_name, ARROWS.arrowName(block_name));
      }
    }
    copy_override.commit();
    // The linetype attributes dimltype, dimltex1 and dimltex2 and the text
    // style attribute dimtxsty are not supported by DXF R12!
    //
    // Weird behavior for DXF R12 detected: BricsCAD writes the handles of
    // overridden linetype- and text style attributes into the ACAD-DSTYLE
    // dictionary like for DXF R2000+, but exports the table entries without
    // handles. Ezdxf cannot remap these handles!
  }

  /**
   * Writes overridden DIMSTYLE attributes into the ACAD:DSTYLE section of the
   * XDATA of the DIMENSION entity.
   */
  commit(): void {
    this.dimension.set_acad_dstyle(this.dimstyle_attribs);
  }

  /**
   * Set arrows or user defined blocks and disable oblique stroke as tick.
   *
   * @param blk defines both arrows at once as name str or user defined block
   * @param blk1 defines left arrow as name str or as user defined block
   * @param blk2 defines right arrow as name str or as user defined block
   * @param ldrblk defines leader arrow as name str or as user defined block
   * @param size arrow size in drawing units
   */
  set_arrows(
    blk?: string | null,
    blk1?: string | null,
    blk2?: string | null,
    ldrblk?: string | null,
    size?: number | null,
  ): void {
    const set_arrow = (dimvar: string, name: string): void => {
      this.dimstyle_attribs.set(dimvar, name);
    };
    if (size != null) {
      this.dimstyle_attribs.set("dimasz", size);
    }
    if (blk != null) {
      set_arrow("dimblk", blk);
      this.dimstyle_attribs.set("dimsah", 0);
      this.dimstyle_attribs.set("dimtsz", 0.0); // use arrows
    }
    if (blk1 != null) {
      set_arrow("dimblk1", blk1);
      this.dimstyle_attribs.set("dimsah", 1);
      this.dimstyle_attribs.set("dimtsz", 0.0); // use arrows
    }
    if (blk2 != null) {
      set_arrow("dimblk2", blk2);
      this.dimstyle_attribs.set("dimsah", 1);
      this.dimstyle_attribs.set("dimtsz", 0.0); // use arrows
    }
    if (ldrblk != null) {
      set_arrow("dimldrblk", ldrblk);
    }
  }

  /** Get arrow names as strings like 'ARCHTICK' as tuple (dimblk1, dimblk2). */
  get_arrow_names(): [string, string] {
    const dimtsz = this.get("dimtsz", 0) as number;
    let blk1 = "";
    let blk2 = "";
    if (dimtsz === 0.0) {
      if (Boolean(this.get("dimsah"))) {
        blk1 = this.get("dimblk1", "") as string;
        blk2 = this.get("dimblk2", "") as string;
      } else {
        const blk = this.get("dimblk", "") as string;
        blk1 = blk;
        blk2 = blk;
      }
    }
    return [blk1, blk2];
  }

  get_decimal_separator(): string {
    const dimdsep = this.get("dimdsep", 0) as number;
    return dimdsep === 0 ? "," : String.fromCharCode(dimdsep);
  }

  /**
   * Use oblique stroke as tick, disables arrows.
   *
   * @param size arrow size in drawing units
   */
  set_tick(size = 1): void {
    this.dimstyle_attribs.set("dimtsz", size);
  }

  /**
   * Set measurement text alignment, `halign` defines the horizontal alignment,
   * `valign` defines the vertical alignment, `above1` and `above2` means above
   * extension line 1 or 2 and aligned with extension line.
   *
   * @param halign `left`, `right`, `center`, `above1`, `above2`, requires DXF R2000+
   * @param valign `above`, `center`, `below`
   * @param vshift vertical text shift, if `valign` is `center`; >0 shift upward,
   *   <0 shift downwards
   */
  set_text_align(
    halign?: string | null,
    valign?: string | null,
    vshift?: number | null,
  ): void {
    if (halign) {
      this.dimstyle_attribs.set("dimjust", DIMJUST[halign.toLowerCase()]);
    }
    if (valign) {
      valign = valign.toLowerCase();
      this.dimstyle_attribs.set("dimtad", DIMTAD[valign]);
      if (valign === "center" && vshift != null) {
        this.dimstyle_attribs.set("dimtvp", vshift);
      }
    }
  }

  /**
   * Set tolerance text format, upper and lower value, text height factor,
   * number of decimal places or leading and trailing zero suppression.
   */
  set_tolerance(
    upper: number,
    lower?: number | null,
    hfactor?: number | null,
    align?: MTextLineAlignment | null,
    dec?: number | null,
    leading_zeros?: boolean | null,
    trailing_zeros?: boolean | null,
  ): void {
    this.dimstyle_attribs.set("dimtol", 1);
    this.dimstyle_attribs.set("dimlim", 0);
    this.dimstyle_attribs.set("dimtp", upper);
    if (lower != null) {
      this.dimstyle_attribs.set("dimtm", lower);
    } else {
      this.dimstyle_attribs.set("dimtm", upper);
    }
    if (hfactor != null) {
      this.dimstyle_attribs.set("dimtfac", hfactor);
    }
    if (align != null) {
      this.dimstyle_attribs.set("dimtolj", align as number);
    }
    if (dec != null) {
      this.dimstyle_attribs.set("dimtdec", dec);
    }

    // Works only with decimal dimensions not inch and feet, US user set dimzin
    // directly
    if (leading_zeros != null || trailing_zeros != null) {
      let dimtzin = 0;
      if (leading_zeros === false) {
        dimtzin = DIMZIN_SUPPRESSES_LEADING_ZEROS;
      }
      if (trailing_zeros === false) {
        dimtzin += DIMZIN_SUPPRESSES_TRAILING_ZEROS;
      }
      this.dimstyle_attribs.set("dimtzin", dimtzin);
    }
  }

  /**
   * Set limits text format, upper and lower limit values, text height factor,
   * number of decimal places or leading and trailing zero suppression.
   */
  set_limits(
    upper: number,
    lower: number,
    hfactor?: number | null,
    dec?: number | null,
    leading_zeros?: boolean | null,
    trailing_zeros?: boolean | null,
  ): void {
    // exclusive limits
    this.dimstyle_attribs.set("dimlim", 1);
    this.dimstyle_attribs.set("dimtol", 0);
    this.dimstyle_attribs.set("dimtp", upper);
    this.dimstyle_attribs.set("dimtm", lower);
    if (hfactor != null) {
      this.dimstyle_attribs.set("dimtfac", hfactor);
    }

    // Works only with decimal dimensions not inch and feet, US user set dimzin
    // directly.
    if (leading_zeros != null || trailing_zeros != null) {
      let dimtzin = 0;
      if (leading_zeros === false) {
        dimtzin = DIMZIN_SUPPRESSES_LEADING_ZEROS;
      }
      if (trailing_zeros === false) {
        dimtzin += DIMZIN_SUPPRESSES_TRAILING_ZEROS;
      }
      this.dimstyle_attribs.set("dimtzin", dimtzin);
    }

    if (dec != null) {
      this.dimstyle_attribs.set("dimtdec", dec);
    }
  }

  /**
   * Set dimension text format, like prefix and postfix string, rounding rule
   * and number of decimal places.
   */
  set_text_format(
    prefix = "",
    postfix = "",
    rnd?: number | null,
    dec?: number | null,
    sep?: string | null,
    leading_zeros?: boolean | null,
    trailing_zeros?: boolean | null,
  ): void {
    if (prefix || postfix) {
      this.dimstyle_attribs.set("dimpost", prefix + "<>" + postfix);
    }
    if (rnd != null) {
      this.dimstyle_attribs.set("dimrnd", rnd);
    }
    if (dec != null) {
      this.dimstyle_attribs.set("dimdec", dec);
    }
    if (sep != null) {
      this.dimstyle_attribs.set("dimdsep", sep.charCodeAt(0));
    }
    // Works only with decimal dimensions not inch and feet, US user set dimzin
    // directly.
    if (leading_zeros != null || trailing_zeros != null) {
      let dimzin = 0;
      if (leading_zeros === false) {
        dimzin = DIMZIN_SUPPRESSES_LEADING_ZEROS;
      }
      if (trailing_zeros === false) {
        dimzin += DIMZIN_SUPPRESSES_TRAILING_ZEROS;
      }
      this.dimstyle_attribs.set("dimzin", dimzin);
    }
  }

  /**
   * Set dimension line properties.
   */
  set_dimline_format(
    color?: number | null,
    linetype?: string | null,
    lineweight?: number | null,
    extension?: number | null,
    disable1?: boolean | null,
    disable2?: boolean | null,
  ): void {
    if (color != null) {
      this.dimstyle_attribs.set("dimclrd", color);
    }
    if (linetype != null) {
      this.dimstyle_attribs.set("dimltype", linetype);
    }
    if (lineweight != null) {
      this.dimstyle_attribs.set("dimlwd", lineweight);
    }
    if (extension != null) {
      this.dimstyle_attribs.set("dimdle", extension);
    }
    if (disable1 != null) {
      this.dimstyle_attribs.set("dimsd1", disable1);
    }
    if (disable2 != null) {
      this.dimstyle_attribs.set("dimsd2", disable2);
    }
  }

  /**
   * Set common extension line attributes.
   */
  set_extline_format(
    color?: number | null,
    lineweight?: number | null,
    extension?: number | null,
    offset?: number | null,
    fixed_length?: number | null,
  ): void {
    if (color != null) {
      this.dimstyle_attribs.set("dimclre", color);
    }
    if (lineweight != null) {
      this.dimstyle_attribs.set("dimlwe", lineweight);
    }
    if (extension != null) {
      this.dimstyle_attribs.set("dimexe", extension);
    }
    if (offset != null) {
      this.dimstyle_attribs.set("dimexo", offset);
    }
    if (fixed_length != null) {
      this.dimstyle_attribs.set("dimfxlon", 1);
      this.dimstyle_attribs.set("dimfxl", fixed_length);
    }
  }

  /**
   * Set attributes of the first extension line.
   */
  set_extline1(linetype?: string | null, disable = false): void {
    if (linetype != null) {
      this.dimstyle_attribs.set("dimltex1", linetype);
    }
    if (disable) {
      this.dimstyle_attribs.set("dimse1", 1);
    }
  }

  /**
   * Set attributes of the second extension line.
   */
  set_extline2(linetype?: string | null, disable = false): void {
    if (linetype != null) {
      this.dimstyle_attribs.set("dimltex2", linetype);
    }
    if (disable) {
      this.dimstyle_attribs.set("dimse2", 1);
    }
  }

  /**
   * Set dimension text.
   *
   * - `text` = " " to suppress dimension text
   * - `text` = "" or "<>" to use measured distance as dimension text
   * - otherwise display `text` literally
   */
  set_text(text = "<>"): void {
    this.dimension.dxf.text = text;
  }

  /**
   * Set relative text movement, implemented as user location override without
   * leader.
   *
   * @param dh shift text in text direction
   * @param dv shift text perpendicular to text direction
   */
  shift_text(dh: number, dv: number): void {
    this.dimstyle_attribs.set("text_shift_h", dh);
    this.dimstyle_attribs.set("text_shift_v", dv);
  }

  /**
   * Set text location by user, special version for linear dimensions, behaves
   * for other dimension types like `user_location_override`.
   *
   * @param location user defined text location
   * @param leader create leader from text to dimension line
   * @param relative `location` is relative to default location.
   */
  set_location(location: UVec, leader = false, relative = false): void {
    this.user_location_override(location);
    const linear = this.dimension.dimtype < 2;
    const curved = [2, 5, 8].includes(this.dimension.dimtype);
    if (linear || curved) {
      this.dimstyle_attribs.set("dimtmove", leader ? 1 : 2);
      this.dimstyle_attribs.set("relative_user_location", relative);
    }
  }

  /**
   * Set text location by user, `location` is relative to the origin of the UCS
   * defined in the `render` method or WCS if the `ucs` argument is `None`.
   */
  user_location_override(location: UVec): void {
    this.dimension.setFlagState(this.dimension.USER_LOCATION_OVERRIDE, true, "dimtype");
    this.dimstyle_attribs.set("user_location", new Vec3(location));
  }

  /** Get designated DIMENSION renderer. (internal API) */
  get_renderer(_ucs?: UCS): unknown {
    // PORT: needs render dim machinery, W-F2. The W-F2 agent replaces this body
    // with: `return this.doc.dimensionRenderer.dispatch(this, ucs);`
    throw new Error("PORT: needs render dim machinery, W-F2");
  }

  /**
   * Starts the dimension line rendering process and also writes overridden
   * dimension style attributes into the DSTYLE XDATA section. The rendering
   * process "draws" the graphical representation of the DIMENSION entity as DXF
   * primitives (TEXT, LINE, ARC, ...) into an anonymous content BLOCK.
   *
   * @param ucs user coordinate system
   * @param discard discard the content BLOCK created by ezdxf (works for
   *   BricsCAD; AutoCAD refuses DXF files containing DIMENSION entities without
   *   a content BLOCK)
   * @returns the rendering object of the DIMENSION entity for analytics
   */
  render(ucs?: UCS, discard = false): unknown {
    const renderer = this.get_renderer(ucs) as {
      render(block: unknown): void;
      finalize(): void;
    };
    if (discard) {
      this.doc.addAcadIncompatibilityMessage(
        "DIMENSION entity without geometry BLOCK (discard=True)",
      );
    } else {
      const block = this.doc.blocks.newAnonymousBlock("D");
      this.dimension.dxf.geometry = block.name;
      renderer.render(block);
    }
    renderer.finalize();
    if (this.dimstyle_attribs.size) {
      this.commit();
    }
    return renderer;
  }
}
