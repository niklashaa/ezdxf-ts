# Deferred test files & blocks — the coverage debt ledger

Rule: nothing gets silently dropped. Every upstream test file either exists as
a ported `*.test.ts`, or is listed here with its unblocking phase. When a phase
completes, sweep this file and port what it unblocked.

## Whole upstream test files not yet ported

None outstanding for the reasons tracked here. The three files formerly listed
as blocked on `ezdxf.tools.standards` are now ported:
- `test_02.../test_216_dimlines_R12.py` → `tests/render/216_dimlines_R12.test.ts`
- `test_02.../test_217_dimlines_R2000.py` → `tests/render/217_dimlines_R2000.test.ts`
- `test_07.../test_715_issue_747_explode_3d_dim.py` → `tests/render/715_issue_747_explode_3d_dim.test.ts`

Upstream modules that are **deliberately** not ported (Qt GUIs, foreign-runtime
drawing backends, CLI, C-accel, …) are catalogued in `docs/SKIPPED.md`, not here.

`test_08_addons/test_801_r12spline.py` is now ported → `tests/render/801_r12spline.test.ts`
(module `src/render/r12spline.ts`).

`test_00.../test_055_recover_loader.py` is now ported → `tests/lldxf/055_recover_loader.test.ts`
(module `src/recover.ts`, phase 6). `test_04.../test_424_audit.py` →
`tests/document/424_audit.test.ts` and `test_02.../test_246_spline_audit.py`
uses the real `Auditor` (module `src/audit.ts`, phase 6).

## The `ezdxf.tools.standards` (setup) gap — RESOLVED

`ezdxf/tools/standards.py` is ported (`src/tools/standards.ts`), and
`src/filemanagement.ts` `new({setup})` wires `setupDrawing`. The former blocker
is gone; the previously-gated blocks are now un-skipped (verified 2026-07-03,
zero remaining skips in each): tests/render/704_render_linear_dimension,
704a_render_measurement_text, 704c_render_ordinate_dimension, 701_arrows,
712_render_curved_dimension, and tests/entities/138_setup_visual_styles.

## Skipped blocks inside ported test files — grouped by blocker (current)

~208 skipped `it`s remain. By blocker:

### Phase 6 (root modules / addons not yet ported)
- ~~ProxyGraphic decoder+export (~8): 240_arc_dimension (load + export R2010/R2013),
  252_acad_proxy_entity, virtual-entities-via-proxygraphic cases.~~ RESOLVED
  (phase 6): the real ProxyGraphic decoder/export (`src/proxygraphic.ts`) landed,
  replacing the stub. Un-skipped: 240_arc_dimension (3), 252_acad_proxy_entity (3).
  New tests ported: tests/entities/239_proxy_graphic (10), tests/tools/510_byte_stream
  (5) + 511_bit_stream (13) (first exercise of ByteStream/BitStream —
  binarydata.ts, previously untested; all correct), tests/issues/873_circle_inverted_normal
  (2), tests/addons/812_drawing_graphic_proxy (DXFTagStorage proxy-graphic case).
  `loadProxyGraphic` restored to the faithful positional signature
  `(tags, lengthCode=160, dataCode=310)`; its one caller (dxfgfx.ts) updated.
  `ProxyGraphicError` relocated to proxygraphic.ts (re-exported from
  render/mleaderRenderer.ts for compat). STILL DEFERRED: the
  `DXFGraphicProxy` drawing addon (ezdxf.addons.drawing.gfxproxy) — the
  `TestDXFGraphicProxy` class in test_812 stays skipped.
- ~~Auditor (~5): 215_dimension audit cases, 408_objects_section `_Sanitizer`
  cases.~~ RESOLVED (phase 6): the real `Auditor` (`src/audit.ts`), `recover.ts`
  and the OBJECTS `_Sanitizer` (`sections/objects.ts` `reorg`) landed. Un-skipped:
  215_dimension (3), 408_objects_section (5 sanitizer), 208_attrib (1),
  116_dictionary (4). Also wired `Drawing.audit`/`validate`, `GroupCollection.audit`,
  and fixed `Layer.audit` to the real Auditor contract. 228_mesh / 237_mline /
  246_spline_audit now use the real `Auditor` instead of an in-file mock.
