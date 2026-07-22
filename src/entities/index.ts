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
export { ACADProxyEntity } from "./acadProxyEntity.js";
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
export {
  MLine,
  MLineVertex,
  MLineStyle,
  MLineStyleElement,
  MLineStyleElements,
  MLineStyleCollection,
  acdb_mline,
  acdb_mline_style,
} from "./mline.js";
export {
  MultiLeader,
  MLeader,
  MLeaderStyle,
  MLeaderStyleCollection,
  MLeaderContext,
  MTextData,
  BlockData,
  LeaderData,
  LeaderLine,
  ArrowHeadData,
  AttribData,
  compileContextTags,
  acdb_mleader,
  acdb_mleader_style,
} from "./mleader.js";
export { DXFGroup, GroupCollection } from "./dxfgroups.js";
export { IDBuffer, FieldList, LayerFilter, acdb_id_buffer } from "./idbuffer.js";
export { Sun, acdb_sun } from "./sun.js";
export { VisualStyle, acdb_visualstyle } from "./visualstyle.js";
export {
  AcadTable,
  AcadTableBlockContent,
  TableStyle,
  TableStyleManager,
  acad_table_to_block,
  read_acad_table_content,
  acdb_table,
  acdb_table_style,
} from "./acadTable.js";
export {
  SpatialFilter,
  acdb_filter,
  acdb_spatial_filter,
} from "./spatialFilter.js";
export { Line, acdb_line } from "./line.js";
export { Point, acdb_point } from "./point.js";
export { Circle, acdb_circle } from "./circle.js";
export { Arc, acdb_arc } from "./arc.js";
export { Shape } from "./shape.js";
export { Solid, Trace, Face3d } from "./solid.js";
export { Text, acdb_text } from "./text.js";
export { LinkedEntities, entity_linker } from "./subentity.js";
// PORT: pending phase 5 — insert, block:
export { LWPolyline, LWPolylinePoints } from "./lwpolyline.js";
export {
  Polyline,
  Polyface,
  Polymesh,
  DXFVertex,
  FaceProxy,
  PolyfaceBuilder,
  MeshVertexCache,
  vertexAttribs,
  acdb_polyline,
  acdb_vertex,
} from "./polyline.js";
export {
  MText,
  MTextColumns,
  ColumnType,
  acdb_mtext,
  acdb_mtext_group_codes,
  exportMtextContent,
  loadColumnsFromEmbeddedObject,
  loadColumnsFromXdata,
} from "./mtext.js";
export {
  ImageBase,
  Image,
  Wipeout,
  ImageDef,
  ImageDefReactor,
  RasterVariables,
  WipeoutVariables,
  acdb_image,
  acdb_wipeout,
  acdb_image_def,
  acdb_image_def_reactor,
  acdb_raster_variables,
  acdb_wipeout_variables,
} from "./image.js";
export {
  Ellipse,
  acdb_ellipse,
  MIN_RATIO,
  MAX_RATIO,
  isValidRatio,
  clampAxisRatio,
} from "./ellipse.js";
export { Spline, acdb_spline } from "./spline.js";
export { Insert, acdb_block_reference } from "./insert.js";
export {
  BaseAttrib,
  AttDef,
  Attrib,
  copyAttribAsText,
  EmbeddedMText,
  EmbeddedMTextNS,
  acdb_attrib,
  acdb_attdef,
  acdb_attdef_xrecord,
} from "./attrib.js";
export { DXFPolygon } from "./polygon.js";
export { Hatch, acdb_hatch } from "./hatch.js";
export { MPolygon, acdb_mpolygon } from "./mpolygon.js";
export {
  BoundaryPaths,
  BoundaryPathType,
  EdgeType,
  PolylinePath,
  EdgePath,
  LineEdge,
  ArcEdge,
  EllipseEdge,
  SplineEdge,
} from "./boundaryPaths.js";
export type { AbstractBoundaryPath, AbstractEdge } from "./boundaryPaths.js";
export { Gradient, GradientType } from "./gradient.js";
export { Pattern, PatternLine } from "./pattern.js";
export { OLE2Frame } from "./oleframe.js";
export { XLine, Ray, acdb_xline } from "./xline.js";
export { Tolerance, acdb_tolerance } from "./tolerance.js";
export { Helix, acdb_helix } from "./helix.js";
export { Light, acdb_light } from "./light.js";
export {
  GeoData,
  MeshVertices,
  EPSG_3395,
  acdb_geo_data,
} from "./geodata.js";
export {
  Mesh,
  MeshData,
  EdgeArray,
  FaceList,
  faceToArray,
  createVertexArray,
  createFaceList,
  createEdgeArray,
  createCreaseArray,
  acdb_mesh,
} from "./mesh.js";
export { Viewport, acdb_viewport } from "./viewport.js";
export {
  Dimension,
  ArcDimension,
  RadialDimensionLarge,
  OverrideMixin,
  DXF_DIMENSION_TYPES,
  register_override_handles,
  linear_measurement,
  acdb_dimension,
  acdb_dimension_dummy,
  acdb_arc_dimension,
  acdb_radial_dimension_large,
  acdb_dim_assoc,
} from "./dimension.js";
export { DimStyleOverride } from "./dimstyleoverride.js";
export type { SupportsOverride } from "./dimstyleoverride.js";
export {
  Underlay,
  PdfUnderlay,
  PdfReference,
  DwfUnderlay,
  DgnUnderlay,
  UnderlayDefinition,
  PdfDefinition,
  DwfDefinition,
  DgnDefinition,
  acdb_underlay,
  acdb_underlay_def,
} from "./underlay.js";
export { Leader, acdb_leader } from "./leader.js";
export {
  Body,
  Region,
  Solid3d,
  Surface,
  ExtrudedSurface,
  LoftedSurface,
  RevolvedSurface,
  SweptSurface,
  acdb_modeler_geometry,
  acdb_3dsolid,
  acdb_surface,
  acdb_extruded_surface,
  acdb_lofted_surface,
  acdb_revolved_surface,
  acdb_swept_surface,
  tags2textlines,
  textlines2tags,
} from "./acis.js";
export { CopyNotSupported, CopyStrategy, default_copy } from "./copy.js";
export type { CopySettings } from "./copy.js";
export {
  TemporaryTransformation,
  TransformByBlockReference,
} from "./temporaryTransform.js";

// Load LAST: injects DXFPolygon.triangulate / renderPatternLines implementations
// (which pull path/converter + render/hatching). See ./polygonRender.ts.
import "./polygonRender.js";
