//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_531_acis_entities.py
import { describe, it, expect } from "vitest";
import {
  load,
  exportSat,
  exportSab,
  ExportError,
} from "../../src/acis/api.js";
import * as sat from "../../src/acis/sat.js";
import * as sab from "../../src/acis/sab.js";
import * as entities from "../../src/acis/entities.js";
import { AcisHeader } from "../../src/acis/hdr.js";
import { Tags } from "../../src/acis/const.js";
import * as mesh from "../../src/acis/mesh.js";
import { Matrix44 } from "../../src/math/index.js";
import { cube } from "../../src/render/forms.js";
import {
  PRISM_SAT,
  CUBE777_SAT_400,
  CUBE777_SAT_700,
  CUBE777_SAB_R2013,
  CUBE777_SAB_R2018,
  type AnyCube,
} from "./acisFixtures.js";

const ANY_CUBE: [string, AnyCube][] = [
  ["SAT_400", CUBE777_SAT_400],
  ["SAT_700", CUBE777_SAT_700],
  ["SAB_R2013", CUBE777_SAB_R2013],
  ["SAB_R2018", CUBE777_SAB_R2018],
];

describe.each(ANY_CUBE)("test load any format (%s)", (_name, anyCube) => {
  it("loads one body", () => {
    const bodies = load(anyCube);
    expect(bodies.length).toBe(1);
  });
});

// The `body` fixture uses the SAT_700 cube. Memoized so identity checks (`is`
// in upstream) hold, mirroring pytest's module-scoped `body` fixture.
let _cubeBody: entities.Body | null = null;
function cubeBody(): entities.Body {
  if (_cubeBody === null) {
    _cubeBody = load(CUBE777_SAT_700)[0]!;
  }
  return _cubeBody;
}

describe("TestBody", () => {
  it("type", () => {
    expect(cubeBody().type).toBe("body");
  });
  it("has transform attribute", () => {
    expect(cubeBody().transform.isNone).toBe(false);
  });
  it("transform attribute was loaded", () => {
    const m = (cubeBody().transform as entities.Transform).matrix;
    expect(m.getRow(3)).toEqual([388.5, 388.5, 388.5, 1.0]);
  });
  it("has wire attribute", () => {
    expect(cubeBody().wire.isNone).toBe(true);
  });
  it("get all lumps as a list", () => {
    const lumps = cubeBody().lumps();
    expect(lumps.length).toBe(1);
    expect(lumps[0] instanceof entities.Lump).toBe(true);
  });
  it("append lumps", () => {
    const body = new entities.Body();
    expect(body.lumps().length).toBe(0);
    body.appendLump(new entities.Lump());
    expect(body.lumps().length).toBe(1);
    body.appendLump(new entities.Lump());
    expect(body.lumps().length).toBe(2);
  });
});

describe("TestLump", () => {
  it("lump type", () => {
    expect(cubeBody().lump.type).toBe("lump");
  });
  it("back pointer to body", () => {
    const body = cubeBody();
    expect((body.lump as entities.Lump).body).toBe(body);
  });
  it("has no next lump", () => {
    expect((cubeBody().lump as entities.Lump).nextLump.isNone).toBe(true);
  });
  it("has attribute to first shell", () => {
    expect((cubeBody().lump as entities.Lump).shell.isNone).toBe(false);
  });
  it("get all shells as a list", () => {
    const shells = (cubeBody().lump as entities.Lump).shells();
    expect(shells.length).toBe(1);
    expect(shells[0] instanceof entities.Shell).toBe(true);
  });
  it("append shells", () => {
    const body = new entities.Body();
    const lump = new entities.Lump();
    body.appendLump(lump);
    expect(lump.shells().length).toBe(0);
    lump.appendShell(new entities.Shell());
    expect(lump.shells().length).toBe(1);
    lump.appendShell(new entities.Shell());
    expect(lump.shells().length).toBe(2);
  });
});

