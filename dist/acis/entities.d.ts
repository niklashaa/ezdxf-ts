import { Matrix44 } from "../math/matrix44.js";
import { Vec3 } from "../math/vector.js";
import type { DataLoader, DataExporter, AbstractEntity } from "./abstract.js";
export type EncodedData = string | readonly string[] | Uint8Array;
export type Factory = (entity: AbstractEntity) => AcisEntity;
export declare const ENTITY_TYPES: Map<string, new () => AcisEntity>;
/**
 * Returns a list of {@link Body} entities from SAT or SAB data. Accepts SAT
 * data as a single string or a sequence of strings and SAB data as bytes.
 */
export declare function load(data: EncodedData): Body[];
/**
 * Export one or more {@link Body} entities as text based SAT data. ACIS version
 * 700 is sufficient for DXF R2000-R2010, later DXF versions require SAB data.
 */
export declare function exportSat(bodies: readonly Body[], version?: number): string[];
/**
 * Export one or more {@link Body} entities as binary encoded SAB data. ACIS
 * version 21800 is sufficient for DXF R2013 and R2018.
 */
export declare function exportSab(bodies: readonly Body[], version?: number): Uint8Array;
export declare function register<T extends new () => AcisEntity>(cls: T): T;
export declare class NoneEntity {
    static type: string;
    get type(): string;
    get isNone(): boolean;
}
/**
 * Base ACIS entity which also represents unsupported entities. The content of
 * unsupported entities is not loaded and is lost on export, therefore exporting
 * them raises an {@link const_.ExportError}.
 */
