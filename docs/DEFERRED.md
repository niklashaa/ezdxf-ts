# Deferred test files & blocks — the coverage debt ledger

Rule: nothing gets silently dropped. Every upstream test file either exists as
a ported `*.test.ts`, or is listed here with its unblocking phase. When a phase
completes, sweep this file and port what it unblocked.

## Whole upstream test files not yet ported

| upstream (tests/) | blocked by | unblocks in |
|---|---|---|
| test_00.../test_023_fix_invalid_located_group_codes.py | ezdxf.entities.LWPolyline | phase 3 |
| test_00.../test_055_recover_loader.py | ezdxf.recover | phase 6 |

## Skipped blocks inside ported test files (grep `it.skip`/`describe.skip`)

- tests/lldxf/004_dxf_value.test.ts — whole file: HeaderVar → sections/header (phase 4)
- tests/lldxf/052_tag_writer.test.ts — 5 skips: blocks needing Drawing/entities (phase 3/4)
- tests/lldxf/056_special_string_decoding.test.ts — parts needing ezdxf.new (phase 4)
- tests/math/602/603/632 — CPython-only semantics (hash/pickle/deepcopy), permanent
- tests/lldxf/040_tags.test.ts — "write" (TagWriter circular, re-check now that
  tagwriter.ts exists), "deepcopy" (permanent)

## Stubs to wire up

- src/math/shape.ts: Shape2d.offset() throws — needs offset2d.ts (math wave 4);
  wire + add a test when it lands. Also: empty-shape boundingBox returns empty
  box instead of raising EmptyShapeError (class unported).
- src/lldxf/loader.ts: entity-loading half throws — needs entities/factory (phase 3).

## Ported-but-untested code (needs coverage when consumers land)

- src/lldxf/tagger.ts: binaryTagsLoader (no upstream test at this pin), jsonTagLoader (covered by 058)
- src/lldxf/tags.ts: xdataList/getNamedListFromXdata family (upstream tests live in higher-level suites)
- src/tools/binarydata.ts: ByteStream/BitStream (exercised by proxygraphic/dwg-adjacent tests, later phases)

## Upstream defects/quirks found (do NOT "fix" silently)

- (none yet — record any Python-behavior bug we deliberately replicate)
