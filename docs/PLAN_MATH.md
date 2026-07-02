# ezdxf.math → TypeScript Porting Plan

(Produced by the math-mapping scout, 2026-07-02. Source of truth for phase 2b.
Status markers maintained by the team lead as waves land.)

Already ported: `_vector.py` → `src/math/vector.ts`, `_matrix44.py` → `src/math/matrix44.ts`.

## 1. Module inventory (remaining)

Format: module — LOC — purpose — ezdxf-internal imports — numpy(hardness).

Base / C-accelerated pure-Python cores (have Cython twins in `ezdxf.acc`; port the pure-Python `_*` file):
- **_construct.py** — 362 — construct primitives: has_clockwise_orientation, intersection_line_line_2d, intersection_ray_ray_3d, arc_angle_span_deg/rad, is_point_in_polygon_2d, WGS84 world_mercator_to_gps/gps_to_world_mercator, TOLERANCE — _vector — no numpy.
- **_bezier3p.py** — 200 — quadratic Bezier `Bezier3P` — _vector, _matrix44 — no numpy.
- **_bezier4p.py** — 336 — cubic Bezier `Bezier4P` + cubic_bezier_arc_parameters/from_arc/from_ellipse — _vector, _matrix44, _construct.arc_angle_span_deg — no numpy.
- **_bspline.py** — 278 — B-spline `Basis` + `Evaluator` (Cox-de-Boor) — _vector, linalg.binomial_coefficient — no numpy.
- **_ctypes.py** — 101 — acc dispatch shim; defines AnyVec/UVec aliases — ezdxf.acc.USE_C_EXT — no numpy. In TS: trivial barrel re-export of pure modules (drop acc branch).

numpy — real linear algebra (HARD):
- **linalg.py** — 854 — matrices + LU/Gauss/banded/tridiagonal solvers, Matrix, NumpySolver, binomial_coefficient, cubic_equation — numpy HARD: np.linalg.solve/inv/det, LinAlgError, matmul. Needs real TS solver.
- **legacy.py** — 417 — legacy Matrix/gauss/LU (v1.1 compat) — linalg types — no direct numpy.

numpy — trivial array math (np.linspace/array, easy to hand-roll):
- **construct2d.py** — 380 — 2D helpers: is_point_left_of_line, point_to_line_relation, circle_radius_3p, enclosing_angles, sign, convex hull, TOLERANCE — base + _construct.arc_angle_span_rad.
- **construct3d.py** — 804 — 3D helpers/Plane: spherical_envelope, safe_normal_vector, distance_point_line_3d, intersection_line_line_3d, intersection_ray_ray_3d, normals — base.
- **bbox.py** — 457 — BoundingBox/BoundingBox2d/AbstractBoundingBox — base.
- **bezier.py** — 260 — n-degree Bezier (De Casteljau) — base.
- **circle.py** — 249 — ConstructionCircle — line, bbox.
- **arc.py** — 539 — ConstructionArc — bbox, construct2d.enclosing_angles, circle, line, ucs.
- **ellipse.py** — 599 — ConstructionEllipse, Rytz — construct2d, distance_point_line_3d, OCS, Matrix44.
- **cspline.py** — 40 — cubic-spline wrapper — base(Vec3).
- **polyline.py** — 474 — polyline intersection/utils — intersection_line_line_2d/3d, bbox variants.
- **bspline.py** — 2086 — THE BIG ONE: BSpline, global/local/rational interpolation, knots, tools — _bspline(Basis,Evaluator), parametrize, construct3d.distance_point_line_3d, _construct.arc_angle_span_deg, bbox, linalg + lldxf.const.DXFValueError — numpy moderate (searchsorted/cumsum/linspace/unique). Dedicated agent.

