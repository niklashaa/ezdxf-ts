// Copyright (c) 2011-2024, Manfred Moitzi
// License: MIT License
//
// Package root barrel — mirrors `import ezdxf` (ezdxf/__init__.py). Re-exports
// the factory functions, options, version, common enums/consts and the
// entities / math / colors namespaces. See CONVENTIONS.md.

export { version, __version__ } from "./version.js";
export { options } from "./options.js";

// Factory functions (ezdxf.new / ezdxf.read / ...)
export {
  newDoc as new,
  read,
  readBinary,
  readfile,
  decodeBase64,
} from "./filemanagement.js";

// The Drawing document and its MetaData API.
export {
  Drawing,
  MetaData,
  R12MetaData,
  R2000MetaData,
  CREATED_BY_EZDXF,
  WRITTEN_BY_EZDXF,
  EZDXF_META,
} from "./document.js";

export { EntityQuery } from "./query.js";
export { groupby } from "./groupby.js";

export { InsertUnits } from "./enums.js";
export { isDxfFile, isDxfStream } from "./lldxf/validator.js";

// DXF version constants + the low-level const namespace + common DXF errors.
export {
  DXF12,
  DXF2000,
  DXF2004,
  DXF2007,
  DXF2010,
  DXF2013,
  DXF2018,
  acad_release,
  versions_supported_by_new,
  DXFError,
  DXFStructureError,
  DXFVersionError,
  DXFValueError,
  DXFTypeError,
  DXFKeyError,
  DXFIndexError,
  DXFAttributeError,
  DXFTableEntryError,
  DXFBlockInUseError,
} from "./lldxf/const.js";
export * as const from "./lldxf/const.js";

// Namespaces mirroring `ezdxf.entities`, `ezdxf.math`, `ezdxf.colors`.
export * as entities from "./entities/index.js";
export * as math from "./math/index.js";
export * as colors from "./colors.js";
export * as transform from "./transform.js";
export * as explode from "./explode.js";
export * as disassemble from "./disassemble.js";
// `bboxRoot.ts` mirrors upstream `ezdxf.bbox`; exposed under its upstream name.
export * as bbox from "./bboxRoot.js";
export * as select from "./select.js";
export * as zoom from "./zoom.js";
export * as reorder from "./reorder.js";
export * as upright from "./upright.js";
export * as fonts from "./fonts/index.js";
export * as edgeminer from "./edgeminer.js";
export * as edgesmith from "./edgesmith.js";
export * as acis from "./acis/index.js";
export * as gfxattribs from "./gfxattribs.js";
export * as urecord from "./urecord.js";
export * as revcloud from "./revcloud.js";
export * as dynblkhelper from "./dynblkhelper.js";
export * as appsettings from "./appsettings.js";
export * as comments from "./comments.js";
export * as dwginfo from "./dwginfo.js";