describe("TestShell", () => {
  const shell = (): entities.Shell =>
    (cubeBody().lump as entities.Lump).shell as entities.Shell;
  it("shell type", () => {
    expect(shell().type).toBe("shell");
  });
  it("back pointer to lump", () => {
    const body = cubeBody();
    const sh = (body.lump as entities.Lump).shell as entities.Shell;
    expect((sh.lump as entities.Lump).shell).toBe(sh);
  });
  it("has no next shell", () => {
    expect(shell().nextShell.isNone).toBe(true);
  });
  it("get all faces as a list", () => {
    const faces = shell().faces();
    expect(faces.length).toBe(6);
    expect(faces[0] instanceof entities.Face).toBe(true);
  });
  it("append faces", () => {
    const body = new entities.Body();
    const lump = new entities.Lump();
    const sh = new entities.Shell();
    body.appendLump(lump);
    lump.appendShell(sh);
    expect(sh.faces().length).toBe(0);
    sh.appendFace(new entities.Face());
    expect(sh.faces().length).toBe(1);
    sh.appendFace(new entities.Face());
    expect(sh.faces().length).toBe(2);
  });
});

describe("TestFace", () => {
  const face = (): entities.Face =>
    ((cubeBody().lump as entities.Lump).shell as entities.Shell)
      .face as entities.Face;
  it("face type", () => {
    expect(face().type).toBe("face");
  });
  it("back pointer to shell", () => {
    const body = cubeBody();
    const sh = (body.lump as entities.Lump).shell as entities.Shell;
    expect((sh.face as entities.Face).shell).toBe(sh);
  });
  it("has attribute surface", () => {
    expect(face().surface.type).toBe("plane-surface");
  });
  it("face features", () => {
    const f = face();
    expect(f.sense).toBe(false);
    expect(f.doubleSided).toBe(false);
    expect(f.containment).toBe(false);
  });
  it("traverse all six cube faces", () => {
    let f = face();
    let count = 1;
    while (!f.nextFace.isNone) {
      count += 1;
      f = f.nextFace as entities.Face;
    }
    expect(count).toBe(6);
  });
});

describe("TestPolyhedronFaceBuilder", () => {
  const builder = (): mesh.PolyhedronFaceBuilder =>
    new mesh.PolyhedronFaceBuilder(cube());
  it("creates six faces", () => {
    expect(builder().acisFaces().length).toBe(6);
  });
  it("each face defines a plane surface", () => {
    for (const face of builder().acisFaces()) {
      expect(face.surface.type).toBe("plane-surface");
    }
  });
});

describe("TestPlane", () => {
  const plane = (): entities.Plane =>
    (((cubeBody().lump as entities.Lump).shell as entities.Shell)
      .face as entities.Face).surface as entities.Plane;
  it("plane type", () => {
    expect(plane().type).toBe("plane-surface");
  });
  it("plane location", () => {
    expect(plane().origin.isclose([0, 0, 388.5])).toBe(true);
  });
  it("plane normal", () => {
    expect(plane().normal.isclose([0, 0, 1])).toBe(true);
  });
  it("plane u dir", () => {
    expect(plane().uDir.isclose([1, 0, 0])).toBe(true);
  });
  it("plane has infinite bounds", () => {
    const p = plane();
    expect(Number.isFinite(p.uBounds[0])).toBe(false);
    expect(Number.isFinite(p.uBounds[1])).toBe(false);
    expect(Number.isFinite(p.vBounds[0])).toBe(false);
    expect(Number.isFinite(p.vBounds[1])).toBe(false);
  });
});

describe("TestLoop", () => {
  const loop = (): entities.Loop =>
    (((cubeBody().lump as entities.Lump).shell as entities.Shell)
      .face as entities.Face).loop as entities.Loop;
  it("loop type", () => {
    expect(loop().type).toBe("loop");
  });
  it("cube face has only one loop", () => {
    expect(loop().nextLoop.isNone).toBe(true);
  });
  it("loop references the parent face", () => {
    const l = loop();
    expect((l.face as entities.Face).loop).toBe(l);
  });
  it("set closed coedges", () => {
    const l = new entities.Loop();
    const coedges = [
      new entities.Coedge(),
      new entities.Coedge(),
      new entities.Coedge(),
    ];
    l.setCoedges(coedges, true);
    expect(l.coedges()).toEqual(coedges);
  });
  it("set open coedges", () => {
    const l = new entities.Loop();
    const coedges = [
      new entities.Coedge(),
      new entities.Coedge(),
      new entities.Coedge(),
    ];
    l.setCoedges(coedges, false);
    expect((l.coedge as entities.Coedge).prevCoedge.isNone).toBe(true);
    expect(l.coedges()).toEqual(coedges);
  });
});

