//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_529_acis_sat.py
import { describe, it, expect } from "vitest";
import * as sat from "../../src/acis/sat.js";
import { AcisHeader, ctime } from "../../src/acis/hdr.js";
import * as const_ from "../../src/acis/const.js";
import { __version__ } from "../../src/version.js";
import { PRISM_SAT } from "./acisFixtures.js";

function utc(y: number, mo: number, d: number, h: number, mi: number): Date {
  return new Date(Date.UTC(y, mo - 1, d, h, mi, 0));
}

it("test default header", () => {
  const header = new AcisHeader();
  expect(header.version).toBe(const_.MIN_EXPORT_VERSION);
  expect(header.nEntities).toBe(0);
  expect(header.nRecords).toBe(0);
  expect(header.creationDate instanceof Date).toBe(true);
});

const LEN = __version__.length + 20;

// NOTE: lines 1 and 2 end with a trailing space (built explicitly to survive
// editor whitespace trimming).
const SP = " ";
const HEADER_400 =
  `400 0 1 0${SP}\n${LEN} ezdxf v${__version__} ACIS Builder 12 ACIS 4.00 NT 24 Sat Jan  1 10:00:00 2022${SP}\n1 9.9999999999999995e-007 1e-010 `;

const HEADER_700 =
  `700 0 1 0${SP}\n@${LEN} ezdxf v${__version__} ACIS Builder @12 ACIS 32.0 NT @24 Sat Jan  1 10:00:00 2022${SP}\n1 9.9999999999999995e-007 1e-010 `;

const HEADER_21800 =
  `21800 0 1 0${SP}\n@${LEN} ezdxf v${__version__} ACIS Builder @14 ACIS 218.00 NT @24 Sat Jan  1 10:00:00 2022${SP}\n1 9.9999999999999995e-007 1e-010 `;

describe("test dump header string", () => {
  it.each([
    [400, HEADER_400],
    [700, HEADER_700],
    [21800, HEADER_21800],
  ])("version %i", (ver, s) => {
    const header = new AcisHeader();
    header.setVersion(ver);
    header.creationDate = utc(2022, 1, 1, 10, 0);
    header.nEntities = 1;
    expect(header.dumps().join("\n")).toBe(s);
  });
});

describe("test parse header str", () => {
  it.each([
    "18 ezdxf ACIS Builder 14 ACIS 208.00 NT 24 Sat Jan  1 10:00:00 2022 ",
    "@18 ezdxf ACIS Builder @14 ACIS 208.00 NT @24 Sat Jan  1 10:00:00 2022 ",
  ])("%s", (s) => {
    const tokens = [...sat.parseHeaderStr(s)];
    expect(tokens).toEqual([
      "ezdxf ACIS Builder",
      "ACIS 208.00 NT",
      "Sat Jan  1 10:00:00 2022",
    ]);
  });
});

describe("test parse sat header", () => {
  it.each([
    [HEADER_400, 400],
    [HEADER_21800, 21800],
  ])("version %#", (hdrText, ver) => {
    const [header, data] = sat.parseHeader(hdrText.split("\n"));
    expect(data.length).toBe(0);
    expect(header.version).toBe(ver);
    expect(header.productId).toBe(`ezdxf v${__version__} ACIS Builder`);
    expect(header.nEntities).toBe(1);
    expect(ctime(header.creationDate)).toBe(ctime(utc(2022, 1, 1, 10, 0)));
  });
});

describe("TestMergeRecordStrings", () => {
  it.each([
    [["test 1 2 3 #", "End-of-ACIS-data", "test 4 5 6"]],
    [["test 4 5 6 #", "Begin-of-ACIS-History-data", "test 4 5 6"]],
  ])("end of records detection %#", (data) => {
    expect([...sat.mergeRecordStrings(data)].length).toBe(1);
  });

  it.each([
    [["test 1 2 3 #", "test 1 2 3 #"]],
    [["test 4 5 6 ", "1 2 3 #", "test 1 2 3 #"]],
    [["test 4 5 6 #", "test 1 2 3 ", "4 5 6 #"]],
  ])("merge records %#", (data) => {
    expect([...sat.mergeRecordStrings(data)].length).toBe(2);
  });

  it("weird placement of record terminator", () => {
    // This example was found in a SAT exported by BricsCAD.
    const data = [
      "eye_refinement ... end_fields #",
      "integer_attrib-name_attrib-gen-attrib ... #torus-surface ...",
      "I I I I #",
    ];
    const records = [...sat.mergeRecordStrings(data)];
    expect(records[0]).toBe("eye_refinement ... end_fields");
    expect(records[1]).toBe("integer_attrib-name_attrib-gen-attrib ...");
    expect(records[2]).toBe("torus-surface ... I I I I");
  });
});

