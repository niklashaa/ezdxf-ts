// Copyright (c) 2019-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/visualstyle.py — the VISUALSTYLE entity (`VisualStyle`).
// See CONVENTIONS.md and docs/NOTES_PHASE3.md.

import { isInIntegerRange } from "../lldxf/validator.js";
import { SUBCLASS_MARKER, DXF2000, DXFStructureError } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import {
  DXFAttributes,
  DefSubclass,
  DXFAttr,
  groupCodeMapping,
  type ValidatorFn,
} from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { base_class, SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import type { DXFEntity } from "./dxfentity.js";
import { default_copy, type CopyStrategy } from "./copy.js";
import type { DXFNamespace } from "./dxfns.js";

export const acdb_visualstyle: DefSubclass = new DefSubclass("AcDbVisualStyle", {
  description: new DXFAttr(2),
  // Style type:
  // 0 = Flat, 1 = FlatWithEdges, 2 = Gouraud, 3 = GouraudWithEdges,
  // 4 = 2dWireframe, 5 = Wireframe, 6 = Hidden, 7 = Basic, 8 = Realistic,
  // 9 = Conceptual, 10 = Modeling, 11 = Dim, 12 = Brighten, 13 = Thicken,
  // 14 = Linepattern, 15 = Facepattern, 16 = ColorChange, 20 = JitterOff,
  // 21 = OverhangOff, 22 = EdgeColorOff, 23 = Shades of Gray, 24 = Sketchy,
  // 25 = X-Ray, 26 = Shaded with edges, 27 = Shaded
  style_type: new DXFAttr(70, {
    validator: isInIntegerRange(0, 28) as ValidatorFn,
  }),
  // Face lighting type: 0 = Invisible, 1 = Visible, 2 = Phong, 3 = Gooch
  face_lighting_model: new DXFAttr(71, {
    validator: isInIntegerRange(0, 4) as ValidatorFn,
  }),
  // Face lighting quality: 0 = No lighting, 1 = Per face, 2 = Per vertex,
  // 3 = Unknown
  face_lighting_quality: new DXFAttr(72, {
    validator: isInIntegerRange(0, 4) as ValidatorFn,
  }),
  // Face color mode: 0 = No color, 1 = Object color, 2 = Background color,
  // 3 = Custom color, 4 = Mono color, 5 = Tinted, 6 = Desaturated
  face_color_mode: new DXFAttr(73, {
    validator: isInIntegerRange(0, 6) as ValidatorFn,
  }),
  // Face modifiers: 0 = No modifiers, 1 = Opacity, 2 = Specular, 3 = Unknown
  face_modifiers: new DXFAttr(90, {
    validator: isInIntegerRange(0, 4) as ValidatorFn,
  }),
  face_opacity_level: new DXFAttr(40),
  face_specular_level: new DXFAttr(41),
  color1: new DXFAttr(62),
  color2: new DXFAttr(63),
  face_style_mono_color: new DXFAttr(421),
  // Edge style model: 0 = No edges, 1 = Isolines, 2 = Facet edges
  edge_style_model: new DXFAttr(74, {
    validator: isInIntegerRange(0, 3) as ValidatorFn,
  }),
  edge_style: new DXFAttr(91),
  edge_intersection_color: new DXFAttr(64),
  edge_obscured_color: new DXFAttr(65),
  edge_obscured_linetype: new DXFAttr(75),
  edge_intersection_linetype: new DXFAttr(175),
  edge_crease_angle: new DXFAttr(42),
  edge_modifiers: new DXFAttr(92),
  edge_color: new DXFAttr(66),
  edge_opacity_level: new DXFAttr(43),
  edge_width: new DXFAttr(76),
  edge_overhang: new DXFAttr(77),
  edge_jitter: new DXFAttr(78),
  edge_silhouette_color: new DXFAttr(67),
  edge_silhouette_width: new DXFAttr(79),
  edge_halo_gap: new DXFAttr(170),
  edge_isoline_count: new DXFAttr(171),
  edge_hide_precision: new DXFAttr(290), // flag
  edge_style_apply: new DXFAttr(174), // flag
  style_display_settings: new DXFAttr(93),
  brightness: new DXFAttr(44),
  shadow_type: new DXFAttr(173),
  unknown1: new DXFAttr(177), // required if xdata is present?
  internal_use_only_flag: new DXFAttr(291), // visual style only use internal
  // Xdata must follow tag 291 (AutoCAD -> 'Xdata wasn't read' error)
  // 70: Xdata count (count of tag groups)
  // any code, value: multiple tags build a tag group
  // 176, 1: end of group marker
  // e.g. (291, 0) (70, 2) (62, 7) (420, 16777215) (176, 1) (90, 1) (176, 1)
});
export const acdb_visualstyle_group_codes = groupCodeMapping(acdb_visualstyle);

const EXPORT_ATTRIBS = [
  "description",
  "style_type",
  "face_lighting_model",
  "face_lighting_quality",
  "face_color_mode",
  "face_modifiers",
  "face_opacity_level",
  "face_specular_level",
  "color1",
  "color2",
  "face_style_mono_color",
  "edge_style_model",
  "edge_style",
  "edge_intersection_color",
  "edge_obscured_color",
  "edge_obscured_linetype",
  "edge_intersection_linetype",
  "edge_crease_angle",
  "edge_modifiers",
  "edge_color",
  "edge_opacity_level",
  "edge_width",
  "edge_overhang",
  "edge_jitter",
  "edge_silhouette_color",
  "edge_silhouette_width",
  "edge_halo_gap",
  "edge_isoline_count",
  "edge_hide_precision",
  "edge_style_apply",
  "style_display_settings",
  "brightness",
  "shadow_type",
  "unknown1",
  "internal_use_only_flag",
];

// undocumented Xdata in DXF R2018
/** DXF VISUALSTYLE entity */
export class VisualStyle extends DXFObject {
  static override DXFTYPE = "VISUALSTYLE";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_visualstyle);
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000; // official supported in R2007

  // to preserve AutoCAD xdata
  acad_xdata: Tags | null = null;

  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    // Copy acad internal data.
    // PORT: `copy.deepcopy(self.acad_xdata)` — DXFTag is an immutable value
    // object, so a fresh Tags list holding the same tags is behaviourally
    // equivalent to a deep copy.
    entity.acad_xdata = this.acad_xdata === null ? null : new Tags(this.acad_xdata);
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      const tags = processor.subclassByIndex(1);
      // PORT: Python `if tags:` — a present but empty subclass is falsy too.
      if (tags !== undefined && tags.length > 0) {
        this.acad_xdata = VisualStyle.storeAcadXdata(tags);
        processor.fastLoadDxfattribs(dxf, acdb_visualstyle_group_codes, tags);
      } else {
        throw new DXFStructureError(
          `missing 'AcDbVisualStyle' subclass in VISUALSTYLE(#${dxf.handle})`,
        );
      }
    }
    return dxf;
  }

  static storeAcadXdata(tags: Tags): Tags | null {
    let index: number;
    try {
      index = tags.tagIndex(291);
    } catch (e) {
      // PORT: upstream `except IndexError: return None`. `Tags.tag_index`
      // actually raises DXFValueError (not IndexError), so a missing tag 291
      // propagates uncaught in upstream — replicated here by only swallowing a
      // RangeError (the IndexError equivalent) and re-raising DXFValueError.
      if (e instanceof RangeError) {
        return null;
      }
      throw e;
    }
    // store tags after 291
    index += 1;
    const xdata = new Tags(tags.slice(index));
    tags.splice(index); // remove xdata from subclass
    return xdata;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_visualstyle.name);
    this.dxf.exportDxfAttribs(tagwriter, EXPORT_ATTRIBS);
    if (this.acad_xdata) {
      tagwriter.writeTags(this.acad_xdata);
    }
  }
}

// PORT: `@register_entity` — self-register at module load.
factory.registerEntity(VisualStyle as unknown as typeof DXFEntity);