describe("TestCoedge", () => {
  const coedge = (): entities.Coedge =>
    ((((cubeBody().lump as entities.Lump).shell as entities.Shell)
      .face as entities.Face).loop as entities.Loop).coedge as entities.Coedge;
  it("coedge type", () => {
    expect(coedge().type).toBe("coedge");
  });
  it("coedges are organized as a forward linked list", () => {
    const co = coedge();
    let next = co.nextCoedge as entities.Coedge;
    const coEdges: entities.Coedge[] = [next];
    while (next !== co) {
      next = next.nextCoedge as entities.Coedge;
      coEdges.push(next);
    }
    expect(coEdges.length).toBe(4);
  });
  it("coedges are organized as a reverse linked list", () => {
    const co = coedge();
    let prev = co.prevCoedge as entities.Coedge;
    const coEdges: entities.Coedge[] = [prev];
    while (prev !== co) {
      prev = prev.prevCoedge as entities.Coedge;
      coEdges.push(prev);
    }
    expect(coEdges.length).toBe(4);
  });
  it("partner co edge count is two", () => {
    expect(coedge().partnerCoedges().length).toBe(1);
  });
  it("co edges have partner co edges other faces", () => {
    const co = coedge();
    expect((co.partnerCoedge as entities.Coedge).partnerCoedge).toBe(co);
  });
  it("sense of co edge is forward", () => {
    expect(coedge().sense).toBe(false);
  });
  it("co edge references the parent loop", () => {
    const co = coedge();
    expect((co.loop as entities.Loop).coedge).toBe(co);
  });
});

it("test default partner co edge count is two", () => {
  const coedge = new entities.Coedge();
  expect(coedge.partnerCoedges().length).toBe(0);
});

describe("TestEdge", () => {
  const edge = (): entities.Edge =>
    (((((cubeBody().lump as entities.Lump).shell as entities.Shell)
      .face as entities.Face).loop as entities.Loop).coedge as entities.Coedge)
      .edge as entities.Edge;
  it("edge type", () => {
    expect(edge().type).toBe("edge");
  });
  it("edge has a start vertex", () => {
    expect(edge().startVertex.isNone).toBe(false);
  });
  it("edge has an end vertex", () => {
    expect(edge().endVertex.isNone).toBe(false);
  });
  it("sense of edge is forward", () => {
    expect(edge().sense).toBe(false);
  });
  it("underlying curve of edge", () => {
    expect(edge().curve.type).toBe("straight-curve");
  });
  it("edge is referenced by two parent co edges", () => {
    const e = edge();
    const parent = e.coedge as entities.Coedge;
    expect(parent.edge).toBe(e);
    expect((parent.partnerCoedge as entities.Coedge).edge).toBe(e);
  });
});

describe("TestVertex", () => {
  const vertex = (): entities.Vertex =>
    ((((((cubeBody().lump as entities.Lump).shell as entities.Shell)
      .face as entities.Face).loop as entities.Loop).coedge as entities.Coedge)
      .edge as entities.Edge).startVertex as entities.Vertex;
  it("vertex type", () => {
    expect(vertex().type).toBe("vertex");
  });
  it("vertex references parent edge", () => {
    const v = vertex();
    expect((v.edge as entities.Edge).startVertex).toBe(v);
  });
});

