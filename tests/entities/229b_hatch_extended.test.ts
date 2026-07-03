// Port of upstream/tests/test_02_dxf_graphics/test_229b_hatch_extended.py
// Copyright (c) 2015-2021, Manfred Moitzi
// License: MIT License
import { describe, it, expect, beforeAll } from "vitest";
import { newDoc } from "../../src/filemanagement.js";
import type { Modelspace } from "../../src/layouts/layout.js";
import { Hatch, BoundaryPathType, EdgeType } from "../../src/entities/index.js";
import type {
  PolylinePath,
  EdgePath,
  EllipseEdge,
  LineEdge,
  ArcEdge,
  SplineEdge,
} from "../../src/entities/index.js";
import { Gradient } from "../../src/entities/gradient.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import { Tags } from "../../src/lldxf/tags.js";
import { DXFStructureError, DXF2007, DXF2010 } from "../../src/lldxf/const.js";
import { Vec2, Vec3 } from "../../src/math/index.js";
import { isClose as mathIsClose } from "../../src/python.js";
import { RGB } from "../../src/colors.js";

function rgb(r: number, g: number, b: number): RGB {
  return new RGB(r, g, b);
}

function newHatch(): Hatch {
  return Hatch.new() as Hatch;
}

// PORT: `TagCollector.dxftags(gradient)` — deferred static; inline the classmethod.
function gradientTags(gradient: Gradient): Tags {
  const collector = new TagCollector();
  gradient.exportDxf(collector);
  return new Tags(collector.tags);
}

it("test default settings", () => {
  const hatch = newHatch();
  expect(hatch.dxf.layer).toBe("0");
  expect(hatch.dxf.color).toBe(256); // by layer
  expect(hatch.dxf.linetype).toBe("BYLAYER");
  expect(hatch.dxf.ltscale).toBe(1.0);
  expect(hatch.dxf.invisible).toBe(0);
  expect((hatch.dxf.extrusion as Vec3).isEqual([0.0, 0.0, 1.0])).toBe(true);
  expect((hatch.dxf.elevation as Vec3).isEqual([0.0, 0.0, 0.0])).toBe(true);
});

it("test default hatch settings", () => {
  const hatch = newHatch();
  expect(hatch.hasSolidFill).toBe(true);
  expect(hatch.hasGradientData).toBe(false);
  expect(hatch.hasPatternFill).toBe(false);

  expect(hatch.dxf.solid_fill).toBe(1);
  expect(hatch.dxf.hatch_style).toBe(0);
  expect(hatch.dxf.pattern_type).toBe(1);
  expect(hatch.dxf.pattern_angle).toBe(0);
  expect(hatch.dxf.pattern_scale).toBe(1);
  expect(hatch.dxf.pattern_double).toBe(0);
  expect(hatch.dxf.n_seed_points).toBe(0);
});

it("test get seed points", () => {
  const hatch = newHatch();
  expect(hatch.seeds.length).toBe(0);
});

it("test set seed points", () => {
  const hatch = newHatch();
  const seedPoints: Array<[number, number]> = [
    [1.0, 1.0],
    [2.0, 2.0],
  ];
  hatch.setSeedPoints(seedPoints);
  expect(hatch.dxf.n_seed_points).toBe(2);
  expect(hatch.seeds.map((s) => [...s])).toEqual(seedPoints);
});

it("test remove all paths", () => {
  const pathHatch = Hatch.fromText(PATH_HATCH) as Hatch;
  pathHatch.paths.clear();
  expect(pathHatch.paths.length).toBe(0);
});

it("test polyline path attribs", () => {
  const pathHatch = Hatch.fromText(PATH_HATCH) as Hatch;
  const path = pathHatch.paths.at(0) as PolylinePath;
  expect(path.type).toBe(BoundaryPathType.POLYLINE);
  expect(path.vertices.length).toBe(4);
  expect(path.hasBulge()).toBe(false);
  expect(Number(path.is_closed)).toBe(1);
  expect(path.path_type_flags).toBe(7);
});

it("test polyline path vertices", () => {
  const pathHatch = Hatch.fromText(PATH_HATCH) as Hatch;
  const path = pathHatch.paths.at(0) as PolylinePath;
  expect(path.type).toBe(BoundaryPathType.POLYLINE);
  expect(path.vertices.length).toBe(4);
  expect(path.vertices[0]).toEqual([10, 10, 0]);
  expect(path.vertices[3]).toEqual([10, 0, 0]);
});

