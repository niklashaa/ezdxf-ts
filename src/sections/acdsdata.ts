// Purpose: acdsdata section manager
// Copyright (c) 2014-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/acdsdata.py — the ACDSDATA section manager. ACDSDATA
// entities have NO handles, therefore they can not be stored in the drawing
// entity database. See CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W6).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * The PLAN scoped this as a minimal stub deferring "full ACIS-record parsing"
//   to phase 6 — but the module is pure DXF-tag manipulation (the ACIS/SAB
//   payload is just opaque group-code-310 binary data, never decoded here), so
//   there is no unported dependency. It is ported in full together with its
//   upstream test (test_411) rather than stubbed.
// * `Drawing` (phase 4 W6) is typed structurally (`AcDsDataSectionDoc`, only
//   `dxfversion` is touched).
// * `bytes` → `Uint8Array`; `b"".join(...)` → `concatBytes(...)`.
//
// ----------------------------------------------------------------------------
// section structure (work in progress):
// 0 <str> SECTION
// 2 <str> ACDSDATA
// 70 <int> 2 # flag?
// 71 <int> 6 # count of following ACDSSCHEMA entities ??? no, just another flag
//
// 0 <str> ACDSSCHEMA           # dxftype: schema definition
// 90 <int> 0                   # schema number 0, 1, 2, 3 ...
// 1 <str> AcDb3DSolid_ASM_Data # schema name
// ... (see upstream for full annotated example)
// 0 <str> ENDSEC

import { groupTags, Tags } from "../lldxf/tags.js";
import { dxftag, DXFTag } from "../lldxf/types.js";
import { DXFKeyError, DXFStructureError } from "../lldxf/const.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: structural view of the (phase 4 W6) `Drawing` document — only
// `dxfversion` is read (by `new_acds_data_section`).
export interface AcDsDataSectionDoc {
  dxfversion: string;
}

/** PORT: `b"".join(chunks)` — concatenate a list of byte arrays. */
function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export interface AcDsEntity {
  exportDxf(tagwriter: AbstractTagWriter): void;
  dxftype(): string;
}

export class AcDsDataSection {
  static readonly name = "ACDSDATA";

  doc: AcDsDataSectionDoc | null;
  entities: AcDsEntity[] = [];
  sectionInfo: Tags = new Tags();

  constructor(doc: AcDsDataSectionDoc | null, entities?: Iterable<Tags> | null) {
    this.doc = doc;
    if (entities !== undefined && entities !== null) {
      this.loadTags(entities[Symbol.iterator]());
    }
  }

  /** PORT: instance getter mirroring the `name` class attribute for `section.name`. */
  get name(): string {
    return AcDsDataSection.name;
  }

  get isValid(): boolean {
    return this.sectionInfo.length > 0;
  }

  get hasRecords(): boolean {
    return this.entities.some((entity) => entity instanceof AcDsRecord);
  }

  loadTags(entities: Iterator<Tags>): void {
    const sectionHead = entities.next().value as Tags;
    if (
      sectionHead[0]!.code !== 0 ||
      sectionHead[0]!.value !== "SECTION" ||
      sectionHead[1]!.code !== 2 ||
      sectionHead[1]!.value !== "ACDSDATA"
    ) {
      throw new DXFStructureError("Critical structure error in ACDSDATA section.");
    }

    this.sectionInfo = sectionHead;
    let result = entities.next();
    while (!result.done) {
      this.append(new AcDsData(result.value)); // tags have no subclasses
      result = entities.next();
    }
  }

  append(entity: AcDsData): void {
    const cls = ACDSDATA_TYPES.get(entity.dxftype()) ?? AcDsData;
    const data = new cls(entity.tags);
    this.entities.push(data);
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    if (!this.isValid || !this.hasRecords) {
      // Empty ACDSDATA section is not required!
      return;
    }
    tagwriter.writeTags(this.sectionInfo);
    for (const entity of this.entities) {
      entity.exportDxf(tagwriter);
    }
    tagwriter.writeTag2(0, "ENDSEC");
  }

  *acdsrecords(): IterableIterator<AcDsRecord> {
    for (const entity of this.entities) {
      if (entity instanceof AcDsRecord) {
        yield entity;
      }
    }
  }

  getAcisData(handle: string): Uint8Array {
    const asmRecord = this.findAcisRecord(handle);
    if (asmRecord !== null) {
      return concatBytes(getAcisData(asmRecord));
    }
    return new Uint8Array(0);
  }

  setAcisData(handle: string, sabData: Uint8Array): void {
    const asmRecord = this.findAcisRecord(handle);
    if (asmRecord !== null) {
      setAcisData(asmRecord, sabData);
    } else {
      this.newAcisData(handle, sabData);
    }
  }

  newAcisData(handle: string, sabData: Uint8Array): void {
    this.entities.push(newAcisRecord(handle, sabData));
  }

  delAcisData(handle: string): void {
    const asmRecord = this.findAcisRecord(handle);
    if (asmRecord !== null) {
      const index = this.entities.indexOf(asmRecord);
      if (index !== -1) {
        this.entities.splice(index, 1);
      }
    }
  }

