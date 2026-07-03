// Copyright (c) 2016-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/tools/standards.py — the `setup_drawing` family that installs
// the default linetypes, text styles, dimension styles and visual styles into a
// new document. See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * The large data tables (ANSI linetype patterns, the 25 VISUALSTYLE
//   definitions, PAGE_SIZES) are machine-extracted from upstream into
//   `_standardsData.ts`. The R2013 VISUALSTYLE xdata is stored there as compact
//   `[group-code, value]` pairs; this module rebuilds the `Tags`/`DXFTag`
//   objects at setup time (upstream stores ready-made `Tags` literals —
//   behaviourally identical).
// * `ezdxf._options.default_dimension_text_style` is an INI-backed option that
//   was not ported; its literal default is inlined here as
//   `DEFAULT_DIMENSION_TEXT_STYLE` (same value used in render/dimBase.ts).
// * `logging` calls are modelled as no-ops, matching the other ported modules.

import { DXF2013 } from "../lldxf/const.js";
import { ARROWS } from "../render/arrows.js";
import { DXFTag } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
import { pyRound } from "../python.js";
import type { Drawing } from "../document.js";
import type { DimStyle } from "../entities/dimstyle.js";
import type { VisualStyle } from "../entities/visualstyle.js";
import {
  ANSI_LINE_TYPES,
  VISUAL_STYLES_R2000,
  VISUAL_STYLES_R2013,
  type LTypeDef,
} from "./_standardsData.js";

export { ANSI_LINE_TYPES, PAGE_SIZES } from "./_standardsData.js";
export type { LTypeDef } from "./_standardsData.js";

// PORT: no ported test observes log output; modelled as a no-op.
const logger = {
  debug(_msg: string): void {},
};

// PORT: inlined literal of `ezdxf._options.default_dimension_text_style`.
const DEFAULT_DIMENSION_TEXT_STYLE = "OpenSansCondensed-Light";

export const ISO_LTYPE_FACTOR = 2.54;

/**
 * Setup default linetypes, text styles or dimension styles.
 *
 * @param topics "all" or `true` to setup everything, or a list of strings:
 *   - "linetypes": setup linetypes
 *   - "styles": setup text styles
 *   - "dimstyles[:all|metric|us]": setup dimension styles (us not implemented)
 *   - "visualstyles": setup 25 standard visual styles
 */
export function setupDrawing(
  doc: Drawing,
  topics: string | boolean | readonly string[] = "all",
): void {
  if (!topics) {
    // topics is null, false or ""
    return;
  }

  let setupAll: boolean;
  let topicList: string[];
  if (topics === "all" || topics === true) {
    setupAll = true;
    topicList = [];
  } else {
    setupAll = false;
    if (typeof topics === "string") {
      topicList = [topics.toLowerCase()];
    } else {
      topicList = topics.map((t) => t.toLowerCase());
    }
  }

  const getToken = (name: string): string[] => {
    for (const t of topicList) {
      const token = t.split(":");
      if (token[0] === name) {
        return token;
      }
    }
    return [];
  };

  if (setupAll || topicList.includes("linetypes")) {
    setupLinetypes(doc);
  }

  if (setupAll || topicList.includes("styles")) {
    setupStyles(doc);
  }

  if (setupAll || topicList.includes("visualstyles")) {
    setupVisualStyles(doc);
  }

  const dimstyles = getToken("dimstyles");
  if (setupAll || dimstyles.length) {
    const domain = dimstyles.length === 2 ? dimstyles[1] : "all";
    setupDimstyles(doc, domain);
  }
}

export function setupLinetypes(doc: Drawing): void {
  let measurement = 1;
  if (doc) {
    measurement = doc.header.get("$MEASUREMENT", measurement) as number;
  }
  const factor = measurement ? ISO_LTYPE_FACTOR : 1.0;
  for (const [name, desc, pattern] of linetypes(factor)) {
    if (doc.linetypes.hasEntry(name)) {
      continue;
    }
    doc.linetypes.new(name, {
      description: desc,
      pattern: pattern,
    });
  }
}

