# Deferred test files & blocks — the coverage debt ledger

Rule: nothing gets silently dropped. Every upstream test file either exists as
a ported `*.test.ts`, or is listed here with its unblocking phase. When a phase
completes, sweep this file and port what it unblocked.

## Whole upstream test files not yet ported

| upstream (tests/) | blocked by | unblocks in |
|---|---|---|
| test_00.../test_055_recover_loader.py | ezdxf.recover | phase 6 |
| test_02.../test_216_dimlines_R12.py | ezdxf.tools.standards (`setup="all"`) | phase 5 (standards) |
| test_02.../test_217_dimlines_R2000.py | ezdxf.tools.standards (`setup="all"`) | phase 5 (standards) |
| test_07.../test_715_issue_747_explode_3d_dim.py | ezdxf.tools.standards (`setup=True`) | phase 5 (standards) |

`test_08_addons/test_801_r12spline.py` is now ported → `tests/render/801_r12spline.test.ts`
(module `src/render/r12spline.ts`).

## The `ezdxf.tools.standards` (setup) gap — phase 5, not yet ported

`src/filemanagement.ts` still throws for `setup=True`/`setup="all"` because
`ezdxf/tools/standards.py` (~4000 lines: standard linetypes, text styles, the
`EZDXF` / `EZ_RADIUS` / `EZ_CURVED` DIMSTYLEs and their arrow blocks) is not
ported. This is the single blocker for the three dimline test files above and
for these skipped blocks inside already-ported files:
- tests/render/704_render_linear_dimension.test.ts — 3 tolerance/limits cases
- tests/render/704a_render_measurement_text.test.ts — 4 cases
- tests/render/704c_render_ordinate_dimension.test.ts — setup case
- tests/render/701_arrows.test.ts, 712_render_curved_dimension.test.ts — setup cases
- tests/entities/138_setup_visual_styles.test.ts — setup case

The `add_*_dim` graphics-factory family (`src/graphicsfactory.ts`) IS implemented
and unit-verified against a no-setup document (dimstyle falls back to
"Standard"); only the setup-provided DIMSTYLE oracles are gated.

## Skipped blocks inside ported test files — grouped by blocker (current)

~208 skipped `it`s remain. By blocker:

### Phase 6 (root modules / addons not yet ported)
- ProxyGraphic decoder+export (~8): 240_arc_dimension (load + export R2010/R2013),
  252_acad_proxy_entity, virtual-entities-via-proxygraphic cases.
- Auditor (~5): 215_dimension audit cases, 408_objects_section `_Sanitizer` cases.
- ACIS `add_body`/Body/Surface (~4): 252, add_acis-entity cases.
- `ezdxf.protocols` SupportsVirtualEntities protocol (1).
- Real TTF/SHX font metrics (2): 514_text `text to primitive` (MonospaceFont shim
  gives coarse widths), TestIsTextVerticalStacked.
- Addons: SierpinskyPyramid vertex-merger (3), matplotlib/qpainter path tools.

### Permanent (CPython-only semantics, never portable)
- pickle (7), deepcopy (5), tuple-immutability TypeError (5), `__hash__`,
  `__getattr__` AttributeError (2), Python slicing (4). Spread across
  602/603/605_matrix44, 116_dictionary, 040_tags, 208_attrib, etc.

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

Still deferred (need unported entities / sanitizer):
- 308 supported-attribute select, 137 SortEntsTable, 120 textstyle-from-text,
  019 new-table-entry-style-handle, 404a shape-file export, 410 load-table,
  408 sanitizer/audit cases — tracked at their skip sites.

## Ported-but-untested code (needs coverage when consumers land)

- src/lldxf/tagger.ts: binaryTagsLoader (no upstream test at this pin), jsonTagLoader (covered by 058)
- src/lldxf/tags.ts: xdataList/getNamedListFromXdata family (upstream tests live in higher-level suites)
- src/tools/binarydata.ts: ByteStream/BitStream (exercised by proxygraphic/dwg-adjacent tests, later phases)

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
