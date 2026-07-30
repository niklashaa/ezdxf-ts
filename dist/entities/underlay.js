// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/underlay.py — the UNDERLAY entity cluster: the virtual
// base `Underlay` and its concrete graphic entities `PdfUnderlay` /
// `PdfReference` / `DwfUnderlay` / `DgnUnderlay`, plus the OBJECTS-section
// `UnderlayDefinition` base and its `PdfDefinition` / `DwfDefinition` /
// `DgnDefinition` companions. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `del self._boundary_path` in `destroy()` → TS has no attribute deletion, so
//   the private slot is set to `[]`; nothing reads it after destruction.
// * Boundary-path vertices are stored *raw* (unscaled drawing coordinates),
//   exactly like upstream `set_boundary_path` which does `list(vertices)` with
//   no Vec conversion — the ported `boundary_path` getter therefore returns the
//   input values verbatim (a test asserts equality against tuples).
// * `register_resources` / `map_resources` / `map_underlay_def` are xref
//   (phase 6) code paths with no ported test; the `xref.Registry` /
//   `ResourceMapper` / document surfaces are typed structurally (mirrors
//   image.ts / dimstyle.ts).
// * `logger` is a no-op like the other ported modules (CONVENTIONS: no ported
//   test observes log output).
import { isNotZero, isInIntegerRange, fitIntoIntegerRange, isNotNullVector, } from "../lldxf/validator.js";
import { DXFAttr, DXFAttributes, DefSubclass, XType, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER, DXF2000, DXFStructureError, UNDERLAY_CLIPPING, UNDERLAY_ON, UNDERLAY_MONOCHROME, UNDERLAY_ADJUST_FOR_BG, } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import { Vec2, Vec3, NULLVEC, Z_AXIS } from "../math/index.js";
import { InsertTransformationError, InsertCoordinateSystem, } from "../math/transformtools.js";
import { base_class } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import { default_copy } from "./copy.js";
/** DXF UNDERLAY base entity — virtual, shared base of the concrete underlays. */
export const acdb_underlay = new DefSubclass("AcDbUnderlayReference", {
    // Hard reference to underlay definition object
    underlay_def_handle: new DXFAttr(340),
    insert: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
    // Scale x factor:
    scale_x: new DXFAttr(41, { default: 1, validator: isNotZero, fixer: RETURN_DEFAULT }),
    // Scale y factor:
    scale_y: new DXFAttr(42, { default: 1, validator: isNotZero, fixer: RETURN_DEFAULT }),
    // Scale z factor:
    scale_z: new DXFAttr(43, { default: 1, validator: isNotZero, fixer: RETURN_DEFAULT }),
    // Rotation angle in degrees:
    rotation: new DXFAttr(50, { default: 0 }),
    extrusion: new DXFAttr(210, {
        xtype: XType.point3d,
        default: Z_AXIS,
        optional: true,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
    // Underlay display properties:
    // 1 = Clipping is on
    // 2 = Underlay is on
    // 4 = Monochrome
    // 8 = Adjust for background
    flags: new DXFAttr(280, { default: 10 }),
    // Contrast value (20-100; default = 100)
    contrast: new DXFAttr(281, {
        default: 100,
        validator: isInIntegerRange(20, 101),
        fixer: fitIntoIntegerRange(20, 101),
    }),
    // Fade value (0-80; default = 0)
    fade: new DXFAttr(282, {
        default: 0,
        validator: isInIntegerRange(0, 81),
        fixer: fitIntoIntegerRange(0, 81),
    }),
});
export const acdb_underlay_group_codes = groupCodeMapping(acdb_underlay);
/** Virtual UNDERLAY entity. */
export class Underlay extends DXFGraphic {
    static DXFTYPE = "UNDERLAY";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_underlay);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    // Boundary path coordinates as *raw* drawing coordinates but unscaled.
    _boundaryPath = [];
    _underlayDef = null;
    copyData(entity, _copyStrategy = default_copy) {
        entity._boundaryPath = [...this._boundaryPath];
        entity._underlayDef = this._underlayDef;
    }
    loadDxfAttribs(processor) {
        let dxf = super.loadDxfAttribs(processor);
        if (processor) {
            let tags = processor.subclassByIndex(2);
            if (tags) {
                tags = new Tags(this.loadBoundaryPath(tags));
                processor.fastLoadDxfattribs(dxf, acdb_underlay_group_codes, tags);
                if (this.boundaryPath.length < 2) {
                    this.dxf = dxf;
                    this.resetBoundaryPath();
                }
            }
            else {
                throw new DXFStructureError(`missing 'AcDbUnderlayReference' subclass in ${this.DXFTYPE}(#${dxf.handle})`);
            }
        }
        return dxf;
    }
    *loadBoundaryPath(tags) {
        const path = [];
        for (const tag of tags) {
            if (tag.code === 11) {
                path.push(tag.value);
            }
            else {
                yield tag;
            }
        }
        this._boundaryPath = path;
    }
    postLoadHook(doc) {
        super.postLoadHook(doc);
        const db = doc.entitydb;
        this._underlayDef =
            db.get(this.dxf.get("underlay_def_handle", null)) ?? null;
        return null;
    }
    postBindHook() {
        const underlayDef = this._underlayDef;
        if (underlayDef instanceof UnderlayDefinition &&
            this.doc === underlayDef.doc // it's not a xref copy!
        ) {
            underlayDef.appendReactorHandle(this.dxf.handle);
        }
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_underlay.name);
        this.dxf.exportDxfAttribs(tagwriter, [
            "underlay_def_handle",
            "insert",
            "scale_x",
            "scale_y",
            "scale_z",
            "rotation",
            "extrusion",
            "flags",
            "contrast",
            "fade",
        ]);
        this.exportBoundaryPath(tagwriter);
    }
    exportBoundaryPath(tagwriter) {
        for (const vertex of this.boundaryPath) {
            // PORT: upstream writes `vertex[:2]` on the raw tuple; a Vec2 yields the
            // first two coordinates identically.
            const v = new Vec2(vertex);
            tagwriter.writeVertex(11, [v.x, v.y]);
        }
    }
    /** Register required resources to the resource registry. */
    registerResources(registry) {
        super.registerResources(registry);
        if (this._underlayDef instanceof UnderlayDefinition) {
            registry.addHandle(this._underlayDef.dxf.handle);
        }
    }
    /** Translate resources from self to the copied entity. */
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        const underlayDefCopy = this.mapUnderlayDef(clone, mapping);
        clone._underlayDef = underlayDefCopy;
        clone.dxf.underlay_def_handle = underlayDefCopy.dxf.handle;
        underlayDefCopy.appendReactorHandle(clone.dxf.handle);
    }
    mapUnderlayDef(clone, mapping) {
        const underlayDef = this._underlayDef;
        if (!(underlayDef instanceof UnderlayDefinition)) {
            throw new Error("UnderlayDefinition required");
        }
        const underlayDefCopy = mapping.getReferenceOfCopy(underlayDef.dxf.handle);
        if (!(underlayDefCopy instanceof UnderlayDefinition)) {
            throw new Error("UnderlayDefinition copy required");
        }
        const doc = clone.doc;
        const underlayDict = doc.rootdict.getRequiredDict(underlayDef.acadDictName);
        if (underlayDict.findKey(underlayDefCopy)) {
            // entry already exists
            return underlayDefCopy;
        }
        // create required dictionary entry
        const key = doc.objects.nextUnderlayKey((k) => !underlayDict.has(k));
        underlayDict.takeOwnership(key, underlayDefCopy);
        return underlayDefCopy;
    }
    setUnderlayDef(underlayDef) {
        this._underlayDef = underlayDef;
        this.dxf.underlay_def_handle = underlayDef.dxf.handle;
        underlayDef.appendReactorHandle(this.dxf.handle);
    }
    getUnderlayDef() {
        return this._underlayDef;
    }
    get boundaryPath() {
        return this._boundaryPath;
    }
    set boundaryPath(vertices) {
        this.setBoundaryPath(vertices);
    }
    get clipping() {
        return Boolean(this.dxf.flags & UNDERLAY_CLIPPING);
    }
    set clipping(state) {
        this.setFlagState(UNDERLAY_CLIPPING, state);
    }
    get on() {
        return Boolean(this.dxf.flags & UNDERLAY_ON);
    }
    set on(state) {
        this.setFlagState(UNDERLAY_ON, state);
    }
    get monochrome() {
        return Boolean(this.dxf.flags & UNDERLAY_MONOCHROME);
    }
    set monochrome(state) {
        this.setFlagState(UNDERLAY_MONOCHROME, state);
    }
    get adjustForBackground() {
        return Boolean(this.dxf.flags & UNDERLAY_ADJUST_FOR_BG);
    }
    set adjustForBackground(state) {
        this.setFlagState(UNDERLAY_ADJUST_FOR_BG, state);
    }
    get scaling() {
        return [this.dxf.scale_x, this.dxf.scale_y, this.dxf.scale_z];
    }
    set scaling(scale) {
        let x, y, z;
        if (typeof scale === "number") {
            x = scale;
            y = scale;
            z = scale;
        }
        else {
            [x, y, z] = scale;
        }
        this.dxf.scale_x = x;
        this.dxf.scale_y = y;
        this.dxf.scale_z = z;
    }
    setBoundaryPath(vertices) {
        // path coordinates as drawing coordinates but unscaled
        const _vertices = [...vertices];
        if (_vertices.length) {
            this._boundaryPath = _vertices;
            this.clipping = true;
        }
        else {
            this.resetBoundaryPath();
        }
    }
    /** Removes the clipping path. */
    resetBoundaryPath() {
        this._boundaryPath = [];
        this.clipping = false;
    }
    destroy() {
        if (!this.isAlive) {
            return;
        }
        if (this._underlayDef) {
            this._underlayDef.discardReactorHandle(this.dxf.handle);
        }
        this._boundaryPath = [];
        super.destroy();
    }
    /**
     * Transform UNDERLAY entity by transformation matrix `m` inplace.
     *
     * Unlike the transformation matrix `m`, the UNDERLAY entity can not represent
     * a non-orthogonal target coordinate system and an
     * {@link InsertTransformationError} will be raised in that case.
     */
    transform(m) {
        const dxf = this.dxf;
        const sourceSystem = new InsertCoordinateSystem(new Vec3(dxf.getDefault("insert")), [dxf.scale_x, dxf.scale_y, dxf.scale_z], dxf.rotation, dxf.getDefault("extrusion"));
        let targetSystem;
        try {
            targetSystem = sourceSystem.transform(m);
        }
        catch (e) {
            if (e instanceof InsertTransformationError) {
                throw new InsertTransformationError("UNDERLAY entity can not represent a non-orthogonal target coordinate system.");
            }
            throw e;
        }
        dxf.insert = targetSystem.insert;
        dxf.rotation = targetSystem.rotation;
        dxf.extrusion = targetSystem.extrusion;
        dxf.scale_x = targetSystem.scaleFactorX;
        dxf.scale_y = targetSystem.scaleFactorY;
        dxf.scale_z = targetSystem.scaleFactorZ;
        this.postTransform(m);
        return this;
    }
}
/** DXF PDFUNDERLAY entity */
export class PdfUnderlay extends Underlay {
    static DXFTYPE = "PDFUNDERLAY";
}
/**
 * PDFREFERENCE is a synonym for PDFUNDERLAY, ezdxf always creates PDFUNDERLAY
 * entities.
 */
