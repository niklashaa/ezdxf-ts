// Copyright (c) 2019-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/sun.py — the SUN entity (`Sun`). The undocumented
// SUNSTUDY subclass definition is preserved but unimplemented, matching
// upstream's `# todo: implement SUNSTUDY?`. See CONVENTIONS.md.

import { isIntegerBool, isValidAciColor } from "../lldxf/validator.js";
import { SUBCLASS_MARKER, DXF2007 } from "../lldxf/const.js";
import {
  DXFAttributes,
  DefSubclass,
  DXFAttr,
  RETURN_DEFAULT,
  groupCodeMapping,
  type ValidatorFn,
} from "../lldxf/attributes.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import { base_class, SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import type { DXFEntity } from "./dxfentity.js";
import type { DXFNamespace } from "./dxfns.js";

export const acdb_sun: DefSubclass = new DefSubclass("AcDbSun", {
  version: new DXFAttr(90, { default: 1 }),
  status: new DXFAttr(290, {
    default: 1,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  color: new DXFAttr(63, {
    default: 7,
    validator: isValidAciColor as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  true_color: new DXFAttr(421, { default: 16777215 }),
  intensity: new DXFAttr(40, { default: 1 }),
  shadows: new DXFAttr(291, {
    default: 1,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  julian_day: new DXFAttr(91, { default: 2456922 }),
  // Time in seconds past midnight:
  time: new DXFAttr(92, { default: 43200 }),
  daylight_savings_time: new DXFAttr(292, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  // Shadow type: 0 = Ray traced shadows, 1 = Shadow maps
  shadow_type: new DXFAttr(70, {
    default: 0,
    validator: isIntegerBool as ValidatorFn,
    fixer: RETURN_DEFAULT,
  }),
  shadow_map_size: new DXFAttr(71, { default: 256 }),
  shadow_softness: new DXFAttr(280, { default: 1 }),
});
export const acdb_sun_group_codes = groupCodeMapping(acdb_sun);

/** DXF SUN entity */
export class Sun extends DXFObject {
  static override DXFTYPE = "SUN";
  static override DXFATTRIBS = new DXFAttributes(base_class, acdb_sun);
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2007;

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      processor.fastLoadDxfattribs(dxf, acdb_sun_group_codes, 1);
    }
    return dxf;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    tagwriter.writeTag2(SUBCLASS_MARKER, acdb_sun.name);
    this.dxf.exportDxfAttribs(tagwriter, [
      "version",
      "status",
      "color",
      "true_color",
      "intensity",
      "shadows",
      "julian_day",
      "time",
      "daylight_savings_time",
      "shadow_type",
      "shadow_map_size",
      "shadow_softness",
    ]);
  }
}

// todo: implement SUNSTUDY?
// PORT: kept verbatim from upstream as documentation of the SUNSTUDY layout;
// unused until SUNSTUDY is implemented.
export const acdb_sunstudy: DefSubclass = new DefSubclass("AcDbSun", {
  version: new DXFAttr(90),
  name: new DXFAttr(1),
  description: new DXFAttr(2),
  output_type: new DXFAttr(70),
  sheet_set_name: new DXFAttr(3), // Included only if Output type is Sheet Set.
  use_subset: new DXFAttr(290), // Included only if Output type is Sheet Set.
  sheet_subset_name: new DXFAttr(4), // Included only if Output type is Sheet Set.
  dates_from_calender: new DXFAttr(291),
  date_input_array_size: new DXFAttr(91), // number of dates picked
  range_of_dates: new DXFAttr(292),
  hours_count: new DXFAttr(73),
  page_setup_wizard_handle: new DXFAttr(340), // Page setup wizard hard pointer ID
  view_handle: new DXFAttr(341), // View hard pointer ID
  visual_style_handle: new DXFAttr(342), // Visual Style ID
  shade_plot_type: new DXFAttr(74),
  viewports_per_page: new DXFAttr(75),
  row_count: new DXFAttr(76), // Number of rows for viewport distribution
  column_count: new DXFAttr(77), // Number of columns for viewport distribution
  spacing: new DXFAttr(40),
  lock_viewports: new DXFAttr(293),
  label_viewports: new DXFAttr(294),
  text_style_handle: new DXFAttr(343),
});
export const acdb_sunstudy_group_codes = groupCodeMapping(acdb_sunstudy);

// PORT: `@register_entity` — self-register at module load.
factory.registerEntity(Sun as unknown as typeof DXFEntity);
