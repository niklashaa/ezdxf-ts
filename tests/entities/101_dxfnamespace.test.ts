// Port of upstream/tests/test_01_dxf_entities/test_101_dxfnamespace.py
// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
//
// Acceptance spec for the DXFNamespace Proxy (see src/entities/dxfns.ts and
// docs/NOTES_PHASE3.md).
//
// PORT — test fixture: upstream imports `base_class` from `entities.dxfentity`,
// `acdb_entity` from `entities.dxfgfx` and `acdb_line` from `entities.line`,
// none of which are ported yet (later waves). The three `DefSubclass`
// definitions are therefore ported faithfully here from the pinned upstream
// source. The mockup `DXFEntity` exposes `DXFTYPE`/`DXFATTRIBS` at instance
// level (via getters over the static source-of-truth) and a `dxftype()` method,
// satisfying the structural `NamespaceEntity` interface.

import { describe, it, expect } from "vitest";
import {
  DXFNamespace,
  SubclassProcessor,
  type NamespaceEntity,
} from "../../src/entities/dxfns.js";
import {
  groupCodeMapping,
  DefSubclass,
  DXFAttr,
  DXFAttributes,
  XType,
  RETURN_DEFAULT,
  type ValidatorFn,
  type FixerFn,
} from "../../src/lldxf/attributes.js";
import {
  isValidLayerName,
  isValidTableName,
  isValidAciColor,
  isIntegerBool,
  isValidLineweight,
  fixLineweight,
  isPositive,
  isTransparency,
  isNotNullVector,
} from "../../src/lldxf/validator.js";

// PORT: the validators/fixers carry concrete parameter types (string/number);
// the DXFAttr metadata types them as `(value: unknown) => ...`. Upstream Python
// is untyped here, so bridge with a cast (matching how the real dxfgfx port will
// have to). The unknown-typed validators need no cast.
const V = (fn: (arg: never) => boolean): ValidatorFn => fn as ValidatorFn;
const F = (fn: (arg: never) => unknown): FixerFn => fn as FixerFn;
import { DXF2000, DXF2004, DXF2007, DXFAttributeError } from "../../src/lldxf/const.js";
import { ExtendedTags } from "../../src/lldxf/extendedtags.js";
import { TagCollector } from "../../src/lldxf/tagwriter.js";
import { Tags } from "../../src/lldxf/tags.js";
import { DXFTag } from "../../src/lldxf/types.js";
import { Vec3, NULLVEC, Z_AXIS } from "../../src/math/index.js";

// --- ported DefSubclass fixtures (faithful copies of upstream) ---------------

// PORT: ezdxf.entities.dxfentity.base_class
const base_class = new DefSubclass(null, {
  handle: new DXFAttr(5),
  owner: new DXFAttr(330),
});

// PORT: ezdxf.entities.dxfgfx.acdb_entity
const acdb_entity = new DefSubclass("AcDbEntity", {
  layer: new DXFAttr(8, { default: "0", validator: V(isValidLayerName) }),
  linetype: new DXFAttr(6, {
    default: "BYLAYER",
    optional: true,
    validator: V(isValidTableName),
  }),
  color: new DXFAttr(62, {
    default: 256,
    optional: true,
    validator: V(isValidAciColor),
    fixer: RETURN_DEFAULT,
  }),
  paperspace: new DXFAttr(67, {
    default: 0,
    optional: true,
    validator: V(isIntegerBool),
    fixer: RETURN_DEFAULT,
  }),
  lineweight: new DXFAttr(370, {
    default: -1,
    dxfversion: DXF2000,
    optional: true,
    validator: V(isValidLineweight),
    fixer: F(fixLineweight),
  }),
  ltscale: new DXFAttr(48, {
    default: 1.0,
    dxfversion: DXF2000,
    optional: true,
    validator: V(isPositive),
    fixer: RETURN_DEFAULT,
  }),
  invisible: new DXFAttr(60, { default: 0, dxfversion: DXF2000, optional: true }),
  true_color: new DXFAttr(420, { dxfversion: DXF2004, optional: true }),
  color_name: new DXFAttr(430, { dxfversion: DXF2004, optional: true }),
  transparency: new DXFAttr(440, {
    dxfversion: DXF2004,
    optional: true,
    validator: V(isTransparency),
  }),
  shadow_mode: new DXFAttr(284, { dxfversion: DXF2007, optional: true }),
  material_handle: new DXFAttr(347, { dxfversion: DXF2007, optional: true }),
  visualstyle_handle: new DXFAttr(348, { dxfversion: DXF2007, optional: true }),
  plotstyle_enum: new DXFAttr(380, {
    dxfversion: DXF2007,
    default: 1,
    optional: true,
  }),
  plotstyle_handle: new DXFAttr(390, { dxfversion: DXF2007, optional: true }),
});

