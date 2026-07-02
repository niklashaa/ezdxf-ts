// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/table.py — the `TableHead` entity (the head structure
// of a symbol table, DXF type "TABLE"). See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `table.py` defines its OWN `base_class` (name/handle/owner), distinct from
//   `dxfentity.base_class`; ported here as the module-private `base_class`.
// * `@register_entity` → the explicit `factory.registerEntity(TableHead)` call
//   at the end of the module.
// * Upstream sets `dxf.name` / `dxf.count` by attribute assignment through the
//   namespace proxy; the equivalent validated path here is `dxf.set(...)`.

import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
} from "../lldxf/attributes.js";
import {
  STRUCTURE_MARKER,
  SUBCLASS_MARKER,
  OWNER_CODE,
  DXF2000,
} from "../lldxf/const.js";
import { SubclassProcessor, DXFEntity } from "./dxfentity.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

const base_class: DefSubclass = new DefSubclass(null, {
  name: new DXFAttr(2),
  handle: new DXFAttr(5),
  owner: new DXFAttr(330),
});

const acdb_symbol_table: DefSubclass = new DefSubclass("AcDbSymbolTable", {
  count: new DXFAttr(70, { default: 0 }),
});

/**
 * The table head structure is only maintained for export and not for internal
 * usage, ezdxf ignores an inconsistent table head at runtime.
 */
export class TableHead extends DXFEntity {
  static override DXFTYPE = "TABLE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_symbol_table);

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      dxf.set("name", processor.baseClass.getFirstValue(2));
      // Stored max table count is not required:
      dxf.set("count", 0);
    }
    return dxf;
  }

  override exportDxf(tagwriter: AbstractTagWriter): void {
    if (!this.dxf.handle) {
      throw new Error(
        "TABLE needs a handle, maybe loaded from DXF R12 without handle!",
      );
    }
    tagwriter.writeTag2(STRUCTURE_MARKER, this.DXFTYPE);
    tagwriter.writeTag2(2, this.dxf.get("name"));
    if (tagwriter.dxfversion >= DXF2000) {
      tagwriter.writeTag2(5, this.dxf.handle);
      if (this.hasExtensionDict) {
        this.extensionDict!.exportDxf(tagwriter);
      }
      tagwriter.writeTag2(OWNER_CODE, this.dxf.get("owner"));
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table.name as string);
      tagwriter.writeTag2(70, this.dxf.get("count"));
      // There is always one exception:
      if (this.dxf.get("name") === "DIMSTYLE") {
        tagwriter.writeTag2(SUBCLASS_MARKER, "AcDbDimStyleTable");
      }
    } else {
      // DXF R12
      // TABLE does not need a handle at all
      tagwriter.writeTag2(70, this.dxf.get("count"));
    }
  }
}

factory.registerEntity(TableHead as unknown as typeof DXFEntity);
