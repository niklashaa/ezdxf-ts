// Copyright (c) 2018-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/material.py — the MATERIAL entity and the
// `MaterialCollection` (ByBlock/ByLayer/Global required entries). See
// CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W5).
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * The seven "mapper matrices" are stored as `Matrix44 | null` fields loaded by
//   the custom `fetchMatrix` logic (collect 16 reals of a given group code) and
//   written back by `exportMatrix`, interleaved with the plain attribute exports.
// * The `acdb_material` subclass reuses several group codes across differently
//   named attributes (e.g. 73 for specular_color_method / normal_map_*; 270 for
//   luminance_mode / map_utile). This is faithful to upstream — the DXF attribute
//   names stay distinct while sharing a code.
import { SUBCLASS_MARKER } from "../lldxf/const.js";
import { DXFAttr, DXFAttributes, DefSubclass, groupCodeMapping, } from "../lldxf/attributes.js";
import { Tags } from "../lldxf/tags.js";
import { base_class } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import { ObjectCollection } from "./objectcollection.js";
import { Matrix44 } from "../math/matrix44.js";
import { default_copy } from "./copy.js";
/**
 * PORT: collects up to 16 reals of group code `code` from `tags` into a
 * `Matrix44`. Returns `[remainingTags, matrix]` if a full 16-value matrix was
 * found, otherwise `[tags, null]` (with the original tags untouched).
 */