// PORT: ezdxf.entities.line.acdb_line
const acdb_line = new DefSubclass("AcDbLine", {
  start: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  end: new DXFAttr(11, { xtype: XType.point3d, default: NULLVEC }),
  thickness: new DXFAttr(39, { default: 0, optional: true }),
  extrusion: new DXFAttr(210, {
    xtype: XType.point3d,
    default: Z_AXIS,
    optional: true,
    validator: V(isNotNullVector),
    fixer: RETURN_DEFAULT,
  }),
});

// --- mockup entity -----------------------------------------------------------

class DXFEntity implements NamespaceEntity {
  static readonly DXFTYPE = "DXFENTITY";
  static readonly DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_line,
  );

  get DXFTYPE(): string {
    return (this.constructor as typeof DXFEntity).DXFTYPE;
  }
  get DXFATTRIBS(): DXFAttributes {
    return (this.constructor as typeof DXFEntity).DXFATTRIBS;
  }
  dxftype(): string {
    return this.DXFTYPE;
  }
}

function makeEntity(): DXFEntity {
  return new DXFEntity();
}

function makeProcessor(): SubclassProcessor {
  return new SubclassProcessor(ExtendedTags.fromText(TEST_1));
}

// --- tests -------------------------------------------------------------------

it("handle and owner", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  expect(attribs.handle).toBe("FFFF");
  expect(attribs.owner).toBe("ABBA");
});

it("_entity back-link", () => {
  const entity = makeEntity();
  const attribs = new DXFNamespace(makeProcessor(), entity);
  expect(attribs._entity).toBe(entity);
});

it("default values", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  expect(attribs.layer).toBe("0");
  expect(attribs.color).toBe(256);
  expect(attribs.linetype).toBe("BYLAYER");
  // these attributes do not really exist
  expect(attribs.hasattr("layer")).toBe(false);
  expect(attribs.hasattr("color")).toBe(false);
  expect(attribs.hasattr("linetype")).toBe(false);
});

it("get value with default", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  // return existing values
  expect(attribs.get("handle", "0")).toBe("FFFF");
  // return given default value not DXF default value, which would be '0'
  expect(attribs.get("layer", "mozman")).toBe("mozman");
  // attribute has to be a valid DXF attribute
  expect(() => attribs.get("hallo", 0)).toThrow(DXFAttributeError);
  // attribs without default returns None -> will not be exported to DXF file
  expect(attribs.color_name).toBeUndefined();
});

it("set values", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  attribs.handle = "CDEF";
  expect(attribs.handle).toBe("CDEF");
  attribs.set("owner", "DADA");
  expect(attribs.owner).toBe("DADA");
  // set new attribute
  attribs.color = 7;
  expect(attribs.color).toBe(7);
  attribs.set("linetype", "DOT");
  expect(attribs.linetype).toBe("DOT");
  // attribute has to be a valid DXF attribute
  expect(() => {
    attribs.hallo = 0;
  }).toThrow(DXFAttributeError);
  expect(() => attribs.set("hallo", 0)).toThrow(DXFAttributeError);
});

it("value types", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  // None is always accepted, attribute is ignored at export
  attribs.handle = null;
  expect(attribs.handle).toBeNull();
  attribs.handle = "XYZ";
  expect(attribs.handle, "handle is just a string").toBe("XYZ");
  attribs.handle = 123;
  expect(attribs.handle, "handle is just a string").toBe("123");
  expect(() => {
    attribs.color = "xxx";
  }).toThrow();

  attribs.start = [1, 2, 3];
  expect((attribs.start as Vec3).isEqual([1, 2, 3])).toBe(true);
  expect((attribs.start as Vec3).x).toBe(1);
  expect((attribs.start as Vec3).y).toBe(2);
  expect((attribs.start as Vec3).z).toBe(3);
});

it("delete attribs", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  attribs.layer = "mozman";
  expect(attribs.layer).toBe("mozman");
  delete attribs.layer;

  // default value
  expect(attribs.layer).toBe("0");
  expect(() => {
    delete attribs.color;
  }).toThrow(DXFAttributeError);
  attribs.discard("color"); // delete silently if not exist
  expect(() => {
    delete attribs.unsupported_attribute;
  }).toThrow(DXFAttributeError);
});

it("is supported", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  expect(attribs.isSupported("linetype")).toBe(true);
  // ezdxf does not care about DXF versions at runtime
  expect(attribs.isSupported("true_color")).toBe(true);
  expect(attribs.isSupported("xxx_mozman_xxx")).toBe(false);
});

