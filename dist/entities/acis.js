// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/acis.py — the ACIS container DXF entities: BODY,
// REGION, 3DSOLID, SURFACE and the four parametric surface variants.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * SAT data (R2000-R2010) is stored inline as code 1/3 tags on the entity; SAB
//   data (R2013+) lives in the ACDSDATA section and is loaded on demand via
//   `doc.acdsdata`. The document type is widened structurally to reach it.
// * `logging.getLogger("ezdxf")` -> a no-op logger (no ported test observes it).
import { DXFAttr, DXFAttributes, DefSubclass, XType, groupCodeMapping, } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER, DXF2000, DXF2004, DXF2013, DXFStructureError, } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import { DXFTag } from "../lldxf/types.js";
import { Matrix44 } from "../math/index.js";
import * as crypt from "../tools/crypt.js";
import { guid } from "../tools/utils.js";
import * as msgtypes from "../msgtypes.js";
import { base_class } from "./dxfentity.js";
import { acdb_entity, DXFGraphic } from "./dxfgfx.js";
import * as factory from "./factory.js";
import { default_copy } from "./copy.js";
import { TransformByBlockReference } from "./temporaryTransform.js";
// PORT: no-op logger (mirrors the other ported modules).
const logger = {
    info(_msg) { },
    warning(_msg) { },
};
export const acdb_modeler_geometry = new DefSubclass("AcDbModelerGeometry", {
    version: new DXFAttr(70, { default: 1 }),
    flags: new DXFAttr(290, { dxfversion: DXF2013 }),
    uid: new DXFAttr(2, { dxfversion: DXF2013 }),
});
export const acdb_modeler_geometry_group_codes = groupCodeMapping(acdb_modeler_geometry);
export class Body extends DXFGraphic {
    static DXFTYPE = "BODY";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_modeler_geometry);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    // Store SAT data as immutable sequence of strings, so the data can be shared
    // across multiple copies of an ACIS entity.
    _sat = [];
    _sab = new Uint8Array(0);
    _update = false;
    _temporaryTransformation = new TransformByBlockReference();
    /** Returns SAT data for DXF R2000-R2010 and SAB data for DXF R2013+. */
    get acisData() {
        if (this.hasBinaryData) {
            return this.sab;
        }
        return this.sat;
    }
    /** Get/Set SAT data as sequence of strings. */
    get sat() {
        return this._sat;
    }
    set sat(data) {
        this._sat = [...data];
    }
    /** Get/Set SAB data as bytes. */
    get sab() {
        if (
        // load SAB data on demand
        this.doc !== null &&
            this.hasBinaryData &&
            this._sab.length === 0) {
            this._sab = this.doc.acdsdata.getAcisData(this.dxf.handle ?? "");
        }
        return this._sab;
    }
    set sab(data) {
        this._update = true;
        this._sab = data;
    }
    /** Returns ``true`` if the entity contains SAB data (DXF R2013+). */
    get hasBinaryData() {
        if (this.doc) {
            return this.doc.dxfversion >= DXF2013;
        }
        return false;
    }
    copyData(entity, _copyStrategy = default_copy) {
        entity.sat = this.sat;
        entity.sab = this.sab; // load SAB on demand
        entity.dxf.uid = guid();
        entity._temporaryTransformation = this._temporaryTransformation.copy();
    }
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        clone.convertAcisData();
    }
    convertAcisData() {
        if (this.doc === null) {
            return;
        }
        let msg = "";
        const dxfversion = this.doc.dxfversion;
        if (dxfversion < DXF2013) {
            if (this._sab.length) {
                this._sab = new Uint8Array(0);
                msg =
                    "DXF version mismatch, can't convert ACIS data from SAB to SAT, SAB data removed.";
            }
        }
        else {
            if (this._sat.length) {
                this._sat = [];
                msg =
                    "DXF version mismatch, can't convert ACIS data from SAT to SAB, SAT data removed.";
            }
        }
        if (msg) {
            logger.info(msg);
        }
    }
    notify(messageType, _data) {
        if (messageType === msgtypes.COMMIT_PENDING_CHANGES) {
            this._temporaryTransformation.applyTransformation(this);
        }
    }
    preprocessExport(tagwriter) {
        let msg = "";
        let valid;
        if (tagwriter.dxfversion < DXF2013) {
            valid = this.sat.length > 0;
            if (!valid) {
                msg = `${this.toString()} doesn't have SAT data, skipping DXF export`;
            }
        }
        else {
            valid = this.sab.length > 0;
            if (!valid) {
                msg = `${this.toString()} doesn't have SAB data, skipping DXF export`;
            }
        }
        if (!valid) {
            logger.info(msg);
        }
        if (valid && this._temporaryTransformation.getMatrix() !== null) {
            logger.warning(`${this.toString()} has unapplied temporary transformations.`);
        }
        return valid;
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_modeler_geometry_group_codes, 2, {
                log: false,
            });
            if (!this.hasBinaryData) {
                this.loadSatData(processor.subclasses[2]);
            }
        }
        return dxf;
    }
    loadSatData(tags) {
        const textLines = tags2textlines(tags.filter((tag) => tag.code === 1 || tag.code === 3));
        this._sat = [...crypt.decode(textLines)];
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_modeler_geometry.name);
        if (tagwriter.dxfversion >= DXF2013) {
            // ACIS data is stored in the ACDSDATA section as SAB
            if (this.doc && this._update) {
                this.doc.acdsdata.setAcisData(this.dxf.handle ?? "", this.sab);
            }
            if (this.dxf.hasattr("version")) {
                tagwriter.writeTag2(70, this.dxf.version);
            }
            this.dxf.exportDxfAttribs(tagwriter, ["flags", "uid"]);
        }
        else {
            // DXF R2000 - R2010 stores the ACIS data as SAT in the entity
            this.dxf.exportDxfAttribs(tagwriter, "version");
            this.exportSatData(tagwriter);
        }
    }
    exportSatData(tagwriter) {
        const cleanup = function* (lines) {
            for (const line of lines) {
                yield line.replace(/\s+$/, "").replace(/\n/g, "");
            }
        };
        const tags = new Tags([...textlines2tags(crypt.encode(cleanup(this.sat)))]);
        tagwriter.writeTags(tags);
    }
    /** Returns ACIS SAT data as a single string if the entity has SAT data. */
    tostring() {
        if (this.hasBinaryData) {
            return "";
        }
        return this.sat.join("\n");
    }
    destroy() {
        if (this.hasBinaryData) {
            this.doc.acdsdata.delAcisData(this.dxf.handle ?? "");
        }
        super.destroy();
    }
    transform(m) {
        this._temporaryTransformation.addMatrix(m);
        return this;
    }
    temporaryTransformation() {
        return this._temporaryTransformation;
    }
}
export function* tags2textlines(tags) {
    // Yields text lines from code 1 and 3 tags: code 1 starts a line, following
    // code 3 tags are appended to the line.
    let line = null;
    for (const tag of tags) {
        const code = tag.code;
        const value = tag.value;
        if (code === 1) {
            if (line !== null) {
                yield line;
            }
            line = value;
        }
        else if (code === 3) {
            line += value;
        }
    }
    if (line !== null) {
        yield line;
    }
}
export function* textlines2tags(lines) {
    // Yields text lines as DXFTags, splitting long lines (>255) into code 1 and
    // code 3 tags.
    for (const line of lines) {
        let text = line.slice(0, 255);
        let tail = line.slice(255);
        yield new DXFTag(1, text);
        while (tail.length) {
            text = tail.slice(0, 255);
            tail = tail.slice(255);
            yield new DXFTag(3, text);
        }
    }
}
export class Region extends Body {
    static DXFTYPE = "REGION";
}
export const acdb_3dsolid = new DefSubclass("AcDb3dSolid", {
    history_handle: new DXFAttr(350, { default: "0" }),
});
export const acdb_3dsolid_group_codes = groupCodeMapping(acdb_3dsolid);
export class Solid3d extends Body {
    static DXFTYPE = "3DSOLID";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_modeler_geometry, acdb_3dsolid);
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_3dsolid_group_codes, 3);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        // base class export is done by parent class
        super.exportEntity(tagwriter);
        if (tagwriter.dxfversion > DXF2004) {
            tagwriter.writeTag2(SUBCLASS_MARKER, acdb_3dsolid.name);
            this.dxf.exportDxfAttribs(tagwriter, "history_handle");
        }
    }
}
export function loadMatrix(subclass, code) {
    const values = subclass.findAll(code).map((tag) => tag.value);
    if (values.length !== 16) {
        throw new DXFStructureError("Invalid transformation matrix.");
    }
    return new Matrix44(values);
}
export function exportMatrix(tagwriter, code, matrix) {
    for (const value of matrix) {
        tagwriter.writeTag2(code, value);
    }
}
export const acdb_surface = new DefSubclass("AcDbSurface", {
    u_count: new DXFAttr(71),
    v_count: new DXFAttr(72),
});
export const acdb_surface_group_codes = groupCodeMapping(acdb_surface);
export class Surface extends Body {
    static DXFTYPE = "SURFACE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_modeler_geometry, acdb_surface);
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_surface_group_codes, 3);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_surface.name);
        this.dxf.exportDxfAttribs(tagwriter, ["u_count", "v_count"]);
    }
}
export const acdb_extruded_surface = new DefSubclass("AcDbExtrudedSurface", {
    class_id: new DXFAttr(90),
    sweep_vector: new DXFAttr(10, { xtype: XType.point3d }),
    draft_angle: new DXFAttr(42, { default: 0.0 }),
    draft_start_distance: new DXFAttr(43, { default: 0.0 }),
    draft_end_distance: new DXFAttr(44, { default: 0.0 }),
    twist_angle: new DXFAttr(45, { default: 0.0 }),
    scale_factor: new DXFAttr(48, { default: 0.0 }),
    align_angle: new DXFAttr(49, { default: 0.0 }),
    solid: new DXFAttr(290, { default: 0 }),
    sweep_alignment_flags: new DXFAttr(70, { default: 0 }),
    unknown1: new DXFAttr(71, { default: 0 }),
    align_start: new DXFAttr(292, { default: 0 }),
    bank: new DXFAttr(293, { default: 0 }),
    base_point_set: new DXFAttr(294, { default: 0 }),
    sweep_entity_transform_computed: new DXFAttr(295, { default: 0 }),
    path_entity_transform_computed: new DXFAttr(296, { default: 0 }),
    reference_vector_for_controlling_twist: new DXFAttr(11, {
        xtype: XType.point3d,
    }),
});
export const acdb_extruded_surface_group_codes = groupCodeMapping(acdb_extruded_surface);
export class ExtrudedSurface extends Surface {
    static DXFTYPE = "EXTRUDEDSURFACE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_modeler_geometry, acdb_surface, acdb_extruded_surface);
    transformation_matrix_extruded_entity = new Matrix44();
    sweep_entity_transformation_matrix = new Matrix44();
    path_entity_transformation_matrix = new Matrix44();
    copyData(entity, copyStrategy = default_copy) {
        super.copyData(entity, copyStrategy);
        entity.transformation_matrix_extruded_entity =
            this.transformation_matrix_extruded_entity.copy();
        entity.sweep_entity_transformation_matrix =
            this.sweep_entity_transformation_matrix.copy();
        entity.path_entity_transformation_matrix =
            this.path_entity_transformation_matrix.copy();
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_extruded_surface_group_codes, 4, {
                log: false,
            });
            this.loadMatrices(processor.subclasses[4]);
        }
        return dxf;
    }
    loadMatrices(tags) {
        this.transformation_matrix_extruded_entity = loadMatrix(tags, 40);
        this.sweep_entity_transformation_matrix = loadMatrix(tags, 46);
        this.path_entity_transformation_matrix = loadMatrix(tags, 47);
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_extruded_surface.name);
        this.dxf.exportDxfAttribs(tagwriter, ["class_id", "sweep_vector"]);
        exportMatrix(tagwriter, 40, this.transformation_matrix_extruded_entity);
        this.dxf.exportDxfAttribs(tagwriter, [
            "draft_angle",
            "draft_start_distance",
            "draft_end_distance",
            "twist_angle",
            "scale_factor",
            "align_angle",
        ]);
        exportMatrix(tagwriter, 46, this.sweep_entity_transformation_matrix);
        exportMatrix(tagwriter, 47, this.path_entity_transformation_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "solid",
            "sweep_alignment_flags",
            "unknown1",
            "align_start",
            "bank",
            "base_point_set",
            "sweep_entity_transform_computed",
            "path_entity_transform_computed",
            "reference_vector_for_controlling_twist",
        ]);
    }
}
export const acdb_lofted_surface = new DefSubclass("AcDbLoftedSurface", {
    plane_normal_lofting_type: new DXFAttr(70),
    start_draft_angle: new DXFAttr(41, { default: 0.0 }),
    end_draft_angle: new DXFAttr(42, { default: 0.0 }),
    start_draft_magnitude: new DXFAttr(43, { default: 0.0 }),
    end_draft_magnitude: new DXFAttr(44, { default: 0.0 }),
    arc_length_parameterization: new DXFAttr(290, { default: 0 }),
    no_twist: new DXFAttr(291, { default: 1 }),
    align_direction: new DXFAttr(292, { default: 1 }),
    simple_surfaces: new DXFAttr(293, { default: 1 }),
    closed_surfaces: new DXFAttr(294, { default: 0 }),
    solid: new DXFAttr(295, { default: 0 }),
    ruled_surface: new DXFAttr(296, { default: 0 }),
    virtual_guide: new DXFAttr(297, { default: 0 }),
});
export const acdb_lofted_surface_group_codes = groupCodeMapping(acdb_lofted_surface);
export class LoftedSurface extends Surface {
    static DXFTYPE = "LOFTEDSURFACE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_modeler_geometry, acdb_surface, acdb_lofted_surface);
    transformation_matrix_lofted_entity = new Matrix44();
    copyData(entity, copyStrategy = default_copy) {
        super.copyData(entity, copyStrategy);
        entity.transformation_matrix_lofted_entity =
            this.transformation_matrix_lofted_entity.copy();
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_lofted_surface_group_codes, 4, {
                log: false,
            });
            this.loadMatrices(processor.subclasses[4]);
        }
        return dxf;
    }
    loadMatrices(tags) {
        this.transformation_matrix_lofted_entity = loadMatrix(tags, 40);
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_lofted_surface.name);
        exportMatrix(tagwriter, 40, this.transformation_matrix_lofted_entity);
        this.dxf.exportDxfAttribs(tagwriter, Object.keys(acdb_lofted_surface.attribs));
    }
}
export const acdb_revolved_surface = new DefSubclass("AcDbRevolvedSurface", {
    class_id: new DXFAttr(90, { default: 0.0 }),
    axis_point: new DXFAttr(10, { xtype: XType.point3d }),
    axis_vector: new DXFAttr(11, { xtype: XType.point3d }),
    revolve_angle: new DXFAttr(40),
    start_angle: new DXFAttr(41),
    draft_angle: new DXFAttr(43),
    start_draft_distance: new DXFAttr(44, { default: 0 }),
    end_draft_distance: new DXFAttr(45, { default: 0 }),
    twist_angle: new DXFAttr(46, { default: 0 }),
    solid: new DXFAttr(290, { default: 0 }),
    close_to_axis: new DXFAttr(291, { default: 0 }),
});
export const acdb_revolved_surface_group_codes = groupCodeMapping(acdb_revolved_surface);
export class RevolvedSurface extends Surface {
    static DXFTYPE = "REVOLVEDSURFACE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_modeler_geometry, acdb_surface, acdb_revolved_surface);
    transformation_matrix_revolved_entity = new Matrix44();
    copyData(entity, copyStrategy = default_copy) {
        super.copyData(entity, copyStrategy);
        entity.transformation_matrix_revolved_entity =
            this.transformation_matrix_revolved_entity.copy();
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_revolved_surface_group_codes, 4, {
                log: false,
            });
            this.loadMatrices(processor.subclasses[4]);
        }
        return dxf;
    }
    loadMatrices(tags) {
        this.transformation_matrix_revolved_entity = loadMatrix(tags, 42);
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_revolved_surface.name);
        this.dxf.exportDxfAttribs(tagwriter, [
            "class_id",
            "axis_point",
            "axis_vector",
            "revolve_angle",
            "start_angle",
        ]);
        exportMatrix(tagwriter, 42, this.transformation_matrix_revolved_entity);
        this.dxf.exportDxfAttribs(tagwriter, [
            "draft_angle",
            "start_draft_distance",
            "end_draft_distance",
            "twist_angle",
            "solid",
            "close_to_axis",
        ]);
    }
}
export const acdb_swept_surface = new DefSubclass("AcDbSweptSurface", {
    swept_entity_id: new DXFAttr(90),
    path_entity_id: new DXFAttr(91),
    draft_angle: new DXFAttr(42),
    draft_start_distance: new DXFAttr(43, { default: 0 }),
    draft_end_distance: new DXFAttr(44, { default: 0 }),
    twist_angle: new DXFAttr(45, { default: 0 }),
    scale_factor: new DXFAttr(48, { default: 1 }),
    align_angle: new DXFAttr(49, { default: 0 }),
    solid: new DXFAttr(290, { default: 0 }),
    sweep_alignment: new DXFAttr(70, { default: 0 }),
    unknown1: new DXFAttr(71, { default: 0 }),
    align_start: new DXFAttr(292, { default: 0 }),
    bank: new DXFAttr(293, { default: 0 }),
    base_point_set: new DXFAttr(294, { default: 0 }),
    sweep_entity_transform_computed: new DXFAttr(295, { default: 0 }),
    path_entity_transform_computed: new DXFAttr(296, { default: 0 }),
    reference_vector_for_controlling_twist: new DXFAttr(11, {
        xtype: XType.point3d,
    }),
});
export const acdb_swept_surface_group_codes = groupCodeMapping(acdb_swept_surface);
export class SweptSurface extends Surface {
    static DXFTYPE = "SWEPTSURFACE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_modeler_geometry, acdb_surface, acdb_swept_surface);
    transformation_matrix_sweep_entity = new Matrix44();
    transformation_matrix_path_entity = new Matrix44();
    sweep_entity_transformation_matrix = new Matrix44();
    path_entity_transformation_matrix = new Matrix44();
    copyData(entity, copyStrategy = default_copy) {
        super.copyData(entity, copyStrategy);
        entity.transformation_matrix_sweep_entity =
            this.transformation_matrix_sweep_entity.copy();
        entity.transformation_matrix_path_entity =
            this.transformation_matrix_path_entity.copy();
        entity.sweep_entity_transformation_matrix =
            this.sweep_entity_transformation_matrix.copy();
        entity.path_entity_transformation_matrix =
            this.path_entity_transformation_matrix.copy();
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_swept_surface_group_codes, 4, {
                log: false,
            });
            this.loadMatrices(processor.subclasses[4]);
        }
        return dxf;
    }
    loadMatrices(tags) {
        this.transformation_matrix_sweep_entity = loadMatrix(tags, 40);
        this.transformation_matrix_path_entity = loadMatrix(tags, 41);
        this.sweep_entity_transformation_matrix = loadMatrix(tags, 46);
        this.path_entity_transformation_matrix = loadMatrix(tags, 47);
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_swept_surface.name);
        this.dxf.exportDxfAttribs(tagwriter, ["swept_entity_id", "path_entity_id"]);
        exportMatrix(tagwriter, 40, this.transformation_matrix_sweep_entity);
        exportMatrix(tagwriter, 41, this.transformation_matrix_path_entity);
        this.dxf.exportDxfAttribs(tagwriter, [
            "draft_angle",
            "draft_start_distance",
            "draft_end_distance",
            "twist_angle",
            "scale_factor",
            "align_angle",
        ]);
        exportMatrix(tagwriter, 46, this.sweep_entity_transformation_matrix);
        exportMatrix(tagwriter, 47, this.path_entity_transformation_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "solid",
            "sweep_alignment",
            "unknown1",
            "align_start",
            "bank",
            "base_point_set",
            "sweep_entity_transform_computed",
            "path_entity_transform_computed",
            "reference_vector_for_controlling_twist",
        ]);
    }
}
factory.registerEntity(Body);
factory.registerEntity(Region);
factory.registerEntity(Solid3d);
factory.registerEntity(Surface);
factory.registerEntity(ExtrudedSurface);
factory.registerEntity(LoftedSurface);
factory.registerEntity(RevolvedSurface);
factory.registerEntity(SweptSurface);
