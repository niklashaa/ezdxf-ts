//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/tests/test_05_tools/test_530_acis_sab.py
import { describe, it, expect } from "vitest";
import * as sab from "../../src/acis/sab.js";
import { ctime } from "../../src/acis/hdr.js";
import { Tags as T } from "../../src/acis/const.js";
import { CUBE777_SAB_R2013 } from "./acisFixtures.js";

const cubeSab = CUBE777_SAB_R2013;

it("test decode header", () => {
  const decoder = new sab.Decoder(cubeSab);
  const header = decoder.readHeader();
  expect(header.version).toBe(21800);
  expect(header.nRecords).toBe(0);
  expect(header.nEntities).toBe(2);
  expect(header.flags).toBe(12);
  expect(header.productId).toBe("Open Design Alliance ACIS Builder");
  expect(header.acisVersion).toBe("ACIS 218.00 NT");
  expect(ctime(header.creationDate)).toBe(
    ctime(new Date(Date.UTC(2022, 4, 2, 5, 33, 25))),
  );
  expect(header.unitsInMm).toBe(1.0);
});

it("test encode header", () => {
  const decoder = new sab.Decoder(cubeSab);
  const header = decoder.readHeader();
  const data = header.dumpb();
  expect([...data]).toEqual([...cubeSab.slice(0, data.length)]);
});

it("test decode first record", () => {
  const decoder = new sab.Decoder(cubeSab);
  decoder.readHeader();
  const record = decoder.readRecord();
  expect(record.map((t) => [t.tag, t.value])).toEqual([
    [T.ENTITY_TYPE, "asmheader"],
    [T.POINTER, -1],
    [T.INT, -1],
    [T.STR, "208.0.4.7009"],
  ]);
});

it("test decode all records", () => {
  const decoder = new sab.Decoder(cubeSab);
  decoder.readHeader();
  const records = [...decoder.readRecords()];
  expect(records.length).toBe(116);
  expect(records[records.length - 1]![0]!.value).toBe("End-of-ASM-data");
});

it("test parse sab", () => {
  const builder = sab.parseSab(cubeSab);
  expect(builder.header.version).toBe(21800);
  expect(builder.entities.length).toBe(116);
  expect(builder.entities[0]!.name).toBe("asmheader");
  expect(builder.entities[builder.entities.length - 1]!.name).toBe(
    "End-of-ASM-data",
  );
});

describe("TestSabEntity", () => {
  const body = (): sab.SabEntity => sab.parseSab(cubeSab).bodies[0]!;

  it("get pointer at index", () => {
    const b = body();
    expect(b.name).toBe("body");
    expect(b.attributes.isNullPtr).toBe(false);
  });
});