describe("TestParseRecords", () => {
  it("simple case", () => {
    const records = sat.parseRecords(["test 1 2 3 #", "test 4 5 6 #"]);
    expect(records.length).toBe(2);
    expect(records[0]).toEqual(["test", "1", "2", "3"]);
    expect(records[1]).toEqual(["test", "4", "5", "6"]);
  });

  it("sequence numbers", () => {
    const records = sat.parseRecords(["-0 test 1 2 3 #", " -1 test 4 5 6 #"]);
    expect(records.length).toBe(2);
    expect(records[0]).toEqual(["test", "1", "2", "3"]);
    expect(records[1]).toEqual(["test", "4", "5", "6"]);
  });

  it("non continuous sequence numbers raises exception", () => {
    expect(() =>
      sat.parseRecords(["-0 test 1 2 3 #", " -2 test 4 5 6 #"]),
    ).toThrow(sat.ParsingError);
  });

  it.each([
    [["sentinel 7 #", "test 1 2 3 4 5 6 #", "sentinel 8 #"]],
    [["sentinel 7 #", "test 1 2 3", " 4 5 6 #", "sentinel 8 #"]],
    [
      [
        "sentinel 7 #",
        "test",
        "1",
        "2",
        "3",
        "4",
        "5",
        "6",
        "#",
        "sentinel 8 #",
      ],
    ],
  ])("merged records %#", (data) => {
    const records = sat.parseRecords(data);
    expect(records[0]).toEqual(["sentinel", "7"]);
    expect(records[1]).toEqual(["test", "1", "2", "3", "4", "5", "6"]);
    expect(records[2]).toEqual(["sentinel", "8"]);
  });
});

it("test build entities", () => {
  const data = sat.splitlines(PRISM_SAT);
  const records = sat.parseRecords(data.slice(3));
  const entities = sat.buildEntities(records, 700);
  expect(entities.length).toBe(113);
  expect(entities[0]!.name).toBe("body");
  expect(entities[112]!.name).toBe("straight-curve");
});

describe("TestAcisBuilder", () => {
  const builder = (): sat.SatBuilder => sat.parseSat(PRISM_SAT);

  it("parsing result", () => {
    const b = builder();
    expect(b.header.version).toBe(700);
    expect(b.bodies.length).toBe(1);
    expect(b.entities.length).toBe(113);
  });

  it("body entity", () => {
    const body = builder().bodies[0]!;
    expect(body.name).toBe("body");
    expect(body.data.length).toBe(4);
    expect((body.data[1] as sat.SatEntity).name).toBe("lump");
  });

  it("ptr resolving", () => {
    const b = builder();
    expect(b.entities[0]!.name).toBe("body");
    expect(b.entities[112]!.name).toBe("straight-curve");
  });

  it("attr ptr is reset", () => {
    const b = builder();
    expect(b.entities.every((e) => e.attrPtr === "$-1")).toBe(true);
  });

  it("dump sat recreates the source structure", () => {
    const lines = builder().dumpSat();
    expect(lines.length).toBe(117);
    expect(lines).toEqual(sat.splitlines(PRISM_SAT));
  });
});

it("test build str records", () => {
  // PORT: TS numbers can't preserve Python's int(1) vs float(2.0) distinction,
  // so the raw data tokens are supplied pre-stringified (as the exporters
  // always produce them).
  const a = sat.newEntity("test1", undefined, undefined, [sat.NULL_PTR, "1"]);
  const b = sat.newEntity("test2", undefined, 7, [a, "2.0"]);
  const c = sat.newEntity("test3", undefined, undefined, [a, b]);
  const entities = [a, b, c];
  const s = [...sat.buildStrRecords(entities, 700)];
  expect(s[0]).toBe("test1 $-1 -1 $-1 1 #");
  expect(s[1]).toBe("test2 $-1 7 $0 2.0 #");
  expect(s[2]).toBe("test3 $-1 -1 $0 $1 #");
});