  findAcisRecord(handle: string): AcDsRecord | null {
    for (const record of this.acdsrecords()) {
      if (isAcisData(record) && acisEntityHandle(record) === handle) {
        return record;
      }
    }
    return null;
  }
}

export class AcDsData implements AcDsEntity {
  tags: Tags;

  constructor(tags: Tags) {
    this.tags = tags;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTags(this.tags);
  }

  dxftype(): string {
    return this.tags[0]!.value as string;
  }
}

/** PORT: `class Section(Tags)` — a Tags subclass with name/type/data views. */
export class Section extends Tags {
  get name(): string {
    return this[0]!.value as string;
  }

  get type(): string {
    return this[1]!.value as string;
  }

  get data(): Tags {
    return new Tags(this.slice(2));
  }
}

export class AcDsRecord implements AcDsEntity {
  private _dxftype: DXFTag;
  flags: DXFTag;
  sections: Section[];

  constructor(tags: Tags) {
    this._dxftype = tags[0]!;
    this.flags = tags[1]!;
    this.sections = [];
    for (const group of groupTags(tags.slice(2), 2)) {
      this.sections.push(new Section(group));
    }
  }

  dxftype(): string {
    return "ACDSRECORD";
  }

  hasSection(name: string): boolean {
    return this.getSection(name, null) !== null;
  }

  getSection(name: string, def: unknown = DXFKeyError): Section {
    for (const section of this.sections) {
      if (section.name === name) {
        return section;
      }
    }
    if (def === DXFKeyError) {
      throw new DXFKeyError(name);
    }
    return def as Section;
  }

  index(name: string): number {
    for (let i = 0; i < this.sections.length; i++) {
      if (this.sections[i]!.name === name) {
        return i;
      }
    }
    return -1;
  }

  replace(section: Section): void {
    const index = this.index(section.name);
    if (index === -1) {
      this.sections.push(section);
    } else {
      this.sections[index] = section;
    }
  }

  append(section: Section): void {
    this.sections.push(section);
  }

  get length(): number {
    return this.sections.length;
  }

  at(item: number): Section {
    return this.sections[item]!;
  }

  private _writeHeader(tagwriter: AbstractTagWriter): void {
    tagwriter.writeTags(new Tags([this._dxftype, this.flags]));
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    this._writeHeader(tagwriter);
    for (const section of this.sections) {
      tagwriter.writeTags(section);
    }
  }
}

export function getAcisData(record: AcDsRecord): Uint8Array[] {
  let asmData: Section;
  try {
    asmData = record.getSection("ASM_Data");
  } catch (e) {
    if (e instanceof DXFKeyError) {
      // no data stored
      return [];
    }
    throw e;
  }
  const out: Uint8Array[] = [];
  for (const tag of asmData) {
    if (tag.code === 310) {
      out.push(tag.value as Uint8Array);
    }
  }
  return out;
}

export function isAcisData(record: AcDsRecord): boolean {
  return record.hasSection("ASM_Data");
}

export function acisEntityHandle(record: AcDsRecord): string {
  let section: Section;
  try {
    section = record.getSection("AcDbDs::ID");
  } catch (e) {
    if (e instanceof DXFKeyError) {
      // not present
      return "";
    }
    throw e;
  }
  return section.getFirstValue(320, "") as string;
}

export function setAcisData(record: AcDsRecord, data: Uint8Array): void {
  const chunkSize = 127;
  const size = data.length;
  const tags = new Tags([dxftag(2, "ASM_Data"), dxftag(280, 15), dxftag(94, size)]);
  let index = 0;
  while (index < size) {
    tags.push(dxftag(310, data.slice(index, index + chunkSize)));
    index += chunkSize;
  }
  record.replace(new Section(tags));
}

export function newAcisRecord(handle: string, sabData: Uint8Array): AcDsRecord {
  const tags = new Tags([
    dxftag(0, "ACDSRECORD"),
    dxftag(90, 1),
    dxftag(2, "AcDbDs::ID"),
    dxftag(280, 10),
    dxftag(320, handle),
  ]);
  const record = new AcDsRecord(tags);
  setAcisData(record, sabData);
  return record;
}

const ACDSDATA_TYPES: ReadonlyMap<string, new (tags: Tags) => AcDsData> = new Map<
  string,
  new (tags: Tags) => AcDsData
>([
  // PORT: `AcDsRecord` is not a subclass of `AcDsData` in this port (it does not
  // wrap a raw `tags` slot), but `append()` only reads `.dxftype()` off the
  // freshly built instance, so an `AcDsData` factory shape is sufficient here.
  ["ACDSRECORD", AcDsRecord as unknown as new (tags: Tags) => AcDsData],
]);

const DEFAULT_SETUP = `0
SECTION
2
ACDSDATA
70
2
71
2
0
ACDSSCHEMA
90
0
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
`;
// (0, ENDSEC) must be omitted!

export function newAcdsDataSection(doc: AcDsDataSectionDoc): AcDsDataSection {
  if (doc.dxfversion >= "AC1027") {
    return new AcDsDataSection(doc, groupTags(Tags.fromText(DEFAULT_SETUP)));
  } else {
    return new AcDsDataSection(doc);
  }
}
