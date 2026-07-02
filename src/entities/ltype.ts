// Copyright (c) 2019-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/ltype.py — the DXF LTYPE (linetype) entity plus the
// `LinetypePattern` helper and the `compileLinePattern`/`CONTINUOUS_PATTERN`
// pattern-compilation utilities. See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `pattern_tags` → `patternTags` (CONVENTIONS camelCase); it is a
//   `LinetypePattern` wrapping the raw pattern `Tags`. `copyData` deep-copies it
//   (Python `copy.deepcopy`) by cloning every tag.
// * Complex (text/shape) pattern setup goes through tools/complexLtype.ts
//   (`linCompiler` + `ComplexLineTypePart.complexLtypeTags`).
// * `registerResources`/`mapResources` touch the STYLE table + xref
//   registry/mapper (phase 4/6); typed structurally, not exercised by the
//   phase-3 tests.
// ============================================================================

import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER } from "../lldxf/const.js";
import { DXFTag } from "../lldxf/types.js";
import { Tags } from "../lldxf/tags.js";
import { isValidTableName } from "../lldxf/validator.js";
import { linCompiler, ComplexLineTypePart } from "../tools/complexLtype.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

export const acdb_linetype: DefSubclass = new DefSubclass(
  "AcDbLinetypeTableRecord",
  {
    name: new DXFAttr(2, { validator: isValidTableName as ValidatorFn }),
    description: new DXFAttr(3, { default: "" }),
    flags: new DXFAttr(70, { default: 0 }),
    // 'length': DXFAttr(40),
    // 'items': DXFAttr(73),
  },
);
// PORT: all group codes in acdb_linetype are unique — cast to the flat map the
// loader expects (see layer.ts).
const acdb_linetype_group_codes = groupCodeMapping(
  acdb_linetype,
) as ReadonlyMap<number, string>;

export const CONTINUOUS_PATTERN: readonly number[] = [];

export class LinetypePattern {
  tags: Tags;

  constructor(tags: Tags) {
    // For now just store tags
    this.tags = tags;
  }

  get length(): number {
    return this.tags.length;
  }

  exportDxf(tagwriter: AbstractTagWriter): void {
    if (tagwriter.dxfversion <= DXF12) {
      this.exportR12Dxf(tagwriter);
    } else {
      tagwriter.writeTags(this.tags);
    }
  }

  exportR12Dxf(tagwriter: AbstractTagWriter): void {
    const tags49 = new Tags(this.tags.filter((tag) => tag.code === 49));
    tagwriter.writeTag2(72, 65);
    tagwriter.writeTag2(73, tags49.length);
    tagwriter.writeTag(this.tags.getFirstTag(40));
    if (tags49.length) {
      tagwriter.writeTags(tags49);
    }
  }

  isComplexType(): boolean {
    return this.tags.hasTag(340);
  }

  getStyleHandle(): string {
    return this.tags.getFirstValue(340, "0") as string;
  }

  setStyleHandle(handle: string): void {
    this.tags.update(new DXFTag(340, handle));
  }

  /**
   * Returns the simplified dash-gap-dash... line pattern, a dash-length of 0
   * represents a point.
   */
  compile(): readonly number[] {
    // complex line types with text and shapes are not supported
    if (this.isComplexType()) {
      return CONTINUOUS_PATTERN;
    }

    let patternLength = 0.0;
    const elements: number[] = [];
    for (const tag of this.tags) {
      if (tag.code === 40) {
        patternLength = tag.value as number;
      } else if (tag.code === 49) {
        elements.push(tag.value as number);
      }
    }

    if (elements.length < 2) {
      return CONTINUOUS_PATTERN;
    }
    return compileLinePattern(patternLength, elements);
  }

  /** PORT: deep copy of the pattern tags (Python `copy.deepcopy`). */
  clone(): LinetypePattern {
    return new LinetypePattern(this.tags.clone());
  }
}

/** Merge multiple consecutive lines, gaps or points into a single element. */
function* mergeDashes(elements: readonly number[]): IterableIterator<number> {
  const sign = (v: number): number => {
    if (v < 0) return -1;
    else if (v > 0) return +1;
    return 0;
  };

  let buffer = elements[0]!;
  let prevSign = sign(buffer);
  for (const e of elements.slice(1)) {
    if (sign(e) === prevSign) {
      buffer += e;
    } else {
      yield buffer;
      buffer = e;
      prevSign = sign(e);
    }
  }
  yield buffer;
}

/**
 * Returns the simplified dash-gap-dash... line pattern, a dash-length of 0
 * represents a point.
 */
export function compileLinePattern(
  totalLength: number | null,
  elements: readonly number[],
): readonly number[] {
  const merged = [...mergeDashes(elements)];
  if (totalLength === null) {
    // pass
  } else if (merged.length < 2 || totalLength <= 0.0) {
    return CONTINUOUS_PATTERN;
  }

  const sumElements = merged.reduce((acc, e) => acc + Math.abs(e), 0);
  if (totalLength && totalLength > sumElements) {
    // append a gap
    merged.push(sumElements - totalLength);
  }

  if (merged[0]! < 0) {
    // start with a gap
    const e = merged.shift() as number;
    if (merged[merged.length - 1]! < 0) {
      // extend last gap
      merged[merged.length - 1]! += e;
    } else {
      // add last gap
      merged.push(e);
    }
  }
  // returns dash-gap-point
  // possible: dash-point or point-dash - ignore this yet
  // never: dash-dash or gap-gap or point-point
  return merged.map((e) => Math.abs(e));
}