export class PdfReference extends Underlay {
    static DXFTYPE = "PDFREFERENCE";
}
/** DXF DWFUNDERLAY entity */
export class DwfUnderlay extends Underlay {
    static DXFTYPE = "DWFUNDERLAY";
}
/** DXF DGNUNDERLAY entity */
export class DgnUnderlay extends Underlay {
    static DXFTYPE = "DGNUNDERLAY";
}
export const acdb_underlay_def = new DefSubclass("AcDbUnderlayDefinition", {
    filename: new DXFAttr(1), // File name of underlay
    name: new DXFAttr(2),
    // underlay name - pdf=page number to display; dgn=default; dwf=????
});
export const acdb_underlay_def_group_codes = groupCodeMapping(acdb_underlay_def);
// (PDF|DWF|DGN)DEFINITION - requires entry in objects table
// ACAD_(PDF|DWF|DGN)DEFINITIONS, which do not exist by default.
/** Virtual UNDERLAY DEFINITION entity. */
export class UnderlayDefinition extends DXFObject {
    static DXFTYPE = "UNDERLAYDEFINITION";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_underlay_def);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_underlay_def_group_codes, 1);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_underlay_def.name);
        this.dxf.exportDxfAttribs(tagwriter, ["filename", "name"]);
    }
    get fileFormat() {
        return this.DXFTYPE.slice(0, 3);
    }
    get entityName() {
        return this.fileFormat + "UNDERLAY";
    }
    get acadDictName() {
        return `ACAD_${this.fileFormat}DEFINITIONS`;
    }
    postNewHook() {
        this.setReactors([this.dxf.owner]);
    }
}
/** DXF PDFDEFINITION entity */
export class PdfDefinition extends UnderlayDefinition {
    static DXFTYPE = "PDFDEFINITION";
}
/** DXF DWFDEFINITION entity */
export class DwfDefinition extends UnderlayDefinition {
    static DXFTYPE = "DWFDEFINITION";
}
/** DXF DGNDEFINITION entity */
export class DgnDefinition extends UnderlayDefinition {
    static DXFTYPE = "DGNDEFINITION";
}
// PORT: `@register_entity` — self-register the decorated classes at module load
// (mirrors upstream underlay.py decorators, in declaration order).
factory.registerEntity(PdfUnderlay);
factory.registerEntity(PdfReference);
factory.registerEntity(DwfUnderlay);
factory.registerEntity(DgnUnderlay);
factory.registerEntity(PdfDefinition);
factory.registerEntity(DwfDefinition);
factory.registerEntity(DgnDefinition);