export function setupStyles(doc: Drawing): void {
  doc.header.set("$TEXTSTYLE", "OpenSans");
  for (const [name, font] of styles()) {
    if (doc.styles.hasEntry(name)) {
      continue;
    }
    doc.styles.new(name, {
      font: font,
    });
  }
}

export function setupDimstyles(doc: Drawing, domain: string = "all"): void {
  setupStyles(doc);
  const ezdxfDimstyle = setupDimstyle(doc, "EZ_M_100_H25_CM", {
    style: DEFAULT_DIMENSION_TEXT_STYLE,
    blk: ARROWS.architectural_tick,
    name: "EZDXF",
  });
  ezdxfDimstyle.dxf.dimasz = (ezdxfDimstyle.dxf.dimasz as number) * 0.7; // smaller arch ticks
  doc.header.set("$DIMSTYLE", "EZDXF");
  ezdxfDimstyle.copyToHeader(doc);

  if (domain === "metric" || domain === "all") {
    setupDimstyle(doc, "EZ_M_100_H25_CM", {
      style: DEFAULT_DIMENSION_TEXT_STYLE,
    });
    setupDimstyle(doc, "EZ_M_50_H25_CM", {
      style: DEFAULT_DIMENSION_TEXT_STYLE,
    });
    setupDimstyle(doc, "EZ_M_25_H25_CM", {
      style: DEFAULT_DIMENSION_TEXT_STYLE,
    });
    setupDimstyle(doc, "EZ_M_20_H25_CM", {
      style: DEFAULT_DIMENSION_TEXT_STYLE,
    });
    setupDimstyle(doc, "EZ_M_10_H25_CM", {
      style: DEFAULT_DIMENSION_TEXT_STYLE,
    });
    setupDimstyle(doc, "EZ_M_5_H25_CM", { style: DEFAULT_DIMENSION_TEXT_STYLE });
    setupDimstyle(doc, "EZ_M_1_H25_CM", { style: DEFAULT_DIMENSION_TEXT_STYLE });
  } else if (domain === "us" || domain === "all") {
    // us not implemented
  }
  if (domain === "radius" || domain === "all") {
    const ezRadius = doc.dimstyles.duplicateEntry("EZDXF", "EZ_RADIUS");
    ezRadius.setArrows(ARROWS.closed_blank);
    ezRadius.dxf.dimasz = 0.25; // set arrow size
    ezRadius.dxf.dimtofl = 0; // force dimension line if text outside
    ezRadius.dxf.dimcen = 0; // size of center mark, 0=disable, >0=draw mark, <0=draw lines
    // dimtmove: use leader, is the best setting for text outside to preserves
    // appearance of DIMENSION entity, if editing DIMENSION afterwards in
    // BricsCAD (AutoCAD)
    ezRadius.dxf.dimtmove = 1;

    const ezRadiusInside = doc.dimstyles.duplicateEntry(
      "EZ_RADIUS",
      "EZ_RADIUS_INSIDE",
    );
    // dimtmove: keep dim line with text, is the best setting for text inside
    // to preserves appearance of DIMENSION entity, if editing DIMENSION
    // afterwards in BricsCAD (AutoCAD)
    ezRadiusInside.dxf.dimtmove = 0;
    ezRadiusInside.dxf.dimtix = 1; // force text inside
    ezRadiusInside.dxf.dimatfit = 0; // required by BricsCAD (AutoCAD) to force text inside
    ezRadiusInside.dxf.dimtad = 0; // center text vertical
  }
  if (
    domain === "angular" ||
    domain === "curved" ||
    domain === "arc" ||
    domain === "all"
  ) {
    // curved dimension lines for angular and arc dimensions
    const ezAngular = doc.dimstyles.duplicateEntry("EZDXF", "EZ_CURVED");
    ezAngular.setArrows(ARROWS.closed_filled);
    ezAngular.dxf.dimasz = 0.25; // set arrow size
    ezAngular.dxf.dimtad = 1; // above
    ezAngular.dxf.dimaunit = 0; // 0=decimal deg 1=DMS 2=Grad 3=Radians
    ezAngular.dxf.dimazin = 2; // suppresses trailing zeros in decimal dimensions (for example, 12.5000 becomes 12.5)
    ezAngular.dxf.dimarcsym = 2; // disable arc symbol
  }
}