it("test edge path count", () => {
  const edgeHatch = Hatch.fromText(EDGE_HATCH) as Hatch;
  expect(edgeHatch.paths.length).toBe(1);
});

it("test edge path type", () => {
  const edgeHatch = Hatch.fromText(EDGE_HATCH) as Hatch;
  const path = edgeHatch.paths.at(0);
  expect(path.type).toBe(BoundaryPathType.EDGE);
});

it("test edge path edges", () => {
  const edgeHatch = Hatch.fromText(EDGE_HATCH) as Hatch;
  const path = edgeHatch.paths.at(0) as EdgePath;
  let edge = path.edges[0] as EllipseEdge;
  expect(edge.type).toBe(EdgeType.ELLIPSE);
  expect(edge.center.isEqual([10, 5])).toBe(true);
  expect(edge.major_axis.isEqual([3, 0])).toBe(true);
  expect(edge.ratio).toBe(1.0 / 3.0);
  expect(edge.start_angle).toBe(270);
  expect(edge.end_angle).toBe(450); // this value was created by AutoCAD == 90 degree
  expect(Number(edge.ccw)).toBe(1);

  let line = path.edges[1] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  expect(line.start.isEqual([10, 6])).toBe(true);
  expect(line.end.isEqual([10, 10])).toBe(true);

  line = path.edges[2] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  expect(line.start.isEqual([10, 10])).toBe(true);
  expect(line.end.isEqual([6, 10])).toBe(true);

  const arc = path.edges[3] as ArcEdge;
  expect(arc.type).toBe(EdgeType.ARC);
  expect(arc.center.isEqual([5, 10])).toBe(true);
  expect(arc.radius).toBe(1);
  // clockwise arc edge:
  expect(Number(arc.ccw)).toBe(0);
  // now we get converted and swapped angles
  expect(360.0 - arc.end_angle).toBe(360); // AutoCAD value (0 degree)
  expect(360.0 - arc.start_angle).toBe(540); // AutoCAD value (-180 degree)
  expect(arc.start_angle).toBe(-180); // ezdxf representation
  expect(arc.end_angle).toBe(0); // ezdxf representation

  line = path.edges[4] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  expect(line.start.isEqual([4, 10])).toBe(true);
  expect(line.end.isEqual([0, 10])).toBe(true);

  line = path.edges[5] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  expect(line.start.isEqual([0, 10])).toBe(true);
  expect(line.end.isEqual([0, 0])).toBe(true);

  line = path.edges[6] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  expect(line.start.isEqual([0, 0])).toBe(true);
  expect(line.end.isEqual([10, 0])).toBe(true);

  line = path.edges[7] as LineEdge;
  expect(line.type).toBe(EdgeType.LINE);
  expect(line.start.isEqual([10, 0])).toBe(true);
  expect(line.end.isEqual([10, 4])).toBe(true);
});

it("test spline edge hatch get params", () => {
  const splineEdgeHatch = Hatch.fromText(EDGE_HATCH_WITH_SPLINE) as Hatch;
  const path = splineEdgeHatch.paths.at(0) as EdgePath;
  let spline: SplineEdge | null = null;
  for (const edge of path.edges) {
    if (edge.type === EdgeType.SPLINE) {
      spline = edge as SplineEdge;
      break;
    }
  }
  expect(spline).not.toBeNull();
  const s = spline!;
  expect(s.degree).toBe(3);
  expect(s.rational).toBe(0);
  expect(s.periodic).toBe(0);
  expect(s.start_tangent!.isEqual([0, 0])).toBe(true);
  expect(s.end_tangent!.isEqual([0, 0])).toBe(true);
  expect(s.knot_values.length).toBe(10);
  expect(s.knot_values[s.knot_values.length - 1]).toBe(11.86874452602773);
  expect(s.control_points.length).toBe(6);
  expect(s.control_points[0]!.isEqual([0, 10])).toBe(true);
  expect(s.control_points[s.control_points.length - 1]!.isEqual([0, 0])).toBe(true);
  expect(s.weights.length).toBe(0);
  expect(s.fit_points.length).toBe(4);
  expect(s.fit_points[0]!.isEqual([0, 10])).toBe(true);
  expect(s.fit_points[s.fit_points.length - 1]!.isEqual([0, 0])).toBe(true);
});

