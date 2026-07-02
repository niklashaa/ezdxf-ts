// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/ucs.py — the DXF UCS table entry (`UCSTableEntry`). See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-B).
//
// PORT: upstream module is `ezdxf/entities/ucs.py`; here it is named `ucsentry`
// to avoid clashing with the math module `src/math/ucs.ts` (the `UCS` geometry
// class, imported below to build the `ucs()` return value).

import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  XType,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER } from "../lldxf/const.js";
import { isValidTableName, isNotNullVector } from "../lldxf/validator.js";
import { UCS, NULLVEC, X_AXIS, Y_AXIS } from "../math/index.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

export const acdb_ucs: DefSubclass = new DefSubclass("AcDbUCSTableRecord", {
  name: new DXFAttr(2, { validator: isValidTableName as ValidatorFn }),
  flags: new DXFAttr(70, { default: 0 }),
  origin: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
  xaxis: new DXFAttr(11, {
    xtype: XType.point3d,
    default: X_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  yaxis: new DXFAttr(12, {
    xtype: XType.point3d,
    default: Y_AXIS,
    validator: isNotNullVector as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
});
// PORT: all group codes in acdb_ucs are unique — cast to the flat map the simple
// loader expects (see layer.ts).
const acdb_ucs_group_codes = groupCodeMapping(
  acdb_ucs,
) as ReadonlyMap<number, string>;

/** DXF UCS table entity */
export class UCSTableEntry extends DXFEntity {
  static override DXFTYPE = "UCS";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_symbol_table_record,
    acdb_ucs,
  );

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.simpleDxfattribsLoader(dxf, acdb_ucs_group_codes);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_ucs.name);
    }

    this.dxf.exportDxfAttribs(tagwriter, [
      "name",
      "flags",
      "origin",
      "xaxis",
      "yaxis",
    ]);
  }

  /** Returns a `UCS` (from `ezdxf.math`) object for this UCS table entry. */
  ucs(): UCS {
    return new UCS(
      this.dxf.get("origin") as never,
      this.dxf.get("xaxis") as never,
      this.dxf.get("yaxis") as never,
    );
  }
}

factory.registerEntity(UCSTableEntry as unknown as typeof DXFEntity);