- ~~ACIS `add_body`/Body/Surface (~4): 252, add_acis-entity cases.~~ RESOLVED
  (phase 6): full ACIS subsystem ported — `src/acis/` (const, hdr, abstract, sat,
  sab, entities, mesh, dbg, cache, dxf, api) and the ACIS container DXF entities
  `src/entities/acis.ts` (BODY/REGION/3DSOLID/SURFACE + Extruded/Lofted/Revolved/
  Swept surfaces). graphicsfactory `addBody`/`addRegion`/`add3dsolid`/`addSurface`/
  `add{Extruded,Lofted,Revolved,Swept}Surface` wired; `MeshBuilder.render3dsolid`
  now uses the ACIS backend. Un-skipped: 537_transform ACIS temp-transform,
  703_mesh_builder `render 3dsolid`. New tests: 529 (SAT), 530 (SAB, DataView
  binary), 531 (entity model), 532 (mesh + debugger), 545 (cache), 232a/b/c (DXF
  entities). STILL SKIPPED: 532 `body_from_menger_sponge_is_manifold` needs the
  `MengerSponge` addon (not ported). PORT deviations: `AcisCache.hashData` is a
  portable FNV hash (CPython `hash()` is process-random); `entity.entities()`
  mirrors Python `vars(self)` via own-enumerable-property iteration filtered to
  real (non-NONE) AcisEntity values.
- ~~`ezdxf.protocols` SupportsVirtualEntities protocol (1).~~ RESOLVED (phase 6):
  `src/protocols.ts` landed; un-skipped both 212_insert protocol cases.
- ~~Real TTF/SHX font metrics (2): 514_text `text to primitive` (MonospaceFont
  shim gives coarse widths), TestIsTextVerticalStacked.~~ RESOLVED (phase 6): the
  full font machinery landed in `src/fonts` + `src/npshapes.ts`:
  - `npshapes.ts` (`NumpyPath2d`/`NumpyPoints2d`/`NumpyPoints3d` = `GlyphPath`),
    `fonts/glyphs.ts`, `fonts/ttfParser.ts` (hand-written DataView TTF table
    reader: head/hhea/hmtx/cmap/name/OS2/glyf+loca — simple AND composite glyph
    OUTLINES, not metrics-only), `fonts/ttfonts.ts` (`TTFontRenderer`),
    `fonts/fontManager.ts` (registry), `fonts/shapefile.ts` (SHX/SHP parser +
    stroke renderer), `fonts/lff.ts` (LibreCAD fonts), and the real
    `fonts/fonts.ts` (`TrueTypeFont`/`ShapeFileFont`/`LibreCadFont`, full
    `make_font` resolution).
  - Tests: 539_npshapes (51), 533_shapefiles (34, incl. exact bezier ctrl-pts),
    540_lff (6), 515a_fonts_truetype (44, real DejaVu/Liberation/OpenSans/Noto
    outlines), 515b/515c (FontManager→ShapeFileFont/LibreCadFont integration).
  - BROWSER DESIGN: no filesystem. Fonts are REGISTERED as binary data via
    `fonts.registerFont(name, data)` / `FontManager.registerFont`, replacing
    upstream's OS font-dir scanning. Tests register `upstream/fonts/*` via
    node:fs (`tests/fonts/sut.ts`). With nothing registered, `make_font` still
    falls back to `MonospaceFont` — so all pre-existing consumers/tests are
    unchanged. NOT ported: CFF/CFF2 outlines (OTF parses metrics+name only, empty
    outlines), `kern` table (ezdxf default kerning=False), filesystem cache
    dump/load, `sideload_ttf`.
  - 515b/515c upstream tests that need Autodesk `txt.shx`/`standard.lff` (not
    shipped in the repo) stay skipped exactly as upstream CI; the shipped
    strokefonts (iso3098) exercise the same integration path.
  - REMAINING (owned by text.ts/textSize consumers, not fonts): 514_text
    `text to primitive`, TestIsTextVerticalStacked, and 523_text_size's 5
    `needs real font metrics` skips can now un-skip by registering DejaVuSans in
    those tests (`fonts.registerFont("DejaVuSans.ttf", <bytes>)`) and using
    `makeFont("DejaVuSans.ttf", …)` instead of the MonospaceFont default.
