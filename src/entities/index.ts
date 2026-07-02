// Mirrors ezdxf/entities/__init__.py (import order preserved — importing an
// entity module triggers its factory.registerEntity() side effect at module
// end, replicating upstream's @register_entity decorators).
//
// PORT: entries are added as their modules land; keep upstream order. Modules
// not yet ported are listed as comments so the gap is visible.

export * as factory from "./factory.js";
export { ExtensionDict } from "./xdict.js";
export { XData, XDataUserList, XDataUserDict } from "./xdata.js";
export { AppData, Reactors } from "./appdata.js";
export { DXFEntity, DXFTagStorage, base_class } from "./dxfentity.js";
export {
  DXFGraphic,
  SeqEnd,
  isGraphicEntity,
  getFontName,
  acdb_entity,
  addEntity,
  replaceEntity,
  elevationToZAxis,
} from "./dxfgfx.js";
export { DXFObject, is_dxf_object } from "./dxfobj.js";
export { DXFNamespace, SubclassProcessor } from "./dxfns.js";
export { DXFClass } from "./dxfclass.js";
export { TableHead } from "./tablehead.js";
// `acdb_symbol_table_record` (the shared base DefSubclass) lives in layer.ts and
// is re-exported here for the other table-entry modules.
export {
  Layer,
  LayerOverrides,
  OverrideAttributes,
  acdb_symbol_table_record,
  acdb_layer_table_record,
} from "./layer.js";
export {
  Linetype,
  LinetypePattern,
  compileLinePattern,
  CONTINUOUS_PATTERN,
  acdb_linetype,
} from "./ltype.js";
export { Textstyle, getTextstyle, acdb_style } from "./textstyle.js";
export { DimStyle, acdb_dimstyle } from "./dimstyle.js";
export { View, acdb_view } from "./view.js";
export { VPort, acdb_vport } from "./vport.js";
export { UCSTableEntry, acdb_ucs } from "./ucsentry.js";
export { AppID, acdb_appid } from "./appid.js";
export { Block, EndBlk, acdb_block_begin, acdb_block_end } from "./block.js";
export { BlockRecord, acdb_blockrec } from "./blockrecord.js";
// PORT: pending phase 5 — acad_proxy_entity.
export { XRecord, Placeholder, VBAProject, SortEntsTable } from "./dxfobj.js";
export {
  Dictionary,
  DictionaryWithDefault,
  DictionaryVar,
  acdb_dictionary,
} from "./dictionary.js";
export {
  PlotSettings,
  DXFLayout,
  acdb_plot_settings,
  acdb_layout,
} from "./layout.js";
export { Material, MaterialCollection, acdb_material } from "./material.js";
export { ObjectCollection } from "./objectcollection.js";
// PORT: mline/mleader/group modules are phase-5 stubs exporting only their
// OBJECTS-section collections (the full entities land in phase 5).
export { MLineStyleCollection } from "./mline.js";
export { MLeaderStyleCollection } from "./mleader.js";
export { GroupCollection } from "./dxfgroups.js";
// PORT: pending phase 5/6 — idbuffer, sun, oleframe, spatial_filter,
// visualstyle.
export { Line, acdb_line } from "./line.js";
export { Point, acdb_point } from "./point.js";
export { Circle, acdb_circle } from "./circle.js";
export { Arc, acdb_arc } from "./arc.js";
export { Shape } from "./shape.js";
export { Solid, Trace, Face3d } from "./solid.js";
export { Text, acdb_text } from "./text.js";
export { LinkedEntities, entity_linker } from "./subentity.js";
// PORT: pending phase 5 — insert, block, polyline (Polyline/Polyface/Polymesh),
// lwpolyline is ported:
export { LWPolyline, LWPolylinePoints } from "./lwpolyline.js";
// PORT: pending phase 5 — attrib, ellipse, spline, mesh, hatch, mtext,
// dimension, leader, image, underlay, viewport, mline, mleader, helix,
// wipeout, xline/ray, region/body/3dsolid (acis), tolerance, light, ...
export { CopyNotSupported, CopyStrategy, CopySettings, default_copy } from "./copy.js";
