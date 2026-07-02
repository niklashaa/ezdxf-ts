// Copyright (c) 2019-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/dimstyle.py — the DXF DIMSTYLE table entry (`DimStyle`),
// its large `acdb_dimstyle` attribute set and the R12/R2000/R2007 export maps.
// See CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W3-B).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * Group code 70 is used twice in acdb_dimstyle (`flags` and `dimtfillclr`),
//   so — as upstream — `fastLoadDxfattribs(subclass=2)` is used, not the simple
//   loader.
// * Virtual attributes (`dimtxsty`, `dimldrblk`, `dimltype`, `dimltex1/2`) carry
//   the VIRTUAL_TAG code: ezdxf stores blocks/linetypes/text-style as *names*
//   internally and converts them to `<name>_handle` tags at export
//   (`setHandles`) / back to names at load (`postLoadHook`).
// * doc + render.arrows couplings — `setArrows`, `setBlkHandle`,
//   `getArrowBlockName`, `setHandles`, `postLoadHook`, `registerResources`,
//   `mapResources`, `copyToHeader`, `referencedBlocks` reference
//   `doc.blocks`/`doc.styles`/`doc.linetypes`/`doc.entitydb`, the phase-6
//   `ezdxf.xref` Registry/ResourceMapper, and `ezdxf.render.arrows.ARROWS`
//   (phase-5). They are ported faithfully but typed structurally against `doc`
//   (see `DimStyleDoc`) and guarded by `doc` presence; the ARROWS surface is a
//   throwing stub (`closed_filled` is the only value actually read). None of
//   these paths is exercised by the phase-4 tests (all fixtures need Drawing).
// ============================================================================

import { MTextLineAlignment } from "../enums.js";
import {
  DXFAttr,
  DXFAttributes,
  DefSubclass,
  VIRTUAL_TAG,
  RETURN_DEFAULT,
  groupCodeMapping,
} from "../lldxf/attributes.js";
import type { ValidatorFn } from "../lldxf/attributes.js";
import {
  DXF12,
  DXF2000,
  DXF2007,
  SUBCLASS_MARKER,
  LINEWEIGHT_BYBLOCK,
  DIMTAD,
  DIMJUST,
  DIMZIN_SUPPRESSES_LEADING_ZEROS,
  DIMZIN_SUPPRESSES_TRAILING_ZEROS,
  DXFValueError,
  DXFTableEntryError,
} from "../lldxf/const.js";
import { isValidTableName, isInIntegerRange } from "../lldxf/validator.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { acdb_symbol_table_record } from "./layer.js";
import * as factory from "./factory.js";
import type { DrawingLike } from "./factory.js";
import type { DXFNamespace } from "./dxfns.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";

// PORT: `logging.getLogger("ezdxf")` — no ported test observes log output;
// modelled as no-ops like the other ported modules.
const logger = {
  debug(_msg: string): void {},
  info(_msg: string): void {},
};

// PORT: `ezdxf.render.arrows.ARROWS` (phase 5). Only `closed_filled` (== "") is
// read on phase-4-reachable paths; the block-creating helpers throw until the
// render package lands.
const ARROWS = {
  closed_filled: "",
  isAcadArrow(_item: string): boolean {
    throw new Error("PORT: needs render.arrows (phase 5)");
  },
  createBlock(_blocks: unknown, _name: string): string {
    throw new Error("PORT: needs render.arrows (phase 5)");
  },
  arrowName(_blockName: string): string {
    throw new Error("PORT: needs render.arrows (phase 5)");
  },
};

// PORT: structural view of the (later-phase) Drawing document and the resources
// the doc-coupled DimStyle methods touch. Replace with the real Drawing type
// once tables/entitydb/blocks/xref land.
interface DimStyleTableLike {
  get(name: string): { dxf: { handle: string; name: string } };
}
interface DimStyleBlocksLike {
  get(name: string): { block_record_handle: string } | null;
  // PORT: `name in blocks` membership test.
  contains(name: string): boolean;
}
interface DimStyleEntityDBLike {
  // PORT: `db[handle]` — raises (native Error / Python KeyError) if missing.
  getItem(handle: string): { dxf: { name: string } };
}
interface DimStyleHeaderLike {
  set(name: string, value: unknown): void;
}
interface DimStyleDoc {
  dxfversion: string;
  blocks: DimStyleBlocksLike;
  styles: DimStyleTableLike;
  linetypes: DimStyleTableLike;
  entitydb: DimStyleEntityDBLike;
  header: DimStyleHeaderLike;
}

// PORT: `ezdxf.xref.Registry` / `ResourceMapper` are phase-6 modules; typed
// structurally with just the surface the DIMSTYLE register/map resources touch.
interface DimStyleRegistryLike {
  // base DXFEntity.registerResources surface (super call):
  addAppid(name: string): void;
  addHandle(handle: string): void;
  // DIMSTYLE-specific:
  addEntity(entity: unknown): void;
  addBlockName(name: string): void;
}
interface DimStyleResourceMapperLike {
  // base DXFEntity.mapResources surface (super call):
  getHandle(handle: string): string;
  getLayer(name: string): string;
  mapPointers(tags: unknown, newOwnerHandle: string): void;
  // DIMSTYLE-specific:
  getTextStyle(name: string): string;
  getLinetype(name: string): string;
  getBlockName(name: string): string;
}

