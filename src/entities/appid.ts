// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/appid.py — the DXF APPID table entry. See CONVENTIONS.md
// and docs/PLAN_DOCUMENT.md (wave W3-B).

import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER } from "../lldxf/const.js";
import { isValidTableName } from "../lldxf/validator.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

export const acdb_appid: DefSubclass = new DefSubclass("AcDbRegAppTableRecord", {
  name: new DXFAttr(2, { validator: isValidTableName as ValidatorFn }),
  flags: new DXFAttr(70, { default: 0 }),
});

const acdb_appid_group_codes = groupCodeMapping(acdb_appid);

/** DXF APPID entity */
export class AppID extends DXFEntity {
  static override DXFTYPE = "APPID";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_symbol_table_record,
    acdb_appid,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_appid_group_codes, 2);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    // AcDbEntity export is done by parent class
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_appid.name);
    }

    // for all DXF versions
    this.dxf.exportDxfAttribs(tagwriter, ["name", "flags"]);
  }
}

factory.registerEntity(AppID as unknown as typeof DXFEntity);