it("dxftype", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  expect(attribs.dxftype).toBe("DXFENTITY");
});

it("cloning", () => {
  const entity = makeEntity();
  const attribs = new DXFNamespace(makeProcessor(), entity);
  attribs.color = 77;
  const attribs2 = attribs.copy(entity);
  // clone everything
  expect(attribs2._entity).toBe(attribs._entity);
  expect(attribs2.handle).toBe(attribs.handle);
  expect(attribs2.owner).toBe(attribs.owner);
  expect(attribs2.color).toBe(77);
  // do not harm original entity
  expect(attribs._entity).toBe(entity);
  expect(attribs.handle).toBe("FFFF");
  expect(attribs.owner).toBe("ABBA");
  // change clone
  attribs2.color = 13;
  expect(attribs.color).toBe(77);
  expect(attribs2.color).toBe(13);
});

it("deepcopy usage", () => {
  // PORT: Python `deepcopy(attribs)` invokes `__deepcopy__`; ported as the
  // `deepcopy()` method (there is no deepcopy operator in JavaScript).
  const entity = makeEntity();
  const attribs = new DXFNamespace(makeProcessor(), entity);
  attribs.color = 77;

  const attribs2 = attribs.deepcopy();
  // clone everything
  expect(attribs2._entity).toBe(attribs._entity);
  expect(attribs2.handle).toBe(attribs.handle);
  expect(attribs2.owner).toBe(attribs.owner);
  expect(attribs2.color).toBe(77);
  // do not harm original entity
  expect(attribs._entity).toBe(entity);
  expect(attribs.handle).toBe("FFFF");
  expect(attribs.owner).toBe("ABBA");
  // change clone
  attribs2.color = 13;
  expect(attribs.color).toBe(77);
  expect(attribs2.color).toBe(13);
});

it("dxf export one attribute", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  const tagwriter = new TagCollector();
  attribs.exportDxfAttribs(tagwriter, "handle");
  expect(tagwriter.tags.length).toBe(1);
  expect(tagwriter.tags[0]!.isEqual([5, "FFFF"])).toBe(true);
  // PORT: accessing the non-existent method name triggers __getattr__, which
  // raises DXFAttributeError (as it does upstream for `export_dxf_attribute`).
  expect(() => attribs.exportDxfAttribute(tagwriter, "mozman")).toThrow(
    DXFAttributeError,
  );
});

it("dxf export two attribute", () => {
  const attribs = new DXFNamespace(makeProcessor(), makeEntity());
  const tagwriter = new TagCollector();
  attribs.exportDxfAttribs(tagwriter, ["handle", "owner"]);
  expect(tagwriter.tags.length).toBe(2);
  expect(tagwriter.tags[0]!.isEqual([5, "FFFF"])).toBe(true);
  expect(tagwriter.tags[1]!.isEqual([330, "ABBA"])).toBe(true);
});

describe("DXFNamespace.update()", () => {
  function makeDxf(): DXFNamespace {
    const ns = new DXFNamespace(makeProcessor(), makeEntity());
    ns.color = 7;
    ns.handle = "ABBA";
    ns.owner = "FEFE";
    return ns;
  }

  it("regular usage", () => {
    const dxf = makeDxf();
    dxf.update({ color: 1 });
    expect(dxf.color).toBe(1);
  });

  it("protect entity back-link from update", () => {
    const dxf = makeDxf();
    const entity = dxf._entity;
    dxf.update({ _entity: null });
    expect(dxf._entity).toBe(entity);
  });

  it("protect handle and owner from update by default", () => {
    const dxf = makeDxf();
    dxf.update({ handle: "BAAB", owner: "DEDE" });
    expect(dxf.handle).toBe("ABBA");
    expect(dxf.owner).toBe("FEFE");
  });

  it("can exclude attributes from update", () => {
    const dxf = makeDxf();
    const entity = dxf._entity;
    dxf.update({ color: 1, _entity: null }, { exclude: new Set(["color"]) });
    expect(dxf.color).toBe(7);
    expect(dxf._entity, "entity back-link has to be protected from update").toBe(
      entity,
    );
  });

  it("can update handle and owner on demand", () => {
    const dxf = makeDxf();
    const entity = dxf._entity;
    // do not include "handle" and "owner" in custom exclude set:
    dxf.update(
      { handle: "BAAB", owner: "DEDE", _entity: null },
      { exclude: new Set() },
    );
    expect(dxf.handle).toBe("BAAB");
    expect(dxf.owner).toBe("DEDE");
    expect(
      dxf._entity,
      "entity back-link always has to be protected from update",
    ).toBe(entity);
  });

  it("raises attribute error for invalid attribute", () => {
    const dxf = makeDxf();
    expect(() => dxf.update({ xxx: "yyy" })).toThrow(DXFAttributeError);
  });

  it("raises value error for invalid attribute value", () => {
    const dxf = makeDxf();
    expect(() => dxf.update({ color: "yyy" })).toThrow();
  });

  it("update can ignore errors on demand", () => {
    const dxf = makeDxf();
    dxf.update({ xxx: "yyy", color: "zzz" }, { ignoreErrors: true });
    expect(dxf.hasattr("xxx")).toBe(false);
    expect(dxf.color).toBe(7);
  });
});