export const acdb_dimstyle: DefSubclass = new DefSubclass(
  "AcDbDimStyleTableRecord",
  {
    name: new DXFAttr(2, {
      default: "Standard",
      validator: isValidTableName as ValidatorFn,
    }),
    flags: new DXFAttr(70, { default: 0 }),
    dimpost: new DXFAttr(3, { default: "" }),
    dimapost: new DXFAttr(4, { default: "" }),
    // Arrow names are the base data -> handle (DXF2000) is set at export
    dimblk: new DXFAttr(5, { default: "" }),
    dimblk1: new DXFAttr(6, { default: "" }),
    dimblk2: new DXFAttr(7, { default: "" }),
    dimscale: new DXFAttr(40, { default: 1 }),
    // 0 has a special but unknown meaning, handle as 1.0
    dimasz: new DXFAttr(41, { default: 2.5 }),
    dimexo: new DXFAttr(42, { default: 0.625 }),
    dimdli: new DXFAttr(43, { default: 3.75 }),
    dimexe: new DXFAttr(44, { default: 1.25 }),
    dimrnd: new DXFAttr(45, { default: 0 }),
    dimdle: new DXFAttr(46, { default: 0 }), // dimension line extension
    dimtp: new DXFAttr(47, { default: 0 }),
    dimtm: new DXFAttr(48, { default: 0 }),
    // undocumented: length of extension line if fixed (dimfxlon = 1)
    dimfxl: new DXFAttr(49, { dxfversion: DXF2007, default: 2.5 }),
    // jog angle, Angle of oblique dimension line segment in jogged radius dimension
    dimjogang: new DXFAttr(50, {
      dxfversion: DXF2007,
      default: 90,
      optional: true,
    }),
    // measurement text height
    dimtxt: new DXFAttr(140, { default: 2.5 }),
    // center marks and center lines; 0 = off, <0 = center line, >0 = center mark
    dimcen: new DXFAttr(141, { default: 2.5 }),
    dimtsz: new DXFAttr(142, { default: 0 }),
    dimaltf: new DXFAttr(143, { default: 0.03937007874 }),
    // measurement length factor
    dimlfac: new DXFAttr(144, { default: 1 }),
    // text vertical position if dimtad=0
    dimtvp: new DXFAttr(145, { default: 0 }),
    dimtfac: new DXFAttr(146, { default: 1 }),
    // default gap around the measurement text
    dimgap: new DXFAttr(147, { default: 0.625 }),
    dimaltrnd: new DXFAttr(148, { dxfversion: DXF2000, default: 0 }),
    // 0=None, 1=canvas color, 2=dimtfillclr
    dimtfill: new DXFAttr(69, { dxfversion: DXF2007, default: 0 }),
    // color index for dimtfill==2
    dimtfillclr: new DXFAttr(70, { dxfversion: DXF2007, default: 0 }),
    dimtol: new DXFAttr(71, { default: 0 }),
    dimlim: new DXFAttr(72, { default: 0 }),
    // text inside horizontal
    dimtih: new DXFAttr(73, { default: 0 }),
    // text outside horizontal
    dimtoh: new DXFAttr(74, { default: 0 }),
    // suppress extension line 1
    dimse1: new DXFAttr(75, { default: 0 }),
    // suppress extension line 2
    dimse2: new DXFAttr(76, { default: 0 }),
    // text vertical location: 0=center; 1+2+3=above; 4=below
    dimtad: new DXFAttr(77, { default: 1 }),
    dimzin: new DXFAttr(78, { default: 8 }),
    // dimazin:
    // 0 = Displays all leading and trailing zeros
    // 1 = Suppresses leading zeros in decimal dimensions
    // 2 = Suppresses trailing zeros in decimal dimensions
    // 3 = Suppresses leading and trailing zeros
    dimazin: new DXFAttr(79, { default: 3, dxfversion: DXF2000 }),
    // dimarcsym: show arc symbol
    // 0 = preceding text, 1 = above text, 2 = disable
    dimarcsym: new DXFAttr(90, { dxfversion: DXF2000, optional: true }),
    dimalt: new DXFAttr(170, { default: 0 }),
    dimaltd: new DXFAttr(171, { default: 3 }),
    dimtofl: new DXFAttr(172, { default: 1 }),
    dimsah: new DXFAttr(173, { default: 0 }),
    // force dimension text inside
    dimtix: new DXFAttr(174, { default: 0 }),
    dimsoxd: new DXFAttr(175, { default: 0 }),
    // dimension line color
    dimclrd: new DXFAttr(176, { default: 0 }),
    // extension line color
    dimclre: new DXFAttr(177, { default: 0 }),
    // text color
    dimclrt: new DXFAttr(178, { default: 0 }),
    dimadec: new DXFAttr(179, { dxfversion: DXF2000, default: 2 }),
    dimunit: new DXFAttr(270), // obsolete
    dimdec: new DXFAttr(271, { dxfversion: DXF2000, default: 2 }),
    // can appear multiple times ???
    dimtdec: new DXFAttr(272, { dxfversion: DXF2000, default: 2 }),
    dimaltu: new DXFAttr(273, { dxfversion: DXF2000, default: 2 }),
    dimalttd: new DXFAttr(274, { dxfversion: DXF2000, default: 3 }),
    // 0 = Decimal degrees, 1 = Degrees/minutes/seconds, 2 = Grad, 3 = Radians
    dimaunit: new DXFAttr(275, {
      dxfversion: DXF2000,
      default: 0,
      validator: isInIntegerRange(0, 4) as ValidatorFn,
      fixer: RETURN_DEFAULT,
    }),
    dimfrac: new DXFAttr(276, { dxfversion: DXF2000, default: 0 }),
    dimlunit: new DXFAttr(277, { dxfversion: DXF2000, default: 2 }),
    dimdsep: new DXFAttr(278, { dxfversion: DXF2000, default: 44 }),
    // 0 = Moves the dimension line with dimension text
    // 1 = Adds a leader when dimension text is moved
    // 2 = Allows text to be moved freely without a leader
    dimtmove: new DXFAttr(279, { dxfversion: DXF2000, default: 0 }),
    // 0=center; 1=left; 2=right; 3=above ext1; 4=above ext2
    dimjust: new DXFAttr(280, { dxfversion: DXF2000, default: 0 }),
    // suppress first part of the dimension line
    dimsd1: new DXFAttr(281, { dxfversion: DXF2000, default: 0 }),
    // suppress second part of the dimension line
    dimsd2: new DXFAttr(282, { dxfversion: DXF2000, default: 0 }),
    dimtolj: new DXFAttr(283, { dxfversion: DXF2000, default: 0 }),
    dimtzin: new DXFAttr(284, { dxfversion: DXF2000, default: 8 }),
    dimaltz: new DXFAttr(285, { dxfversion: DXF2000, default: 0 }),
    dimalttz: new DXFAttr(286, { dxfversion: DXF2000, default: 0 }),
    dimfit: new DXFAttr(287), // obsolete, now use DIMATFIT and DIMTMOVE
    dimupt: new DXFAttr(288, { dxfversion: DXF2000, default: 0 }),
    // Determines how dimension text and arrows are arranged when space is
    // not sufficient to place both within the extension lines.
    // 0 = Places both text and arrows outside extension lines
    // 1 = Moves arrows first, then text
    // 2 = Moves text first, then arrows
    // 3 = Moves either text or arrows, whichever fits best
    dimatfit: new DXFAttr(289, { dxfversion: DXF2000, default: 3 }),
    // undocumented: 1 = fixed extension line length
    dimfxlon: new DXFAttr(290, { dxfversion: DXF2007, default: 0 }),
    // Virtual tags are transformed at DXF export - for DIMSTYLE the
    // resource names are exported as <name>_handle tags:
    // virtual: set/get STYLE by name
    dimtxsty: new DXFAttr(VIRTUAL_TAG, { dxfversion: DXF2000 }),
    // virtual: set/get leader arrow by block name
    dimldrblk: new DXFAttr(VIRTUAL_TAG, { dxfversion: DXF2000 }),
    // virtual: set/get LINETYPE by name
    dimltype: new DXFAttr(VIRTUAL_TAG, { dxfversion: DXF2007 }),
    // virtual: set/get referenced LINETYPE by name
    dimltex2: new DXFAttr(VIRTUAL_TAG, { dxfversion: DXF2007 }),
    // virtual: set/get referenced LINETYPE by name
    dimltex1: new DXFAttr(VIRTUAL_TAG, { dxfversion: DXF2007 }),
    // Entity handles are not used internally (see virtual tags above),
    // these handles are set at DXF export:
    // handle of referenced STYLE entry
    dimtxsty_handle: new DXFAttr(340, { dxfversion: DXF2000 }),
    // handle of referenced BLOCK_RECORD
    dimblk_handle: new DXFAttr(342, { dxfversion: DXF2000 }),
    dimblk1_handle: new DXFAttr(343, { dxfversion: DXF2000 }),
    dimblk2_handle: new DXFAttr(344, { dxfversion: DXF2000 }),
    dimldrblk_handle: new DXFAttr(341, { dxfversion: DXF2000 }),
    // handle of linetype for dimension line
    dimltype_handle: new DXFAttr(345, { dxfversion: DXF2007 }),
    // handle of linetype for extension line 1
    dimltex1_handle: new DXFAttr(346, { dxfversion: DXF2007 }),
    // handle of linetype for extension line 2
    dimltex2_handle: new DXFAttr(347, { dxfversion: DXF2007 }),
    // dimension line lineweight enum value, default BYBLOCK
    dimlwd: new DXFAttr(371, { default: LINEWEIGHT_BYBLOCK, dxfversion: DXF2000 }),
    // extension line lineweight enum value, default BYBLOCK
    dimlwe: new DXFAttr(372, { default: LINEWEIGHT_BYBLOCK, dxfversion: DXF2000 }),
  },
);
const acdb_dimstyle_group_codes = groupCodeMapping(acdb_dimstyle);

