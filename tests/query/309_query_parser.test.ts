// Port of upstream/tests/test_03_dxf_layouts/test_309_query_parser.py
// Copyright (c) 2013-2019, Manfred Moitzi
// License: MIT-License
//
// PORT: pyparsing `ParseException` → `QueryParseError` (exported also as
// `ParseException`). `parse_string(s, parse_all=True)` → `parseString(s,
// { parseAll: true })`. `tuple(result.AttribQuery)` comparisons → array
// equality on the parse-tree node.
import { describe, it, expect } from "vitest";
import {
  EntityQueryParser,
  InfixBoolQuery,
  ParseException,
  type AttribToken,
} from "../../src/queryparser.js";

describe("TestEntityQueryParserWithoutAttributes", () => {
  it("without wildcards", () => {
    const result = EntityQueryParser.parseString("LINE", { parseAll: true });
    expect(result.EntityQuery[0]).toBe("LINE");
  });

  it("two entity names", () => {
    const result = EntityQueryParser.parseString("LINE CIRCLE", {
      parseAll: true,
    });
    expect(result.EntityQuery[0]).toBe("LINE");
    expect(result.EntityQuery[1]).toBe("CIRCLE");
  });

  it("star wildcard", () => {
    const result = EntityQueryParser.parseString("*", { parseAll: true });
    expect(result.EntityQuery[0]).toBe("*");
  });

  it("wrong star wildcard", () => {
    expect(() =>
      EntityQueryParser.parseString("LIN*", { parseAll: true }),
    ).toThrow(ParseException);
  });

  it("star wildcard 2", () => {
    const result = EntityQueryParser.parseString("* !LINE", { parseAll: true });
    expect(result.EntityQuery[0]).toBe("*");
    expect(result.EntityQuery[1]).toBe("!LINE");
  });

  it("star wildcard 3", () => {
    expect(() =>
      EntityQueryParser.parseString("!LINE *", { parseAll: true }),
    ).toThrow(ParseException);
  });

  it("star wildcard 4", () => {
    expect(() =>
      EntityQueryParser.parseString("* LINE", { parseAll: true }),
    ).toThrow(ParseException);
  });
});

describe("TestEntityQueryParserWithAttributes", () => {
  it("empty attribute list not allowed", () => {
    expect(() =>
      EntityQueryParser.parseString("LINE[]", { parseAll: true }),
    ).toThrow(ParseException);
  });

  it("one attribute", () => {
    const result = EntityQueryParser.parseString('LINE[layer=="0"]', {
      parseAll: true,
    });
    expect(result.EntityQuery[0]).toBe("LINE");
    expect(result.AttribQuery).toEqual(["layer", "==", "0"]);
  });

  it("double quoted attributes", () => {
    const result = EntityQueryParser.parseString('LINE[layer=="0"]', {
      parseAll: true,
    });
    expect(result.EntityQuery[0]).toBe("LINE");
    expect(result.AttribQuery).toEqual(["layer", "==", "0"]);
  });

  it("single quoted attributes", () => {
    const result = EntityQueryParser.parseString("LINE[layer=='0']", {
      parseAll: true,
    });
    expect(result.EntityQuery[0]).toBe("LINE");
    expect(result.AttribQuery).toEqual(["layer", "==", "0"]);
  });

  it("attribute name with underscore", () => {
    const result = EntityQueryParser.parseString("HATCH[solid_fill==0]", {
      parseAll: true,
    });
    expect(result.EntityQuery[0]).toBe("HATCH");
    expect(result.AttribQuery).toEqual(["solid_fill", "==", 0]);
  });

  it("star with one attribute", () => {
    const result = EntityQueryParser.parseString('*[layer=="0"]', {
      parseAll: true,
    });
    expect(result.EntityQuery[0]).toBe("*");
    expect(result.AttribQuery.length).toBe(3);
    expect(result.AttribQuery).toEqual(["layer", "==", "0"]);
  });

  it("relation lt", () => {
    const result = EntityQueryParser.parseString('*[layer<"0"]', {
      parseAll: true,
    });
    expect(result.AttribQuery).toEqual(["layer", "<", "0"]);
  });

  it("relation le", () => {
    const result = EntityQueryParser.parseString('*[layer<="0"]', {
      parseAll: true,
    });
    expect(result.AttribQuery).toEqual(["layer", "<=", "0"]);
  });

  it("relation eq", () => {
    const result = EntityQueryParser.parseString('*[layer=="0"]', {
      parseAll: true,
    });
    expect(result.AttribQuery).toEqual(["layer", "==", "0"]);
  });

  it("relation ne", () => {
    const result = EntityQueryParser.parseString('*[layer!="0"]', {
      parseAll: true,
    });
    expect(result.AttribQuery).toEqual(["layer", "!=", "0"]);
  });

  it("relation ge", () => {
    const result = EntityQueryParser.parseString('*[layer>="0"]', {
      parseAll: true,
    });
    expect(result.AttribQuery).toEqual(["layer", ">=", "0"]);
  });

  it("relation gt", () => {
    const result = EntityQueryParser.parseString('*[layer>="0"]', {
      parseAll: true,
    });
    expect(result.AttribQuery).toEqual(["layer", ">=", "0"]);
  });

  it("regex match", () => {
    const result = EntityQueryParser.parseString('*[layer?"0"]', {
      parseAll: true,
    });
    expect(result.AttribQuery).toEqual(["layer", "?", "0"]);
  });

  it("not regex match", () => {
    const result = EntityQueryParser.parseString('*[layer!?"0"]', {
      parseAll: true,
    });
    expect(result.AttribQuery).toEqual(["layer", "!?", "0"]);
  });

  it("appended ignore case option", () => {
    const result = EntityQueryParser.parseString('*[layer=="IgnoreCase"]i', {
      parseAll: true,
    });
    expect(result.AttribQueryOptions).toBe("i");
  });
});

