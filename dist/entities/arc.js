// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/arc.py — the `Arc` DXF entity (a subclass of
// `Circle`). See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `np.linspace(...)` → the local `linspace` helper (endpoint=True).
// * `angles()` raises Python `ValueError` for `num < 2`; per CONVENTIONS this is
//   a native `Error` (outside DXF context).
// * `flattening()` mirrors upstream: build the 2D ConstructionArc, then either
//   push points through the OCS (when the OCS has a real transform) or wrap them
//   as plain Vec3 via `Vec3.generate`.
// * `start_point`/`end_point` → getters `startPoint`/`endPoint`.
// ============================================================================
import { Vec3, ConstructionArc, arcAngleSpanDeg, OCSTransform, } from "../math/index.js";
import { isClose, pyMod } from "../python.js";
import { DXFAttr, DXFAttributes, DefSubclass, groupCodeMapping, mergeGroupCodeMappings, } from "../lldxf/attributes.js";
import { DXF12, SUBCLASS_MARKER } from "../lldxf/const.js";
import { base_class } from "./dxfentity.js";
import { acdb_entity } from "./dxfgfx.js";
import { acdb_circle, Circle, merged_circle_group_codes } from "./circle.js";
import * as factory from "./factory.js";
export const acdb_arc = new DefSubclass("AcDbArc", {
    start_angle: new DXFAttr(50, { default: 0 }),
    end_angle: new DXFAttr(51, { default: 360 }),
});
export const acdb_arc_group_codes = groupCodeMapping(acdb_arc);
export const merged_arc_group_codes = mergeGroupCodeMappings(merged_circle_group_codes, acdb_arc_group_codes);
/** np.linspace(start, stop, num) with endpoint=True. */
function* linspace(start, stop, num) {
    if (num <= 0)
        return;
    if (num === 1) {
        yield start;
        return;
    }
    const step = (stop - start) / (num - 1);
    for (let i = 0; i < num - 1; i++) {
        yield start + step * i;
    }
    yield stop;
}
/** DXF ARC entity */
export class Arc extends Circle {
    static DXFTYPE = "ARC";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_circle, acdb_arc);
    static MERGED_GROUP_CODES = merged_arc_group_codes;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        // AcDbEntity export is done by parent class
        // AcDbCircle export is done by parent class
        if (tagwriter.dxfversion > DXF12) {
            tagwriter.writeTag2(SUBCLASS_MARKER, acdb_arc.name);
        }
        this.dxf.exportDxfAttribs(tagwriter, ["start_angle", "end_angle"]);
    }
    /** Returns the start point of the arc in WCS, takes the OCS into account. */
    get startPoint() {
        const v = [...this.vertices([this.dxf.start_angle])];
        return v[0];
    }
    /** Returns the end point of the arc in WCS, takes the OCS into account. */
    get endPoint() {
        const v = [...this.vertices([this.dxf.end_angle])];
        return v[0];
    }
    /**
     * Yields `num` angles from start- to end angle in degrees in counter-clockwise
     * orientation. All angles are normalized in the range from [0, 360).
     */
    *angles(num) {
        if (num < 2) {
            throw new Error("num >= 2");
        }
        const start = pyMod(this.dxf.start_angle, 360);
        let stop = pyMod(this.dxf.end_angle, 360);
        if (stop <= start) {
            stop += 360;
        }
        for (const angle of linspace(start, stop, num)) {
            yield pyMod(angle, 360);
        }
    }
    /**
     * Approximate the arc by vertices in WCS, the argument `sagitta` defines the
     * maximum distance from the center of an arc segment to the center of its
     * chord.
     */
    *flattening(sagitta) {
        const arc = this.constructionTool();
        const ocs = this.ocs();
        const elevation = new Vec3(this.dxf.center).z;
        const points = (function* () {
            for (const p of arc.flattening(sagitta)) {
                yield new Vec3(p.x, p.y, elevation);
            }
        })();
        if (ocs.transform) {
            yield* ocs.pointsToWcs(points);
        }
        else {
            yield* Vec3.generate(points);
        }
    }
    /**
     * Transform ARC entity by transformation matrix `m` inplace. Raises
     * `NonUniformScalingError()` for non-uniform scaling.
     */
    transform(m) {
        const ocs = new OCSTransform(this.dxf.extrusion, m);
        super._transform(ocs);
        const s = this.dxf.start_angle;
        const e = this.dxf.end_angle;
        if (!isClose(arcAngleSpanDeg(s, e), 360.0)) {
            const [start, end] = ocs.transformCcwArcAnglesDeg(s, e);
            this.dxf.start_angle = start;
            this.dxf.end_angle = end;
        }
        this.postTransform(m);
        return this;
    }
    /**
     * Returns the 2D construction tool {@link ConstructionArc} but the extrusion
     * vector is ignored.
     */
    constructionTool() {
        const dxf = this.dxf;
        return new ConstructionArc(dxf.center, dxf.radius, dxf.start_angle, dxf.end_angle);
    }
    /**
     * Set ARC data from the construction tool {@link ConstructionArc} but the
     * extrusion vector is ignored.
     */
    applyConstructionTool(arc) {
        const dxf = this.dxf;
        dxf.center = new Vec3(arc.center);
        dxf.radius = arc.radius;
        dxf.start_angle = arc.startAngle;
        dxf.end_angle = arc.endAngle;
        return this; // floating interface
    }
}
// PORT: `@register_entity` — mirrors upstream arc.py.
factory.registerEntity(Arc);
