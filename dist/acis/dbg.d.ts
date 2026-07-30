import { AcisEntity, Face, Loop } from "./entities.js";
export declare class AcisDebugger {
    private _nextId;
    private _root;
    entities: Map<number, AcisEntity>;
    constructor(root?: AcisEntity, startId?: number);
    get root(): AcisEntity;
    private _getId;
    private _storeEntities;
    setEntities(entity: AcisEntity): void;
    walk(root?: AcisEntity): IterableIterator<AcisEntity>;
    filter(func: (e: AcisEntity) => boolean, entity?: AcisEntity): IterableIterator<AcisEntity>;
    filterType(name: string, entity?: AcisEntity): IterableIterator<AcisEntity>;
    static entityAttributes(entity: AcisEntity, indent?: number): IterableIterator<string>;
    faceLinkStructure(face: AcisEntity, indent?: number): IterableIterator<string>;
    static partnerFaces(face: Face): IterableIterator<number>;
    static coedgeStructure(face: Face, ident?: number): string[];
    static loopVertices(loop: Loop, indent?: number): string;
    static loopEdges(loop: Loop): IterableIterator<number[]>;
    vertexToEdgeRelation(): IterableIterator<string>;
    isManifold(): boolean;
}
export declare function dumpSabAsText(data: Uint8Array): IterableIterator<string>;
