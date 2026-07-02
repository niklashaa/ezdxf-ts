// Copyright (c) 2019-2023, Manfred Moitzi
// License: MIT License
//
// PORT: stub — full port phase 5.
//
// Only `GroupCollection` is ported here (needed to bootstrap the OBJECTS section
// audit path). The DXFGroup entity and the collection's group-management methods
// (new/next_name/delete/audit/…) are deferred to phase 5.

import { ObjectCollection, type ObjectCollectionDoc } from "./objectcollection.js";
import type { DXFObject } from "./dxfobj.js";

// PORT: real `DXFGroup` entity is phase 5 — typed as `DXFObject` for now.
export class GroupCollection extends ObjectCollection<DXFObject> {
  protected _nextUnnamedNumber: number;

  constructor(doc: ObjectCollectionDoc) {
    super(doc, "ACAD_GROUP", "GROUP");
    this._nextUnnamedNumber = 0;
  }

  // PORT: base `createRequiredEntries` is already a no-op (GroupCollection has no
  // required entries); the group-management API lands in phase 5 with DXFGroup.
}