describe("TestInfixBoolQuery", () => {
  it("not operation", () => {
    const result = InfixBoolQuery.parseString("!a!=1", { parseAll: true });
    const [op, relation] = result.AttribQuery as AttribToken[];
    expect(op).toBe("!");
    expect(relation).toEqual(["a", "!=", 1]);
  });

  it("and operation", () => {
    const result = InfixBoolQuery.parseString("a != 1 & b != 2", {
      parseAll: true,
    });
    const [rel1, op, rel2] = result.AttribQuery as AttribToken[];
    expect(rel1).toEqual(["a", "!=", 1]);
    expect(op).toBe("&");
    expect(rel2).toEqual(["b", "!=", 2]);
  });

  it("or operation", () => {
    const result = InfixBoolQuery.parseString("a != 1 | b != 2", {
      parseAll: true,
    });
    const [rel1, op, rel2] = result.AttribQuery as AttribToken[];
    expect(rel1).toEqual(["a", "!=", 1]);
    expect(op).toBe("|");
    expect(rel2).toEqual(["b", "!=", 2]);
  });

  it("not operation with brackets", () => {
    const result = InfixBoolQuery.parseString("!(a!=1)", { parseAll: true });
    const [op, relation] = result.AttribQuery as AttribToken[];
    expect(op).toBe("!");
    expect(relation).toEqual(["a", "!=", 1]);
  });

  it("operation with brackets", () => {
    const result = InfixBoolQuery.parseString("(a != 1) & (b != 2)", {
      parseAll: true,
    });
    const [rel1, op, rel2] = result.AttribQuery as AttribToken[];
    expect(rel1).toEqual(["a", "!=", 1]);
    expect(op).toBe("&");
    expect(rel2).toEqual(["b", "!=", 2]);
  });

  it("operation with nested brackets", () => {
    const result = InfixBoolQuery.parseString("((a != 1) & (b != 2))", {
      parseAll: true,
    });
    const [rel1, op, rel2] = result.AttribQuery as AttribToken[];
    expect(rel1).toEqual(["a", "!=", 1]);
    expect(op).toBe("&");
    expect(rel2).toEqual(["b", "!=", 2]);
  });
});