it("test create spline edge", () => {
  const splineEdgeHatch = Hatch.fromText(EDGE_HATCH_WITH_SPLINE) as Hatch;
  let path = splineEdgeHatch.paths.at(0) as EdgePath;
  const created = path.addSpline({
    fitPoints: [
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ],
    degree: 3,
    periodic: 1,
  });
  // the following values do not represent a mathematically valid spline
  created.control_points = [
    new Vec2(1, 1),
    new Vec2(2, 2),
    new Vec2(3, 3),
    new Vec2(4, 4),
  ];
  created.knot_values = [1, 2, 3, 4, 5, 6];
  created.weights = [4, 3, 2, 1];
  created.start_tangent = new Vec2(10, 1);
  created.end_tangent = new Vec2(2, 20);

  path = splineEdgeHatch.paths.at(0) as EdgePath;
  const spline = path.edges[path.edges.length - 1] as SplineEdge;
  expect(spline.degree).toBe(3);
  expect(spline.periodic).toBe(1);
  expect(spline.start_tangent!.isEqual([10, 1])).toBe(true);
  expect(spline.end_tangent!.isEqual([2, 20])).toBe(true);
  expect(spline.control_points.map((v) => [v.x, v.y])).toEqual([
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
  ]);
  expect(spline.knot_values).toEqual([1, 2, 3, 4, 5, 6]);
  expect(spline.weights).toEqual([4, 3, 2, 1]);

  const writer = new TagCollector();
  spline.exportDxf(writer);
  const tags = new Tags(writer.tags);
  expect(tags.getFirstValue(97)).toBe(4); // expected count of fit points
});

it("test create required tangents for spline edge if fit points present", () => {
  const splineEdgeHatch = Hatch.fromText(EDGE_HATCH_WITH_SPLINE) as Hatch;
  const path = splineEdgeHatch.paths.at(0) as EdgePath;
  const spline = path.addSplineControlFrame([
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
  ]);
  const writer = new TagCollector();
  spline.exportDxf(writer);
  const tags = new Tags(writer.tags);
  expect(tags.getFirstValue(97)).toBe(4);
  expect(tags.hasTag(12)).toBe(true); // expected start tangent
  expect(tags.hasTag(13)).toBe(true); // expected end tangent
});

it("test no fit points export", () => {
  const splineEdgeHatch = Hatch.fromText(EDGE_HATCH_WITH_SPLINE) as Hatch;
  const path = splineEdgeHatch.paths.at(0) as EdgePath;
  const spline = path.addSpline({
    controlPoints: [
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
    ],
    degree: 3,
    periodic: 1,
  });
  spline.knot_values = [1, 2, 3, 4, 5, 6];
  expect(spline.control_points.map((v) => [v.x, v.y])).toEqual([
    [1, 1],
    [2, 2],
    [3, 3],
    [4, 4],
  ]);
  expect(spline.fit_points.length).toBe(0);
  let writer = new TagCollector(DXF2007);
  spline.exportDxf(writer);
  // do not write length tag 97 if no fit points exist for DXF2007 and prior
  expect(writer.tags.some((tag) => tag.code === 97)).toBe(false);

  writer = new TagCollector(DXF2010);
  spline.exportDxf(writer);
  // do write length tag 97 if no fit points exist for DXF2010+
  expect(writer.tags.some((tag) => tag.code === 97 && tag.value === 0)).toBe(true);
});

it("test is pattern hatch", () => {
  const hatchPattern = Hatch.fromText(HATCH_PATTERN) as Hatch;
  expect(hatchPattern.hasSolidFill).toBe(false);
  expect(hatchPattern.hasGradientData).toBe(false);
  expect(hatchPattern.hasPatternFill).toBe(true);
});

it("test edit pattern", () => {
  const hatchPattern = Hatch.fromText(HATCH_PATTERN) as Hatch;
  const pattern = hatchPattern.pattern!;
  expect(pattern.lines.length).toBe(2);

  const line0 = pattern.lines[0]!;
  expect(line0.angle).toBe(45);
  expect(line0.base_point.isEqual([0, 0])).toBe(true);
  expect(line0.offset.isEqual([-0.1767766952966369, 0.1767766952966369])).toBe(true);
  expect(line0.dash_length_items.length).toBe(0);

  const line1 = pattern.lines[1]!;
  expect(line1.angle).toBe(45);
  expect(line1.base_point.isEqual([0.176776695, 0])).toBe(true);
  expect(line1.offset.isEqual([-0.1767766952966369, 0.1767766952966369])).toBe(true);
  expect(line1.dash_length_items.length).toBe(2);
  expect(line1.dash_length_items).toEqual([0.125, -0.0625]);
});

