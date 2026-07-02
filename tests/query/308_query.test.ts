// Port of upstream/tests/test_03_dxf_layouts/test_308_query.py
// Copyright (c) 2013-2022, Manfred Moitzi
// License: MIT-License
//
// PORT: the `modelspace` fixture builds a Drawing (ezdxf.new + msp.add_*), which
// is phase-4/5 territory — every case that consumes it is `it.skip`. All plain-
// list cases run for real against the graphic-entity fixtures (see fixtures.ts),
// which use the real DXFGraphic / DXFNamespace machinery.
//
// Operator/dunder mapping (TS has no operator overloading):
//   q["attr"]        → q.byAttribute("attr")
//   q[i]             → q.at(i)
//   q[k] = v         → q.setAttribute(k, v)     (k must be a string)
//   del q[k]         → q.deleteAttribute(k)
//   q == x / != / < / <= / > / >=  → q.eq/ne/lt/le/gt/ge(x)
//   a | b / a & b / a - b / a ^ b  → a.union/intersection/difference/symmetricDifference(b)
//   q.attr (descriptor) → routed through the constructor Proxy
//   ezdxf.query.new  → newQuery
import { describe, it, expect } from "vitest";
import { EntityQuery, nameQuery, newQuery } from "../../src/query.js";
import { Vec3 } from "../../src/math/index.js";
import { rgb2int, float2transparency } from "../../src/colors.js";
import { Line, Circle, Arc, Text, MText } from "./fixtures.js";

describe("TestNameQuery", () => {
  const entities = ["LINE", "CIRCLE", "POLYLINE", "MESH", "SOLID"];

  it("all names", () => {
    expect([...nameQuery(entities, "*")]).toEqual(entities);
  });

  it("some names", () => {
    expect([...nameQuery(entities, "LINE SOLID")]).toEqual(["LINE", "SOLID"]);
  });

  it("exclude some names", () => {
    const result = [...nameQuery(entities, "* !SOLID")];
    expect(result).not.toContain("SOLID");
  });
});

it("remove supports virtual entities", () => {
  const result = new EntityQuery([new Text(), new Line(), new Arc()]).remove(
    "TEXT",
  );
  expect(result.length).toBe(2);
});

it("empty init", () => {
  const result = new EntityQuery();
  expect(result.length).toBe(0);
});

// The `modelspace` fixture needs a Drawing (ezdxf.new / msp.add_*) — phase 4/5.
describe("modelspace queries (need Drawing, phase 4)", () => {
  it.skip("select all", () => {});
  it.skip("first", () => {});
  it.skip("last", () => {});
  it.skip("new query select all", () => {});
  it.skip("select line", () => {});
  it.skip("select layer 1", () => {});
  it.skip("select unicode layer name", () => {});
  it.skip("select layer 1 exclude line", () => {});
  it.skip("match regex", () => {});
  it.skip("match regex not text", () => {});
  it.skip("match whole string", () => {});
  it.skip("not supported attribute", () => {});
  it.skip("bool select", () => {});
  it.skip("bool select 2", () => {});
  it.skip("bool select 3", () => {});
  it.skip("bool select 4", () => {});
  it.skip("ignore case", () => {});
  it.skip("ignore case for num values", () => {});
  it.skip("ignore case match regex", () => {});
  it.skip("extend query", () => {});
});

it("new empty query", () => {
  const result = newQuery();
  expect(result.entities.length).toBe(0);
  expect(result.length).toBe(0);
});

it("all names (name_query on split names)", () => {
  const names = "ONE TWO THREE";
  const result = [...nameQuery(names.split(" "), "*")].join(" ");
  expect(result).toBe(names);
});

it("match one string", () => {
  const names = "ONE TWO THREE";
  const result = [...nameQuery(names.split(" "), "ONE")];
  expect(result[0]).toBe("ONE");
});

