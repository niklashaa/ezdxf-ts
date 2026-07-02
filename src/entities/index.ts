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
// PORT: pending phase 4 — dxfclass, table (TableHead), ltype, layer,
// textstyle, dimstyle, view, vport, ucs, appid, blockrecord.
// PORT: pending phase 5 — acad_proxy_entity.
export { XRecord, Placeholder, VBAProject, SortEntsTable } from "./dxfobj.js";
// PORT: pending phase 4 — dictionary, layout (DXFLayout), material.
// PORT: pending phase 5/6 — idbuffer, sun, oleframe, spatial_filter,
// visualstyle.
export { Line, acdb_line } from "./line.js";
export { Point, acdb_point } from "./point.js";
export { Circle, acdb_circle } from "./circle.js";
export { Arc, acdb_arc } from "./arc.js";
export { Shape } from "./shape.js";
export { Solid, Trace, Face3d } from "./solid.js";
export { Text, acdb_text } from "./text.js";
// PORT: pending phase 5 — subentity (LinkedEntities, entity_linker), insert,
// block, polyline (Polyline/Polyface/Polymesh), lwpolyline is ported:
export { LWPolyline, LWPolylinePoints } from "./lwpolyline.js";
// PORT: pending phase 5 — attrib, ellipse, spline, mesh, hatch, mtext,
// dimension, leader, image, underlay, viewport, mline, mleader, helix,
// wipeout, xline/ray, region/body/3dsolid (acis), tolerance, light, ...
export { CopyNotSupported, CopyStrategy, CopySettings, default_copy } from "./copy.js";
