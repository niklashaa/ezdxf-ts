# Deliberately-omitted upstream modules — the intentional-skip ledger

Companion to `docs/DEFERRED.md`. That file tracks work that *should* land later
(coverage debt); **this** file records upstream modules we intentionally do
**not** port, with the reason. These are out of scope for a browser-targeted,
runtime-free TypeScript port — not missing work. Paths are relative to
`upstream/src/ezdxf/` unless noted.

## Qt / desktop GUIs (no DOM/Qt in this port)

| upstream | reason |
|---|---|
| `addons/browser/` | Qt-based interactive DXF structure browser (PySide6 GUI). |
| `addons/acisbrowser/` | Qt-based ACIS SAT/SAB structure browser (GUI). |
| `addons/xqt.py` | PyQt/PySide binding shim — Qt import indirection only. |
| `addons/drawing/qtviewer.py` | Qt viewer widget for the drawing add-on. |
| `addons/drawing/pyqt.py` | PyQt `QPainter` rendering backend (Qt runtime). |
| `addons/hpgl2/viewer.py` | Qt viewer for the HPGL/2 add-on. |

## Foreign-runtime drawing backends & their I/O

| upstream | reason |
|---|---|
| `addons/drawing/matplotlib.py` | Matplotlib rendering backend (Python plotting runtime). |
| `addons/drawing/pymupdf.py` | PyMuPDF (MuPDF) PDF/PNG backend (native lib). |
| `addons/drawing/file_output.py` | Writes backend output to the local filesystem. |
| `addons/drawing/debug_utils.py` | Matplotlib-based debug plotting helpers. |
| `addons/drawing/debug_backend.py` | Text-dump backend used only for debugging. |
| PIL/Pillow raster loading in drawing | Image decode for IMAGE display (`pipeline.py`/`pymupdf.py`) needs a native image codec. |

The ported drawing backends are the runtime-free ones (SVG, JSON, recorder,
`dxf.py`, HPGL/2 string output); see the DRAWING add-on port.

## External executables / native accelerators

| upstream | reason |
|---|---|
| `addons/odafc.py` | Shells out to the ODA File Converter executable (not present in a browser). |
| `math/_ctypes.py` | `ctypes` bindings to a C shared library. |
| `acc/` (`*.pyx`, `*.pxd`, `constants.h`) | Cython C-acceleration of vector/matrix/bezier/bspline/earcut — the pure-Python `_*` impls are the ones ported. |

## Upstream experiments / not-yet-stable subsystems

| upstream | reason |
|---|---|
| `addons/dwg/` | Experimental DWG reader, incomplete upstream. |

## CLI / tooling / build infrastructure

| upstream | reason |
|---|---|
| `__main__.py` | `python -m ezdxf` CLI entry point. |
| `commands.py` | CLI sub-command implementations (view/draw/audit/... front-ends). |
| `tools/zipmanager.py` | Reads DXF out of ZIP archives via the filesystem. |
| `tools/test.py` | pytest helper infrastructure for the upstream test suite. |

## Typing-only / config-only modules

| upstream | reason |
|---|---|
| `eztypes.py` | `TYPE_CHECKING`-only type aliases; erased in a structural TS port. |
| `_options.py` INI/env loading | The `ezdxf.ini` / environment config-file loader (`ConfigParser`, `$HOME` scan); runtime option flags are represented directly in `src/options.ts`. |

## Font subsystem — partial omissions

| upstream | reason |
|---|---|
| CFF / CFF2 glyph outlines | `.otf` outline extraction (CFF charstrings); the TS TTF parser reads OTF metrics+name only (glyf outlines only). See DEFERRED.md fonts note. |

## Legacy text encoding

| upstream | reason |
|---|---|
| Legacy codepage encoders (cp1252 …) | `str.encode(codepage, errors="dxfreplace")` for pre-R2007 output; the port uses UTF-8 (ASCII-identical below R2007, correct for R2007+). Decoders/`tocodepage` name mapping are ported; the byte-level legacy *encode* is not. |

## Test files — not applicable to this port

| upstream | reason |
|---|---|
| `tests/test_09_cython_acceleration/` | Verifies the Cython `acc/` backend matches the pure-Python impls; N/A — only the pure-Python impls are ported, so there is nothing to compare against. |
