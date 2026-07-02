// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/messenger.py — the internal broadcast messenger. See
// CONVENTIONS.md.

import type { EntityDB } from "./entitydb.js";

// PORT: structural view of the (document.ts) `Drawing` — the Messenger only
// reads the entity database.
export interface MessengerDoc {
  entitydb: EntityDB;
}

export class Messenger {
  doc: MessengerDoc;
  entitydb: EntityDB;

  constructor(doc: MessengerDoc) {
    this.doc = doc;
    this.entitydb = doc.entitydb;
  }

  /** Broadcast a message to all entities in the entity database. */
  broadcast(messageType: number, data: unknown = null): void {
    // Receiver can change the entity database while processing the message.
    for (const entity of [...this.entitydb.values()]) {
      entity.notify(messageType, data);
    }
  }
}
