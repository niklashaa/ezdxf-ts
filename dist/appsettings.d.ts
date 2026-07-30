import type { BoundingBox } from "./math/index.js";
import type { EndCaps, JoinStyle } from "./enums.js";
import type { Drawing } from "./document.js";
export declare const CURRENT_LAYER = "$CLAYER";
export declare const CURRENT_COLOR = "$CECOLOR";
export declare const CURRENT_LINETYPE = "$CELTYPE";
export declare const CURRENT_LINEWEIGHT = "$CELWEIGHT";
export declare const CURRENT_LINETYPE_SCALE = "$CELTSCALE";
export declare const CURRENT_TEXTSTYLE = "$TEXTSTYLE";
export declare const CURRENT_DIMSTYLE = "$DIMSTYLE";
export declare const EXTMIN = "$EXTMIN";
export declare const EXTMAX = "$EXTMAX";
/** Set current layer. */
export declare function setCurrentLayer(doc: Drawing, name: string): void;
/** Set current ACI color. */
export declare function setCurrentColor(doc: Drawing, color: number): void;
/** Set current linetype. */
export declare function setCurrentLinetype(doc: Drawing, name: string): void;
/** Set current lineweight, see the lineweights reference for valid values. */
export declare function setCurrentLineweight(doc: Drawing, lineweight: number): void;
/** Set current linetype scale. */
export declare function setCurrentLinetypeScale(doc: Drawing, scale: number): void;
/** Set current text style. */
export declare function setCurrentTextstyle(doc: Drawing, name: string): void;
/** Set current dimstyle. */
export declare function setCurrentDimstyle(doc: Drawing, name: string): void;
/** Set current dimstyle and copy all dimstyle attributes to the HEADER section. */
export declare function setCurrentDimstyleAttribs(doc: Drawing, name: string): void;
/**
 * Restore the UCS settings in the HEADER section to the WCS and reset all active
 * viewports to the WCS.
 */
export declare function restoreWcs(doc: Drawing): void;
/**
 * Calculate the extents of the model space, update the HEADER variables $EXTMIN
 * and $EXTMAX and return the result as a `BoundingBox`. Uses the `bbox` module,
 * which is neither fast nor accurate for text and ignores all ACIS based
 * entities.
 */
export declare function updateExtents(doc: Drawing): BoundingBox;
/**
 * The CAD application or DXF viewer should show lines and curves with
 * "thickness" (lineweight) if `state` is `true`.
 */
export declare function showLineweight(doc: Drawing, state?: boolean): void;
/**
 * Set the style of end caps and joints for linear entities when displaying line
 * weights. These settings only affect objects created afterwards.
 */
export declare function setLineweightDisplayStyle(doc: Drawing, endCaps: EndCaps, joinStyle: JoinStyle): void;
