// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of test_228_mesh.py — the MESH entity.
//
// PORT: the audit tests use a minimal in-file `Auditor` mock (fixes/errors
// lists + a deferred trashcan), because the real `Auditor` is a phase-6 module
// (src/audit.ts is a stub interface). `doc.audit()` is likewise unported, so
// `test_auditor_destroys_invalid_meshes...` drives `mesh.audit()` + the mock's
// `emptyTrashcan()` directly, exercising the same MESH audit behavior.
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { ENTITY_CLASSES } from "../../src/entities/factory.js";
import { Mesh } from "../../src/entities/mesh.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import { Vec3, Matrix44 } from "../../src/math/index.js";
import { DXFValueError } from "../../src/lldxf/const.js";
import { AuditError, type Auditor } from "../../src/audit.js";
import type { DXFEntity } from "../../src/entities/dxfentity.js";

/** PORT: minimal Auditor mock — real Auditor is phase 6. */
function makeAuditor(doc: unknown): Auditor & {
  fixes: { code: number; message: string }[];
  errors: { code: number; message: string }[];
  reset(): void;
  emptyTrashcan(): void;
} {
  const trashcan = new Set<DXFEntity>();
  const fixes: { code: number; message: string }[] = [];
  const errors: { code: number; message: string }[] = [];
  const noop = (): void => {};
  return {
    doc,
    entitydb: undefined,
    fixes,
    errors,
    addError(code: number, message = "") {
      errors.push({ code, message });
    },
    fixedError(code: number, message = "") {
      fixes.push({ code, message });
    },
    trash(entity: unknown) {
      const e = entity as DXFEntity;
      if (e && e.isAlive) trashcan.add(e);
    },
    reset() {
      fixes.length = 0;
      errors.length = 0;
      trashcan.clear();
    },
    emptyTrashcan() {
      for (const e of trashcan) e.destroy();
      trashcan.clear();
    },
    addPostAuditJob: noop,
    checkOwnerExist: noop,
    checkForValidLayerName: noop,
    checkEntityColorIndex: noop,
    checkEntityLinetype: noop,
    checkEntityLineweight: noop,
    checkExtrusionVector: noop,
    checkTextStyle: noop,
    checkTransparency: noop,
  } as unknown as Auditor & {
    fixes: { code: number; message: string }[];
    errors: { code: number; message: string }[];
    reset(): void;
    emptyTrashcan(): void;
  };
}

function makeEntity(): Mesh {
  return Mesh.fromText(MESH) as Mesh;
}

describe("MESH entity", () => {
  it("registered", () => {
    expect(ENTITY_CLASSES.has("MESH")).toBe(true);
  });

  it("default init", () => {
    const entity = new Mesh();
    expect(entity.dxftype()).toBe("MESH");
    expect(entity.dxf.handle).toBeNull();
    expect(entity.dxf.owner).toBeNull();
  });

  it("default new", () => {
    const entity = Mesh.new({
      handle: "ABBA",
      owner: "0",
      dxfattribs: {
        color: 7,
        version: 3,
        blend_crease: 1,
        subdivision_levels: 2,
      },
    }) as Mesh;
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(7);
    expect(entity.dxf.version).toBe(3);
    expect(entity.dxf.blend_crease).toBe(1);
    expect(entity.dxf.subdivision_levels).toBe(2);
  });

  it("load from text", () => {
    const entity = makeEntity();
    expect(entity.dxf.layer).toBe("0");
    expect(entity.dxf.color).toBe(256); // default color is 256 (by layer)
    expect(entity.dxf.version).toBe(2);
    expect(entity.dxf.blend_crease).toBe(0);
    expect(entity.dxf.subdivision_levels).toBe(0);
  });

  it("export without vertices or faces", () => {
    // MESH without vertices/faces creates an invalid DXF file for AutoCAD.
    const entity = Mesh.fromText(MESH) as Mesh;
    const collector = new TagCollector();
    entity.exportDxf(collector);
    expect(collector.tags.length).toBe(0);
  });
});

