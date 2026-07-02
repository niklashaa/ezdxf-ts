// Copyright (c) 2019-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/idbuffer.py — the IDBUFFER, FIELDLIST and LAYER_FILTER
// entities, each holding a packed list of soft-pointer handles (group code 330).
// See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `super(DXFObject, self).load_dxf_attribs(...)` / `.export_entity(...)` in
//   FieldList and LayerFilter skip IDBuffer's override and dispatch to the
//   grandparent implementation. DXFObject does not override either method, so
//   the effective target is `DXFEntity`; replicated with
//   `DXFEntity.prototype.<method>.call(this, ...)`.

import { SUBCLASS_MARKER, DXFStructureError } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import {
  DXFAttributes,
  DefSubclass,
  DXFAttr,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";

export const acdb_id_buffer: DefSubclass = new DefSubclass("AcDbIdBuffer", {});

/** DXF IDBUFFER entity */
export class IDBuffer extends DXFObject {
  static override DXFTYPE = "IDBUFFER";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_id_buffer);

  handles: string[] = [];

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    // Copy handles
    entity.handles = [...this.handles];
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      if (processor.subclasses.length < 2) {
        throw new DXFStructureError(
          `Missing required subclass in IDBUFFER(#${dxf.handle})`,
        );
      }
      this.loadHandles(processor.subclasses[1]!);
    }
    return dxf;
  }

  loadHandles(tags: Tags): void {
    this.handles = tags
      .filter((tag) => tag.code === 330)
      .map((tag) => tag.value as string);
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_id_buffer.name);
    this.exportHandles(tagwriter);
  }

  exportHandles(tagwriter: AbstractTagWriter): void {
    for (const handle of this.handles) {
      tagwriter.writeTag2(330, handle);
    }
  }
}

export const acdb_id_set: DefSubclass = new DefSubclass("AcDbIdSet", {
  flags: new DXFAttr(90, { default: 0 }), // not documented by Autodesk
});
export const acdb_id_set_group_codes = groupCodeMapping(acdb_id_set);
export const acdb_field_list: DefSubclass = new DefSubclass("AcDbFieldList", {});

/** DXF FIELDLIST entity */
export class FieldList extends IDBuffer {
  static override DXFTYPE = "FIELDLIST";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_id_set,
    acdb_field_list,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // PORT: `super(DXFObject, self)` — skip IDBuffer, dispatch to DXFEntity.
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      if (processor.subclasses.length < 3) {
        throw new DXFStructureError(
          `Missing required subclass in FIELDLIST(#${dxf.handle})`,
        );
      }
      processor.fastLoadDxfattribs(dxf, acdb_id_set_group_codes, 1);
      // Load field list:
      this.loadHandles(processor.subclasses[1]!);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    // PORT: `super(DXFObject, self)` — skip IDBuffer, dispatch to DXFEntity.
    DXFEntity.prototype.exportEntity.call(this, tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_id_set.name);
    this.dxf.exportDxfAttribs(tagwriter, "flags");
    this.exportHandles(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_field_list.name);
  }
}

export const acdb_filter: DefSubclass = new DefSubclass("AcDbFilter", {});
export const acdb_layer_filter: DefSubclass = new DefSubclass(
  "AcDbLayerFilter",
  {},
);

/** DXF LAYER_FILTER entity */
export class LayerFilter extends IDBuffer {
  static override DXFTYPE = "LAYER_FILTER";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_filter,
    acdb_layer_filter,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    // PORT: `super(DXFObject, self)` — skip IDBuffer, dispatch to DXFEntity.
    const dxf = DXFEntity.prototype.loadDxfAttribs.call(this, processor);
    if (processor) {
      if (processor.subclasses.length < 3) {
        throw new DXFStructureError(
          `Missing required subclass in LAYER_FILTER(#${dxf.handle})`,
        );
      }
      // Load layer filter:
      this.loadHandles(processor.subclasses[2]!);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    // PORT: `super(DXFObject, self)` — skip IDBuffer, dispatch to DXFEntity.
    DXFEntity.prototype.exportEntity.call(this, tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_filter.name);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_layer_filter.name);
    this.exportHandles(tagwriter);
  }
}

// PORT: `@register_entity` — self-register at module load, in upstream order.
factory.registerEntity(IDBuffer as unknown as typeof DXFEntity);
factory.registerEntity(FieldList as unknown as typeof DXFEntity);
factory.registerEntity(LayerFilter as unknown as typeof DXFEntity);
