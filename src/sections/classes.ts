// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/sections/classes.py — the `ClassesSection` (the CLASS registry
// of the CLASSES section) plus the CLASS_DEFINITIONS / REQUIRED_CLASSES data.
// See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * Upstream keys the class registry by the tuple ``(name, cpp_class_name)``.
//   JS `Map` cannot key on tuples by value, so the port composes a string key
//   via {@link classKey} (name + NUL + cpp_class_name). Order is preserved
//   (Map insertion order == Python OrderedDict).
// * `doc` is optional and typed structurally (phase-4 W6 `Drawing` stand-in);
//   only `entitydb` and `dxfversion` are used.

import {
  DXFStructureError,
  DXF2004,
  DXF2000,
  DXFKeyError,
} from "../lldxf/const.js";
import { DXFClass } from "../entities/dxfclass.js";
import { DXFEntity, DXFTagStorage } from "../entities/dxfentity.js";
import type { EntityDB } from "../entitydb.js";
import type { DrawingLike } from "../entities/factory.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: upstream `logging.getLogger("ezdxf")`; no-op stub per module.
const logger = {
  warning(_msg: string): void {},
};

/** PORT: structural stand-in for `Drawing` (phase-4 W6). */
export interface ClassesDocument {
  entitydb: EntityDB;
  dxfversion: string;
}

// name: cpp_class_name (2), app_name (3), flags(90), was_a_proxy (280),
// is_an_entity (281)
// Multiple entries for 'name' are possible and supported, ClassSection stores
// entries with key: (name, cpp_class_name).
export const CLASS_DEFINITIONS: Record<
  string,
  [string, string, number, number, number]
