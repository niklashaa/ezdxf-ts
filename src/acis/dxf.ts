//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/dxf.py — the recommended way to get/set ACIS data on DXF
// entities (handles the SAT vs SAB choice by DXF version).

import {
  DXF2000,
  DXF2013,
  DXFTypeError,
  DXFValueError,
  DXFVersionError,
} from "../lldxf/const.js";
import { Body as DXFBody } from "../entities/acis.js";
import type { DXFEntity } from "../entities/dxfentity.js";
import { Body, exportSat, exportSab, load } from "./entities.js";

/**
 * Store the ACIS `bodies` in the given DXF entity. The DXF entity has to be an
 * ACIS based entity ({@link DXFBody}) bound to a valid DXF document R2000+.
 */
export function exportDxf(entity: DXFEntity, bodies: readonly Body[]): void {
  if (!(entity instanceof DXFBody)) {
    throw new DXFTypeError(`invalid DXF entity ${entity.dxftype()}`);
  }
  const body = entity;
  const doc = entity.doc;
  if (doc === null || doc === undefined) {
    throw new DXFValueError("a valid DXF document is required");
  }
  const dxfversion = doc.dxfversion;
  if (dxfversion < DXF2000) {
    throw new DXFVersionError(`invalid DXF version ${dxfversion}`);
  }
  if (dxfversion < DXF2013) {
    body.sat = exportSat(bodies);
  } else {
    body.sab = exportSab(bodies);
  }
}

/**
 * Load the ACIS bodies from the given DXF entity. Only a limited set of ACIS
 * entities is supported; unsupported entities load as NONE_ENTITY and their
 * data is lost.
 */
export function loadDxf(entity: DXFEntity): Body[] {
  if (!(entity instanceof DXFBody)) {
    throw new DXFTypeError(`invalid DXF entity ${entity.dxftype()}`);
  }
  const body = entity;
  const doc = entity.doc;
  if (doc === null || doc === undefined) {
    throw new DXFValueError("a valid DXF document is required");
  }
  const dxfversion = doc.dxfversion;
  if (dxfversion < DXF2000) {
    throw new DXFVersionError(`invalid DXF version ${dxfversion}`);
  }
  if (body.hasBinaryData) {
    const binaryData = body.sab;
    if (binaryData.length) {
      return load(binaryData);
    }
  } else {
    const text = body.sat;
    if (text.length) {
      return load(text);
    }
  }
  return [];
}
