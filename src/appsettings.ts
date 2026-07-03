//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//  module to set application specific data
//
// Port of ezdxf/appsettings.py — set the HEADER "current" app settings
// ($CLAYER, $CECOLOR, …) and update the drawing extents. See CONVENTIONS.md.

import { DXFValueError } from "./lldxf/const.js";
import { isValidAciColor, isValidLineweight } from "./lldxf/validator.js";
import type { BoundingBox } from "./math/index.js";
import * as bbox from "./bboxRoot.js";
import type { EndCaps, JoinStyle } from "./enums.js";
import type { Drawing } from "./document.js";

export const CURRENT_LAYER = "$CLAYER";
export const CURRENT_COLOR = "$CECOLOR";
export const CURRENT_LINETYPE = "$CELTYPE";
export const CURRENT_LINEWEIGHT = "$CELWEIGHT";
export const CURRENT_LINETYPE_SCALE = "$CELTSCALE";
export const CURRENT_TEXTSTYLE = "$TEXTSTYLE";
export const CURRENT_DIMSTYLE = "$DIMSTYLE";
export const EXTMIN = "$EXTMIN";
export const EXTMAX = "$EXTMAX";

/** Set current layer. */
export function setCurrentLayer(doc: Drawing, name: string): void {
  if (!doc.layers.hasEntry(name)) {
    throw new DXFValueError(`undefined layer: "${name}"`);
  }
  doc.header.set(CURRENT_LAYER, name);
}

/** Set current ACI color. */
export function setCurrentColor(doc: Drawing, color: number): void {
  if (!isValidAciColor(color)) {
    throw new DXFValueError(`invalid ACI color value: "${color}"`);
  }
  doc.header.set(CURRENT_COLOR, color);
}

/** Set current linetype. */
export function setCurrentLinetype(doc: Drawing, name: string): void {
  if (!doc.linetypes.hasEntry(name)) {
    throw new DXFValueError(`undefined linetype: "${name}"`);
  }
  doc.header.set(CURRENT_LINETYPE, name);
}

/** Set current lineweight, see the lineweights reference for valid values. */
export function setCurrentLineweight(doc: Drawing, lineweight: number): void {
  if (!isValidLineweight(lineweight)) {
    throw new DXFValueError(`invalid lineweight value: "${lineweight}"`);
  }
  doc.header.set(CURRENT_LINEWEIGHT, lineweight);
}

/** Set current linetype scale. */
export function setCurrentLinetypeScale(doc: Drawing, scale: number): void {
  if (scale <= 0.0) {
    throw new DXFValueError(`invalid linetype scale: "${scale}"`);
  }
  doc.header.set(CURRENT_LINETYPE_SCALE, scale);
}

/** Set current text style. */
export function setCurrentTextstyle(doc: Drawing, name: string): void {
  if (!doc.styles.hasEntry(name)) {
    throw new DXFValueError(`undefined textstyle: "${name}"`);
  }
  doc.header.set(CURRENT_TEXTSTYLE, name);
}

/** Set current dimstyle. */
export function setCurrentDimstyle(doc: Drawing, name: string): void {
  if (!doc.dimstyles.hasEntry(name)) {
    throw new DXFValueError(`undefined dimstyle: "${name}"`);
  }
  doc.header.set(CURRENT_DIMSTYLE, name);
}

/** Set current dimstyle and copy all dimstyle attributes to the HEADER section. */
export function setCurrentDimstyleAttribs(doc: Drawing, name: string): void {
  setCurrentDimstyle(doc, name);
  const dimstyle = doc.dimstyles.get(name);
  dimstyle.copyToHeader(doc);
}

/**
 * Restore the UCS settings in the HEADER section to the WCS and reset all active
 * viewports to the WCS.
 */
export function restoreWcs(doc: Drawing): void {
  doc.header.resetWcs();
  for (const vport of doc.viewports.getConfig("*Active")) {
    vport.resetWcs();
  }
}

/**
 * Calculate the extents of the model space, update the HEADER variables $EXTMIN
 * and $EXTMAX and return the result as a `BoundingBox`. Uses the `bbox` module,
 * which is neither fast nor accurate for text and ignores all ACIS based
 * entities.
 */
export function updateExtents(doc: Drawing): BoundingBox {
  const msp = doc.modelspace();
  const extents = bbox.extents(msp, { fast: true });
  if (extents.hasData) {
    msp.dxf.set("extmin", extents.extmin);
    msp.dxf.set("extmax", extents.extmax);
    doc.header.set(EXTMIN, extents.extmin);
    doc.header.set(EXTMAX, extents.extmax);
  }
  return extents;
}

/**
 * The CAD application or DXF viewer should show lines and curves with
 * "thickness" (lineweight) if `state` is `true`.
 */
export function showLineweight(doc: Drawing, state = true): void {
  doc.header.set("$LWDISPLAY", Number(state));
}

/**
 * Set the style of end caps and joints for linear entities when displaying line
 * weights. These settings only affect objects created afterwards.
 */
export function setLineweightDisplayStyle(
  doc: Drawing,
  endCaps: EndCaps,
  joinStyle: JoinStyle,
): void {
  doc.header.set("$ENDCAPS", Number(endCaps));
  doc.header.set("$JOINSTYLE", Number(joinStyle));
}