> = {
  ACDBDICTIONARYWDFLT: ["AcDbDictionaryWithDefault", "ObjectDBX Classes", 0, 0, 0],
  SUN: ["AcDbSun", "SCENEOE", 1153, 0, 0],
  DICTIONARYVAR: ["AcDbDictionaryVar", "ObjectDBX Classes", 0, 0, 0],
  TABLESTYLE: ["AcDbTableStyle", "ObjectDBX Classes", 4095, 0, 0],
  MATERIAL: ["AcDbMaterial", "ObjectDBX Classes", 1153, 0, 0],
  VISUALSTYLE: ["AcDbVisualStyle", "ObjectDBX Classes", 4095, 0, 0],
  SCALE: ["AcDbScale", "ObjectDBX Classes", 1153, 0, 0],
  MLEADERSTYLE: ["AcDbMLeaderStyle", "ACDB_MLEADERSTYLE_CLASS", 4095, 0, 0],
  MLEADER: ["AcDbMLeader", "ACDB_MLEADER_CLASS", 3071, 0, 1],
  MPOLYGON: ["AcDbMPolygon", "AcMPolygonObj15", 1025, 0, 1],
  CELLSTYLEMAP: ["AcDbCellStyleMap", "ObjectDBX Classes", 1152, 0, 0],
  EXACXREFPANELOBJECT: ["ExAcXREFPanelObject", "EXAC_ESW", 1025, 0, 0],
  NPOCOLLECTION: [
    "AcDbImpNonPersistentObjectsCollection",
    "ObjectDBX Classes",
    1153,
    0,
    0,
  ],
  LAYER_INDEX: ["AcDbLayerIndex", "ObjectDBX Classes", 0, 0, 0],
  SPATIAL_INDEX: ["AcDbSpatialIndex", "ObjectDBX Classes", 0, 0, 0],
  IDBUFFER: ["AcDbIdBuffer", "ObjectDBX Classes", 0, 0, 0],
  DIMASSOC: ["AcDbDimAssoc", "AcDbDimAssoc", 0, 0, 0],
  ACDBSECTIONVIEWSTYLE: ["AcDbSectionViewStyle", "ObjectDBX Classes", 1025, 0, 0],
  ACDBDETAILVIEWSTYLE: ["AcDbDetailViewStyle", "ObjectDBX Classes", 1025, 0, 0],
  IMAGEDEF: ["AcDbRasterImageDef", "ISM", 0, 0, 0],
  RASTERVARIABLES: ["AcDbRasterVariables", "ISM", 0, 0, 0],
  IMAGEDEF_REACTOR: ["AcDbRasterImageDefReactor", "ISM", 1, 0, 0],
  IMAGE: ["AcDbRasterImage", "ISM", 2175, 0, 1],
  PDFDEFINITION: ["AcDbPdfDefinition", "ObjectDBX Classes", 1153, 0, 0],
  PDFUNDERLAY: ["AcDbPdfReference", "ObjectDBX Classes", 4095, 0, 1],
  DWFDEFINITION: ["AcDbDwfDefinition", "ObjectDBX Classes", 1153, 0, 0],
  DWFUNDERLAY: ["AcDbDwfReference", "ObjectDBX Classes", 1153, 0, 1],
  DGNDEFINITION: ["AcDbDgnDefinition", "ObjectDBX Classes", 1153, 0, 0],
  DGNUNDERLAY: ["AcDbDgnReference", "ObjectDBX Classes", 1153, 0, 1],
  MENTALRAYRENDERSETTINGS: ["AcDbMentalRayRenderSettings", "SCENEOE", 1024, 0, 0],
  ACDBPLACEHOLDER: ["AcDbPlaceHolder", "ObjectDBX Classes", 0, 0, 0],
  LAYOUT: ["AcDbLayout", "ObjectDBX Classes", 0, 0, 0],
  SURFACE: ["AcDbSurface", "ObjectDBX Classes", 4095, 0, 1],
  EXTRUDEDSURFACE: ["AcDbExtrudedSurface", "ObjectDBX Classes", 4095, 0, 1],
  LOFTEDSURFACE: ["AcDbLoftedSurface", "ObjectDBX Classes", 0, 0, 1],
  REVOLVEDSURFACE: ["AcDbRevolvedSurface", "ObjectDBX Classes", 0, 0, 1],
  SWEPTSURFACE: ["AcDbSweptSurface", "ObjectDBX Classes", 0, 0, 1],
  PLANESURFACE: ["AcDbPlaneSurface", "ObjectDBX Classes", 4095, 0, 1],
  NURBSSURFACE: ["AcDbNurbSurface", "ObjectDBX Classes", 4095, 0, 1],
  ACDBASSOCEXTRUDEDSURFACEACTIONBODY: [
    "AcDbAssocExtrudedSurfaceActionBody",
    "ObjectDBX Classes",
    1025,
    0,
    0,
  ],
  ACDBASSOCLOFTEDSURFACEACTIONBODY: [
    "AcDbAssocLoftedSurfaceActionBody",
    "ObjectDBX Classes",
    1025,
    0,
    0,
  ],
  ACDBASSOCREVOLVEDSURFACEACTIONBODY: [
    "AcDbAssocRevolvedSurfaceActionBody",
    "ObjectDBX Classes",
    1025,
    0,
    0,
  ],
  ACDBASSOCSWEPTSURFACEACTIONBODY: [
    "AcDbAssocSweptSurfaceActionBody",
    "ObjectDBX Classes",
    1025,
    0,
    0,
  ],
  HELIX: ["AcDbHelix", "ObjectDBX Classes", 4095, 0, 1],
  WIPEOUT: ["AcDbWipeout", "WipeOut", 127, 0, 1],
  WIPEOUTVARIABLES: ["AcDbWipeoutVariables", "WipeOut", 0, 0, 0],
  FIELDLIST: ["AcDbFieldList", "ObjectDBX Classes", 1152, 0, 0],
  GEODATA: ["AcDbGeoData", "ObjectDBX Classes", 4095, 0, 0],
  SORTENTSTABLE: ["AcDbSortentsTable", "ObjectDBX Classes", 0, 0, 0],
  ACAD_TABLE: ["AcDbTable", "ObjectDBX Classes", 1025, 0, 1],
  ARC_DIMENSION: ["AcDbArcDimension", "ObjectDBX Classes", 1025, 0, 1],
  LARGE_RADIAL_DIMENSION: [
    "AcDbRadialDimensionLarge",
    "ObjectDBX Classes",
    1025,
    0,
    1,
  ],
};