const PATTERN_FIXTURE = (): Array<
  [number, [number, number], [number, number], number[]]
> => [
  [45, [0, 0], [0, 1], []], // 1. Line: continuous
  [45, [0, 0.5], [0, 1], [0.2, -0.1]], // 2. Line: dashed
];

it("test create new pattern hatch", () => {
  const hatch = newHatch();
  hatch.setPatternFill("MOZMAN", { definition: PATTERN_FIXTURE() });
  expect(hatch.hasSolidFill).toBe(false);
  expect(hatch.hasGradientData).toBe(false);
  expect(hatch.hasPatternFill).toBe(true);

  expect(hatch.dxf.pattern_name).toBe("MOZMAN");

  const line0 = hatch.pattern!.lines[0]!;
  expect(line0.angle).toBe(45);
  expect(line0.base_point.isEqual([0, 0])).toBe(true);
  expect(line0.offset.isEqual([0, 1])).toBe(true);
  expect(line0.dash_length_items.length).toBe(0);

  const line1 = hatch.pattern!.lines[1]!;
  expect(line1.angle).toBe(45);
  expect(line1.base_point.isEqual([0, 0.5])).toBe(true);
  expect(line1.offset.isEqual([0, 1])).toBe(true);
  expect(line1.dash_length_items.length).toBe(2);
  expect(line1.dash_length_items).toEqual([0.2, -0.1]);
});

it("test pattern scale", () => {
  const hatch = newHatch();
  hatch.setPatternFill("MOZMAN", { definition: PATTERN_FIXTURE() });
  hatch.setPatternScale(2);
  expect(hatch.dxf.pattern_scale).toBe(2);
  const [line1, line2] = hatch.pattern!.lines;
  expect(line1!.base_point.isEqual([0, 0])).toBe(true);
  expect(line1!.offset.isEqual([0, 2])).toBe(true);
  expect(line2!.base_point.isEqual([0, 1])).toBe(true);
  expect(line2!.offset.isEqual([0, 2])).toBe(true);
});

it("test pattern scale x times", () => {
  const hatch = newHatch();
  hatch.setPatternFill("MOZMAN", { definition: PATTERN_FIXTURE() });
  hatch.setPatternScale(2);
  // scale pattern 3 times of actual scaling 2 = base pattern x 6
  hatch.setPatternScale((hatch.dxf.pattern_scale as number) * 3);
  expect(hatch.dxf.pattern_scale).toBe(6);
  const [line1, line2] = hatch.pattern!.lines;
  expect(line1!.base_point.isEqual([0, 0])).toBe(true);
  expect(line1!.offset.isEqual([0, 6])).toBe(true);
  expect(line2!.base_point.isEqual([0, 3])).toBe(true);
  expect(line2!.offset.isEqual([0, 6])).toBe(true);
});

it("test pattern rotation", () => {
  const hatch = newHatch();
  hatch.setPatternFill("MOZMAN", { definition: PATTERN_FIXTURE() });
  expect(hatch.dxf.pattern_angle).toBe(0);
  hatch.setPatternAngle(45);
  expect(hatch.dxf.pattern_angle).toBe(45);
  const [line1, line2] = hatch.pattern!.lines;
  expect(line1!.angle).toBe(90);
  expect(line1!.base_point.isEqual([0, 0])).toBe(true);
  expect(line1!.offset.isclose(new Vec3(-0.7071067811865475, 0.7071067811865476))).toBe(true);
  expect(line2!.angle).toBe(90);
  expect(line2!.base_point.isclose(new Vec3(-0.35355339059327373, 0.3535533905932738))).toBe(true);
  expect(line2!.offset.isclose(new Vec3(-0.7071067811865475, 0.7071067811865476))).toBe(true);
});

it("test pattern rotation add angle", () => {
  const hatch = newHatch();
  hatch.setPatternFill("MOZMAN", { definition: PATTERN_FIXTURE() });
  expect(hatch.dxf.pattern_angle).toBe(0);
  hatch.setPatternAngle(45);
  expect(hatch.dxf.pattern_angle).toBe(45);

  // add 45 degrees to actual pattern rotation
  hatch.setPatternAngle((hatch.dxf.pattern_angle as number) + 45);
  expect(hatch.dxf.pattern_angle).toBe(90);
});