const DIMSTYLE_UNIT_FACTOR: Readonly<Record<string, number>> = {
  m: 1, // 1 drawing unit == 1 meter
  dm: 10, // 1 drawing unit == 1 decimeter
  cm: 100, // 1 drawing unit == 1 centimeter
  mm: 1000, // 1 drawing unit == 1 millimeter
};

export class DimStyleFmt {
  static readonly DIMASZ = 2.5; // in mm in paper space
  static readonly DIMTSZ = 1.25; // x2 in mm in paper space
  static readonly UNIT_FACTOR = DIMSTYLE_UNIT_FACTOR;

  readonly name: string;
  readonly drawingUnit: string;
  readonly scale: number;
  readonly height: number;
  readonly measurementUnit: string;

  constructor(fmt: string) {
    const tokens = fmt.toLowerCase().split("_");
    this.name = fmt;
    this.drawingUnit = tokens[1]!; // EZ_<M>_100_H25_CM
    this.scale = parseFloat(tokens[2]!); // EZ_M_<100>_H25_CM
    this.height = parseFloat(tokens[3]!.slice(1)) / 10.0; // EZ_M_100_H<25>_CM  # in mm
    this.measurementUnit = tokens[4]!; // EZ_M_100_H25_<CM>
  }

  get unitFactor(): number {
    return DIMSTYLE_UNIT_FACTOR[this.drawingUnit]!;
  }

  get measurementFactor(): number {
    return DIMSTYLE_UNIT_FACTOR[this.measurementUnit]!;
  }

  get textFactor(): number {
    return (this.unitFactor / DIMSTYLE_UNIT_FACTOR["mm"]!) * this.scale;
  }

  get dimlfac(): number {
    return this.measurementFactor / this.unitFactor;
  }

  get dimasz(): number {
    return DimStyleFmt.DIMASZ * this.textFactor;
  }

  get dimtsz(): number {
    return DimStyleFmt.DIMTSZ * this.textFactor;
  }

  get dimtxt(): number {
    return this.height * this.textFactor;
  }

  get dimexe(): number {
    return this.dimtxt * 1.5;
  }

  get dimexo(): number {
    return this.dimtxt / 2;
  }

  get dimdle(): number {
    return 0.25 * this.unitFactor;
  }
}

/**
 * Easy DimStyle setup. The `fmt` string defines four essential dimension
 * parameters separated by the `_` character. Tested with the metric system.
 *
 * Example: `fmt` = 'EZ_M_100_H25_CM'
 *   1. '<EZ>_M_100_H25_CM': arbitrary prefix
 *   2. 'EZ_<M>_100_H25_CM': drawing unit, valid values are 'M', 'DM', 'CM', 'MM'
 *   3. 'EZ_M_<100>_H25_CM': scale of the drawing, '100' is for 1:100
 *   4. 'EZ_M_100_<H25>_CM': text height in mm in paper space times 10, 'H25' is 2.5mm
 *   5. 'EZ_M_100_H25_<CM>': units for the measurement text, 'M', 'DM', 'CM', 'MM'
 *
 * @param style text style for measurement
 * @param blk block name of arrow head, `undefined` for oblique stroke
 * @param name dimension style name, if '', the `fmt` string is used as name
 */
