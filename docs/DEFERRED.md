# Deferred test files & blocks — the coverage debt ledger

Rule: nothing gets silently dropped. Every upstream test file either exists as
a ported `*.test.ts`, or is listed here with its unblocking phase. When a phase
completes, sweep this file and port what it unblocked.

## Whole upstream test files not yet ported

| upstream (tests/) | blocked by | unblocks in |
|---|---|---|
| test_00.../test_055_recover_loader.py | ezdxf.recover | phase 6 |

## Skipped blocks inside ported test files (grep `it.skip`/`describe.skip`)

- tests/lldxf/052_tag_writer.test.ts — 5 skips: blocks needing Drawing/entities (phase 3/4)
- tests/lldxf/056_special_string_decoding.test.ts — parts needing ezdxf.new (phase 4)
- tests/math/602/603/632 — CPython-only semantics (hash/pickle/deepcopy), permanent
- tests/lldxf/040_tags.test.ts — "write" (TagWriter circular, re-check now that
  tagwriter.ts exists), "deepcopy" (permanent)

## Stubs to wire up

- src/math/shape.ts: empty-shape boundingBox returns empty box instead of
  raising EmptyShapeError (class unported).
- ~~src/lldxf/loader.ts: entity-loading half throws — needs entities/factory.~~
  RESOLVED (phase 4 W7): `loadDxfEntities` / `loadAndBindDxfContent` now wire
  `factory.load` / `factory.bind`; exercised by the full load path (test 420/422).

## DEFERRED sweep — phase 4 W6/W7 (Drawing landed)

Un-skipped now that `Drawing` / `Layouts` / `BlocksSection` exist:
- tests/entities/110_dxfentity.test.ts — `GetLayout` describe (4 cases) activated.
- tests/entities/112a_dxfgfx.test.ts — `unlink from layout` activated.
- tests/document/401_header_section.test.ts — `new drawing` activated.
- tests/document/402_classes.test.ts — `count class instances` counter-reset half
  activated; the add_image increment half stays skipped (needs IMAGE, phase 5).
- tests/document/407_entity_section.test.ts — `iterate entities section` activated.
- tests/document/312_virtual_layout.test.ts — copy/move all-to-real-layout (3)
  activated; the two sub-entity cases stay skipped (need POLYLINE, phase 5).

Reclassified (were "phase 4", actually phase 5):
- tests/query/307_groupby.test.ts — the 4 Drawing-fixture cases need
  add_polyline2d in the fixture (POLYLINE, phase 5).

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