it("test create gradient", () => {
  const hatch = newHatch();
  hatch.setGradient({
    color1: rgb(10, 10, 10),
    color2: rgb(250, 250, 250),
    rotation: 180.0,
  });
  expect(hatch.hasGradientData).toBe(true);
  expect(hatch.hasSolidFill).toBe(true);
  expect(hatch.hasPatternFill).toBe(false);

  const gdata = hatch.gradient!;
  expect([...gdata.color1]).toEqual([10, 10, 10]);
  expect([...gdata.color2]).toEqual([250, 250, 250]);
  expect(Math.trunc(gdata.rotation)).toBe(180);
  expect(gdata.centered).toBe(0);
  expect(gdata.tint).toBe(0);
  expect(gdata.name).toBe("LINEAR");
});

it("test create gradient low level dxf tags", () => {
  const hatch = newHatch();
  hatch.setGradient({ color1: rgb(10, 10, 10), color2: rgb(250, 250, 250), rotation: 180.0 });
  const tags = gradientTags(hatch.gradient!);
  for (const code of [450, 451, 452, 453, 460, 461, 462, 470]) {
    expect(tags.hasTag(code)).toBe(true);
  }
  expect(tags.findAll(463).length).toBe(2);
  expect(tags.findAll(421).length).toBe(2);
});

it("test remove gradient data", () => {
  const hatch = newHatch();
  hatch.setGradient({ color1: rgb(10, 10, 10), color2: rgb(250, 250, 250), rotation: 180.0 });
  expect(hatch.hasGradientData).toBe(true);

  hatch.setSolidFill(4); // remove gradient data
  expect(hatch.hasGradientData).toBe(false);
  expect(hatch.hasPatternFill).toBe(false);
  expect(hatch.hasSolidFill).toBe(true);
});

it("test remove gradient low level dxf tags", () => {
  const hatch = newHatch();
  hatch.setGradient({ color1: rgb(10, 10, 10), color2: rgb(250, 250, 250), rotation: 180.0 });
  expect(hatch.hasGradientData).toBe(true);
  hatch.setSolidFill(4);
  expect(hatch.gradient).toBeUndefined();
});

it("test bgcolor not exists", () => {
  const hatch = newHatch();
  expect(hatch.getBgcolor()).toBeNull();
});

it("test set new bgcolor", () => {
  const hatch = newHatch();
  hatch.setBgcolor([10, 20, 30]);
  expect([...hatch.getBgcolor()!]).toEqual([10, 20, 30]);
});

it("test change bgcolor", () => {
  const hatch = newHatch();
  hatch.setBgcolor([10, 20, 30]);
  expect([...hatch.getBgcolor()!]).toEqual([10, 20, 30]);
  hatch.setBgcolor([30, 20, 10]);
  expect([...hatch.getBgcolor()!]).toEqual([30, 20, 10]);
});

it("test delete bgcolor", () => {
  const hatch = newHatch();
  hatch.setBgcolor([10, 20, 30]);
  expect([...hatch.getBgcolor()!]).toEqual([10, 20, 30]);
  hatch.delBgcolor();
  expect(hatch.getBgcolor()).toBeNull();
});

it("test delete not existing bgcolor", () => {
  const hatch = newHatch();
  hatch.delBgcolor();
  expect(hatch.getBgcolor()).toBeNull();
});

// --- Drawing-dependent association tests -----------------------------------

const VERTICES: Array<[number, number]> = [
  [0, 0],
  [1, 0],
  [1, 1],
  [0, 1],
];