const REQ_R2000: readonly string[] = [
  "ACDBDICTIONARYWDFLT",
  "SUN",
  "VISUALSTYLE",
  "MATERIAL",
  "SCALE",
  "TABLESTYLE",
  "MLEADERSTYLE",
  "DICTIONARYVAR",
  "CELLSTYLEMAP",
  "MENTALRAYRENDERSETTINGS",
  "ACDBDETAILVIEWSTYLE",
  "ACDBSECTIONVIEWSTYLE",
  "RASTERVARIABLES",
  "ACDBPLACEHOLDER",
  "LAYOUT",
];

const REQ_R2004: readonly string[] = [
  "ACDBDICTIONARYWDFLT",
  "SUN",
  "VISUALSTYLE",
  "MATERIAL",
  "SCALE",
  "TABLESTYLE",
  "MLEADERSTYLE",
  "DICTIONARYVAR",
  "CELLSTYLEMAP",
  "MENTALRAYRENDERSETTINGS",
  "ACDBDETAILVIEWSTYLE",
  "ACDBSECTIONVIEWSTYLE",
  "RASTERVARIABLES",
];

const REQUIRED_CLASSES: Record<string, readonly string[]> = {
  [DXF2000]: REQ_R2000,
  [DXF2004]: REQ_R2004,
};

/**
 * PORT: composes the `(name, cpp_class_name)` tuple registry key into a single
 * string (Python keys the OrderedDict by the tuple directly).
 */
export function classKey(name: string, cppClassName: string): string {
  return `${name}\0${cppClassName}`;
}

export class ClassesSection {
  // Multiple entries for 'name' possible -> key is (name, cpp_class_name).
  // DXFClasses are not stored in the entities database, because CLASS has no
  // handle.
  classes: Map<string, DXFClass> = new Map();
  doc: ClassesDocument | null;

  constructor(
    doc: ClassesDocument | null = null,
    entities: Iterable<DXFEntity> | null = null,
  ) {
    this.doc = doc;
    if (entities !== null) {
      this.load(entities[Symbol.iterator]());
    }
  }

  *[Symbol.iterator](): IterableIterator<DXFClass> {
    yield* this.classes.values();
  }

  load(entities: Iterator<DXFEntity>): void {
    const first = entities.next();
    const sectionHead = (first.done ? undefined : first.value) as DXFTagStorage;

    if (
      sectionHead == null ||
      sectionHead.dxftype() !== "SECTION" ||
      !sectionHead.baseClass[1]?.isEqual([2, "CLASSES"])
    ) {
      throw new DXFStructureError(
        "Critical structure error in CLASSES section.",
      );
    }

    for (let it = entities.next(); !it.done; it = entities.next()) {
      const clsEntity = it.value;
      if (clsEntity instanceof DXFClass) {
        this.register(clsEntity);
      } else {
        logger.warning(
          `Ignored invalid DXF entity type '${clsEntity.dxftype()}'` +
            ` in section CLASSES.`,
        );
      }
    }
  }

  register(classes?: DXFClass | Iterable<DXFClass> | null): void {
    if (classes == null) {
      return;
    }
    const iterable: Iterable<DXFClass> =
      classes instanceof DXFClass ? [classes] : classes;
    for (const dxfclass of iterable) {
      const [name, cpp] = dxfclass.key;
      const key = classKey(name, cpp);
      if (!this.classes.has(key)) {
        this.classes.set(key, dxfclass);
      }
    }
  }

