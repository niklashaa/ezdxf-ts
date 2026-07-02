// Copyright (c) 2018-2024, Manfred Moitzi
// License: MIT License
//
// PORT: stub — full port phase 5.
//
// Only `MLineStyleCollection` is ported here (its no-op required-entries hook is
// needed to bootstrap the OBJECTS section). The MLINE / MLINESTYLE entities
// (~967 lines upstream) are deferred to phase 5.

import { ObjectCollection, type ObjectCollectionDoc } from "./objectcollection.js";
import type { DXFObject } from "./dxfobj.js";

// PORT: real `MLineStyle` entity is phase 5 — typed as `DXFObject` for now.
export class MLineStyleCollection extends ObjectCollection<DXFObject> {
  constructor(doc: ObjectCollectionDoc) {
    super(doc, "ACAD_MLINESTYLE", "MLINESTYLE");
    this.createRequiredEntries();
  }

  // PORT: stub — the real hook creates the "Standard" MLINESTYLE entry with two
  // elements; deferred to phase 5 with the MLineStyle entity.
  override createRequiredEntries(): void {
    // no-op until the MLineStyle entity is ported (phase 5)
  }
}