export function setupDimstyle(
  doc: Drawing,
  fmt: string,
  opts: { style?: string; blk?: string; name?: string } = {},
): DimStyle {
  const style = opts.style || DEFAULT_DIMENSION_TEXT_STYLE;
  const blk = opts.blk;
  const dimStyleFmt = new DimStyleFmt(fmt);
  const name = opts.name || dimStyleFmt.name;
  if (doc.dimstyles.hasEntry(name)) {
    logger.debug(`DimStyle "${name}" already exists.`);
    return doc.dimstyles.get(name);
  }

  const dimstyle = doc.dimstyles.new(name);
  dimstyle.dxf.dimtxt = dimStyleFmt.dimtxt;
  dimstyle.dxf.dimlfac = dimStyleFmt.dimlfac; // factor for measurement; dwg in m : measurement in cm -> dimlfac=100
  dimstyle.dxf.dimgap = dimStyleFmt.dimtxt * 0.4; // gap between text and dimension line
  dimstyle.dxf.dimtad = 1; // text above dimline
  dimstyle.dxf.dimexe = dimStyleFmt.dimexe;
  dimstyle.dxf.dimexo = dimStyleFmt.dimexo;
  dimstyle.dxf.dimdle = 0; // dimension extension beyond extension lines
  dimstyle.dxf.dimtix = 0; // Draws dimension text between the extension lines even if it would ordinarily be placed outside those lines
  dimstyle.dxf.dimtih = 0; // Align text inside extension lines with dimension line; 1 = Draws text horizontally
  dimstyle.dxf.dimtoh = 0; // Align text outside of extension lines with dimension line; 1 = Draws text horizontally
  dimstyle.dxf.dimzin = 12; // Suppresses leading trailing zeros in linear dimensions
  dimstyle.dxf.dimazin = 3; // Suppresses leading + trailing zeros in angular dimensions
  dimstyle.dxf.dimdec = 2; // decimals places for linear measurements
  dimstyle.dxf.dimadec = 2; // decimals places for angle measurements
  dimstyle.dxf.dimsah = 0;
  dimstyle.dxf.dimtmove = 2; // move freely without leader
  dimstyle.dxf.dimtxsty = style; // text style
  dimstyle.dxf.dimtfac = 0.5; // tolerance text factor
  dimstyle.dxf.dimtdec = 2; // tolerance decimal places

  // user location override, controls both the text position and the
  // dimension line location, same as DXF12
  dimstyle.dxf.dimupt = 1;
  dimstyle.dxf.dimdsep = ".".charCodeAt(0);

  if (blk === undefined) {
    // oblique stroke
    dimstyle.dxf.dimtsz = dimStyleFmt.dimtsz; // tick size
    dimstyle.dxf.dimasz = dimStyleFmt.dimasz; // arrow size
  } else {
    // arrow or block
    dimstyle.setArrows(blk);
    dimstyle.dxf.dimasz = dimStyleFmt.dimasz;
  }
  return dimstyle;
}

/**
 * Creates a list of standard line types. Imperial units have a scale factor of
 * 1.0, ISO units have a scale factor of 2.54 (`ISO_LTYPE_FACTOR`).
 */
export function linetypes(scale: number = 1.0): LTypeDef[] {
  return ANSI_LINE_TYPES.map((ltype) => scaleLinetype(ltype, scale));
}

export function scaleLinetype(ltype: LTypeDef, scale: number): LTypeDef {
  const [name, patternStr, pattern] = ltype;
  return [name, patternStr, pattern.map((e) => pyRound(e * scale, 3))];
}