// PORT: xref registry/mapper + STYLE table surfaces the LTYPE resource methods
// touch (phase 4/6); typed structurally as supersets of the base
// DXFEntity.registerResources/mapResources surfaces. Not exercised by phase-3
// tests.
interface LtypeRegistryLike {
  addAppid(name: string): void;
  addHandle(handle: string | null | undefined): void;
  addEntity(entity: DXFEntity): void;
}
interface LtypeResourceMapperLike {
  getHandle(handle: string): string;
  getLayer(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
}
interface LtypeDoc {
  styles: { getEntryByHandle(handle: string): DXFEntity | null };
}

/** DXF LTYPE entity */
export class Linetype extends DXFEntity {
  static override DXFTYPE = "LTYPE";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_symbol_table_record,
    acdb_linetype,
  );

  patternTags: LinetypePattern;

  constructor() {
    super();
    this.patternTags = new LinetypePattern(new Tags());
  }

  /** Copy pattern tags. */
  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity.patternTags = this.patternTags.clone();
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      const tags = processor.fastLoadDxfattribs(dxf, acdb_linetype_group_codes, 2, {
        log: false,
      });
      this.patternTags = new LinetypePattern(tags);
    }
    return dxf;
  }

  override preprocessExport(tagwriter: AbstractTagWriter): boolean {
    if (this.patternTags.length === 0) {
      return false;
    }
    // Do not export complex linetypes for DXF12
    if (tagwriter.dxfversion === DXF12) {
      return !this.patternTags.isComplexType();
    }
    return true;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    // AcDbEntity export is done by parent class
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_linetype.name);
    }
    this.dxf.exportDxfAttribs(tagwriter, ["name", "flags", "description"]);
    if (this.patternTags.length) {
      this.patternTags.exportDxf(tagwriter);
    }
  }

  setupPattern(pattern: readonly number[] | string, length = 0): void {
    // The new() function gets no doc reference, therefore complex linetype
    // setup has to be done later. See also: LinetypeTable.new_entry()
    const complexLineType = typeof pattern === "string";
    let tags: Tags;
    if (complexLineType) {
      // a .lin like line type definition string
      tags = this.setupComplexPattern(pattern as string, length);
    } else {
      // pattern: [2.0, 1.25, -0.25, 0.25, -0.25] - 1. element is total pattern
      // length; pattern elements: >0 line, <0 gap, =0 point
      const p = pattern as readonly number[];
      tags = new Tags([
        new DXFTag(72, 65), // letter 'A'
        new DXFTag(73, p.length - 1),
        new DXFTag(40, Number(p[0])),
      ]);
      for (const element of p.slice(1)) {
        tags.push(new DXFTag(49, Number(element)));
        tags.push(new DXFTag(74, 0));
      }
    }
    this.patternTags = new LinetypePattern(tags);
  }

  private setupComplexPattern(pattern: string, length: number): Tags {
    const tokens = linCompiler(pattern);
    const tags = new Tags([new DXFTag(72, 65)]); // letter 'A'

    const tags2: DXFTag[] = [new DXFTag(73, 0), new DXFTag(40, length)]; // temp length of 0
    let count = 0;
    for (const token of tokens) {
      if (token instanceof DXFTag) {
        if (tags2[tags2.length - 1]!.code === 49) {
          // useless 74 only after 49 :))
          tags2.push(new DXFTag(74, 0));
        }
        tags2.push(token);
        count += 1;
      } else {
        // TEXT or SHAPE
        for (const tag of (token as ComplexLineTypePart).complexLtypeTags(this.doc as never)) {
          tags2.push(tag);
        }
      }
    }
    tags2.push(new DXFTag(74, 0)); // useless 74 at the end :))
    tags2[0] = new DXFTag(73, count);
    for (const tag of tags2) tags.push(tag);
    return tags;
  }

  /**
   * Returns the simplified dash-gap-dash... line pattern, a dash-length of 0
   * represents a point. Complex line types including text or shapes are not
   * supported and return a continuous line pattern.
   */
  simplifiedLinePattern(): readonly number[] {
    return this.patternTags.compile();
  }

  override registerResources(registry: LtypeRegistryLike): void {
    if (this.doc == null) {
      throw new Error("LTYPE entity must be assigned to a document");
    }
    super.registerResources(registry);
    // register text styles and shape files for complex linetypes
    const styleHandle = this.patternTags.getStyleHandle();
    const style = (this.doc as unknown as LtypeDoc).styles.getEntryByHandle(styleHandle);
    if (style != null) {
      registry.addEntity(style);
    }
  }

  override mapResources(clone: this, mapping: LtypeResourceMapperLike): void {
    super.mapResources(clone, mapping);
    const styleHandle = this.patternTags.getStyleHandle();
    if (styleHandle !== "0") {
      // map text style or shape file handle of complex linetype
      clone.patternTags.setStyleHandle(mapping.getHandle(styleHandle));
    }
  }
}

factory.registerEntity(Linetype as unknown as typeof DXFEntity);
