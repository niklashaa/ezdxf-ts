// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/messenger.py — the internal broadcast messenger. See
// CONVENTIONS.md.
export class Messenger {
    doc;
    entitydb;
    constructor(doc) {
        this.doc = doc;
        this.entitydb = doc.entitydb;
    }
    /** Broadcast a message to all entities in the entity database. */
    broadcast(messageType, data = null) {
        // Receiver can change the entity database while processing the message.
        for (const entity of [...this.entitydb.values()]) {
            entity.notify(messageType, data);
        }
    }
}
