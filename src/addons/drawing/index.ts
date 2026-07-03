// Port of upstream/src/ezdxf/addons/drawing/__init__.py
// Copyright (c) 2020-2021, Matthew Broadway
// License: MIT License
//
// The drawing add-on: decomposes DXF entities into graphic primitives and
// renders them onto pluggable backends (SVG, DXF, JSON, recorder). See
// CONVENTIONS.md.
//
// PORT deviations from upstream:
// - Foreign-runtime backends are NOT ported: matplotlib.py, pyqt.py,
//   pymupdf.py, qtviewer.py (Matplotlib/Qt/MuPDF), and the hpgl2 output backend
//   (hpgl2.py — owned by the hpgl2 addon).
// - Image rendering (PIL) and HATCH pattern rendering (render/hatching) are
//   deferred; see notes in frontend.ts / pipeline.ts.
export { Frontend, UniversalFrontend } from "./frontend.js";
export {
  Properties,
  BackendProperties,
  LayerProperties,
  LayoutProperties,
  RenderContext,
  Filling,
  layerKey,
  isValidColor,
  isDarkColor,
  rgbToHex,
  hexToRgb,
  setColorAlpha,
  setLayersState,
  MODEL_SPACE_BG_COLOR,
  PAPER_SPACE_BG_COLOR,
  VIEWPORT_COLOR,
  OLE2FRAME_COLOR,
} from "./properties.js";

export * as config from "./config.js";
export * as backend from "./backend.js";
export * as debugBackend from "./debugBackend.js";
export * as pipeline from "./pipeline.js";
export * as recorder from "./recorder.js";
export * as layout from "./layout.js";
export * as svg from "./svg.js";
export * as dxf from "./dxf.js";
export * as json from "./json.js";
export * as text from "./text.js";
export { DXFGraphicProxy } from "./gfxproxy.js";
export { TextRenderer as AbstractTextRenderer } from "./textRenderer.js";
export { UnifiedTextRenderer } from "./unifiedTextRenderer.js";

// Re-export the Configuration and the policy enums at the top level for
// convenience (mirrors the frequently used `Configuration` import).
export {
  Configuration,
  LinePolicy,
  ProxyGraphicPolicy,
  HatchPolicy,
  LineweightPolicy,
  ColorPolicy,
  BackgroundPolicy,
  TextPolicy,
  ImagePolicy,
} from "./config.js";