it("match full string", () => {
  const names = "ONEONE TWO THREE";
  const result = [...nameQuery(names.split(" "), "ONE")];
  expect(result.length).toBe(0);
});

it("match default values", () => {
  // An attribute query should match the default value if the attribute is not
  // present.
  const text = new Text();
  expect(text.dxf.hasattr("style")).toBe(false);
  const result = new EntityQuery([text], "*[style=='Standard']");
  expect(result.first).toBe(text);
});

it("iter does not remove destroyed entities", () => {
  const query = new EntityQuery([new Text(), new Text(), new Text()]);
  query.at(0).destroy();
  expect(query.length).toBe(3);
  expect([...query].length).toBe(3);
});

it("purge does remove destroyed entities", () => {
  const query = new EntityQuery([new Text(), new Text(), new Text()]);
  query.at(0).destroy();
  query.purge();
  expect(query.length).toBe(2);
});

describe("TestGetSetDelItemInterface", () => {
  it.skip("select entities with supported attribute — needs Drawing, phase 4", () => {});

  it("set item accepts only strings as key", () => {
    const query = new EntityQuery();
    // q[1] = "has to fail" — non-string (int) key
    expect(() => query.setAttribute(1 as unknown as string, "has to fail")).toThrow(
      TypeError,
    );
    // q[:] = "has to fail" — non-string (slice) key
    expect(() =>
      query.setAttribute([] as unknown as string, "has to fail"),
    ).toThrow(TypeError);
  });

  it("set item set supported dxf attributes", () => {
    const query = new EntityQuery([new Line(), new Circle(), new Text()]);
    query.setAttribute("layer", "MyLayer");
    expect([...query].every((e) => e.dxf.layer === "MyLayer")).toBe(true);
  });

  it("set item ignores unsupported attributes", () => {
    const query = new EntityQuery([new Line(), new Text()]);
    query.setAttribute("text", "MyText");
    expect(query.query("TEXT").first!.dxf.text).toBe("MyText");
  });

  it("set item does not ignore invalid attribute values", () => {
    const query = new EntityQuery([new Line(), new Text()]);
    // vector attribute set from an invalid string → TypeError
    expect(() => query.setAttribute("start", "InvalidVertex")).toThrow(TypeError);
    // PORT: Python ValueError (int("red")) → a native Error here.
    expect(() => query.setAttribute("color", "red")).toThrow(Error);
  });

  it("del item ignores unsupported attributes", () => {
    const query = new EntityQuery([new Line(), new Text()]);
    query.setAttribute("layer", "MyLayer");
    query.deleteAttribute("layer");
    expect(query.at(0).dxf.layer).toBe("0"); // expected the default value
    expect(query.at(1).dxf.layer).toBe("0");
  });
});

describe("TestVirtualAttributes", () => {
  function entities(): EntityQuery {
    return new EntityQuery([
      MText.new({ dxfattribs: { text: "content" } }), // virtual text attribute
      Text.new({ dxfattribs: { text: "content" } }),
    ]);
  }

  it("get virtual attributes", () => {
    expect(entities().byAttribute("text").length).toBe(2);
  });

  it("set virtual attributes", () => {
    const e = entities();
    e.setAttribute("text", "XYZ");
    expect([...e].every((ent) => ent.dxf.text === "XYZ")).toBe(true);
  });

  it("cannot delete virtual attributes", () => {
    const e = entities();
    e.deleteAttribute("text");
    expect(e.query("MTEXT").first!.dxf.text).toBe("content");
  });
});