const dimstyle_dxfattribs = new DXFAttributes(
  base_class,
  acdb_symbol_table_record,
  acdb_dimstyle,
);

export const EXPORT_MAP_R2007: readonly string[] = [
  "name", "flags", "dimscale", "dimasz", "dimexo", "dimdli", "dimexe", "dimrnd",
  "dimdle", "dimtp", "dimtm", "dimfxl", "dimjogang", "dimtxt", "dimcen",
  "dimtsz", "dimaltf", "dimlfac", "dimtvp", "dimtfac", "dimgap", "dimaltrnd",
  "dimtfill", "dimtfillclr", "dimtol", "dimlim", "dimtih", "dimtoh", "dimse1",
  "dimse2", "dimtad", "dimzin", "dimazin", "dimarcsym", "dimalt", "dimaltd",
  "dimtofl", "dimsah", "dimtix", "dimsoxd", "dimclrd", "dimclre", "dimclrt",
  "dimadec", "dimdec", "dimtdec", "dimaltu", "dimalttd", "dimaunit", "dimfrac",
  "dimlunit", "dimdsep", "dimtmove", "dimjust", "dimsd1", "dimsd2", "dimtolj",
  "dimtzin", "dimaltz", "dimalttz", "dimupt", "dimatfit", "dimfxlon",
  "dimtxsty_handle", "dimldrblk_handle", "dimblk_handle", "dimblk1_handle",
  "dimblk2_handle", "dimltype_handle", "dimltex1_handle", "dimltex2_handle",
  "dimlwd", "dimlwe",
];