- ~~Text layout engine / MTEXT sizing (phase 6).~~ RESOLVED (phase 6): ported
  `tools/text_layout.py -> src/tools/textLayout.ts` (full column/paragraph/line
  layout engine), `tools/text_size.py -> src/tools/textSize.ts`
  (`text_size`/`mtext_size`/`WordSizeDetector`), and
  `render/abstract_mtext_renderer.py -> src/render/abstractMtextRenderer.ts`.
  Wired the `mleaderRenderer.ts` `mtextSize` stub to `textSize.mtextSize`.
  517_text_layout ported in full (114 tests, 0 skips). 523_text_size: 16 run,
  5 `it.skip("needs real font metrics")` — the metric-exact cases
  (`test_support_for_text_size`, `test_mtext_size_of_a_single_char`,
  `test_mtext_size_of_a_string`, `test_mtext_size_of_2_lines` ×2) assert real
  DejaVuSans glyph advances (e.g. 1.8794… for "X") that the MonospaceFont shim
  cannot reproduce; they should un-skip once real TTF metrics land in
  `src/fonts`. PORT deviations: `estimate_mtext_extents` is inlined in
  abstractMtextRenderer (it imports the MText entity, so it cannot live in
  tools/text.ts without a circular import — same pattern as mleaderRenderer);
  `get_font`/`get_entity_font_face` use structural face resolution because the
  shim's `makeFont` ignores the font-file name (measurement is face-independent).
- Addons: SierpinskyPyramid vertex-merger (3), matplotlib/qpainter path tools.

### Permanent (CPython-only semantics, never portable)
- pickle (7), deepcopy (5), tuple-immutability TypeError (5), `__hash__`,
  `__getattr__` AttributeError (2), Python slicing (4). Spread across
  602/603/605_matrix44, 116_dictionary, 040_tags, 208_attrib, etc.
- 546_edgeminer `test_vec3_requirements` (1): asserts CPython `hash()`/`is`
  identity semantics of Vec3 and the internal `_Vertex` subclass (not exported).
  Its companion `test_rtree_requirements` IS ported (Vec3 case only).

### Phase-5 math not yet ported (curvetools / bezier helpers) — RESOLVED
- tests/math/630b_bezier4p_functions.test.ts: all 34 tests un-skipped and
  passing. Audit found every function already ported (`cubic_bezier_bbox`,
  `quadratic_bezier_bbox`, `bezier_to_bspline`, `split_bezier`,
  `quadratic_bezier_from_3p`, `intersection_ray_cubic_bezier_2d`,
  `cubic_bezier_interpolation`, `have_bezier_curves_g1_continuity`,
  `quadratic_to_cubic_bezier`, `reverse_bezier_curves`) in
  src/math/curvetools.ts + bezierInterpolation.ts — nothing was missing.
- Residual 629/632 skips are permanent CPython-only semantics (tuple-immutability
  TypeError, pickle), tracked under the Permanent section above — not this cluster.

### Phase-5 entity/fixture stragglers — RESOLVED (straggler sweep, 2026-07-03)
- tests/query/307_groupby.test.ts (4) — ported with a real POLYLINE fixture
  (msp.addPolyline2d). PORT: the (color, layer) tuple-key case returns a
  value-comparable "color,layer" string because a TS Map keys arrays by
  reference (documented in src/groupby.ts).
- 301 delete polyline3d (1) — ported (POLYLINE now exists).
- 312 sub-entity copy/move (2) — ported the copy/move DB behavior. PORT: each
  upstream case ends with `audit.audit(entity, doc)` asserting no errors/fixes;
  the top-level Auditor driver is phase 6 (Auditor bullet above), so only that
  final sanity check is deferred, not the whole test.
- 402_classes `add_image` counter increment (1) — ported (IMAGE/IMAGEDEF +
  doc.addImageDef / msp.addImage exist).
- 651 unit-circle via Circle.flattening (1) — ported (Circle entity exists);
  unit-circle-by-path and 220 lwpolyline to-path were already un-skipped.

