// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dxfclass.py — the `DXFClass` entity (DXF type "CLASS",
// a class definition in the CLASSES section). See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * CLASS is special: it has no handle and no owner, so `new`, `loadTags` and
//   `exportDxf` are all overridden and do the complete work themselves (no base
//   class tags, no postNewHook).
// * `@register_entity` → the explicit `factory.registerEntity(DXFClass)` call at
//   the end of the module.

import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import { DXF2000, DXF2004 } from "../lldxf/const.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import type { NewOptions } from "./dxfentity.js";
import { DXFNamespace } from "./dxfns.js";
import * as factory from "./factory.js";
import type { ExtendedTags } from "../lldxf/extendedtags.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

const class_def: DefSubclass = new DefSubclass(null, {
  // Class DXF record name; always unique
  name: new DXFAttr(1),
  // C++ class name. Used to bind with software that defines object class
  // behavior; always unique
  cpp_class_name: new DXFAttr(2),
  // Application name. Posted in Alert box when a class definition listed in this
  // section is not currently loaded
  app_name: new DXFAttr(3),
  // Proxy capabilities flag. Bit-coded value that indicates the capabilities of
  // this object as a proxy.
  flags: new DXFAttr(90, { default: 0 }),
  // Instance count for a custom class
  instance_count: new DXFAttr(91, { dxfversion: DXF2004, default: 0 }),
  // Was-a-proxy flag. Set to 1 if class was not loaded when this DXF file was
  // created, and 0 otherwise
  was_a_proxy: new DXFAttr(280, { default: 0 }),
  // Is-an-entity flag. Set to 1 if class was derived from the AcDbEntity class
  // and can reside in the BLOCKS or ENTITIES section. If 0, instances may appear
  // only in the OBJECTS section
  is_an_entity: new DXFAttr(281, { default: 0 }),
});

const class_def_group_codes = groupCodeMapping(class_def);

export class DXFClass extends DXFEntity {
  static override DXFTYPE = "CLASS";
  static override DXFATTRIBS = new DXFAttributes(class_def);
  static override MIN_DXF_VERSION_FOR_EXPORT: string = DXF2000;

  /**
   * New CLASS constructor - has no handle, no owner and does not need a document
   * reference.
   */
  static override new(this: typeof DXFEntity, options: NewOptions = {}): DXFEntity {
    const { dxfattribs = null, doc = null } = options;
    const dxfClass = new this() as DXFClass;
    dxfClass.doc = doc;
    dxfClass.updateDxfAttribs(dxfattribs ?? {});
    return dxfClass;
  }

  /** Called by load constructor. CLASS is special. */
  override loadTags(tags: ExtendedTags, _dxfversion?: string): void {
    if (tags) {
      // do not process base class!!!
      this.dxf = new DXFNamespace(undefined, this);
      const processor = new SubclassProcessor(tags);
      processor.fastLoadDxfattribs(this.dxf, class_def_group_codes, 0, {
        log: false,
      });
    }
  }

  /** Do complete export here, because CLASS is special. */
  override exportDxf(tagwriter: AbstractTagWriter): void {
    if (tagwriter.dxfversion < DXF2000) {
      return;
    }
    tagwriter.writeTag2(0, this.DXFTYPE);
    this.dxf.exportDxfAttribs(tagwriter, [
      "name",
      "cpp_class_name",
      "app_name",
      "flags",
      "instance_count",
      "was_a_proxy",
      "is_an_entity",
    ]);
  }

  get key(): [string, string] {
    return [
      this.dxf.get("name") as string,
      this.dxf.get("cpp_class_name") as string,
    ];
  }
}

factory.registerEntity(DXFClass as unknown as typeof DXFEntity);
