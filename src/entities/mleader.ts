// Copyright (c) 2018-2024, Manfred Moitzi
// License: MIT License
//
// PORT: stub — full port phase 5.
//
// Only `MLeaderStyleCollection` is ported here (its no-op required-entries hook
// is needed to bootstrap the OBJECTS section). The MULTILEADER / MLEADERSTYLE
// entities (~1450 lines upstream) are deferred to phase 5.

import { ObjectCollection, type ObjectCollectionDoc } from "./objectcollection.js";
import type { DXFObject } from "./dxfobj.js";

// PORT: real `MLeaderStyle` entity is phase 5 — typed as `DXFObject` for now.
export class MLeaderStyleCollection extends ObjectCollection<DXFObject> {
  constructor(doc: ObjectCollectionDoc) {
    super(doc, "ACAD_MLEADERSTYLE", "MLEADERSTYLE");
    this.createRequiredEntries();
  }

  // PORT: stub — the real hook creates the "Standard" MLEADERSTYLE entry and
  // wires its text style handle; deferred to phase 5 with the MLeaderStyle
  // entity.
  override createRequiredEntries(): void {
    // no-op until the MLeaderStyle entity is ported (phase 5)
  }
}