export declare class AcisEntity extends NoneEntity {
    static type: string;
    id: number;
    attributes: AcisEntity;
    toString(): string;
    /** Load the ACIS entity content from `loader`. */
    load(loader: DataLoader, entityFactory: Factory): void;
    /** Load the common part of an ACIS entity. */
    restoreCommon(_loader: DataLoader, _entityFactory: Factory): void;
    /** Load the data part of an ACIS entity. */
    restoreData(_loader: DataLoader): void;
    /** Write the ACIS entity content to `exporter`. */
    export(exporter: DataExporter): void;
    /**
     * Write the common part of the ACIS entity. Exporting a Body that includes
     * unsupported entities would cause data loss or corruption.
     */
    writeCommon(_exporter: DataExporter): void;
    /** Write the data part of the ACIS entity. */
    writeData(_exporter: DataExporter): void;
    /** Yield all attributes of this entity of type AcisEntity. */
    entities(): IterableIterator<AcisEntity>;
}
export declare const NONE_REF: AcisEntity;
export declare function restoreEntity(expectedType: string, loader: DataLoader, entityFactory: Factory): AcisEntity;
export declare class Transform extends AcisEntity {
    static type: string;
    matrix: Matrix44;
    restoreData(loader: DataLoader): void;
    writeCommon(exporter: DataExporter): void;
}
export declare class AsmHeader extends AcisEntity {
    static type: string;
    version: string;
    constructor(version?: string);
    restoreCommon(loader: DataLoader, _entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
}
export declare class SupportsPattern extends AcisEntity {
    pattern: AcisEntity;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
}
export declare class Body extends SupportsPattern {
    static type: string;
    lump: AcisEntity;
    wire: AcisEntity;
    transform: AcisEntity;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
    /** Append a {@link Lump} entity as last lump. */
    appendLump(lump: Lump): void;
    /** Returns all linked {@link Lump} entities as a list. */
    lumps(): Lump[];
}
export declare class Wire extends SupportsPattern {
    static type: string;
}
export declare class Pattern extends AcisEntity {
    static type: string;
}
export declare class Lump extends SupportsPattern {
    static type: string;
    nextLump: AcisEntity;
    shell: AcisEntity;
    body: AcisEntity;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
    /** Append a {@link Shell} entity as last shell. */
    appendShell(shell: Shell): void;
    /** Returns all linked {@link Shell} entities as a list. */
    shells(): Shell[];
}
export declare class Shell extends SupportsPattern {
    static type: string;
    nextShell: AcisEntity;
    subshell: AcisEntity;
    face: AcisEntity;
    wire: AcisEntity;
    lump: AcisEntity;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
    /** Append a {@link Face} entity as last face. */
    appendFace(face: Face): void;
    /** Returns all linked {@link Face} entities as a list. */
    faces(): Face[];
}
export declare class Subshell extends SupportsPattern {
    static type: string;
}
export declare class Face extends SupportsPattern {
    static type: string;
    nextFace: AcisEntity;
    loop: AcisEntity;
    shell: AcisEntity;
    subshell: AcisEntity;
    surface: AcisEntity;
    sense: boolean;
    doubleSided: boolean;
    containment: boolean;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
    /** Append a {@link Loop} entity as last loop. */
    appendLoop(loop: Loop): void;
    /** Returns all linked {@link Loop} entities as a list. */
    loops(): Loop[];
}
export declare class Surface extends SupportsPattern {
    static type: string;
    uBounds: [number, number];
    vBounds: [number, number];
    restoreData(loader: DataLoader): void;
    writeData(exporter: DataExporter): void;
    /** Returns the spatial location at the parametric surface for `u` and `v`. */
    evaluate(_u: number, _v: number): Vec3;
}
export declare class Plane extends Surface {
    static type: string;
    origin: Vec3;
    normal: Vec3;
    uDir: Vec3;
    vDir: Vec3;
    reverseV: boolean;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
    updateVDir(): void;
    evaluate(u: number, v: number): Vec3;
}
export declare class Loop extends SupportsPattern {
    static type: string;
    nextLoop: AcisEntity;
    coedge: AcisEntity;
    face: AcisEntity;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
    /** Set all coedges of a loop at once. */
    setCoedges(coedges: Coedge[], close?: boolean): void;
    /** Returns all linked {@link Coedge} entities as a list. */
    coedges(): Coedge[];
}
export declare class Coedge extends SupportsPattern {
    static type: string;
    nextCoedge: AcisEntity;
    prevCoedge: AcisEntity;
    partnerCoedge: AcisEntity;
    edge: AcisEntity;
    sense: boolean;
    loop: AcisEntity;
    unknown: number;
    pcurve: AcisEntity;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
    addPartnerCoedge(coedge: Coedge): void;
    orderPartnerCoedges(): void;
    /** Returns all partner coedges of this coedge without `self`. */
    partnerCoedges(): Coedge[];
}
export declare class Edge extends SupportsPattern {
    static type: string;
    startVertex: AcisEntity;
    startParam: number;
    endVertex: AcisEntity;
    endParam: number;
    coedge: AcisEntity;
    curve: AcisEntity;
    sense: boolean;
    convexity: string;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
}
export declare class PCurve extends SupportsPattern {
    static type: string;
}
export declare class Vertex extends SupportsPattern {
    static type: string;
    edge: AcisEntity;
    refCount: number;
    point: AcisEntity;
    restoreCommon(loader: DataLoader, entityFactory: Factory): void;
    writeCommon(exporter: DataExporter): void;
}
export declare class Curve extends SupportsPattern {
    static type: string;
    bounds: [number, number];
    restoreData(loader: DataLoader): void;
    writeData(exporter: DataExporter): void;
    /** Returns the spatial location at the parametric curve for `param`. */
    evaluate(_param: number): Vec3;
}
export declare class StraightCurve extends Curve {
    static type: string;
    origin: Vec3;
    direction: Vec3;
    restoreData(loader: DataLoader): void;
    writeData(exporter: DataExporter): void;
    evaluate(param: number): Vec3;
}
export declare class Point extends SupportsPattern {
    static type: string;
    location: Vec3;
    restoreData(loader: DataLoader): void;
    writeData(exporter: DataExporter): void;
}
