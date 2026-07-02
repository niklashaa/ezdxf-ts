# Deferred test files & blocks — the coverage debt ledger

Rule: nothing gets silently dropped. Every upstream test file either exists as
a ported `*.test.ts`, or is listed here with its unblocking phase. When a phase
completes, sweep this file and port what it unblocked.

## Whole upstream test files not yet ported

| upstream (tests/) | blocked by | unblocks in |
|---|---|---|
| test_00.../test_055_recover_loader.py | ezdxf.recover | phase 6 |

## Skipped blocks inside ported test files (grep `it.skip`/`describe.skip`)

- tests/lldxf/004_dxf_value.test.ts — whole file: HeaderVar → sections/header (phase 4)
- tests/lldxf/052_tag_writer.test.ts — 5 skips: blocks needing Drawing/entities (phase 3/4)
- tests/lldxf/056_special_string_decoding.test.ts — parts needing ezdxf.new (phase 4)
- tests/math/602/603/632 — CPython-only semantics (hash/pickle/deepcopy), permanent
- tests/lldxf/040_tags.test.ts — "write" (TagWriter circular, re-check now that
  tagwriter.ts exists), "deepcopy" (permanent)

## Stubs to wire up

- src/math/shape.ts: empty-shape boundingBox returns empty box instead of
  raising EmptyShapeError (class unported).
- src/lldxf/loader.ts: entity-loading half throws — needs entities/factory (phase 3).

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