export const EXPORT_MAP_R2000: readonly string[] = [
  "name", "flags", "dimpost", "dimapost", "dimscale", "dimasz", "dimexo",
  "dimdli", "dimexe", "dimrnd", "dimdle", "dimtp", "dimtm", "dimtxt", "dimcen",
  "dimtsz", "dimaltf", "dimlfac", "dimtvp", "dimtfac", "dimgap", "dimaltrnd",
  "dimtol", "dimlim", "dimtih", "dimtoh", "dimse1", "dimse2", "dimtad",
  "dimzin", "dimazin", "dimarcsym", "dimalt", "dimaltd", "dimtofl", "dimsah",
  "dimtix", "dimsoxd", "dimclrd", "dimclre", "dimclrt", "dimadec", "dimdec",
  "dimtdec", "dimaltu", "dimalttd", "dimaunit", "dimfrac", "dimlunit",
  "dimdsep", "dimtmove", "dimjust", "dimsd1", "dimsd2", "dimtolj", "dimtzin",
  "dimaltz", "dimalttz", "dimupt", "dimatfit", "dimtxsty_handle",
  "dimldrblk_handle", "dimblk_handle", "dimblk1_handle", "dimblk2_handle",
  "dimlwd", "dimlwe",
];

export const EXPORT_MAP_R12: readonly string[] = [
  "name", "flags", "dimpost", "dimapost", "dimblk", "dimblk1", "dimblk2",
  "dimscale", "dimasz", "dimexo", "dimdli", "dimexe", "dimrnd", "dimdle",
  "dimtp", "dimtm", "dimtxt", "dimcen", "dimtsz", "dimaltf", "dimlfac",
  "dimtvp", "dimtfac", "dimgap", "dimtol", "dimlim", "dimtih", "dimtoh",
  "dimse1", "dimse2", "dimtad", "dimzin", "dimalt", "dimaltd", "dimtofl",
  "dimsah", "dimtix", "dimsoxd", "dimclrd", "dimclre", "dimclrt",
];

const DIM_TEXT_STYLE_ATTR = "dimtxsty";
const DIM_ARROW_HEAD_ATTRIBS = ["dimblk", "dimblk1", "dimblk2", "dimldrblk"];
const DIM_LINETYPE_ATTRIBS = ["dimltype", "dimltex1", "dimltex2"];

function dimFilter(name: string): boolean {
  return name.startsWith("dim");
}

/** DXF DIMSTYLE table entity */
export class DimStyle extends DXFEntity {
  static override DXFTYPE = "DIMSTYLE";
  static override DXFATTRIBS = dimstyle_dxfattribs;
  static CODE_TO_DXF_ATTRIB: Map<number, string> = new Map(
    dimstyle_dxfattribs.buildGroupCodeItems(dimFilter),
  );