describe("MESH with document", () => {
  const doc = newDoc("R2000");
  const msp = doc.modelspace();
  const makeMesh = (): Mesh => Mesh.fromText(MESH2, doc) as Mesh;

  it("mesh properties", () => {
    const mesh = makeMesh();
    expect(mesh.dxftype()).toBe("MESH");
    expect(mesh.dxf.color).toBe(256);
    expect(mesh.dxf.layer).toBe("0");
    expect(mesh.dxf.linetype).toBe("BYLAYER");
    expect(mesh.dxf.paperspace).toBe(0);
  });

  it("mesh dxf attribs", () => {
    const mesh = makeMesh();
    expect(mesh.dxf.version).toBe(2);
    expect(mesh.dxf.blend_crease).toBe(0);
    expect(mesh.dxf.subdivision_levels).toBe(3);
  });

  it("mesh geometric data", () => {
    makeMesh().editData((meshData) => {
      expect(meshData.vertices.length).toBe(56);
      expect(meshData.faces.length).toBe(54);
      expect(meshData.edges.length).toBe(108);
      expect(meshData.edgeCreaseValues.length).toBe(108);
    });
  });

  it("create empty mesh", () => {
    const mesh = msp.addMesh();
    expect(mesh.dxf.version).toBe(2);
    expect(mesh.dxf.blend_crease).toBe(0);
    expect(mesh.dxf.subdivision_levels).toBe(0);
  });

  it("add faces", () => {
    const mesh = msp.addMesh();
    mesh.editData((meshData) => {
      meshData.addFace([
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ]);
      expect(meshData.vertices.length).toBe(4);
      expect(meshData.faces.length).toBe(1);
      expect(meshData.faces[0]).toEqual([0, 1, 2, 3]);
    });
  });

  it("add edge crease", () => {
    const mesh = msp.addMesh();
    mesh.editData((meshData) => {
      meshData.addFace([
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ]);
      meshData.addEdgeCrease(0, 1, 1.0);
      expect(meshData.edges.length).toBe(1);
      expect(meshData.edges[0]).toEqual([0, 1]);
      expect(meshData.edgeCreaseValues[0]).toBe(1.0);
      expect(meshData.edgeCreaseValues.length).toBe(meshData.edges.length);
    });
  });

  it("dxf export adds required crease values", () => {
    const mesh = msp.addMesh();
    mesh.editData((meshData) => {
      meshData.addFace([
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ]);
      meshData.addEdgeCrease(0, 1, 1.0);
    });
    mesh.creases = []; // edges count does not match creases count
    const collector = new TagCollector();
    mesh.exportDxf(collector);
    expect(collector.tags.filter((t) => t.code === 140).map((t) => t.value)).toEqual([
      0.0,
    ]);
  });

  it("dxf export removes crease not required", () => {
    const mesh = msp.addMesh();
    mesh.editData((meshData) => {
      meshData.addFace([
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ]);
      meshData.addEdgeCrease(0, 1, 1.0);
    });
    mesh.creases = [1, 1]; // too much crease values for only one edge
    const collector = new TagCollector();
    mesh.exportDxf(collector);
    expect(collector.tags.filter((t) => t.code === 140).map((t) => t.value)).toEqual([
      1.0,
    ]);
  });

  it("auditor fixes invalid crease count", () => {
    const mesh = msp.addMesh();
    mesh.editData((meshData) => {
      meshData.addFace([
        [0, 0, 0],
        [1, 0, 0],
        [1, 1, 0],
        [0, 1, 0],
      ]);
      meshData.addEdgeCrease(0, 1, 1.0);
    });

    const auditor = makeAuditor(msp.doc);
    mesh.audit(auditor);
    expect(auditor.fixes.length).toBe(0);
    expect(auditor.errors.length).toBe(0);

    auditor.reset();
    mesh.creases = [1, 1]; // too much crease values for only one edge
    mesh.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect([...mesh.creases]).toEqual([1.0]);

    auditor.reset();
    mesh.creases = []; // too few crease values for only one edge
    mesh.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect([...mesh.creases]).toEqual([0.0]);
  });

  it("auditor destroys invalid meshes without vertices or faces", () => {
    // PORT: upstream runs `doc.audit()` (unported); drive mesh.audit() + the
    // mock trashcan directly for the same MESH audit behavior.
    const localDoc = newDoc();
    const localMsp = localDoc.modelspace();
    const mesh = localMsp.addMesh(); // no vertices or faces

    const auditor = makeAuditor(localMsp.doc);
    mesh.audit(auditor);
    auditor.emptyTrashcan();
    expect(auditor.fixes.length).toBe(1);
    expect(mesh.isAlive).toBe(false);
  });

  it("vertex format", () => {
    const mesh = msp.addMesh();
    mesh.editData((meshData) => {
      // only (x, y, z) vertices allowed
      expect(() => meshData.addVertex([0, 0])).toThrow(DXFValueError);
    });
  });

  it("optimize", () => {
    const vertices = [
      [0, 0, 0],
      [1, 0, 0],
      [1, 1, 0],
      [0, 1, 0],
      [0, 0, 1],
      [1, 0, 1],
      [1, 1, 1],
      [0, 1, 1],
    ];
    // 6 cube faces
    const cubeFaces = [
      [0, 1, 2, 3],
      [4, 5, 6, 7],
      [0, 1, 5, 4],
      [1, 2, 6, 5],
      [3, 2, 6, 7],
      [0, 3, 7, 4],
    ];
    const mesh = msp.addMesh();
    mesh.editData((meshData) => {
      for (const face of cubeFaces) {
        meshData.addFace(face.map((index) => vertices[index]!));
      }
      expect(meshData.vertices.length).toBe(24);
      expect(meshData.faces.length).toBe(6);
      meshData.optimize();
      expect(meshData.vertices.length).toBe(8); // coincident vertices removed
      expect(meshData.faces.length).toBe(6);
      expect(meshData.edges.length).toBe(0);
    });
  });

  it("mesh transform interface", () => {
    const mesh = new Mesh();
    // PORT: upstream appends a Vec3; VertexArray.append is typed `readonly
    // number[]`, but a Vec3 has a `length` getter and iterator, so it works at
    // runtime (extend() does `Array.from(row, Number)`).
    mesh.vertices.append(new Vec3(1, 2, 3) as unknown as readonly number[]);
    mesh.transform(Matrix44.translate(1, 1, 1));
    expect(mesh.vertices.at(0)).toEqual([2, 3, 4]);
  });
});

