// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/tolerance.py — the `Tolerance` entity (TOLERANCE,
// AcDbFcf feature control frame). See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `load_dxf_attribs` uses `fast_load_dxfattribs(..., recover=True)`.
// * `register_resources`/`map_resources` add/map the DIMSTYLE resource. The
//   `xref.Registry`/`xref.ResourceMapper` surfaces are phase-6 stubs, so the
//   parameters use local superset interfaces (same idiom as attrib.ts) that add
//   `addDimStyle`/`getDimStyle` on top of the graphic registry/mapper shape.
// * `@register_entity` → explicit `factory.registerEntity()` at module end.
// ============================================================================
import { isValidTableName, isNotNullVector } from "../lldxf/validator.js";
import { DXFAttr, DXFAttributes, DefSubclass, XType, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER, DXF2000 } from "../lldxf/const.js";
import { NULLVEC, Z_AXIS, X_AXIS } from "../math/index.js";
import { transformExtrusion } from "../math/transformtools.js";
import { base_class } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import * as factory from "./factory.js";
export const acdb_tolerance = new DefSubclass("AcDbFcf", {
    dimstyle: new DXFAttr(3, {
        default: "Standard",
        validator: isValidTableName,
    }),
    // Insertion point (in WCS):
    insert: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
    // String representing the visual representation of the tolerance:
    content: new DXFAttr(1, { default: "" }),
    extrusion: new DXFAttr(210, {
        xtype: XType.point3d,
        default: Z_AXIS,
        optional: true,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
    // X-axis direction vector (in WCS):
    x_axis_vector: new DXFAttr(11, {
        xtype: XType.point3d,
        default: X_AXIS,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
});
export const acdb_tolerance_group_codes = groupCodeMapping(acdb_tolerance);
/** DXF TOLERANCE entity. */
export class Tolerance extends DXFGraphic {
    static DXFTYPE = "TOLERANCE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_tolerance);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_tolerance_group_codes, 2, {
                recover: true,
            });
        }
        return dxf;
    }
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_tolerance.name);
        this.dxf.exportDxfAttribs(tagwriter, [
            "dimstyle",
            "insert",
            "content",
            "extrusion",
            "x_axis_vector",
        ]);
    }
    registerResources(registry) {
        super.registerResources(registry);
        registry.addDimStyle(this.dxf.get("dimstyle"));
    }
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        clone.dxf.dimstyle = mapping.getDimStyle(this.dxf.get("dimstyle"));
    }
    /** Transform the TOLERANCE entity by transformation matrix `m` inplace. */
    transform(m) {
        this.dxf.set("insert", m.transform(this.dxf.get("insert")));
        this.dxf.set("x_axis_vector", m.transformDirection(this.dxf.get("x_axis_vector")));
        const [extrusion] = transformExtrusion(this.dxf.get("extrusion"), m);
        this.dxf.set("extrusion", extrusion);
        this.postTransform(m);
        return this;
    }
}
// PORT: `@register_entity` for Tolerance (mirrors upstream tolerance.py).
factory.registerEntity(Tolerance);