// --- SubclassProcessor.fast_load_dxfattribs ---------------------------------

function makeSubclass(): DefSubclass {
  return new DefSubclass("AcDbTest", {
    test1: new DXFAttr(1),
    test2: new DXFAttr(2),
    test3: new DXFAttr(1), // duplicate group code
    callback: new DXFAttr(3, { xtype: XType.callback }),
    none_callback: new DXFAttr(3), // duplicate group code
  });
}

function makeCls(subclass: DefSubclass): typeof DXFEntity {
  class TestEntity extends DXFEntity {
    static override readonly DXFATTRIBS = new DXFAttributes(subclass);
  }
  return TestEntity;
}

function loadTagsFast(
  cls: typeof DXFEntity,
  subclass: DefSubclass,
  data: Tags,
): { ns: DXFNamespace; unprocessedTags: Tags } {
  const ns = new DXFNamespace(undefined, new cls());
  const mapping = groupCodeMapping(subclass);
  const proc = new SubclassProcessor(new ExtendedTags(data));
  const unprocessedTags = proc.fastLoadDxfattribs(ns, mapping, 0);
  return { ns, unprocessedTags };
}

it("fast load handles duplicate group codes", () => {
  const subclass = makeSubclass();
  const cls = makeCls(subclass);
  const data = new Tags([
    new DXFTag(0, "ENTITY"), // First subclass tag should be ignored
    new DXFTag(1, "1"), // duplicate group code
    new DXFTag(2, "2"),
    new DXFTag(1, "3"), // duplicate group code
    new DXFTag(7, "unprocessed tag"),
  ]);
  const { ns, unprocessedTags } = loadTagsFast(cls, subclass, data);
  expect(ns.test1).toBe("1");
  expect(ns.test2).toBe("2");
  expect(ns.test3).toBe("3");
  expect(unprocessedTags.length).toBe(1);
  expect(unprocessedTags[0]!.isEqual([7, "unprocessed tag"])).toBe(true);
});

it("fast load handles callback group codes", () => {
  const subclass = makeSubclass();
  const cls = makeCls(subclass);
  const data = new Tags([
    new DXFTag(0, "ENTITY"), // First subclass tag should be ignored
    new DXFTag(3, "X"), // callback value
    new DXFTag(3, "Y"), // none callback value
  ]);
  const { ns } = loadTagsFast(cls, subclass, data);
  expect(ns.none_callback).toBe("Y");
  expect(ns.hasattr("callback")).toBe(false);
});

it("fast load handles unprocessed duplicate group codes", () => {
  const subclass = makeSubclass();
  const cls = makeCls(subclass);
  const data = new Tags([
    new DXFTag(0, "ENTITY"), // First subclass tag should be ignored
    new DXFTag(1, "1"), // duplicate group code
    new DXFTag(1, "3"), // duplicate group code
    new DXFTag(1, "5"), // duplicate group code, but without an attribute definition
  ]);
  const { ns, unprocessedTags } = loadTagsFast(cls, subclass, data);
  expect(ns.test1).toBe("1");
  expect(ns.test3).toBe("3");
  // only two group code 1 attributes are defined:
  expect(unprocessedTags.length).toBe(1);
  expect(unprocessedTags[0]!.isEqual([1, "5"])).toBe(true);
});

it("detect implementation version returns stored version", () => {
  const processor = new SubclassProcessor(
    ExtendedTags.fromText(GEODATA_V1),
    "AC1015",
  );
  expect(
    processor.detectImplementationVersion(1, 90, 2),
  ).toBe(1);
});

it("detect implementation version returns default", () => {
  const processor = new SubclassProcessor(
    ExtendedTags.fromText(TEST_1),
    "AC1015",
  );
  expect(
    processor.detectImplementationVersion(1, 90, 2),
  ).toBe(2);
});

const TEST_1 = `0
DXFENTITY
5
FFFF
330
ABBA
`;

const GEODATA_V1 = `0
GEODATA
5
395
330
1C5
100
AcDbGeoData
90
1
70
0
`;
