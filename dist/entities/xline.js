// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/xline.py — the `XLine` (XLINE, infinite construction
// line) and `Ray` (RAY, semi-infinite construction line) entities. Ray is a
// subclass of XLine differing only in DXFTYPE and the AcDbXline/AcDbRay subclass
// marker. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `load_dxf_attribs` uses `fast_load_dxfattribs(..., recover=True)` (not the
//   simple loader), matching upstream.
// * `@register_entity` → explicit `factory.registerEntity()` calls at the end
//   of the module, in upstream declaration order (XLine then Ray).
// ============================================================================
import { isNotNullVector } from "../lldxf/validator.js";
import { DXFAttr, DXFAttributes, DefSubclass, XType, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER, DXF2000 } from "../lldxf/const.js";
import { Vec3, Matrix44, NULLVEC, Z_AXIS } from "../math/index.js";
import { base_class } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import * as factory from "./factory.js";
export const acdb_xline = new DefSubclass("AcDbXline", {
    start: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
    unit_vector: new DXFAttr(11, {
        xtype: XType.point3d,
        default: Z_AXIS,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
});
export const acdb_xline_group_codes = groupCodeMapping(acdb_xline);
/** DXF XLINE entity. */
export class XLine extends DXFGraphic {
    static DXFTYPE = "XLINE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_xline);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    static XLINE_SUBCLASS = "AcDbXline";
    /** Instance access to the (subclass-overridable) subclass marker. */
    get XLINE_SUBCLASS() {
        return this.constructor.XLINE_SUBCLASS;
    }
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_xline_group_codes, 2, {
                recover: true,
            });
        }
        return dxf;
    }
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, this.XLINE_SUBCLASS);
        this.dxf.exportDxfAttribs(tagwriter, ["start", "unit_vector"]);
    }
    /** Transform the XLINE/RAY entity by transformation matrix `m` inplace. */
    transform(m) {
        this.dxf.set("start", m.transform(this.dxf.get("start")));
        this.dxf.set("unit_vector", m.transformDirection(this.dxf.get("unit_vector")).normalize());
        this.postTransform(m);
        return this;
    }
    /**
     * Optimized XLINE/RAY translation about `dx` in x-axis, `dy` in y-axis and
     * `dz` in z-axis.
     */
    translate(dx, dy, dz) {
        this.dxf.set("start", new Vec3(dx, dy, dz).add(this.dxf.get("start")));
        // Avoid Matrix44 instantiation if not required:
        if (this.isPostTransformRequired) {
            this.postTransform(Matrix44.translate(dx, dy, dz));
        }
        return this;
    }
}
/** DXF RAY entity. */
export class Ray extends XLine {
    static DXFTYPE = "RAY";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_xline);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    static XLINE_SUBCLASS = "AcDbRay";
}
// PORT: `@register_entity` for XLine and Ray (mirrors upstream xline.py order).
factory.registerEntity(XLine);
factory.registerEntity(Ray);
