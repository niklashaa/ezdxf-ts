// Copyright (c) 2018-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/lldxf/loader.py — divides a raw tag stream into DXF sections.
// See CONVENTIONS.md.

import { DXFStructureError } from "./const.js";
import { groupTags, Tags } from "./tags.js";
import { DXFTag } from "./types.js";
import { ExtendedTags } from "./extendedtags.js";
import * as factory from "../entities/factory.js";
import type { DXFEntity } from "../entities/dxfentity.js";

// PORT: logging.getLogger("ezdxf"). Structure warnings are not observed by the
// test suite; modelled as a no-op logger.
const logger = {
  warning(_msg: string): void {},
};

// PORT: upstream returns `ezdxf.eztypes.SectionDict = dict[str, list[Tags]]`
// (an OrderedDict). Modelled with a Map, which preserves insertion order and
// exposes `.size`, `.get`, `.has`.
export type SectionDict = Map<string, Tags[]>;

/**
 * Divide input tag stream from `tagger` into DXF structure entities. Each DXF
 * structure entity starts with a DXF structure (0, ...) tag, and ends before
 * the next DXF structure tag.
 *
 * @param tagger generates DXFTag entities from input data
 * @param ignoreMissingEof raises DXFStructureError if `false` and the EOF tag is
 *   not present; set to `true` only in tests
 * @returns map of sections, each section is a list of DXF structure entities as
 *   {@link Tags} objects
 */
export function loadDxfStructure(
  tagger: Iterable<DXFTag>,
  ignoreMissingEof = false,
): SectionDict {
  function insideSection(): boolean {
    if (section.length) {
      return section[0]![0]!.isEqual([0, "SECTION"]); // first entity, first tag
    }
    return false;
  }

  function outsideSection(): boolean {
    if (section.length) {
      return !section[0]![0]!.isEqual([0, "SECTION"]); // first entity, first tag
    }
    return true;
  }

  const sections: SectionDict = new Map();
  let section: Tags[] = [];
  let eof = false;
  // The structure checking here should not be changed, ezdxf expects a valid
  // DXF file, to load messy DXF files exists an add-on called 'recover'.

  for (const entity of groupTags(tagger)) {
    const tag = entity[0]!;
    if (tag.isEqual([0, "SECTION"])) {
      if (insideSection()) {
        throw new DXFStructureError("DXFStructureError: missing ENDSEC tag.");
      }
      if (section.length) {
        logger.warning(
          "DXF Structure Warning: found tags outside a SECTION, " +
            "ignored by ezdxf.",
        );
      }
      section = [entity];
    } else if (tag.isEqual([0, "ENDSEC"])) {
      // ENDSEC tag is not collected.
      if (outsideSection()) {
        throw new DXFStructureError(
          "DXFStructureError: found ENDSEC tag without previous SECTION tag.",
        );
      }
      const sectionHeader = section[0]!;

      if (sectionHeader.length < 2 || sectionHeader[1]!.code !== 2) {
        throw new DXFStructureError(
          "DXFStructureError: missing required section NAME tag " +
            "(2, name) at start of section.",
        );
      }
      const nameTag = sectionHeader[1]!;
      sections.set(nameTag.value as string, section);
      // Collect tags outside of sections, but ignore it.
      section = [];
    } else if (tag.isEqual([0, "EOF"])) {
      // EOF tag is not collected.
      if (eof) {
        logger.warning("DXF Structure Warning: found more than one EOF tags.");
      }
      eof = true;
    } else {
      section.push(entity);
    }
  }
  if (insideSection()) {
    throw new DXFStructureError("DXFStructureError: missing ENDSEC tag.");
  }
  if (!eof && !ignoreMissingEof) {
    throw new DXFStructureError("DXFStructureError: missing EOF tag.");
  }
  return sections;
}

export function* loadDxfEntities(
  entities: Iterable<Tags>,
  doc: factory.DrawingLike | null = null,
): IterableIterator<DXFEntity> {
  for (const entity of entities) {
    yield factory.load(new ExtendedTags(entity), doc);
  }
}

export function loadAndBindDxfContent(
  sections: SectionDict,
  doc: factory.DrawingLike,
): void {
  // HEADER has no database entries.
  const db = doc.entitydb;
  for (const name of ["TABLES", "CLASSES", "ENTITIES", "BLOCKS", "OBJECTS"]) {
    if (sections.has(name)) {
      const section = sections.get(name)! as unknown as (Tags | DXFEntity)[];
      let index = 0;
      for (const entity of loadDxfEntities(section as Tags[], doc)) {
        const handle = entity.dxf.get("handle") as string | null | undefined;
        if (handle && db.has(handle)) {
          logger.warning(
            `Found non-unique entity handle #${handle}, ` +
              `data validation is required.`,
          );
        }
        // Replace Tags() by DXFEntity() objects
        section[index] = entity;
        // Bind entities to the DXF document:
        factory.bind(entity, doc);
        index += 1;
      }
    }
  }
}