  /** Register a known class by `name`. */
  addClass(name: string): void {
    if (!(name in CLASS_DEFINITIONS)) {
      return;
    }
    const clsData = CLASS_DEFINITIONS[name]!;
    // PORT: DXFClass only stashes the `doc` reference; the structural
    // ClassesDocument is passed through as the wider DrawingLike.
    const cls = DXFClass.new({
      doc: this.doc as unknown as DrawingLike | null,
    }) as DXFClass;
    const [cpp, app, flags, proxy, entity] = clsData;
    cls.updateDxfAttribs({
      name,
      cpp_class_name: cpp,
      app_name: app,
      flags,
      was_a_proxy: proxy,
      is_an_entity: entity,
    });
    this.register(cls);
  }

  /**
   * Returns the first class matching `name`.
   *
   * @throws {DXFKeyError} no class matches `name`
   */
  get(name: string): DXFClass {
    for (const cls of this.classes.values()) {
      if (cls.dxf.name === name) {
        return cls;
      }
    }
    throw new DXFKeyError(name);
  }

  /** Add all required CLASS definitions for the specified DXF version. */
  addRequiredClasses(dxfversion: string): void {
    const names = REQUIRED_CLASSES[dxfversion] ?? REQ_R2004;
    for (const name of names) {
      this.addClass(name);
    }

    if (this.doc == null) {
      // testing environment SUT
      return;
    }

    const dxfTypesInUse = this.doc.entitydb.dxfTypesInUse();
    if (dxfTypesInUse.has("IMAGE")) {
      this.addClass("IMAGE");
      this.addClass("IMAGEDEF");
      this.addClass("IMAGEDEF_REACTOR");
    }
    if (dxfTypesInUse.has("PDFUNDERLAY")) {
      this.addClass("PDFDEFINITION");
      this.addClass("PDFUNDERLAY");
    }
    if (dxfTypesInUse.has("DWFUNDERLAY")) {
      this.addClass("DWFDEFINITION");
      this.addClass("DWFUNDERLAY");
    }
    if (dxfTypesInUse.has("DGNUNDERLAY")) {
      this.addClass("DGNDEFINITION");
      this.addClass("DGNUNDERLAY");
    }
    if (dxfTypesInUse.has("EXTRUDEDSURFACE")) {
      this.addClass("EXTRUDEDSURFACE");
      this.addClass("ACDBASSOCEXTRUDEDSURFACEACTIONBODY");
    }
    if (dxfTypesInUse.has("LOFTEDSURFACE")) {
      this.addClass("LOFTEDSURFACE");
      this.addClass("ACDBASSOCLOFTEDSURFACEACTIONBODY");
    }
    if (dxfTypesInUse.has("REVOLVEDSURFACE")) {
      this.addClass("REVOLVEDSURFACE");
      this.addClass("ACDBASSOCREVOLVEDSURFACEACTIONBODY");
    }
    if (dxfTypesInUse.has("SWEPTSURFACE")) {
      this.addClass("SWEPTSURFACE");
      this.addClass("ACDBASSOCSWEPTSURFACEACTIONBODY");
    }

    for (const dxftype of dxfTypesInUse) {
      this.addClass(dxftype);
    }
  }

  /** Export DXF tags. (internal API) */
  exportDxf(tagwriter: AbstractTagWriter): void {
    tagwriter.writeStr("  0\nSECTION\n  2\nCLASSES\n");
    for (const dxfclass of this.classes.values()) {
      dxfclass.exportDxf(tagwriter);
    }
    tagwriter.writeStr("  0\nENDSEC\n");
  }

  /**
   * Update CLASS instance counter for all registered classes, requires
   * DXF R2004+.
   */
  updateInstanceCounters(): void {
    if (this.doc == null) {
      throw new Error("assert self.doc is not None");
    }
    if (this.doc.dxfversion < DXF2004) {
      return; // instance counter not supported
    }
    const counter = new Map<string, number>();
    // count all entities in the entity database
    for (const entity of this.doc.entitydb.values()) {
      const t = entity.dxftype();
      counter.set(t, (counter.get(t) ?? 0) + 1);
    }

    for (const dxfclass of this.classes.values()) {
      dxfclass.dxf.instance_count = counter.get(dxfclass.dxf.name as string) ?? 0;
    }
  }
}