/** Creates a list of standard styles. */
export function styles(): ReadonlyArray<readonly [string, string]> {
  return [
    ["STANDARD", "txt"],
    ["OpenSans-Light", "OpenSans-Light.ttf"],
    ["OpenSans-Light-Italic", "OpenSans-LightItalic.ttf"],
    ["OpenSans", "OpenSans-Regular.ttf"],
    ["OpenSans-Italic", "OpenSans-Italic.ttf"],
    ["OpenSans-SemiBold", "OpenSans-SemiBold.ttf"],
    ["OpenSans-SemiBoldItalic", "OpenSans-SemiBoldItalic.ttf"],
    ["OpenSans-Bold", "OpenSans-Bold.ttf"],
    ["OpenSans-BoldItalic", "OpenSans-BoldItalic.ttf"],
    ["OpenSans-ExtraBold", "OpenSans-ExtraBold.ttf"],
    ["OpenSans-ExtraBoldItalic", "OpenSans-ExtraBoldItalic.ttf"],
    ["OpenSansCondensed-Bold", "OpenSansCondensed-Bold.ttf"],
    ["OpenSansCondensed-Light", "OpenSansCondensed-Light.ttf"],
    ["OpenSansCondensed-Italic", "OpenSansCondensed-LightItalic.ttf"],
    ["LiberationSans", "LiberationSans-Regular.ttf"],
    ["LiberationSans-Bold", "LiberationSans-Bold.ttf"],
    ["LiberationSans-BoldItalic", "LiberationSans-BoldItalic.ttf"],
    ["LiberationSans-Italic", "LiberationSans-Italic.ttf"],
    ["LiberationSerif", "LiberationSerif-Regular.ttf"],
    ["LiberationSerif-Bold", "LiberationSerif-Bold.ttf"],
    ["LiberationSerif-BoldItalic", "LiberationSerif-BoldItalic.ttf"],
    ["LiberationSerif-Italic", "LiberationSerif-Italic.ttf"],
    ["LiberationMono", "LiberationMono-Regular.ttf"],
    ["LiberationMono-Bold", "LiberationMono-Bold.ttf"],
    ["LiberationMono-BoldItalic", "LiberationMono-BoldItalic.ttf"],
    ["LiberationMono-Italic", "LiberationMono-Italic.ttf"],
  ];
}

export function setupVisualStyles(doc: Drawing): void {
  if (doc.dxfversion < DXF2013) {
    setupVisualStylesR2000(doc);
  } else {
    setupVisualStylesR2013(doc);
  }
}

function setupVisualStylesR2000(doc: Drawing): void {
  const objects = doc.objects;
  const vstyleDict = doc.rootdict.getRequiredDict("ACAD_VISUALSTYLE");
  const vstyleDictHandle = vstyleDict.dxf.handle;
  for (const vstyle of VISUAL_STYLES_R2000) {
    const attribs: Record<string, unknown> = { ...vstyle, owner: vstyleDictHandle };
    const vstyleObject = objects.addDxfObjectWithReactor(
      "VISUALSTYLE",
      attribs,
    ) as unknown as VisualStyle;
    vstyleDict.setItem(vstyleObject.dxf.description as string, vstyleObject);
  }
}

function setupVisualStylesR2013(doc: Drawing): void {
  const objects = doc.objects;
  const vstyleDict = doc.rootdict.getRequiredDict("ACAD_VISUALSTYLE");
  const vstyleDictHandle = vstyleDict.dxf.handle;
  for (const [desc, vstyle] of Object.entries(VISUAL_STYLES_R2013)) {
    const attribs: Record<string, unknown> = {
      description: vstyle.description,
      style_type: vstyle.style_type,
      unknown1: vstyle.unknown1,
      internal_use_only_flag: vstyle.internal_use_only_flag,
      owner: vstyleDictHandle,
    };
    const vstyleObject = objects.addDxfObjectWithReactor(
      "VISUALSTYLE",
      attribs,
    ) as unknown as VisualStyle;
    // PORT: rebuild the Tags object from the compact [code, value] pairs.
    vstyleObject.acad_xdata = new Tags(
      vstyle.xdata.map(([code, value]) => new DXFTag(code, value)),
    );
    vstyleDict.setItem(desc, vstyleObject);
  }
}