Still open (portable, but outside this sweep's keyword scope):
- table-load skips (404a; 410 has 3) — use `load_entities` + `table.load`; their
  reasons cite the phase-4 `loadDxfEntities` path, now wired, so likely portable
  in a focused table-load sweep. Not touched here.

### Historical (pre-existing notes, verify at site)
- tests/lldxf/052_tag_writer.test.ts, 056_special_string_decoding.test.ts.
- tests/math/602/603/632 — CPython-only semantics, permanent.
- tests/lldxf/040_tags.test.ts — "write"/"deepcopy".

## Stubs to wire up

- src/math/shape.ts: empty-shape boundingBox returns empty box instead of
  raising EmptyShapeError (class unported).
- ~~src/entities/dimstyle.ts: local `ARROWS` stub threw for
  isAcadArrow/createBlock/arrowName; `blocks.contains`/`block_record_handle`
  named speculatively.~~ RESOLVED (phase-5 exit): wired to the real
  `render/arrows.ts` `ARROWS`, and corrected to `blocks.has(name)` /
  `blk.blockRecordHandle`. Un-skips the setArrows/setHandles half of
  tests/entities/124_dimstyle.test.ts.
- ~~src/lldxf/loader.ts: entity-loading half throws — needs entities/factory.~~
  RESOLVED (phase 4 W7): `loadDxfEntities` / `loadAndBindDxfContent` now wire
  `factory.load` / `factory.bind`; exercised by the full load path (test 420/422).

## DEFERRED sweep — phase 4 W6/W7 (Drawing landed)

Un-skipped now that `Drawing` / `Layouts` / `BlocksSection` exist:
- tests/entities/110_dxfentity.test.ts — `GetLayout` describe (4 cases) activated.
- tests/entities/112a_dxfgfx.test.ts — `unlink from layout` activated.
- tests/document/401_header_section.test.ts — `new drawing` activated.
- tests/document/402_classes.test.ts — `count class instances` counter-reset half
  activated; the add_image increment half now ported too (phase-5 straggler
  sweep — IMAGE/IMAGEDEF exist).
- tests/document/407_entity_section.test.ts — `iterate entities section` activated.
- tests/document/312_virtual_layout.test.ts — copy/move all-to-real-layout (3)
  activated; the two sub-entity cases now ported too (phase-5 straggler sweep —
  POLYLINE exists; the trailing auditor sanity check stays deferred to phase 6).

Reclassified (were "phase 4", actually phase 5) — now RESOLVED:
- tests/query/307_groupby.test.ts — the 4 Drawing-fixture cases needed
  add_polyline2d in the fixture (POLYLINE); ported in the 2026-07-03 straggler
  sweep.

Still deferred (need unported entities):
- 308 supported-attribute select, 137 SortEntsTable, 120 textstyle-from-text,
  019 new-table-entry-style-handle, 404a shape-file export, 410 load-table —
  tracked at their skip sites. (408 sanitizer/audit cases RESOLVED in phase 6 —
  see the Auditor bullet above; `test_load_section` there stays skipped, blocked
  by the `loadDxfEntities` test helper.)

## PORT notes — xref / protocols / blkrefs / r12strict (phase 6)

Landed modules: `src/protocols.ts`, `src/xref.ts`, `src/blkrefs.ts`,
`src/r12strict.ts`. Ported tests: `tests/entities/212_insert.test.ts` (2 protocol
cases un-skipped), `tests/document/428_r12_name_translator.test.ts`,
`tests/tools/524_block_reference_manager.test.ts`,
`tests/tools/535_xref_basic.test.ts`, `tests/tools/536_xref_conflict.test.ts`.

Deviations:
- `Registry`/`ResourceMapper` Python `Protocol`s → concrete `_Registry`/`_Transfer`
  classes that structurally satisfy the per-entity `registerResources`/`mapResources`
  interfaces. `registry.addEntity(entity, {blockKey})` uses an options object
  (the phase-3..5 entity hooks were written that way), not a positional layout key.
- `ConflictPolicy` `enum.auto()` → numeric enum (KEEP=1, XREF_PREFIX, NUM_PREFIX).
- File-I/O helpers (`dxfInfo`, `findXref`) and `embed` depend on a filesystem /
  `ezdxf.readfile`, which this browser-targeted port stubs — ported for structural
  completeness only. `writeBlock`, `attach`, `detach` and all `Loader` machinery
  need no filesystem and are fully exercised.
- `ezdxf.options.debug` does not exist in the port; xref debug logging is elided.

Phase-5 bugs these tests exposed and fixed in place (all were snake_case property
access against camelCase getters / registry defaults, none covered by a phase-5
test):
- `dxfgfx.ts` / `layer.ts` `registerResources` (and `layer.ts` `mapResources`):
  read `dxf.get("linetype")` (null when unset) → `dxf.getDefault("linetype")`,
  matching upstream `dxf.linetype` which resolves the DXF default.
- `dimstyle.ts` `referencedBlocks`, `dimension.ts` `registerResources`:
  `block.block_record`/`block_records.has_entry` → `blockRecord`/`hasEntry`.
- `mleaderRenderer.ts` block builder (`setContent`, `_buildConnectionBox`):
  `block.block_record_handle`/`blockLayout.base_point` → `blockRecordHandle`/
  `basePoint` (the block-builder `setContent`/`setAttribute`/`build` path had no
  phase-5 coverage).
- `document.ts`: wired the `acquireArrow` stub to the ported `render/arrows.ts`
  `ARROWS`; typed the `materials`/`mline_styles`/`mleader_styles` fields to their
  real collection classes.

New skips introduced (upstream tests that hit phase-5 gaps, not xref gaps):
- 524 `count references in leader`, 535 `TestLeader` (2): `add_leader` writes the
  `dimldrblk` override into XDATA via the DIMENSION `OverrideMixin`, which the
  phase-5 LEADER port does not mix in (see `src/entities/leader.ts` PORT NOTES).
- 535 `attdef with embedded mtext entity` (1): `AttDef.setMtext` is a phase-5 stub.
- 535 `TestLoadPaperspaceViewport` (3): `doc.pageSetup` now exists (document.ts),
  so the stated blocker is gone; the block stays skipped because its fixture also
  needs `xref.loadPaperspace` + a SUN object + viewport clipping/ucs/visual-style
  handle wiring — an xref-load surface, not page_setup coverage (page_setup itself
  is covered by tests/document/document_export_methods.test.ts).

## Ported-but-untested code (needs coverage when consumers land)

- src/lldxf/tagger.ts: binaryTagsLoader (no upstream test at this pin), jsonTagLoader (covered by 058)
- src/lldxf/tags.ts: xdataList/getNamedListFromXdata family (upstream tests live in higher-level suites)
- ~~src/tools/binarydata.ts: ByteStream/BitStream (exercised by proxygraphic/dwg-adjacent tests, later phases)~~
  COVERED (phase 6): tests/tools/510_byte_stream + 511_bit_stream port upstream
  test_510/test_511 directly; ProxyGraphic decoder (239/873/812) exercises the
  BitStream lwpolyline path (read_bit_short/long/double/default, read_raw_double)
  and ByteStream read_vertex/read_struct/read_padded_(unicode_)string end to end.
  No bugs found in either class.

## Upstream defects/quirks found (do NOT "fix" silently)

- src/entities/dxfobj.ts VBAProject.copyData: upstream `entity.data =
  entity.data` is a no-op (does NOT copy self.data to the clone). Replicated.
- src/entities/dxfobj.ts SortEntsTable.copyData: upstream copies the CLONE's
  own empty table (`entity.table = dict(entity.table)`), not self.table.
  Replicated. Also one DXFStructureError message interpolates the wrong tag's
  group code — kept upstream text.

- src/math/vector.ts `radians` helper computes `(deg*PI)/180`, but CPython's
  `math.radians` computes `deg*(PI/180)` — a 1-ULP difference. Combined with V8
  vs libm trig, a rotated ConstructionBox corner can land ~1 ULP outside the
  circumcircle, tripping ConstructionBox.isInside's `distance > circumcircleRadius`
  fast-reject (upstream treats on-border corners as inside). Surfaced by
  tests/math/643 (rotated-box corner-on-border checks use a boundary-tolerant
  helper). Real fix is one char in vector.ts `radians` (out of the box/line
  agent's edit scope); flagged for the vector.ts owner. FIXED by team lead 2026-07-02 (vector.ts now multiplies by the constant PI/180).

- src/edgesmith.ts `filter2dEntities`: upstream `filter_2d_entities` yields
  entities for which `is_pure_2d_entity(e)` is **False** (`if not
  is_pure_2d_entity(e)`) — the opposite of its docstring ("returns all pure 2D
  entities"). Replicated the code, not the docstring. No upstream test.

## PORT notes — edgeminer / edgesmith (phase 6)

- Edge: upstream `NamedTuple` with `__eq__`/`__hash__` keyed by `id` (an edge
  equals its reversed copy) → a class with getter-only fields (so `edge.id = 0`
  throws, mirroring tuple immutability) and `isEqual`. All Python `set[Edge]` /
  `frozenset` operations are reproduced through the id-keyed `EdgeSet` helper
  (exported, used by 546's `test_edge_can_be_used_in_sets`); JS `Set`/`Map` key
  by reference so a plain Set would not treat an edge and its reverse as equal.
- `functools.singledispatch` (is_closed_entity / is_pure_2d_entity /
  make_edge_2d and the polyline-bulge converters) → explicit `instanceof`
  dispatch, most-derived type first (Arc before Circle, Trace via Solid).
- `time.perf_counter()` → `perfCounter()` (performance.now/Date.now, seconds);
  library-runtime timing, not a Workflow script, so the wall clock is allowed.
- `filterCloseVertices`: Python `set[Vec3]` dedups by exact coordinate; the port
  dedups via an exact-coordinate string key. The greedy result is a maximal
  independent set and its size is order-independent for the 546 grid fixtures.

## Test-hygiene notes

- tests/fonts/sut.ts registers fonts into the global FontManager singleton;
  under `--no-isolate` runs, 814_text2path/515a pollute each other. Vitest's
  default isolation makes this a non-issue; if isolation is ever disabled,
  add an afterAll FontManager reset in those two files.
