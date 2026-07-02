# Phase 5 remainder plan

(Scout report, 2026-07-02, after phase-4 completion. Wave W-A — polyline
family, insert/attrib, mtext, spline/ellipse, hatch cluster, image/wipeout —
was launching as this was mapped. Statuses maintained by team lead.)

## MILESTONE M — differential real-file fidelity

TS writeText of the six real files re-read by PYTHON ezdxf, no errors,
identical entity counts. The Dortmund file is the gate: VERTEX 1928, HATCH
316, POLYLINE 311, MTEXT 197, WIPEOUT 44, SPLINE 25, VISUALSTYLE 24, SCALE 17,
LWPOLYLINE 11 + MATERIAL/SUN/SOLID/DBCOLOR/MLINESTYLE/MLEADERSTYLE/IMAGEDEF/
RASTERVARIABLES/TABLESTYLE/VIEWPORT; A–E add WIPEOUTVARIABLES.
**No DIMENSION/MESH/ACIS/LEADER/MLINE/MULTILEADER entities in the real files**
— only their style/collection objects. So M needs W-A + W-B only.

## Waves

- W-A (running): polyline, insert/attrib, mtext, spline/ellipse, hatch,
  image/wipeout. Then GF-1: unstub graphicsfactory methods those enable
  (ellipse, blockref, attdef, polyline*, mtext columns variants, spline
  helpers, hatch/mpolygon).
- W-B (MILESTONE-CRITICAL): E2 visualstyle+sun+idbuffer (real-file objects);
  acad_table TableStyle/TableStyleManager slice; E1 xline+light+tolerance+
  oleframe (+ GF ray/xline); verify RasterVariables/WipeoutVariables/ImageDef/
  DBCOLOR round-trip. → Run MILESTONE M (Python re-read + count diff) as exit
  gate.
- W-C: render R1 (render/mesh 1803 + forms 1434 — unblocks many math test
  skips) ‖ path P1 (commands+path, math-only); then R2 (arrows+point+curves),
  R3 (trace+polyline+r12spline), path P2 (converter, needs W-A entities),
  P3 (tools+nesting → bevel_tools skips), P4 (shapes, needs forms), R4
  (hatching, needs path).
- W-D roots: temporary_transform → explode (unblocks leader + point/arc
  explode skips) → transform; disassemble (needs R1/R3+P2+fonts shim) → bbox
  root → select/zoom/upright/reorder. E3 (spatial_filter+acad_xrec_roundtrip+
  acad_proxy_entity), E4 (geodata+temporary_transform+helix).
- W-E dedicated (not milestone-blocking): D-viewport (711 — also unblocks
  300_layout page_setup skip), D-mesh (+render/mesh pairing), D-mline (967 +
  render/mline — replaces collection stub), D-mleader (1460 + render/mleader
  1648 — replaces stub), E5 underlay+leader (leader needs explode).
- W-F dimension mega-cluster (dedicated multi-agent): dimstyleoverride +
  dimension entity (1229) + render dim_base/linear/curved/radius/diameter/
  ordinate (~4000) + the whole GF add_*_dim family. Largest item; no
  real-file dependency.
- PHASE 6 defers: acis.py + acis/ subpackage, xclip, edgeminer/edgesmith,
  abstract_mtext_renderer + fonts, matplotlib/qpainter path addon tools.

## graphicsfactory audit (post W-A todos)

Stubbed awaiting W-A: addEllipse, addBlockref, addAutoBlockref, addAttdef,
addPolyline2d/3d, addPolymesh, addPolyface, addMtext(+columns variants),
addSpline(+control-frame variants), addHatch(+mpolygon), addRay, addXline
(E1), addMesh (D-mesh). Missing entirely: add_leader, add_multileader_*,
add_mline, the add_*_dim family, add_image_def/add_underlay*, add_arrow*
(render R2), ACIS add_* (phase 6).

## Deferred-sweep unblocks

After W-A: 312 sub-entity copy/move, 301 delete polyline3d, 402 IMAGE class
count (+GF add_image_def), 307_groupby all 4, 053 mtext_set_text, 514 text
skips, 623_rbspline 4 (verify). After path P1/P2: 220_lwpolyline_3 to-path,
651 unit-circle path, 203 arc make_path. After P3: 658 bevel chamfer/fillet
describe.skips. After R1: 661 torus/cone, 653/657 forms fixtures. After
R2+explode: 201_point explode/virtual skips. After D-viewport: 300_layout
page_setup. Re-check 124_dimstyle 3 "needs Drawing" skips — Drawing exists
now, may already pass.
