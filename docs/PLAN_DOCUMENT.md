# Phase 4 porting plan — document / sections / tables / layouts

(Scout report, 2026-07-02. Statuses maintained by team lead.)

## Headline findings

1. NO DXF template files — `Drawing.new()` builds documents 100%
   programmatically (`_setup()` → `_finalize_setup()`); only header defaults
   come from HEADER_VAR_MAP.
2. `ezdxf.new(setup=False)` is default and sufficient for the round-trip
   milestone; tools/standards.py (setup=True linetypes/styles) is DEFERRED.
3. The real bootstrap cost is the entity zoo: 8 table-entry types + TableHead
   + Block/EndBlk/BlockRecord + Dictionary family + Placeholder/XRecord +
   DXFLayout + object collections + DimensionRenderer stub.
4. CONFIRMED (team lead): HEADER_VAR_MAP (sections/headervars.py, 2390 LOC) is
   NOT ported — hdrvars.ts is only the low-level factories. Dedicated agent in
   W4, machine-extract the table (like colors palettes).

## Milestones

- **A (end W6): round-trip** — ezdxf.new() → msp.add_line/add_circle →
  write() → read back → compare. Requires
  options.write_fixed_meta_data_for_testing equivalent (fixed dates/GUIDs).
- **B (end W7, PHASE-4 EXIT): read real data/A-E.dxf end-to-end.**

## Waves

- W1 query cluster (no doc coupling): groupby.ts, queryparser.ts (HAND-ROLL,
  replaces pyparsing — hardest bit), query.ts real EntityQuery. Tests 304,
  309, 308-part. Needs DXFEntity (phase-3 wave 3).
- W2 entitydb full port (EntityDB + EntitySpace + Trashcan) + hoisted
  acdb_symbol_table_record (lives in layer.py!) + TableHead + dxfclass. Test 403.
- W3 table-entry entities fan-out (parallel): A layer+ltype+textstyle;
  B dimstyle(959, dedicated-ish)+appid+ucs+view+vport; C block+endblk+
  blockrecord+dictionary family(Dictionary/WithDefault/Var). Doc-bound methods
  stubbed until Drawing exists (layer.set_required_attributes needs
  materials.Global + plotstyles.Normal — only invoked in _finalize_setup).
- W4 A: header.ts + headervars.ts (DEDICATED, 2390-LOC map extraction), tests
  004/401. B: sections/table.ts (Generic Table + 9 subclasses) +
  sections/tables.ts (export order VPORT,LTYPE,LAYER,STYLE,VIEW,UCS,APPID,
  DIMSTYLE,+BLOCK_RECORD>R12), tests 410/404a-part. Also classes.ts, 402/405.
- W5 objects.ts (rootdict + setup_object_management_tables incl.
  ACAD_PLOTSTYLENAME/Normal; defer image/underlay/geodata/_Sanitizer) +
  objectcollection.ts + material.ts REAL; STUB mline/mleader/group collections
  (no-op create_required_entries — saves ~2900 LOC on critical path) +
  DimensionRenderer stub. Test 408-part.
- W6 layouts (base/blocklayout/layout/layouts + DXFLayout entity) + MINIMAL
  graphicsfactory CreatorInterface (new_entity/add_entity + add_* for ported
  entities only) + sections/entities.ts + acdsdata.ts(minimal) + document.ts
  (DEDICATED: Drawing new/_setup/_finalize_setup/write/export_sections/
  update_all + MetaData) + filemanagement.ts. → MILESTONE A. Tests 421/422/
  420/426/300/312/415/301.
- W7 blocks.ts (BlocksSection + entity_linker path) + Drawing._load/
  _load_section_dict/_2nd_loading_stage + version upgrades + StoredSection.
  → MILESTONE B. Tests 404a/406/407/408/410/423/424/429.

## Export order references

Sections: HEADER → (>R12) CLASSES → TABLES → BLOCKS → ENTITIES → (>R12)
OBJECTS → (acdsdata.is_valid) ACDSDATA → stored sections → EOF.

## Bootstrap order (Drawing._setup)

header → classes → tables (head handles) → blocks → entities → objects →
acdsdata → rootdict → setup_object_management_tables (11 dicts) →
Layouts.setup (Model + Layout1 block records) → _finalize_setup (collections,
required table entries: *Active vport, ByBlock/ByLayer/Continuous, layers
0/Defpoints, style Standard, appid ACAD, dimstyle Standard; layer required
attributes; metadata).

## Deferred to phase 5/6

blkrefs+protocols, full graphicsfactory add_*, mline/mleader/group full ports,
objects image/underlay/geodata/_Sanitizer, acdsdata full (acis), standards.py,
r12strict, recover.

## Tests unlocked for the DEFERRED.md sweep after W6/W7

004, 104, 110 doc cases, 112a rest, 114 bind cases, 142, plus the test_03 and
test_04 suites per scout mapping (421/422/420/426 are the milestone gates).