  /** PORT: Python `@property dxfversion` → getter delegating to `doc`. */
  get dxfversion(): string {
    return (this.doc as DrawingLike).dxfversion;
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      // group code 70 is used 2x, simpleDxfattribsLoader() can't be used!
      processor.fastLoadDxfattribs(dxf, acdb_dimstyle_group_codes, 2);
    }
    return dxf;
  }

  override postLoadHook(doc: DrawingLike): (() => void) | null {
    // 2nd Loading stage: resolve handles to names.
    // ezdxf uses names for blocks, linetypes and text style as internal
    // data, handles are set at export.
    super.postLoadHook(doc);
    const db = (doc as unknown as DimStyleDoc).entitydb;
    for (const attribName of DIM_ARROW_HEAD_ATTRIBS) {
      if (this.dxf.hasattr(attribName)) {
        continue;
      }
      const blockRecordHandle = this.dxf.get(attribName + "_handle") as
        | string
        | undefined;
      let name: string;
      if (blockRecordHandle && blockRecordHandle !== "0") {
        try {
          name = db.getItem(blockRecordHandle).dxf.name;
        } catch {
          logger.info(
            `Replace undefined block reference #${blockRecordHandle} by default arrow.`,
          );
          name = ""; // default arrow name
        }
      } else {
        name = ""; // default arrow name
      }
      this.dxf.set(attribName, name);
    }

    const styleHandle = this.dxf.get("dimtxsty_handle", null) as string | null;
    if (styleHandle && styleHandle !== "0") {
      try {
        this.dxf.set("dimtxsty", db.getItem(styleHandle).dxf.name);
      } catch {
        logger.info(`Ignore undefined text style #${styleHandle}.`);
      }
    }

    for (const attribName of DIM_LINETYPE_ATTRIBS) {
      const ltHandle = this.dxf.get(attribName + "_handle", null) as
        | string
        | null;
      if (ltHandle && ltHandle !== "0") {
        try {
          const name = db.getItem(ltHandle).dxf.name;
          this.dxf.set(attribName, name);
        } catch {
          logger.info(`Ignore undefined line type #${ltHandle}.`);
        }
      }
    }
    // Remove all handles, to be sure setting handles for resource names
    // at export.
    this.discardHandles();
    return null;
  }

  override exportEntity(tagwriter: AbstractTagWriter): void {
    super.exportEntity(tagwriter);
    if (tagwriter.dxfversion > DXF12) {
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_symbol_table_record.name);
      tagwriter.writeTag2(SUBCLASS_MARKER, acdb_dimstyle.name);
    }

    if (tagwriter.dxfversion > DXF12) {
      // Set handles from dimblk names:
      this.setHandles();
    }

    let attribs: readonly string[];
    if (tagwriter.dxfversion === DXF12) {
      attribs = EXPORT_MAP_R12;
    } else if (tagwriter.dxfversion < DXF2007) {
      attribs = EXPORT_MAP_R2000;
    } else {
      attribs = EXPORT_MAP_R2007;
    }
    this.dxf.exportDxfAttribs(tagwriter, attribs as string[]);
  }

  /** Register required resources to the resource registry. */
  override registerResources(registry: DimStyleRegistryLike): void {
    if (this.doc == null) {
      throw new Error("DIMSTYLE entity must be assigned to a document");
    }
    super.registerResources(registry as never);
    const doc = this.doc as unknown as DimStyleDoc;
    // ezdxf uses names for blocks, linetypes and text style as internal data
    // register text style
    const textStyleName = this.dxf.get(DIM_TEXT_STYLE_ATTR) as string | undefined;
    if (textStyleName) {
      try {
        const style = doc.styles.get(textStyleName);
        registry.addEntity(style);
      } catch (e) {
        if (!(e instanceof DXFTableEntryError)) throw e;
      }
    }

    // register linetypes
    for (const attrName of DIM_LINETYPE_ATTRIBS) {
      const ltypeName = this.dxf.get(attrName, null) as string | null;
      if (ltypeName == null) {
        continue;
      }
      try {
        const ltype = doc.linetypes.get(ltypeName);
        registry.addEntity(ltype);
      } catch (e) {
        if (!(e instanceof DXFTableEntryError)) throw e;
      }
    }

    // Note: ACAD arrow head blocks are created automatically at export in setBlkHandle()
    for (const attrName of DIM_ARROW_HEAD_ATTRIBS) {
      const arrowName = this.dxf.get(attrName, null) as string | null;
      if (arrowName == null) {
        continue;
      }
      if (!ARROWS.isAcadArrow(arrowName)) {
        // user defined arrow head block
        registry.addBlockName(arrowName);
      }
    }
  }

  /** Translate resources from self to the copied entity. */
  override mapResources(clone: this, mapping: DimStyleResourceMapperLike): void {
    super.mapResources(clone, mapping as never);
    // ezdxf uses names for blocks, linetypes and text style as internal data
    // map text style
    const textStyle = this.dxf.get(DIM_TEXT_STYLE_ATTR) as string | undefined;
    if (textStyle) {
      clone.dxf.set("dimtxsty", mapping.getTextStyle(textStyle));
    }
    // map linetypes
    for (const attrName of DIM_LINETYPE_ATTRIBS) {
      const ltypeName = this.dxf.get(attrName) as string | undefined;
      if (ltypeName) {
        clone.dxf.set(attrName, mapping.getLinetype(ltypeName));
      }
    }

    // Note: ACAD arrow head blocks are created automatically at export in setBlkHandle()
    for (const attrName of DIM_ARROW_HEAD_ATTRIBS) {
      let arrowName = this.dxf.get(attrName, null) as string | null;
      if (arrowName == null) {
        continue;
      }
      if (!ARROWS.isAcadArrow(arrowName)) {
        // user defined arrow head block
        arrowName = mapping.getBlockName(arrowName);
      }
      clone.dxf.set(attrName, arrowName);
    }
  }

  setHandles(): void {
    const doc = this.doc as unknown as DimStyleDoc;
    const style = this.dxf.get(DIM_TEXT_STYLE_ATTR) as string | undefined;
    if (style) {
      this.dxf.set("dimtxsty_handle", doc.styles.get(style).dxf.handle);
    }

    for (const attrName of DIM_ARROW_HEAD_ATTRIBS) {
      const blockName = this.dxf.get(attrName) as string | undefined;
      if (blockName) {
        this.setBlkHandle(attrName + "_handle", blockName);
      }
    }

    for (const attrName of DIM_LINETYPE_ATTRIBS) {
      const ltypeName = this.dxf.get(attrName) as string | undefined;
      if (ltypeName) {
        const handle = doc.linetypes.get(ltypeName).dxf.handle;
        this.dxf.set(attrName + "_handle", handle);
      }
    }
  }

  discardHandles(): void {
    for (const attr of [
      "dimblk",
      "dimblk1",
      "dimblk2",
      "dimldrblk",
      "dimltype",
      "dimltex1",
      "dimltex2",
      "dimtxsty",
    ]) {
      this.dxf.discard(attr + "_handle");
    }
  }

  setBlkHandle(attr: string, arrowName: string): void {
    if (arrowName === ARROWS.closed_filled) {
      // special arrow, no handle needed (is '0' if set)
      // do not create block by default, this will be done if arrow is used
      // and block record handle is not needed here
      this.dxf.discard(attr);
      return;
    }
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    const blocks = (this.doc as unknown as DimStyleDoc).blocks;
    let blockName: string;
    if (ARROWS.isAcadArrow(arrowName)) {
      // create block, because the block record handle is needed here
      blockName = ARROWS.createBlock(blocks, arrowName);
    } else {
      blockName = arrowName;
    }

    const blk = blocks.get(blockName);
    if (blk != null) {
      this.setDxfAttrib(attr, blk.block_record_handle);
    } else {
      throw new DXFValueError(`Block "${arrowName}" does not exist.`);
    }
  }

  getArrowBlockName(name: string): string {
    if (this.doc == null) {
      throw new Error("valid DXF document required");
    }
    const handle = this.getDxfAttrib(name, null) as string | null;
    if (handle == null || handle === "0") {
      // unset handle or handle '0' is default closed filled arrow
      return ARROWS.closed_filled;
    } else {
      const blockName = getBlockNameByHandle(handle, this.doc as unknown as DimStyleDoc);
      // Returns standard arrow name or the user defined block name:
      return ARROWS.arrowName(blockName);
    }
  }

  setLinetypes(dimline?: string, ext1?: string, ext2?: string): void {
    if (this.dxfversion < DXF2007) {
      logger.debug("Linetype support requires DXF R2007+.");
    }

    if (dimline !== undefined) {
      this.dxf.set("dimltype", dimline);
    }
    if (ext1 !== undefined) {
      this.dxf.set("dimltex1", ext1);
    }
    if (ext2 !== undefined) {
      this.dxf.set("dimltex2", ext2);
    }
  }

  printDimAttribs(): void {
    const attdef = this.DXFATTRIBS.get.bind(this.DXFATTRIBS);
    for (const [name, value] of Object.entries(this.dxfattribs())) {
      if (name.startsWith("dim")) {
        // PORT: Python `print`; kept for parity, not exercised by tests.
        // eslint-disable-next-line no-console
        console.log(`${name} (${attdef(name)!.code}) = ${value}`);
      }
    }
  }

  /** Copy all dimension style variables to HEADER section of `doc`. */
  copyToHeader(doc: DrawingLike): void {
    const attribs = this.dxfattribs();
    const header = (doc as unknown as DimStyleDoc).header;
    header.set("$DIMSTYLE", this.dxf.get("name"));
    for (const [name, value] of Object.entries(attribs)) {
      if (name.startsWith("dim")) {
        const headerVar = "$" + name.toUpperCase();
        try {
          header.set(headerVar, value);
        } catch {
          logger.debug(`Unsupported header variable: ${headerVar}.`);
        }
      }
    }
  }

  /**
   * Set arrows by block names or AutoCAD standard arrow names, set DIMTSZ to
   * `0` which disables tick.
   *
   * @param blk block/arrow name for both arrows, if DIMSAH is 0
   * @param blk1 block/arrow name for first arrow, if DIMSAH is 1
   * @param blk2 block/arrow name for second arrow, if DIMSAH is 1
   * @param ldrblk block/arrow name for leader
   */
  setArrows(blk = "", blk1 = "", blk2 = "", ldrblk = ""): void {
    this.setDxfAttrib("dimblk", blk);
    this.setDxfAttrib("dimblk1", blk1);
    this.setDxfAttrib("dimblk2", blk2);
    this.setDxfAttrib("dimldrblk", ldrblk);
    this.setDxfAttrib("dimtsz", 0); // use blocks

    // only existing BLOCK definitions allowed
    if (this.doc) {
      const blocks = (this.doc as unknown as DimStyleDoc).blocks;
      for (const b of [blk, blk1, blk2, ldrblk]) {
        if (ARROWS.isAcadArrow(b)) {
          // not real blocks
          ARROWS.createBlock(blocks, b);
          continue;
        }
        if (b && !blocks.contains(b)) {
          throw new DXFValueError(`BLOCK "${blk}" does not exist.`);
        }
      }
    }
  }

  /**
   * Set tick `size`, which also disables arrows, a tick is just an oblique
   * stroke as marker.
   *
   * @param size arrow size in drawing units
   */
  setTick(size = 1): void {
    this.setDxfAttrib("dimtsz", size);
  }

  /**
   * Set measurement text alignment, `halign` defines the horizontal alignment
   * (requires DXF R2000+), `valign` defines the vertical alignment.
   *
   * @param halign "left", "right", "center", "above1", "above2" (requires DXF R2000+)
   * @param valign "above", "center", "below"
   * @param vshift vertical text shift, if `valign` is "center"; >0 up, <0 down
   */
  setTextAlign(halign?: string, valign?: string, vshift?: number): void {
    if (valign) {
      valign = valign.toLowerCase();
      this.setDxfAttrib("dimtad", DIMTAD[valign]);
      if (valign === "center" && vshift !== undefined) {
        this.setDxfAttrib("dimtvp", vshift);
      }
    }

    if (halign) {
      this.setDxfAttrib("dimjust", DIMJUST[halign.toLowerCase()]);
    }
  }

  /**
   * Set dimension text format, like prefix and postfix string, rounding rule
   * and number of decimal places.
   */
  setTextFormat(
    {
      prefix = "",
      postfix = "",
      rnd,
      dec,
      sep,
      leadingZeros = true,
      trailingZeros = true,
    }: {
      prefix?: string;
      postfix?: string;
      rnd?: number;
      dec?: number;
      sep?: string;
      leadingZeros?: boolean;
      trailingZeros?: boolean;
    } = {},
  ): void {
    if (prefix || postfix) {
      this.dxf.set("dimpost", prefix + "<>" + postfix);
    }
    if (rnd !== undefined) {
      this.dxf.set("dimrnd", rnd);
    }

    // works only with decimal dimensions not inch and feet, US user set dimzin directly
    if (leadingZeros !== undefined || trailingZeros !== undefined) {
      let dimzin = 0;
      if (leadingZeros === false) {
        dimzin = DIMZIN_SUPPRESSES_LEADING_ZEROS;
      }
      if (trailingZeros === false) {
        dimzin += DIMZIN_SUPPRESSES_TRAILING_ZEROS;
      }
      this.dxf.set("dimzin", dimzin);
    }

    if (dec !== undefined) {
      this.dxf.set("dimdec", dec);
    }
    if (sep !== undefined) {
      this.dxf.set("dimdsep", sep.charCodeAt(0));
    }
  }

  /** Set dimension line properties. */
  setDimlineFormat({
    color,
    linetype,
    lineweight,
    extension,
    disable1,
    disable2,
  }: {
    color?: number;
    linetype?: string;
    lineweight?: number;
    extension?: number;
    disable1?: boolean;
    disable2?: boolean;
  } = {}): void {
    if (color !== undefined) {
      this.dxf.set("dimclrd", color);
    }
    if (extension !== undefined) {
      this.dxf.set("dimdle", extension);
    }
    if (lineweight !== undefined) {
      this.dxf.set("dimlwd", lineweight);
    }
    if (disable1 !== undefined) {
      this.dxf.set("dimsd1", disable1);
    }
    if (disable2 !== undefined) {
      this.dxf.set("dimsd2", disable2);
    }
    if (linetype !== undefined) {
      this.dxf.set("dimltype", linetype);
    }
  }

  /** Set common extension line attributes. */
  setExtlineFormat({
    color,
    lineweight,
    extension,
    offset,
    fixedLength,
  }: {
    color?: number;
    lineweight?: number;
    extension?: number;
    offset?: number;
    fixedLength?: number;
  } = {}): void {
    if (color !== undefined) {
      this.dxf.set("dimclre", color);
    }
    if (extension !== undefined) {
      this.dxf.set("dimexe", extension);
    }
    if (offset !== undefined) {
      this.dxf.set("dimexo", offset);
    }
    if (lineweight !== undefined) {
      this.dxf.set("dimlwe", lineweight);
    }
    if (fixedLength !== undefined) {
      this.dxf.set("dimfxlon", 1);
      this.dxf.set("dimfxl", fixedLength);
    }
  }

  /**
   * Set extension line 1 attributes.
   *
   * @param linetype linetype for extension line 1, requires DXF R2007+
   * @param disable disable extension line 1 if `true`
   */
  setExtline1(linetype?: string, disable = false): void {
    if (disable) {
      this.dxf.set("dimse1", 1);
    }
    if (linetype !== undefined) {
      this.dxf.set("dimltex1", linetype);
    }
  }

  /**
   * Set extension line 2 attributes.
   *
   * @param linetype linetype for extension line 2, requires DXF R2007+
   * @param disable disable extension line 2 if `true`
   */
  setExtline2(linetype?: string, disable = false): void {
    if (disable) {
      this.dxf.set("dimse2", 1);
    }
    if (linetype !== undefined) {
      this.dxf.set("dimltex2", linetype);
    }
  }

  /**
   * Set tolerance text format, upper and lower value, text height factor,
   * number of decimal places or leading and trailing zero suppression.
   */
  setTolerance(
    upper: number,
    {
      lower,
      hfactor = 1.0,
      align,
      dec,
      leadingZeros,
      trailingZeros,
    }: {
      lower?: number;
      hfactor?: number;
      align?: MTextLineAlignment;
      dec?: number;
      leadingZeros?: boolean;
      trailingZeros?: boolean;
    } = {},
  ): void {
    // Exclusive tolerances mode, disable limits
    this.dxf.set("dimtol", 1);
    this.dxf.set("dimlim", 0);
    this.dxf.set("dimtp", upper);
    if (lower !== undefined) {
      this.dxf.set("dimtm", lower);
    } else {
      this.dxf.set("dimtm", upper);
    }
    if (hfactor !== undefined) {
      this.dxf.set("dimtfac", hfactor);
    }

    // Works only with decimal dimensions not inch and feet, US user set
    // dimzin directly.
    if (leadingZeros !== undefined || trailingZeros !== undefined) {
      let dimtzin = 0;
      if (leadingZeros === false) {
        dimtzin = DIMZIN_SUPPRESSES_LEADING_ZEROS;
      }
      if (trailingZeros === false) {
        dimtzin += DIMZIN_SUPPRESSES_TRAILING_ZEROS;
      }
      this.dxf.set("dimtzin", dimtzin);
    }

    // PORT: upstream sets `dimtolj = int()` (== 0) regardless of `align` value.
    if (align !== undefined) {
      this.dxf.set("dimtolj", 0);
    }
    if (dec !== undefined) {
      this.dxf.set("dimtdec", Math.trunc(dec));
    }
  }

  /**
   * Set limits text format, upper and lower limit values, text height factor,
   * number of decimal places or leading and trailing zero suppression.
   */
  setLimits(
    upper: number,
    lower: number,
    {
      hfactor = 1.0,
      dec,
      leadingZeros,
      trailingZeros,
    }: {
      hfactor?: number;
      dec?: number;
      leadingZeros?: boolean;
      trailingZeros?: boolean;
    } = {},
  ): void {
    // Exclusive limits mode, disable tolerances
    this.dxf.set("dimlim", 1);
    this.dxf.set("dimtol", 0);
    this.dxf.set("dimtp", upper);
    this.dxf.set("dimtm", lower);
    this.dxf.set("dimtfac", hfactor);

    // Works only with decimal dimensions not inch and feet, US user set
    // dimzin directly.
    if (leadingZeros !== undefined || trailingZeros !== undefined) {
      let dimtzin = 0;
      if (leadingZeros === false) {
        dimtzin = DIMZIN_SUPPRESSES_LEADING_ZEROS;
      }
      if (trailingZeros === false) {
        dimtzin += DIMZIN_SUPPRESSES_TRAILING_ZEROS;
      }
      this.dxf.set("dimtzin", dimtzin);
    }
    this.dxf.set("dimtolj", 0); // set bottom as default
    if (dec !== undefined) {
      this.dxf.set("dimtdec", Math.trunc(dec));
    }
  }

  /** Support for "ReferencedBlocks" protocol. */
  *referencedBlocks(): Iterable<string> {
    if (this.doc) {
      const blocks = (this.doc as unknown as {
        blocks: { get(name: string, def: null): { block_record: { dxf: { handle: string } } } | null };
      }).blocks;
      for (const attribName of ["dimblk", "dimblk1", "dimblk2", "dimldrblk"]) {
        const name = this.dxf.get(attribName, null) as string | null;
        if (name) {
          const block = blocks.get(name, null);
          if (block != null) {
            yield block.block_record.dxf.handle;
          }
        }
      }
    }
  }
}

function getBlockNameByHandle(
  handle: string,
  doc: DimStyleDoc,
  def = "",
): string {
  let blockName: string;
  try {
    const entry = doc.entitydb.getItem(handle);
    blockName = entry.dxf.name;
  } catch {
    blockName = def;
  }
  return blockName;
}

factory.registerEntity(DimStyle as unknown as typeof DXFEntity);
