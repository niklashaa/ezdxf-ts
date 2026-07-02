// Port of upstream/tests/test_04_dxf_high_level_structs/test_411_acds_data.py
// Copyright (c) 2014-2022, Manfred Moitzi
// License: MIT License
//
// The upstream fixture builds the section from an isolated text fixture
// (`group_tags(internal_tag_compiler(ACDSSECTION))`), so almost every case runs
// against `AcDsDataSection` directly with no `Drawing`. `test_write_dxf` uses the
// `TagCollector.dxftags(entity)` classmethod, which is not ported (DXFEntity was
// not available when tagwriter.ts landed); the local `dxftags()` helper below
// replicates it (`entity.export_dxf(collector)`).
//
// PORT: `test_empty_acds_section_will_not_be_exported` uses `ezdxf.new("R2013")`
// (Drawing, phase 4 W6) only to reach `doc.acdsdata`, which is
// `new_acds_data_section(doc)`; the case is ported directly against
// `newAcdsDataSection({ dxfversion: "AC1027" })` (R2013).

import { describe, it, expect, beforeEach } from "vitest";
import { AcDsDataSection, newAcdsDataSection } from "../../src/sections/acdsdata.js";
import { DXFKeyError } from "../../src/lldxf/const.js";
import { internalTagCompiler, groupTags, Tags } from "../../src/lldxf/tags.js";
import { TagCollector, basicTagsFromText } from "../../src/lldxf/tagwriter.js";
import { DXFTag } from "../../src/lldxf/types.js";

const HANDLE = "339";

/** PORT: `TagCollector.dxftags(entity)` classmethod (deferred in tagwriter.ts). */
function dxftags(entity: { exportDxf(tw: TagCollector): void }): DXFTag[] {
  const collector = new TagCollector();
  entity.exportDxf(collector);
  return collector.tags;
}

/** Element-wise `list[DXFTag] == list[DXFTag]` using `DXFTag.__eq__`. */
function expectTagsEqual(actual: DXFTag[], expected: DXFTag[]): void {
  expect(actual.length).toBe(expected.length);
  for (let i = 0; i < actual.length; i++) {
    expect(actual[i]!.isEqual(expected[i]!)).toBe(true);
  }
}

