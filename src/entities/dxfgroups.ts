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
import { AuditError, type Auditor } from "../audit.js";

// PORT: real `DXFGroup` entity is phase 5 — typed as `DXFObject` for now.
export class GroupCollection extends ObjectCollection<DXFObject> {
  protected _nextUnnamedNumber: number;

  constructor(doc: ObjectCollectionDoc) {
    super(doc, "ACAD_GROUP", "GROUP");
    this._nextUnnamedNumber = 0;
  }

  // PORT: base `createRequiredEntries` is already a no-op (GroupCollection has no
  // required entries); the group-management API lands in phase 5 with DXFGroup.

  /**
   * Removes empty groups and invalid handles from all groups.
   *
   * PORT: the per-group `DXFGroup.audit` / `len(group)` calls are reached only
   * when GROUP objects exist; `DXFGroup` is not ported yet, so on a real
   * document this iterates over the (empty) ACAD_GROUP dictionary and is a
   * no-op. The loop is ported faithfully so it stays correct once `DXFGroup`
   * lands.
   */
  audit(auditor: Auditor): void {
    const trash: string[] = [];
    for (const [name, group] of this) {
      (group as unknown as { audit(a: Auditor): void }).audit(auditor);
      if ((group as unknown as { length: number }).length === 0) {
        // do not delete groups while iterating over groups!
        trash.push(name);
      }
    }

    // now delete empty groups
    for (const name of trash) {
      auditor.fixedError(
        AuditError.REMOVE_EMPTY_GROUP,
        `Removed empty group "${name}".`,
      );
      this.delete(name);
    }
  }
}
