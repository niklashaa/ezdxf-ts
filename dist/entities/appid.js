// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/appid.py — the DXF APPID table entry. See CONVENTIONS.md
// and docs/PLAN_DOCUMENT.md (wave W3-B).
import { DXFAttr, DXFAttributes, DefSubclass, groupCodeMapping, } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER } from "../lldxf/const.js";
import { isValidTableName } from "../lldxf/validator.js";
import { base_class, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
export const acdb_appid = new DefSubclass("AcDbRegAppTableRecord", {
    name: new DXFAttr(2, { validator: isValidTableName }),
    flags: new DXFAttr(70, { default: 0 }),
});
const acdb_appid_group_codes = groupCodeMapping(acdb_appid);
/** DXF APPID entity */
export class AppID extends DXFEntity {
    static DXFTYPE = "APPID";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_symbol_table_record, acdb_appid);
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_appid_group_codes, 2);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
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
factory.registerEntity(AppID);
