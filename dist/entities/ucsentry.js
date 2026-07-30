// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/ucs.py — the DXF UCS table entry (`UCSTableEntry`). See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-B).
//
// PORT: upstream module is `ezdxf/entities/ucs.py`; here it is named `ucsentry`
// to avoid clashing with the math module `src/math/ucs.ts` (the `UCS` geometry
// class, imported below to build the `ucs()` return value).
import { DXFAttr, DXFAttributes, DefSubclass, XType, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER } from "../lldxf/const.js";
import { isValidTableName, isNotNullVector } from "../lldxf/validator.js";
import { UCS, NULLVEC, X_AXIS, Y_AXIS } from "../math/index.js";
import { base_class, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
export const acdb_ucs = new DefSubclass("AcDbUCSTableRecord", {
    name: new DXFAttr(2, { validator: isValidTableName }),
    flags: new DXFAttr(70, { default: 0 }),
    origin: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
    xaxis: new DXFAttr(11, {
        xtype: XType.point3d,
        default: X_AXIS,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
    yaxis: new DXFAttr(12, {
        xtype: XType.point3d,
        default: Y_AXIS,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
});
// PORT: all group codes in acdb_ucs are unique — cast to the flat map the simple
// loader expects (see layer.ts).
const acdb_ucs_group_codes = groupCodeMapping(acdb_ucs);
/** DXF UCS table entity */
export class UCSTableEntry extends DXFEntity {
    static DXFTYPE = "UCS";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_symbol_table_record, acdb_ucs);
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.simpleDxfattribsLoader(dxf, acdb_ucs_group_codes);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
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
    ucs() {
        return new UCS(this.dxf.get("origin"), this.dxf.get("xaxis"), this.dxf.get("yaxis"));
    }
}
factory.registerEntity(UCSTableEntry);