describe("TestOperatorSelection", () => {
  function query(): EntityQuery {
    return new EntityQuery([
      Line.new({ dxfattribs: { layer: "Lay1", color: 1 } }),
      Text.new({ dxfattribs: { layer: "Lay2", color: 2 } }),
    ]);
  }

  it("no selected dxf attribute raises type error", () => {
    const q = new EntityQuery();
    expect(() => q.eq("MyLayer")).toThrow(TypeError);
  });

  it("is equal operator", () => {
    const result = query().byAttribute("layer").eq("Lay1");
    expect(result.length).toBe(1);
    expect(result.first!.dxftype()).toBe("LINE");
    expect(result.selectedDxfAttribute).toBe("layer"); // selection is propagated
  });

  it("is not equal operator", () => {
    const result = query().byAttribute("layer").ne("Lay1");
    expect(result.length).toBe(1);
    expect(result.first!.dxftype()).toBe("TEXT");
  });

  it("query is case insensitive by default", () => {
    const result = query().byAttribute("layer").eq("LAY1");
    expect(result.length).toBe(1);
  });

  it("less than operator", () => {
    const result = query().byAttribute("color").lt(2);
    expect(result.length).toBe(1);
    expect(result.first!.dxftype()).toBe("LINE");
  });

  it("less than raises type error for vector attributes", () => {
    const q = new EntityQuery([Text.new({ dxfattribs: { insert: new Vec3(0, 0) } })]);
    expect(() => q.byAttribute("insert").lt([1, 0])).toThrow(TypeError);
  });

  it("greater than operator", () => {
    const result = query().byAttribute("color").gt(1);
    expect(result.length).toBe(1);
    expect(result.first!.dxftype()).toBe("TEXT");
  });

  it("greater than raises type error for vector attributes", () => {
    const q = new EntityQuery([Text.new({ dxfattribs: { insert: new Vec3(0, 0) } })]);
    expect(() => q.byAttribute("insert").gt([1, 0])).toThrow(TypeError);
  });

  it("less equal operator", () => {
    const result = query().byAttribute("color").le(2);
    expect(result.length).toBe(2);
  });

  it("less equal raises type error for vector attributes", () => {
    const q = new EntityQuery([Text.new({ dxfattribs: { insert: new Vec3(0, 0) } })]);
    expect(() => q.byAttribute("insert").le([1, 0])).toThrow(TypeError);
  });

  it("greater equal operator", () => {
    const result = query().byAttribute("color").ge(1);
    expect(result.length).toBe(2);
  });

  it("greater equal raises type error for vector attributes", () => {
    const q = new EntityQuery([Text.new({ dxfattribs: { insert: new Vec3(0, 0) } })]);
    expect(() => q.byAttribute("insert").ge([1, 0])).toThrow(TypeError);
  });

  it("filter operator", () => {
    // Build your own operator to filter non DXF attributes.
    const q = query();
    for (const e of q) {
      (e as unknown as { rgb: readonly number[] }).rgb = [0, 0, 0];
    }
    const result = q.filter((e) => {
      const rgb = (e as unknown as { rgb: { r: number; g: number; b: number } | null }).rgb;
      return rgb != null && rgb.r === 0 && rgb.g === 0 && rgb.b === 0;
    });
    expect(result.length).toBe(2);
  });
});

describe("TestRegexMatch", () => {
  function base(): EntityQuery {
    return new EntityQuery([
      Line.new({ dxfattribs: { layer: "Lay_line", color: 1 } }),
      Circle.new({ dxfattribs: { layer: "lAy_circle", center: new Vec3(0, 0) } }),
      Text.new({ dxfattribs: { layer: "laY_text" } }),
    ]);
  }

  it("match nothing", () => {
    const result = base().byAttribute("layer").match("nothing");
    expect(result.length).toBe(0);
  });

  it("match is case insensitive", () => {
    const result = base().byAttribute("layer").match("lay_.*");
    expect(result.length).toBe(3);
  });

  it("match case insensitive", () => {
    const layers = base().byAttribute("layer");
    layers.ignoreCase = false;
    expect(layers.match("Lay_.*").length).toBe(1);
  });

  it("match invalid attributes raise type error", () => {
    expect(() => base().byAttribute("color").match("nothing")).toThrow(TypeError);
    expect(() => base().byAttribute("center").match("nothing")).toThrow(TypeError);
  });
});