export function fetchMatrix(tags, code) {
    const values = [];
    const remaining = new Tags();
    for (const tag of tags) {
        if (tag.code === code) {
            values.push(tag.value);
            if (values.length === 16) {
                // enough values collected, code 43 is maybe used for two matrices
                code = -1;
            }
        }
        else {
            remaining.push(tag);
        }
    }
    if (values.length === 16) {
        // only if valid matrix
        return [remaining, new Matrix44(values)];
    }
    return [tags, null];
}
export function exportMatrix(tagwriter, code, matrix) {
    if (matrix != null) {
        for (const value of matrix) {
            tagwriter.writeTag2(code, value);
        }
    }
}
export const acdb_material = new DefSubclass("AcDbMaterial", {
    name: new DXFAttr(1),
    description: new DXFAttr(2, { default: "" }),
    // 0=use current color; 1=override current color
    ambient_color_method: new DXFAttr(70, { default: 0 }),
    ambient_color_factor: new DXFAttr(40, { default: 1.0 }), // valid range is 0.0 to 1.0
    ambient_color_value: new DXFAttr(90), // integer representing an AcCmEntityColor
    // 0=use current color; 1=override current color
    diffuse_color_method: new DXFAttr(71, { default: 0 }),
    diffuse_color_factor: new DXFAttr(41, { default: 1.0 }), // valid range is 0.0 to 1.0
    diffuse_color_value: new DXFAttr(91, { default: -1023410177 }), // integer representing an AcCmEntityColor
    diffuse_map_blend_factor: new DXFAttr(42, { default: 1.0 }), // valid range is 0.0 to 1.0
    // 0=use current scene; 1=use image file
    diffuse_map_source: new DXFAttr(72, { default: 1 }),
    diffuse_map_file_name: new DXFAttr(3, { default: "" }),
    diffuse_map_projection_method: new DXFAttr(73, { default: 1 }), // 1=Planar; 2=Box; 3=Cylinder; 4=Sphere
    diffuse_map_tiling_method: new DXFAttr(74, { default: 1 }), // 1=Tile; 2=Crop; 3=Clamp
    diffuse_map_auto_transform_method: new DXFAttr(75, { default: 1 }), // bitset
    // 16x group code 43: Transform matrix of diffuse map mapper
    specular_gloss_factor: new DXFAttr(44, { default: 0.5 }), // valid range is 0.0 to 1.0
    // 0=use current color; 1=override current color
    specular_color_method: new DXFAttr(73, { default: 0 }),
    specular_color_factor: new DXFAttr(45, { default: 1.0 }), // valid range is 0.0 to 1.0
    specular_color_value: new DXFAttr(92), // integer representing an AcCmEntityColor
    specular_map_blend_factor: new DXFAttr(46, { default: 1.0 }), // valid range is 0.0 to 1.0
    // 0=use current scene; 1=use image file
    specular_map_source: new DXFAttr(77, { default: 1 }),
    specular_map_file_name: new DXFAttr(4, { default: "" }),
    specular_map_projection_method: new DXFAttr(78, { default: 1 }), // 1=Planar; 2=Box; 3=Cylinder; 4=Sphere
    specular_map_tiling_method: new DXFAttr(79, { default: 1 }), // 1=Tile; 2=Crop; 3=Clamp
    specular_map_auto_transform_method: new DXFAttr(170, { default: 1 }), // bitset
    // 16x group code 47: Transform matrix of specular map mapper
    reflection_map_blend_factor: new DXFAttr(48, { default: 1.0 }), // valid range is 0.0 to 1.0
    // 0=use current scene; 1=use image file
    reflection_map_source: new DXFAttr(171, { default: 1 }),
    reflection_map_file_name: new DXFAttr(6, { default: "" }),
    reflection_map_projection_method: new DXFAttr(172, { default: 1 }), // 1=Planar; 2=Box; 3=Cylinder; 4=Sphere
    reflection_map_tiling_method: new DXFAttr(173, { default: 1 }), // 1=Tile; 2=Crop; 3=Clamp
    reflection_map_auto_transform_method: new DXFAttr(174, { default: 1 }), // bitset
    // 16x group code 49: Transform matrix of reflection map mapper
    opacity: new DXFAttr(140, { default: 1.0 }), // valid range is 0.0 to 1.0
    opacity_map_blend_factor: new DXFAttr(141, { default: 1.0 }), // valid range is 0.0 to 1.0
    // 0=use current scene; 1=use image file
    opacity_map_source: new DXFAttr(175, { default: 1 }),
    opacity_map_file_name: new DXFAttr(7, { default: "" }),
    opacity_map_projection_method: new DXFAttr(176, { default: 1 }), // 1=Planar; 2=Box; 3=Cylinder; 4=Sphere
    opacity_map_tiling_method: new DXFAttr(177, { default: 1 }), // 1=Tile; 2=Crop; 3=Clamp
    opacity_map_auto_transform_method: new DXFAttr(178, { default: 1 }), // bitset
    // 16x group code 142: Transform matrix of opacity map mapper
    bump_map_blend_factor: new DXFAttr(143, { default: 1.0 }), // valid range is 0.0 to 1.0
    // 0=use current scene; 1=use image file
    bump_map_source: new DXFAttr(179, { default: 1 }),
    bump_map_file_name: new DXFAttr(8, { default: "" }),
    bump_map_projection_method: new DXFAttr(270, { default: 1 }), // 1=Planar; 2=Box; 3=Cylinder; 4=Sphere
    bump_map_tiling_method: new DXFAttr(271, { default: 1 }), // 1=Tile; 2=Crop; 3=Clamp
    bump_map_auto_transform_method: new DXFAttr(272, { default: 1 }), // bitset
    // 16x group code 144: Transform matrix of bump map mapper
    refraction_index: new DXFAttr(145, { default: 1.0 }), // valid range is 0.0 to 1.0
    refraction_map_blend_factor: new DXFAttr(146, { default: 1.0 }), // valid range is 0.0 to 1.0
    // 0=use current scene; 1=use image file
    refraction_map_source: new DXFAttr(273, { default: 1 }),
    refraction_map_file_name: new DXFAttr(9, { default: "" }),
    refraction_map_projection_method: new DXFAttr(274, { default: 1 }), // 1=Planar; 2=Box; 3=Cylinder; 4=Sphere
    refraction_map_tiling_method: new DXFAttr(275, { default: 1 }), // 1=Tile; 2=Crop; 3=Clamp
    refraction_map_auto_transform_method: new DXFAttr(276, { default: 1 }), // bitset
    // 16x group code 147: Transform matrix of refraction map mapper
    // normal map shares group codes with diffuse map
    normal_map_method: new DXFAttr(271),
    normal_map_strength: new DXFAttr(465),
    normal_map_blend_factor: new DXFAttr(42, { default: 1.0 }), // valid range is 0.0 to 1.0
    // 0=use current scene; 1=use image file
    normal_map_source: new DXFAttr(72, { default: 1 }),
    normal_map_file_name: new DXFAttr(3, { default: "" }),
    normal_map_projection_method: new DXFAttr(73, { default: 1 }), // 1=Planar; 2=Box; 3=Cylinder; 4=Sphere
    normal_map_tiling_method: new DXFAttr(74, { default: 1 }), // 1=Tile; 2=Crop; 3=Clamp
    normal_map_auto_transform_method: new DXFAttr(75, { default: 1 }), // bitset
    // 16x group code 43: Transform matrix of normal map mapper
    color_bleed_scale: new DXFAttr(460),
    indirect_dump_scale: new DXFAttr(461),
    reflectance_scale: new DXFAttr(462),
    transmittance_scale: new DXFAttr(463),
    two_sided_material: new DXFAttr(290),
    luminance: new DXFAttr(464),
    luminance_mode: new DXFAttr(270), // multiple usage of group code 270
    materials_anonymous: new DXFAttr(293),
    global_illumination_mode: new DXFAttr(272),
    final_gather_mode: new DXFAttr(273),
    gen_proc_name: new DXFAttr(300),
    gen_proc_val_bool: new DXFAttr(291),
    gen_proc_val_int: new DXFAttr(271),
    gen_proc_val_real: new DXFAttr(469),
    gen_proc_val_text: new DXFAttr(301),
    gen_proc_table_end: new DXFAttr(292),
    gen_proc_val_color_index: new DXFAttr(62),
    gen_proc_val_color_rgb: new DXFAttr(420),
    gen_proc_val_color_name: new DXFAttr(430),
    map_utile: new DXFAttr(270), // multiple usage of group code 270
    translucence: new DXFAttr(148),
    self_illumination: new DXFAttr(90),
    reflectivity: new DXFAttr(468),
    illumination_model: new DXFAttr(93),
    channel_flags: new DXFAttr(94, { default: 63 }),
});
const acdb_material_group_codes = groupCodeMapping(acdb_material);
export class Material extends DXFObject {
    static DXFTYPE = "MATERIAL";
    static DEFAULT_ATTRIBS = {
        diffuse_color_method: 1,
        diffuse_color_value: -1023410177,
    };
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_material);
    diffuse_mapper_matrix; // code 43
    specular_mapper_matrix; // code 47
    reflexion_mapper_matrix; // code 49
    opacity_mapper_matrix; // group 142
    bump_mapper_matrix; // group 144
    refraction_mapper_matrix; // code 147
    normal_mapper_matrix; // code 43 ???
    constructor() {
        super();
        this.diffuse_mapper_matrix = null;
        this.specular_mapper_matrix = null;
        this.reflexion_mapper_matrix = null;
        this.opacity_mapper_matrix = null;
        this.bump_mapper_matrix = null;
        this.refraction_mapper_matrix = null;
        this.normal_mapper_matrix = null;
    }
    /** Copy material mapper matrices. */
    copyData(entity, _copyStrategy = default_copy) {
        const copy = (matrix) => matrix == null ? null : matrix.copy();
        entity.diffuse_mapper_matrix = copy(this.diffuse_mapper_matrix);
        entity.specular_mapper_matrix = copy(this.specular_mapper_matrix);
        entity.reflexion_mapper_matrix = copy(this.reflexion_mapper_matrix);
        entity.opacity_mapper_matrix = copy(this.opacity_mapper_matrix);
        entity.bump_mapper_matrix = copy(this.bump_mapper_matrix);
        entity.refraction_mapper_matrix = copy(this.refraction_mapper_matrix);
        entity.normal_mapper_matrix = copy(this.normal_mapper_matrix);
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            const tags = processor.fastLoadDxfattribs(dxf, acdb_material_group_codes, 1, { log: false });
            this.loadMatrices(tags);
        }
        return dxf;
    }
    loadMatrices(tags) {
        let matrix;
        [tags, matrix] = fetchMatrix(tags, 43);
        if (matrix)
            this.diffuse_mapper_matrix = matrix;
        [tags, matrix] = fetchMatrix(tags, 47);
        if (matrix)
            this.specular_mapper_matrix = matrix;
        [tags, matrix] = fetchMatrix(tags, 49);
        if (matrix)
            this.reflexion_mapper_matrix = matrix;
        [tags, matrix] = fetchMatrix(tags, 142);
        if (matrix)
            this.opacity_mapper_matrix = matrix;
        [tags, matrix] = fetchMatrix(tags, 144);
        if (matrix)
            this.bump_mapper_matrix = matrix;
        [tags, matrix] = fetchMatrix(tags, 147);
        if (matrix)
            this.refraction_mapper_matrix = matrix;
        [tags, matrix] = fetchMatrix(tags, 43);
        if (matrix)
            this.normal_mapper_matrix = matrix;
    }
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_material.name);
        this.dxf.exportDxfAttribs(tagwriter, [
            "name",
            "description",
            "ambient_color_method",
            "ambient_color_factor",
            "ambient_color_value",
            "diffuse_color_method",
            "diffuse_color_factor",
            "diffuse_color_value",
            "diffuse_map_blend_factor",
            "diffuse_map_source",
            "diffuse_map_file_name",
            "diffuse_map_projection_method",
            "diffuse_map_tiling_method",
            "diffuse_map_auto_transform_method",
        ]);
        exportMatrix(tagwriter, 43, this.diffuse_mapper_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "specular_gloss_factor",
            "specular_color_method",
            "specular_color_factor",
            "specular_color_value",
            "specular_map_blend_factor",
            "specular_map_source",
            "specular_map_file_name",
            "specular_map_projection_method",
            "specular_map_tiling_method",
            "specular_map_auto_transform_method",
        ]);
        exportMatrix(tagwriter, 47, this.specular_mapper_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "reflection_map_blend_factor",
            "reflection_map_source",
            "reflection_map_file_name",
            "reflection_map_projection_method",
            "reflection_map_tiling_method",
            "reflection_map_auto_transform_method",
        ]);
        exportMatrix(tagwriter, 49, this.reflexion_mapper_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "opacity",
            "opacity_map_blend_factor",
            "opacity_map_source",
            "opacity_map_file_name",
            "opacity_map_projection_method",
            "opacity_map_tiling_method",
            "opacity_map_auto_transform_method",
        ]);
        exportMatrix(tagwriter, 142, this.opacity_mapper_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "bump_map_blend_factor",
            "bump_map_source",
            "bump_map_file_name",
            "bump_map_projection_method",
            "bump_map_tiling_method",
            "bump_map_auto_transform_method",
        ]);
        exportMatrix(tagwriter, 144, this.bump_mapper_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "refraction_index",
            "refraction_map_blend_factor",
            "refraction_map_source",
            "refraction_map_file_name",
            "refraction_map_projection_method",
            "refraction_map_tiling_method",
            "refraction_map_auto_transform_method",
        ]);
        exportMatrix(tagwriter, 147, this.refraction_mapper_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "normal_map_method",
            "normal_map_strength",
            "normal_map_blend_factor",
            "normal_map_source",
            "normal_map_file_name",
            "normal_map_projection_method",
            "normal_map_tiling_method",
            "normal_map_auto_transform_method",
        ]);
        exportMatrix(tagwriter, 43, this.normal_mapper_matrix);
        this.dxf.exportDxfAttribs(tagwriter, [
            "color_bleed_scale",
            "indirect_dump_scale",
            "reflectance_scale",
            "transmittance_scale",
            "two_sided_material",
            "luminance",
            "luminance_mode",
            "materials_anonymous",
            "global_illumination_mode",
            "final_gather_mode",
            "gen_proc_name",
            "gen_proc_val_bool",
            "gen_proc_val_int",
            "gen_proc_val_real",
            "gen_proc_val_text",
            "gen_proc_table_end",
            "gen_proc_val_color_index",
            "gen_proc_val_color_rgb",
            "gen_proc_val_color_name",
            "map_utile",
            "translucence",
            "self_illumination",
            "reflectivity",
            "illumination_model",
            "channel_flags",
        ]);
    }
}
export class MaterialCollection extends ObjectCollection {
    constructor(doc) {
        super(doc, "ACAD_MATERIAL", "MATERIAL");
        this.createRequiredEntries();
    }
    createRequiredEntries() {
        for (const name of ["ByBlock", "ByLayer", "Global"]) {
            if (!this.has(name)) {
                this.new(name);
            }
        }
    }
}
// PORT: `@register_entity` — self-register at module load.
factory.registerEntity(Material);