No-numpy pure:
- **perlin.py** — 426 — Perlin/simplex noise — stdlib only.
- **_mapbox_earcut.py** — 831 — ear-cutting triangulation (mapbox port) — stdlib only. Dedicated.
- **bulge.py** — 191 — DXF bulge↔arc — base(Vec2).
- **shape.py** — 140 — ConstructionShape — base(Vec2,Matrix44).
- **box.py** — 268 — ConstructionBox — bbox, line, construct2d.point_to_line_relation.
- **line.py** — 314 — ConstructionRay/Line, ParallelRaysError — _construct.intersection_line_line_2d, construct2d, bbox.
- **offset2d.py** — 75 — 2D vertex offsetting — line.
- **ucs.py** — 517 — UCS, OCS, PassTroughUCS — base + colors.RGB.
- **bezier_interpolation.py** — 76 — cubic Bezier interpolation — _bezier4p.
- **parametrize.py** — 255 — create_t_vector, estimate_end_tangent_magnitude — bezier_interpolation, construct2d.circle_radius_3p.
- **eulerspiral.py** — 136 — EulerSpiral (clothoid) — bspline.
- **transformtools.py** — 336 — transform helpers/InsertTransformationError — base + construct2d.sign, OCS(ucs), arc_angle_span_rad.
- **curvetools.py** — 286 — curve flattening/param tools — BSpline, Bezier4P, Bezier3P, bbox, linalg.cubic_equation.
- **clipping.py** — 938 — HARD: Cohen-Sutherland, Sutherland-Hodgman, Greiner-Hormann, concave/inverted clippers — construct2d cluster, bbox + tools.take2/pairwise. Dedicated agent.
- **rtree.py** — 328 — immutable R-tree index — bbox, construct3d.spherical_envelope.
- **clustering.py** — 141 — DBSCAN + k-means — construct3d.spherical_envelope, rtree.RTree.
- **triangulation.py** — 106 — earcut front-end — _mapbox_earcut.earcut, safe_normal_vector, OCS + top-level `import ezdxf`.

Non-math dep flags (coordinate with phase 2a): bspline→lldxf.const.DXFValueError; clipping→tools.take2/pairwise; ucs→colors.RGB; triangulation→top-level `import ezdxf`.

## 2. Test inventory (tests/test_06_math/, 62 files + conftest)

Target → tests (LOC):
- _construct: 608(124), 609(52), 613(217), 617(37), 660(50), 666(43)
- construct2d: 600_base(274), 606_convexhull(134), 662(110), 663(39)
- construct3d: 614(382)†, 616_plane(166), 659(64), 661(61), 658_bevel_tools(277)†
- linalg: 604_linalg(432), 604_banded_matrix(103) — both also import legacy
- perlin: 607(39); bulge: 601(76)
- ucs/ocs: 610(103), 611(245), 612(69)
- ellipse: 615(22), 648(295), 650(153)
- clipping: 618(228)†, 619_greiner_hormann(376)†, 664_concave(585), 665_inverted(303)
- bspline/_bspline: 620_knot(102), 621(717), 622(252), 623(314), 624(312,+parametrize), 626(39), 627(68), 628(232)
- bezier: 629(318); _bezier4p: 630a(379), 630b(285); _bezier3p: 632(160)
- eulerspiral: 631(57); bbox: 640(539)
- line: 641(136), 642(78); box: 643(259); circle: 644(333); arc: 645(379)
- offset2d: 646(106); transformtools: 647(190)
- polyline: 651(259)†, 653(151); parametrize: 652(99)
- rtree: 654(165)†; clustering: 655(31), 656(29); _mapbox_earcut: 657(147)

† Tests importing OUTSIDE math (test fixtures, not module-under-test): 614/658→render.forms/path.tools; 618/619/654→render.forms; 651→ezdxf.path. Need a minimal render.forms (cube/cylinder generators) or inline fixtures.

No dedicated test: shape, bezier_interpolation, cspline, legacy (covered via 604), curvetools, triangulation — port with light hand-written tests or defer.

Tests 602/603/613/630a/632/657/666 also import ezdxf.acc.* variants — those parametrizations are dropped in the TS port (pure-Python path only).

## 3. Package API (`__init__.py`)

Star-imports all submodules, PLUS defines directly: `ABS_TOL = 1e-12`, `REL_TOL = 1e-9`, `close_vectors(a, b, *, rel_tol, abs_tol)`, `xround(value, rounding=0.)`.
TS action: index.ts barrel re-exports all modules + hand-port those four. Cross-module imports go directly to source modules (never through the barrel) to avoid ESM circular-init issues.

## 4. Wave plan (statuses updated by team lead)

- WAVE 1: _construct + _bezier3p + perlin (one agent); linalg+legacy (dedicated); _mapbox_earcut (dedicated) — **launched 2026-07-02**
- WAVE 2: _bezier4p, _bspline, construct2d, _ctypes-barrel (needs wave 1)
- WAVE 3: construct3d, bbox, bezier, bezier_interpolation, shape, bulge
- WAVE 4: line, circle, box, offset2d, parametrize, ucs, rtree, triangulation, clustering, cspline; bspline (dedicated agent, 8 test files)
- WAVE 5: eulerspiral, arc, ellipse, polyline, curvetools, transformtools; clipping (dedicated agent, 4 test files)

## 5. acc/Cython dispatch

Only _ctypes.py and one linalg.py conditional touch ezdxf.acc. TS keeps the pure-Python branch only.