const MESH = `0
MESH
5
0
330
1F
100
AcDbEntity
8
0
100
AcDbSubDMesh
71
2
72
0
91
0
92
0
93
0
94
0
95
0
90
0
`;

const MESH2 = `  0
MESH
5
2E2
330
1F
100
AcDbEntity
8
0
100
AcDbSubDMesh
71
2
72
0
91
3
92
56
10
284.7875769672455
20
754.2780370501814
30
64.23540699023241
10
284.7875769672455
20
754.2780370501814
30
0.0
10
284.7875769672455
20
616.8856749189314
30
64.23540699023241
10
284.7875769672455
20
616.8856749189314
30
0.0
10
284.7875769672455
20
360.4098446797661
30
193.4439639884759
10
284.7875769672455
20
479.4933127876815
30
0.0
10
284.7875769672455
20
463.228394722746
30
102.3121531918951
10
284.7875769672455
20
342.1009506564315
30
0.0
10
427.8287432817834
20
754.2780370501814
30
64.23540699023241
10
427.8287432817834
20
754.2780370501814
30
0.0
10
427.8287432817834
20
616.8856749189314
30
64.23540699023241
10
427.8287432817834
20
616.8856749189314
30
0.0
10
427.8287432817834
20
360.4098446797661
30
193.4439639884759
10
427.8287432817834
20
479.4933127876815
30
0.0
10
427.8287432817834
20
463.228394722746
30
102.3121531918951
10
427.8287432817834
20
342.1009506564315
30
0.0
10
570.8699095963213
20
754.2780370501814
30
64.23540699023241
10
570.8699095963213
20
754.2780370501814
30
0.0
10
570.8699095963213
20
616.8856749189314
30
64.23540699023241
10
570.8699095963213
20
616.8856749189314
30
0.0
10
570.8699095963213
20
360.4098446797661
30
193.4439639884759
10
570.8699095963213
20
479.4933127876815
30
0.0
10
570.8699095963213
20
463.228394722746
30
102.3121531918951
10
570.8699095963213
20
342.1009506564315
30
0.0
10
713.9110759108594
20
754.2780370501814
30
64.23540699023241
10
713.9110759108594
20
754.2780370501814
30
0.0
10
713.9110759108594
20
616.8856749189314
30
64.23540699023241
10
713.9110759108594
20
616.8856749189314
30
0.0
10
713.9110759108594
20
360.4098446797661
30
193.4439639884759
10
713.9110759108594
20
479.4933127876815
30
0.0
10
713.9110759108594
20
463.228394722746
30
102.3121531918951
10
713.9110759108594
20
342.1009506564315
30
0.0
10
427.8287432817834
20
342.1009506564315
30
21.41180233007747
10
427.8287432817834
20
754.2780370501814
30
21.41180233007747
10
427.8287432817834
20
342.1009506564315
30
42.82360466015493
10
427.8287432817834
20
754.2780370501814
30
42.82360466015493
10
570.8699095963213
20
342.1009506564315
30
21.41180233007747
10
570.8699095963213
20
754.2780370501814
30
21.41180233007747
10
570.8699095963213
20
342.1009506564315
30
42.82360466015493
10
570.8699095963213
20
754.2780370501814
30
42.82360466015493
10
713.9110759108594
20
616.8856749189314
30
21.41180233007747
10
284.7875769672455
20
616.8856749189314
30
21.41180233007747
10
713.9110759108594
20
616.8856749189314
30
42.82360466015493
10
284.7875769672455
20
616.8856749189314
30
42.82360466015493
10
713.9110759108594
20
479.4933127876815
30
21.41180233007747
10
284.7875769672455
20
479.4933127876815
30
21.41180233007747
10
713.9110759108594
20
479.4933127876815
30
42.82360466015493
10
284.7875769672455
20
479.4933127876815
30
42.82360466015493
10
284.7875769672455
20
754.2780370501814
30
21.41180233007747
10
284.7875769672455
20
342.1009506564315
30
21.41180233007747
10
713.9110759108594
20
754.2780370501814
30
21.41180233007747
10
713.9110759108594
20
342.1009506564315
30
21.41180233007747
10
284.7875769672455
20
754.2780370501814
30
42.82360466015493
10
284.7875769672455
20
342.1009506564315
30
42.82360466015493
10
713.9110759108594
20
754.2780370501814
30
42.82360466015493
10
713.9110759108594
20
342.1009506564315
30
42.82360466015493
93
270
90
4
90
2
90
10
90
8
90
0
90
4
90
4
90
12
90
10
90
2
90
4
90
6
90
14
90
12
90
4
90
4
90
10
90
18
90
16
90
8
90
4
90
12
90
20
90
18
90
10
90
4
90
14
90
22
90
20
90
12
90
4
90
18
90
26
90
24
90
16
90
4
90
20
90
28
90
26
90
18
90
4
90
22
90
30
90
28
90
20
90
4
90
1
90
9
90
11
90
3
90
4
90
3
90
11
90
13
90
5
90
4
90
5
90
13
90
15
90
7
90
4
90
9
90
17
90
19
90
11
90
4
90
11
90
19
90
21
90
13
90
4
90
13
90
21
90
23
90
15
90
4
90
17
90
25
90
27
90
19
90
4
90
19
90
27
90
29
90
21
90
4
90
21
90
29
90
31
90
23
90
4
90
15
90
32
90
49
90
7
90
4
90
32
90
34
90
53
90
49
90
4
90
34
90
14
90
6
90
53
90
4
90
23
90
36
90
32
90
15
90
4
90
36
90
38
90
34
90
32
90
4
90
38
90
22
90
14
90
34
90
4
90
31
90
51
90
36
90
23
90
4
90
51
90
55
90
38
90
36
90
4
90
55
90
30
90
22
90
38
90
4
90
48
90
33
90
9
90
1
90
4
90
52
90
35
90
33
90
48
90
4
90
0
90
8
90
35
90
52
90
4
90
33
90
37
90
17
90
9
90
4
90
35
90
39
90
37
90
33
90
4
90
8
90
16
90
39
90
35
90
4
90
37
90
50
90
25
90
17
90
4
90
39
90
54
90
50
90
37
90
4
90
16
90
24
90
54
90
39
90
4
90
50
90
40
90
27
90
25
90
4
90
54
90
42
90
40
90
50
90
4
90
24
90
26
90
42
90
54
90
4
90
40
90
44
90
29
90
27
90
4
90
42
90
46
90
44
90
40
90
4
90
26
90
28
90
46
90
42
90
4
90
44
90
51
90
31
90
29
90
4
90
46
90
55
90
51
90
44
90
4
90
28
90
30
90
55
90
46
90
4
90
1
90
3
90
41
90
48
90
4
90
48
90
41
90
43
90
52
90
4
90
52
90
43
90
2
90
0
90
4
90
3
90
5
90
45
90
41
90
4
90
41
90
45
90
47
90
43
90
4
90
43
90
47
90
4
90
2
90
4
90
5
90
7
90
49
90
45
90
4
90
45
90
49
90
53
90
47
90
4
90
47
90
53
90
6
90
4
94
108
90
2
90
10
90
8
90
10
90
0
90
8
90
0
90
2
90
4
90
12
90
10
90
12
90
2
90
4
90
6
90
14
90
12
90
14
90
4
90
6
90
10
90
18
90
16
90
18
90
8
90
16
90
12
90
20
90
18
90
20
90
14
90
22
90
20
90
22
90
18
90
26
90
24
90
26
90
16
90
24
90
20
90
28
90
26
90
28
90
22
90
30
90
28
90
30
90
1
90
9
90
9
90
11
90
3
90
11
90
1
90
3
90
11
90
13
90
5
90
13
90
3
90
5
90
13
90
15
90
7
90
15
90
5
90
7
90
9
90
17
90
17
90
19
90
11
90
19
90
19
90
21
90
13
90
21
90
21
90
23
90
15
90
23
90
17
90
25
90
25
90
27
90
19
90
27
90
27
90
29
90
21
90
29
90
29
90
31
90
23
90
31
90
15
90
32
90
32
90
49
90
7
90
49
90
32
90
34
90
34
90
53
90
49
90
53
90
14
90
34
90
6
90
53
90
23
90
36
90
32
90
36
90
36
90
38
90
34
90
38
90
22
90
38
90
31
90
51
90
36
90
51
90
51
90
55
90
38
90
55
90
30
90
55
90
33
90
48
90
9
90
33
90
1
90
48
90
35
90
52
90
33
90
35
90
48
90
52
90
8
90
35
90
0
90
52
90
33
90
37
90
17
90
37
90
35
90
39
90
37
90
39
90
16
90
39
90
37
90
50
90
25
90
50
90
39
90
54
90
50
90
54
90
24
90
54
90
40
90
50
90
27
90
40
90
42
90
54
90
40
90
42
90
26
90
42
90
40
90
44
90
29
90
44
90
42
90
46
90
44
90
46
90
28
90
46
90
44
90
51
90
46
90
55
90
3
90
41
90
41
90
48
90
41
90
43
90
43
90
52
90
2
90
43
90
5
90
45
90
41
90
45
90
45
90
47
90
43
90
47
90
4
90
47
90
45
90
49
90
47
90
53
95
108
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
140
0.0
90
0
`;