describe("TestPoint", () => {
  const startEdge = (): entities.Edge =>
    (((((cubeBody().lump as entities.Lump).shell as entities.Shell)
      .face as entities.Face).loop as entities.Loop).coedge as entities.Coedge)
      .edge as entities.Edge;
  const point = (): entities.Point =>
    (startEdge().startVertex as entities.Vertex).point as entities.Point;
  it("point type", () => {
    // point via edge.start_vertex.point
    expect(
      (startEdge().startVertex as entities.Vertex).point.type,
    ).toBe("point");
  });
  it("point location", () => {
    const p = point();
    expect(p.location.isclose([388.5, -388.5, 388.5])).toBe(true);
  });
  it("get all points", () => {
    const body = cubeBody();
    let face = ((body.lump as entities.Lump).shell as entities.Shell)
      .face as entities.Face;
    const vertices = new Set<string>();
    while (!face.isNone) {
      const firstCoedge = (face.loop as entities.Loop).coedge as entities.Coedge;
      let coedge = firstCoedge;
      for (;;) {
        const loc = (
          ((coedge.edge as entities.Edge).startVertex as entities.Vertex)
            .point as entities.Point
        ).location;
        vertices.add(`${loc.x},${loc.y},${loc.z}`);
        coedge = coedge.nextCoedge as entities.Coedge;
        if (coedge === firstCoedge) break;
      }
      face = face.nextFace as entities.Face;
    }
    expect(vertices.size).toBe(8);
  });
});

const prism700 = (): entities.Body[] => load(PRISM_SAT);

describe("TestExportSat", () => {
  it("export rejects unsupported acis versions", () => {
    expect(() => exportSat(prism700(), 400)).toThrow(ExportError);
  });
  it("export acis 700", () => {
    const data = exportSat(prism700());
    expect(data.length).toBe(117); // includes header
    expect(data[data.length - 1]).toBe("End-of-ACIS-data "); // extra space!
  });
});

describe("TestExportSab21800", () => {
  it("export rejects unsupported acis versions", () => {
    expect(() => exportSab(prism700(), 400)).toThrow(ExportError);
  });
  it("reload records from acis export", () => {
    const data = exportSab(prism700());
    const decoder = new sab.Decoder(data);
    const header = decoder.readHeader();
    expect(header.version).toBe(21800);
    const records = [...decoder.readRecords()];
    expect(records.length).toBe(115); // excludes header
    expect(records[records.length - 1]![0]!.value).toBe("End-of-ASM-data");
  });
});

it("test load mesh from exported sat data", () => {
  const bodies = load(exportSat(prism700()));
  const m = mesh.meshFromBody(bodies[0]!)[0]!;
  expect(m.vertices.length).toBe(8);
  expect(m.faces.length).toBe(10);
});

it("test load mesh from exported sab data", () => {
  const bodies = load(exportSab(prism700()));
  const m = mesh.meshFromBody(bodies[0]!)[0]!;
  expect(m.vertices.length).toBe(8);
  expect(m.faces.length).toBe(10);
});

describe("TestExportTransform", () => {
  const header = (): AcisHeader => {
    const h = new AcisHeader();
    h.version = 700;
    return h;
  };
  it("export sat identity matrix", () => {
    const satExporter = new sat.SatExporter(header());
    const data: sat.SatData[] = [];
    const exporter = new sat.SatDataExporter(satExporter, data);
    const t = new entities.Transform();
    t.matrix = new Matrix44();
    t.export(exporter);
    expect(data.join(" ")).toBe(
      "1 0 0 0 1 0 0 0 1 0 0 0 1 no_rotate no_reflect no_shear",
    );
  });
  it("export sab identity matrix", () => {
    const sabExporter = new sab.SabExporter(header());
    const data: sab.Token[] = [];
    const exporter = new sab.SabDataExporter(sabExporter, data);
    const t = new entities.Transform();
    t.matrix = new Matrix44();
    t.export(exporter);
    expect([data[0]!.tag, data[0]!.value]).toEqual([
      Tags.LITERAL_STR,
      // The last space is important!
      "1 0 0 0 1 0 0 0 1 0 0 0 1 no_rotate no_reflect no_shear ",
    ]);
  });
});
