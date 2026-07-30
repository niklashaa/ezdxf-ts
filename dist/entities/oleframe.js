// Copyright (c) 2021-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/oleframe.py — the `OLE2Frame` entity (OLE2FRAME). The
// AcDbOle2Frame subclass carries opaque binary data (group code 310 chunks) that
// is stored and exported verbatim. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `acdb_ole2frame` is a raw `Tags | null` slot loaded via
//   `subclass_by_index(2)` — the entity keeps no DXFAttr namespace for the
//   subclass; it is round-tripped as-is (same idea as DXFTagStorage).
// * `copy()` raises `CopyNotSupported` (the binary OLE payload is not copyable).
// * `binary_data()` concatenates all group-code-310 chunk values (each a
//   `Uint8Array`) — Python `b"".join(...)`.
// * `@register_entity` → explicit `factory.registerEntity()` at module end.
// ============================================================================
import * as const_ from "../lldxf/const.js";
import * as factory from "./factory.js";
import { DXFGraphic } from "./dxfgfx.js";
import { default_copy, CopyNotSupported } from "./copy.js";
import { BoundingBox, Vec3 } from "../math/index.js";
export class OLE2Frame extends DXFGraphic {
    static DXFTYPE = "OLE2FRAME";
    static MIN_DXF_VERSION_FOR_EXPORT = const_.DXF2000;
    acdb_ole2frame = null;
    copy(_copyStrategy = default_copy) {
        throw new CopyNotSupported(`Copying of ${this.dxftype()} not supported.`);
    }
    /** Loading interface. (internal API) */
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            this.acdb_ole2frame = processor.subclassByIndex(2) ?? null;
        }
        return dxf;
    }
    /** Export entity specific data as DXF tags. (internal API) */
    exportEntity(tagwriter) {
        // Base class and AcDbEntity export is done by parent class
        super.exportEntity(tagwriter);
        if (this.acdb_ole2frame !== null) {
            tagwriter.writeTags(this.acdb_ole2frame);
        }
        // XDATA export is done by the parent class
    }
    bbox() {
        if (this.acdb_ole2frame !== null) {
            const v10 = this.acdb_ole2frame.getFirstValue(10, null);
            const v11 = this.acdb_ole2frame.getFirstValue(11, null);
            if (v10 !== null && v11 !== null) {
                return new BoundingBox([new Vec3(v10), new Vec3(v11)]);
            }
        }
        return new BoundingBox();
    }
    binaryData() {
        if (this.acdb_ole2frame !== null) {
            const chunks = [];
            for (const tag of this.acdb_ole2frame) {
                if (tag.code === 310) {
                    chunks.push(tag.value);
                }
            }
            const total = chunks.reduce((n, c) => n + c.length, 0);
            const out = new Uint8Array(total);
            let offset = 0;
            for (const c of chunks) {
                out.set(c, offset);
                offset += c.length;
            }
            return out;
        }
        return new Uint8Array(0);
    }
}
// PORT: `@register_entity` for OLE2Frame (mirrors upstream oleframe.py).
factory.registerEntity(OLE2Frame);
