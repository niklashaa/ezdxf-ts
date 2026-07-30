import type { EntityDB } from "./entitydb.js";
export interface MessengerDoc {
    entitydb: EntityDB;
}
export declare class Messenger {
    doc: MessengerDoc;
    entitydb: EntityDB;
    constructor(doc: MessengerDoc);
    /** Broadcast a message to all entities in the entity database. */
    broadcast(messageType: number, data?: unknown): void;
}