function bytes(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

function makeSection(): AcDsDataSection {
  const entities = [...groupTags(internalTagCompiler(ACDSSECTION))];
  return new AcDsDataSection(null, entities);
}

describe("AcDsDataSection", () => {
  let section: AcDsDataSection;
  beforeEach(() => {
    section = makeSection();
  });

  it("loader", () => {
    expect(section.name.toUpperCase()).toBe("ACDSDATA");
    expect(section.entities.length).toBeGreaterThan(0);
  });

  it("default section does not have records", () => {
    const acds = new AcDsDataSection(null);
    expect(acds.hasRecords).toBe(false);
  });

  it("loaded section does have records", () => {
    expect(section.hasRecords).toBe(true);
  });

  it("acds record", () => {
    const records = [...section.acdsrecords()];
    expect(records.length).toBeGreaterThan(0);
    const record = records[0]!;
    expect(record.hasSection("ASM_Data")).toBe(true);
    expect(record.hasSection("AcDbDs::ID")).toBe(true);
    expect(record.hasSection("mozman")).toBe(false);
    expect(() => record.getSection("mozman")).toThrow(DXFKeyError);

    const asmData = record.getSection("ASM_Data");
    let length = 0;
    for (const tag of asmData) {
      if (tag.code === 310) {
        length += (tag.value as Uint8Array).length;
      }
    }
    expect(asmData[2]!.value).toBe(length);
  });

  it("write dxf", () => {
    const result = dxftags(section);
    const expected = basicTagsFromText(ACDSSECTION);
    expectTagsEqual(result.slice(0, -1), expected);
  });

  it("empty acds section will not be exported", () => {
    // PORT: R2013 == AC1027 → new_acds_data_section loads the DEFAULT_SETUP,
    // which contains only schemas (no ACDSRECORD entities), so the export is a
    // no-op (has_records is False).
    const acds = newAcdsDataSection({ dxfversion: "AC1027" });
    expect(dxftags(acds).length).toBe(0);
  });

  it("get acis data", () => {
    const data = section.getAcisData(HANDLE);
    expect(data.length).toBe(1088);
  });

  it("del acis data", () => {
    const count = section.entities.length;
    section.delAcisData(HANDLE);
    expect(section.entities.length).toBe(count - 1);
    expect(section.findAcisRecord(HANDLE)).toBe(null);
  });

  it("reset acis data", () => {
    const data = bytes("0123456789".repeat(100));
    section.setAcisData(HANDLE, data);
    expect(section.getAcisData(HANDLE)).toEqual(data);
  });

  it("set new acis data", () => {
    // Setting data for a non-existing acis-record creates a new record
    // automatically.
    const handle = "ABBA";
    const data = bytes("0123456789".repeat(100));
    section.setAcisData(handle, data);
    expect(section.getAcisData(handle)).toEqual(data);
  });

  it("create explicit a new acis data", () => {
    const handle = "ABBA";
    const data = bytes("0123456789".repeat(100));
    section.newAcisData(handle, data);
    expect(section.getAcisData(handle)).toEqual(data);
  });

  it("write dxf for new created acis record", () => {
    const data = section.getAcisData(HANDLE);
    section.delAcisData(HANDLE);
    section.newAcisData(HANDLE, data);
    const result = dxftags(section);
    const expected = basicTagsFromText(ACDSSECTION);
    expectTagsEqual(result.slice(0, -1), expected);
  });
});

const ACDSSECTION = `0
SECTION
2
ACDSDATA
70
2
71
6
0
ACDSSCHEMA
90
0
1
AcDb3DSolid_ASM_Data
2
AcDbDs::ID
280
10
91
8
2
ASM_Data
280
15
91
0
101
ACDSRECORD
95
0
90
2
2
AcDbDs::TreatedAsObjectData
280
1
291
1
101
ACDSRECORD
95
0
90
3
2
AcDbDs::Legacy
280
1
291
1
101
ACDSRECORD
1
AcDbDs::ID
90
4
2
AcDs:Indexable
280
1
291
1
101
ACDSRECORD
1
AcDbDs::ID
90
5
2
AcDbDs::HandleAttribute
280
7
282
1
0
ACDSSCHEMA
90
1
1
AcDb_Thumbnail_Schema
2
AcDbDs::ID
280
10
91
8
2
Thumbnail_Data
280
15
91
0
101
ACDSRECORD
95
1
90
2
2
AcDbDs::TreatedAsObjectData
280
1
291
1
101
ACDSRECORD
95
1
90
3
2
AcDbDs::Legacy
280
1
291
1
101
ACDSRECORD
1
AcDbDs::ID
90
4
2
AcDs:Indexable
280
1
291
1
101
ACDSRECORD
1
AcDbDs::ID
90
5
2
AcDbDs::HandleAttribute
280
7
282
1
0
ACDSSCHEMA
90
2
1
AcDbDs::TreatedAsObjectDataSchema
2
AcDbDs::TreatedAsObjectData
280
1
91
0
0
ACDSSCHEMA
90
3
1
AcDbDs::LegacySchema
2
AcDbDs::Legacy
280
1
91
0
0
ACDSSCHEMA
90
4
1
AcDbDs::IndexedPropertySchema
2
AcDs:Indexable
280
1
91
0
0
ACDSSCHEMA
90
5
1
AcDbDs::HandleAttributeSchema
2
AcDbDs::HandleAttribute
280
7
91
1
284
1
0
ACDSRECORD
90
1
2
AcDbDs::ID
280
10
320
339
2
ASM_Data
280
15
94
1088
310
414349532042696E61727946696C652855000000000000020000000C00000007104175746F6465736B204175746F434144071841534D203231392E302E302E3536303020556E6B6E6F776E071853756E204D61792020342031353A34373A3233203230313406000000000000F03F068DEDB5A0F7C6B03E06BBBDD7D9DF7CDB
310
3D0D0961736D6865616465720CFFFFFFFF04FFFFFFFF070C3231392E302E302E35363030110D04626F64790C0200000004FFFFFFFF0CFFFFFFFF0C030000000CFFFFFFFF0CFFFFFFFF110E067265665F76740E036579650D066174747269620CFFFFFFFF04FFFFFFFF0CFFFFFFFF0CFFFFFFFF0C010000000C040000000C05
310
000000110D046C756D700C0600000004FFFFFFFF0CFFFFFFFF0CFFFFFFFF0C070000000C01000000110D0E6579655F726566696E656D656E740CFFFFFFFF04FFFFFFFF070567726964200401000000070374726904010000000704737572660400000000070361646A040000000007046772616404000000000709706F7374
310
636865636B0400000000070463616C6304010000000704636F6E760400000000070473746F6C06000000E001FD414007046E746F6C060000000000003E4007046473696C0600000000000000000708666C61746E6573730600000000000000000707706978617265610600000000000000000704686D617806000000000000
310
0000070667726964617206000000000000000007056D6772696404B80B0000070575677269640400000000070576677269640400000000070A656E645F6669656C6473110D0F7665727465785F74656D706C6174650CFFFFFFFF04FFFFFFFF0403000000040000000004010000000408000000110E067265665F76740E0365
310
79650D066174747269620CFFFFFFFF04FFFFFFFF0CFFFFFFFF0CFFFFFFFF0C030000000C040000000C05000000110D057368656C6C0C0800000004FFFFFFFF0CFFFFFFFF0CFFFFFFFF0CFFFFFFFF0C090000000CFFFFFFFF0C03000000110E067265665F76740E036579650D066174747269620CFFFFFFFF04FFFFFFFF0CFF
310
FFFFFF0CFFFFFFFF0C070000000C040000000C05000000110D04666163650C0A00000004FFFFFFFF0CFFFFFFFF0CFFFFFFFF0CFFFFFFFF0C070000000CFFFFFFFF0C0B0000000B0B110E05666D6573680E036579650D066174747269620CFFFFFFFF04FFFFFFFF0C0C0000000CFFFFFFFF0C09000000110E05746F7275730D
310
07737572666163650CFFFFFFFF04FFFFFFFF0CFFFFFFFF131D7B018BA58BA7C0600EB0424970BC4000000000000000001400000000000000000000000000000000000000000000F03F065087D2E2C5418940066050CEE5F3CA644014000000000000F03F000000000000000000000000000000000B0B0B0B0B110E06726566
310
5F76740E036579650D066174747269620CFFFFFFFF04FFFFFFFF0CFFFFFFFF0C0A0000000C090000000C040000000C05000000110E03456E640E026F660E0341534D0D0464617461
`;