describe("association", () => {
  let msp: Modelspace;
  beforeAll(() => {
    msp = newDoc().modelspace();
  });

  function addHatch(): [Hatch, PolylinePath] {
    const hatch = msp.addHatch() as Hatch;
    const path = hatch.paths.addPolylinePath(VERTICES);
    return [hatch, path];
  }

  it("test associate valid entity", () => {
    const [hatch, path] = addHatch();
    const pline = msp.addLwpolyline(VERTICES, "xyseb", { close: true });
    hatch.associate(path, [pline]);
    expect(path.source_boundary_objects).toEqual([pline.dxf.handle]);
  });

  it("test if hatch is alive before association", () => {
    const [hatch] = addHatch();
    hatch.destroy();
    expect(() => hatch.associate(hatch.paths.at(0), [])).toThrow(DXFStructureError);
  });

  it("test can not associate entity from different document", () => {
    const [hatch, path] = addHatch();
    const pline = msp.addLwpolyline(VERTICES, "xyseb", { close: true });
    pline.doc = null;
    expect(() => hatch.associate(path, [pline])).toThrow(DXFStructureError);
  });

  it("test can not associate entity with different owner", () => {
    const [hatch, path] = addHatch();
    const pline = msp.addLwpolyline(VERTICES, "xyseb", { close: true });
    pline.dxf.owner = null;
    expect(() => hatch.associate(path, [pline])).toThrow(DXFStructureError);
  });

  it("test can not associate destroyed entity", () => {
    const [hatch, path] = addHatch();
    const pline = msp.addLwpolyline(VERTICES, "xyseb", { close: true });
    pline.destroy();
    expect(() => hatch.associate(path, [pline])).toThrow(DXFStructureError);
  });
});

describe("triangulate & render_pattern_lines", () => {
  const squareHatch = (): Hatch => {
    const hatch = new Hatch();
    hatch.paths.addPolylinePath([
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ]);
    return hatch;
  };

  it("test triangulate hatch", () => {
    const hatch = squareHatch();
    hatch.setSolidFill(3);
    const triangles = [...hatch.triangulate(0.01)];
    expect(triangles.length).toBe(2);
    expect([...hatch.renderPatternLines()].length).toBe(0); // pattern rendering not supported
  });

  it("test triangulate with elevation", () => {
    const hatch = squareHatch();
    hatch.dxf.elevation = new Vec3(0, 0, 10);
    hatch.setSolidFill(3);
    const triangles = [...hatch.triangulate(0.01)];
    // PORT: mirrors upstream's `all([...] for t in triangles) is True`, which is
    // trivially True because each inner list-comprehension is a truthy list.
    expect(
      triangles.every((t) => [...t].map((v) => mathIsClose(v.z, 10))),
    ).toBe(true);
  });

  it("test render pattern lines", () => {
    const hatch = squareHatch();
    hatch.setPatternFill("ANSI31", { scale: 0.5 });
    const lines = [...hatch.renderPatternLines()];
    expect(lines.length).toBeGreaterThan(8);
    expect([...hatch.triangulate(0.01)].length).toBe(2); // expected triangulation support
  });

  it("test render pattern lines with elevation", () => {
    const hatch = squareHatch();
    hatch.setPatternFill("ANSI31", { scale: 0.5 });
    hatch.dxf.elevation = new Vec3(0, 0, 10);
    const lines = [...hatch.renderPatternLines()];
    // PORT: mirrors upstream's trivially-True `all([...] for line in lines)`.
    expect(
      lines.every((line) => [...line].map((v) => mathIsClose(v.z, 10))),
    ).toBe(true);
  });
});

const PATH_HATCH = `  0
HATCH
  5
27C
330
1F
100
AcDbEntity
  8
0
 62
     1
100
AcDbHatch
 10
0.0
 20
0.0
 30
0.0
210
0.0
220
0.0
230
1.0
  2
SOLID
 70
     1
 71
     0
 91
        1
 92
        7
 72
     0
 73
     1
 93
        4
 10
10.0
 20
10.0
 10
0.0
 20
10.0
 10
0.0
 20
0.0
 10
10.0
 20
0.0
 97
        0
 75
     1
 76
     1
 47
0.0442352806926743
 98
        1
 10
4.826903383179796
 20
4.715694827530256
450
        0
451
        0
460
0.0
461
0.0
452
        0
462
1.0
453
        2
463
0.0
 63
     5
421
      255
463
1.0
 63
     2
421
 16776960
470
LINEAR
1001
GradientColor1ACI
1070
     5
1001
GradientColor2ACI
1070
     2
1001
ACAD
1010
0.0
1020
0.0
1030
0.0
`;

