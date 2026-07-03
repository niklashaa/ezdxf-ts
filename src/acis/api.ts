// Copyright (c) 2022-2024, Manfred Moitzi
// License: MIT License
// Public API module (interface)
//
// Port of ezdxf/acis/api.py. The ACIS support library can load/parse and
// create/export simple, known ACIS data structures. It does NOT implement an
// ACIS kernel: anything beyond stitching flat polygonal faces into a polyhedron
// or building simple curves is out of scope.

export {
  AcisException,
  ParsingError,
  InvalidLinkStructure,
  ExportError,
} from "./const.js";
export {
  meshFromBody,
  bodyFromMesh,
  verticesFromBody,
} from "./mesh.js";
export { load, exportSat, exportSab, Body } from "./entities.js";
export { AcisDebugger, dumpSabAsText } from "./dbg.js";
export { exportDxf, loadDxf } from "./dxf.js";
export { AcisCache } from "./cache.js";
