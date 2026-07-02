# Phase 3 porting plan — entity system foundation

(Produced by the entities-mapping scout, 2026-07-02. Statuses maintained by the
team lead. The DXFNamespace mechanism deep-dive lives in the scout report;
decisions extracted to NOTES_PHASE3.md.)

## Dependency gaps (wave 0)

1. `src/options.ts` — DONE (team lead): minimal flags only.
2. `math/transformtools.ts` — being ported by math wave 5 (OCSTransform,
   transform_thickness_and_extrusion_without_ocs, NonUniformScalingError, ...).
3. `ezdxf.audit` → minimal stub (Auditor type + AuditError codes used by
   entities); real port phase 6.
4. `ezdxf.query` → stub; real port phase 5.
5. `ezdxf.proxygraphic` → stub (load→undefined, export no-op); real port phase 6.
6. `render.point` / `render.polyline` / `explode` → entity methods that need
   them throw "PORT: phase 5".
7. tools/text.py is 1880 LOC and NOT ported (confirmed by leaf-a agent). The
   TEXT entity wave gets a dedicated tools-text agent (or the text agent ports
   it first) — it is also needed later by mtext/attrib and render.

Wire-up after factory exists: lldxf/loader.ts load_dxf_entities/load_and_bind_dxf_content.

## Foundation modules (LOC)

dxfns.py (687, DEDICATED — Proxy design), dxfentity.py (1088, DEDICATED),
dxfgfx.py (728), dxfobj.py (400), factory.py (137), appdata.py (149),
xdata.py (531), xdict.py (241, creators stubbed → phase 4), copy.py (102),
entitydb.py (433, audit/query/duplicate stubbed).

## First entities

Tier 1 (pure construction tests): line(110), point(145), circle(214),
arc(148, subclasses Circle), shape(138), solid(279, Solid/Trace/Face3d).
Tier 2 (dedicated agents): text(483), lwpolyline(552, packed VertexArray +
callback attr `count` — exercises the DXFNamespace callback path).
dxfobj entities (Placeholder/XRecord/VBAProject/SortEntsTable) come with dxfobj.

## Test mapping (phase-3-runnable = pure construction)

Foundation: 101_dxfnamespace→dxfns (PORT FIRST — spec for the Proxy),
102_appdata, 103_reactors, 105_xdata (845 LOC), 110_dxfentity (split: 2 doc
cases deferred), 111_unknown_dxf_entity→DXFTagStorage, 112b/129/136/137→dxfobj.
Entities: 200_line, 201_point, 202_circle, 203_arc, 204_shape, 205_solid,
220_lwpolyline_1+_3, 241_hyperlink→dxfgfx, 206_text (split).
Deferred to phase 4 (need Drawing): 104, 112a-part, 114_factory, 142_copy,
220_lwpolyline_2; phase 5: explode/render-dependent.

Test idiom: `Line.fromText(TEXT)`, `Line.new({dxfattribs})`, assertions via
`entity.dxf.<attr>` (Proxy) and TagCollector/basic_tags_from_text export checks.

## Waves

- W0 gaps/stubs+decision doc — options.ts DONE; stubs agent launched with W1.
- W1 leaf foundation: appdata, copy, xdata, xdict(container) + tests 102/103/105.
- W2 DEDICATED: dxfns.ts (DXFNamespace Proxy + SubclassProcessor) + test 101.
- W3 factory + dxfentity (DEDICATED) + dxfgfx + dxfobj + tests 110/111/112b/129/136/137/241/112a-part.
- W4 entitydb (stubbed audit/query) + factory.bind wiring.
- W5 entities fan-out: line+point / circle+arc / shape+solid / text (dedicated) / lwpolyline (dedicated).
- W6 entities/index.ts barrel (explicit registerEntity calls in upstream
  __init__ order) + reconnect lldxf/loader.ts.