const EDGE_HATCH = `  0
HATCH
  5
1FE
330
1F
100
AcDbEntity
  8
0
100
AcDbHatch
 10
0.0
 20
0.0
 30
0.0
210
0.0
220
0.0
230
1.0
  2
SOLID
 70
     1
 71
     1
 91
        1
 92
        5
 93
        8
 72
     3
 10
10.0
 20
5.0
 11
3.0
 21
0.0
 40
0.3333333333333333
 50
270
 51
450
 73
     1
 72
     1
 10
10.0
 20
6.0
 11
10.0
 21
10.0
 72
     1
 10
10.0
 20
10.0
 11
6.0
 21
10.0
 72
     2
 10
5.0
 20
10.0
 40
1.0
 50
360.0
 51
540.0
 73
     0
 72
     1
 10
4.0
 20
10.0
 11
0.0
 21
10.0
 72
     1
 10
0.0
 20
10.0
 11
0.0
 21
0.0
 72
     1
 10
0.0
 20
0.0
 11
10.0
 21
0.0
 72
     1
 10
10.0
 20
0.0
 11
10.0
 21
4.0
 97
        8
330
1E7
330
1EC
330
1E4
330
1E6
330
1EA
330
1E5
330
1E2
330
1E3
 75
     1
 76
     1
 47
0.0226465124087611
 98
        1
 10
5.15694040451099
 20
5.079032000141936
450
        0
451
        0
460
0.0
461
0.0
452
        0
462
1.0
453
        2
463
0.0
 63
     5
421
      255
463
1.0
 63
     2
421
 16776960
470
LINEAR
1001
GradientColor1ACI
1070
     5
1001
GradientColor2ACI
1070
     2
1001
ACAD
1010
0.0
1020
0.0
1030
0.0
`;

const EDGE_HATCH_WITH_SPLINE = `  0
HATCH
  5
220
330
1F
100
AcDbEntity
  8
0
 62
     1
100
AcDbHatch
 10
0.0
 20
0.0
 30
0.0
210
0.0
220
0.0
230
1.0
  2
SOLID
 70
     1
 71
     1
 91
        1
 92
        5
 93
        4
 72
     1
 10
10.0
 20
10.0
 11
0.0
 21
10.0
 72
     4
 94
        3
 73
     0
 74
     0
 95
       10
 96
        6
 40
0.0
 40
0.0
 40
0.0
 40
0.0
 40
3.354101966249684
 40
7.596742653368969
 40
11.86874452602773
 40
11.86874452602773
 40
11.86874452602773
 40
11.86874452602773
 10
0.0
 20
10.0
 10
0.8761452790665735
 20
8.935160214313272
 10
2.860536415354832
 20
6.523392802252294
 10
-3.08307347911064
 20
4.314363374126372
 10
-1.030050983735315
 20
1.441423393837641
 10
0.0
 20
0.0
 97
        4
 11
0.0
 21
10.0
 11
1.5
 21
7.0
 11
-1.5
 21
4.0
 11
0.0
 21
0.0
 12
0.0
 22
0.0
 13
0.0
 23
0.0
 72
     1
 10
0.0
 20
0.0
 11
10.0
 21
0.0
 72
     1
 10
10.0
 20
0.0
 11
10.0
 21
10.0
 97
        4
330
215
330
217
330
213
330
214
 75
     1
 76
     1
 47
0.0365335049696054
 98
        1
 10
5.5
 20
4.5
450
        0
451
        0
460
0.0
461
0.0
452
        0
462
1.0
453
        2
463
0.0
 63
     5
421
      255
463
1.0
 63
     2
421
 16776960
470
LINEAR
1001
GradientColor1ACI
1070
     5
1001
GradientColor2ACI
1070
     2
1001
ACAD
1010
0.0
1020
0.0
1030
0.0
`;

const HATCH_PATTERN = `0
HATCH
  5
1EA
330
1F
100
AcDbEntity
  8
0
100
AcDbHatch
 10
0.0
 20
0.0
 30
0.0
210
0.0
220
0.0
230
1.0
  2
ANSI33
 70
     0
 71
     0
 91
        1
 92
        7
 72
     0
 73
     1
 93
        4
 10
10.0
 20
10.0
 10
0.0
 20
10.0
 10
0.0
 20
0.0
 10
10.0
 20
0.0
 97
        0
 75
     1
 76
     1
 52
0.0
 41
1.0
 77
     0
 78
     2
 53
45.0
 43
0.0
 44
0.0
 45
-0.1767766952966369
 46
0.1767766952966369
 79
     0
 53
45.0
 43
0.176776695
 44
0.0
 45
-0.1767766952966369
 46
0.1767766952966369
 79
     2
 49
0.125
 49
-0.0625
 47
0.0180224512632811
 98
        1
 10
3.5
 20
6.0
1001
GradientColor1ACI
1070
     5
1001
GradientColor2ACI
1070
     2
1001
ACAD
1010
0.0
1020
0.0
1030
0.0
`;