describe("TestSetOperations", () => {
  function base(): EntityQuery {
    return new EntityQuery([
      Line.new({ dxfattribs: { layer: "line", color: 1 } }),
      Circle.new({ dxfattribs: { layer: "circle", color: 2 } }),
      Text.new({ dxfattribs: { layer: "text", color: 3 } }),
    ]);
  }

  it("union", () => {
    const other = new EntityQuery([
      Line.new({ dxfattribs: { layer: "line", color: 1 } }),
      Circle.new({ dxfattribs: { layer: "circle", color: 2 } }),
      Text.new({ dxfattribs: { layer: "text", color: 3 } }),
    ]);
    expect(base().union(other).length).toBe(6);
  });

  it("union unique entities", () => {
    const b = base();
    expect(b.union(b).length).toBe(3);
  });

  it("difference", () => {
    const b = base();
    const result = b.difference(b.query("LINE"));
    expect(result.length).toBe(2);
    expect(new Set([...result].map((e) => e.dxftype()))).toEqual(
      new Set(["CIRCLE", "TEXT"]),
    );
  });

  it("intersection", () => {
    const b = base();
    const result = b.intersection(b.query("LINE"));
    expect(result.length).toBe(1);
    expect([...result].map((e) => e.dxftype())).toEqual(["LINE"]);
  });

  it("symmetric difference", () => {
    const b = base();
    const other = b
      .query("LINE")
      .union(new EntityQuery([Arc.new({ dxfattribs: { layer: "arc", color: 4 } })]));
    const result = b.symmetricDifference(other);
    expect(result.length).toBe(3);
    expect(new Set([...result].map((e) => e.dxftype()))).toEqual(
      new Set(["CIRCLE", "TEXT", "ARC"]),
    );
  });

  it("operator combination", () => {
    const b = base();
    const result = b.byAttribute("layer").eq("line").union(b.byAttribute("color").eq(2));
    expect(result.length).toBe(2);
    expect(new Set([...result].map((e) => e.dxftype()))).toEqual(
      new Set(["LINE", "CIRCLE"]),
    );
  });
});

describe("TestDescriptors", () => {
  function entities(): EntityQuery {
    return new EntityQuery([
      Line.new({
        handle: "ABBA",
        dxfattribs: { layer: "line", color: 1, linetype: "SOLID", lineweight: 18 },
      }),
      Circle.new({
        handle: "FEFE",
        dxfattribs: { layer: "circle", color: 2, linetype: "DOT", lineweight: 25 },
      }),
    ]);
  }

  it("select layers", () => {
    expect(entities().layer.eq("LINE").length).toBe(1);
  });

  it("set layer attribute", () => {
    const e = entities();
    e.layer = "TEST";
    expect(e.length).toBe(2);
    expect([...e].every((ent) => ent.dxf.layer === "TEST")).toBe(true);
  });

  it("delete layer attribute", () => {
    const e = entities();
    delete (e as { layer?: unknown }).layer;
    expect(e.length).toBe(2);
    expect([...e].every((ent) => ent.dxf.layer === "0")).toBe(true);
  });

  it("color descriptor exists", () => {
    expect(entities().color.eq(1).length).toBe(1);
  });

  it("linetype descriptor exists", () => {
    expect(entities().linetype.eq("DOT").length).toBe(1);
  });

  it("lineweight descriptor exists", () => {
    expect(entities().lineweight.eq(18).length).toBe(1);
  });

  it("ltscale descriptor exists", () => {
    expect(entities().ltscale.eq(1.0).length).toBe(2); // default value
  });

  it("invisible descriptor exists", () => {
    expect(entities().invisible.eq(0).length).toBe(2); // default value
  });

  it("true_color descriptor exists", () => {
    expect(entities().true_color.eq(rgb2int([0, 0, 0])).length).toBe(0); // no default value
  });

  it("transparency descriptor exists", () => {
    expect(entities().transparency.eq(float2transparency(0)).length).toBe(0); // no default value
  });
});
