import { UVec, AnyBoundingBox, Matrix44 } from "../math/index.js";
import * as ga from "./geneticAlgorithm.js";
import { Random } from "./rng.js";
import type { CreatorInterface } from "../graphicsfactory.js";
type GenericLayoutType = CreatorInterface;
export declare const UNLIMITED_WEIGHT = 1e+99;
/**
 * Rotation type of an item: W = width, H = height, D = depth.
 */
export declare enum RotationType {
    WHD = 1,
    HWD = 2,
    HDW = 3,
    DHW = 4,
    DWH = 5,
    WDH = 6
}
export declare enum Axis {
    WIDTH = 1,
    HEIGHT = 2,
    DEPTH = 3
}
/** Order of how to pick items for placement. */
export declare enum PickStrategy {
    SMALLER_FIRST = 1,
    BIGGER_FIRST = 2,
    SHUFFLE = 3
}
type Position = readonly [number, number, number];
type Dimension = [number, number, number];
/** 3D container item. */
export declare class Item {
    payload: unknown;
    width: number;
    height: number;
    depth: number;
    weight: number;
    protected _rotationType: RotationType;
    protected _position: Position;
    protected _bbox: AnyBoundingBox | null;
    constructor(payload: unknown, width: number, height: number, depth: number, weight?: number);
    toString(): string;
    /** Returns a copy; all copies reference the same payload object. */
    copy(): Item;
    get bbox(): AnyBoundingBox;
    protected _updateBbox(): void;
    protected _taint(): void;
    get rotationType(): RotationType;
    set rotationType(value: RotationType);
    /**
     * Returns the position of the lower left corner of the item in the container,
     * the lower left corner is the origin (0, 0, 0).
     */
    get position(): Position;
    set position(value: Position);
    /** Returns the volume of the item. */
    getVolume(): number;
    /** Returns the item dimension according to the `rotationType`. */
    getDimension(): Dimension;
    /**
     * Returns the transformation matrix to transform the source entity located
     * with the minimum extension corner of its bounding box in (0, 0, 0) to the
     * final location including the required rotation.
     */
    getTransformation(): Matrix44;
}
/** 2D container item, inherited from `Item`. Has a default depth of 1.0. */
export declare class FlatItem extends Item {
    constructor(payload: unknown, width: number, height: number, weight?: number);
    protected _updateBbox(): void;
    toString(): string;
}
export declare class Bin {
    name: unknown;
    width: number;
    height: number;
    depth: number;
    maxWeight: number;
    items: Item[];
    constructor(name: unknown, width: number, height: number, depth: number, maxWeight?: number);
    get length(): number;
    [Symbol.iterator](): Iterator<Item>;
    /** Returns a copy. */
    copy(): Bin;
    /** Reset the container to empty state. */
    reset(): void;
    get isEmpty(): boolean;
    toString(): string;
    putItem(item: Item, pivot: Position): boolean;
    /** Returns the maximum fill volume of the bin. */
    getCapacity(): number;
    /** Returns the total weight of all fitted items. */
    getTotalWeight(): number;
    /** Returns the total volume of all fitted items. */
    getTotalVolume(): number;
    /** Return the fill ratio. */
    getFillRatio(): number;
    rotations(): RotationType[];
}
/** 3D container inherited from `Bin`. */
export declare class Box extends Bin {
}
/** 2D container inherited from `Bin`. */
export declare class Envelope extends Bin {
    constructor(name: unknown, width: number, height: number, maxWeight?: number);
    toString(): string;
    rotations(): RotationType[];
}
export declare abstract class AbstractPacker {
    bins: Bin[];
    items: Item[];
    protected _initState: boolean;
    protected rng: Random;
    constructor(rng?: Random);
    /** Copy packer in init state to apply different pack strategies. */
    copy(): this;
    /** Returns true if packer is packed; each packer can only be used once. */
    get isPacked(): boolean;
    /** Returns the unfitted items (alias of `items`). */
    get unfittedItems(): Item[];
    toString(): string;
    /** Append a container. */
    appendBin(box: Bin): void;
    /** Append an item. */
    appendItem(item: Item): void;
    /** Return the fill ratio of all bins. */
    getFillRatio(): number;
    /** Returns the maximum fill volume of all bins. */
    getCapacity(): number;
    /** Returns the total weight of all fitted items in all bins. */
    getTotalWeight(): number;
    /** Returns the total volume of all fitted items in all bins. */
    getTotalVolume(): number;
    /** Returns the total volume of all unfitted items. */
    getUnfittedVolume(): number;
    /** Pack items into bins. Distributes all items across all bins. */
    pack(pick?: PickStrategy): void;
    /** Pack items into bins, removes packed items from this.items! */
    protected _pack(bins: Iterable<Bin>, items: Iterable<Item>): void;
    packToBin(box: Bin, item: Item): boolean;
    protected _axis(): Axis[];
}
/**
 * Random shuffle packing. Returns a new packer with the best packing result;
 * the input packer is unchanged.
 */
export declare function shufflePack(packer: AbstractPacker, attempts: number): AbstractPacker;
/**
 * Pack a subset of `packer.items`, chosen by an iterable yielding a truthy or
 * falsy value for each item.
 */
export declare function packItemSubset(packer: AbstractPacker, picker: Iterable<unknown>, strategy?: PickStrategy): void;
/**
 * Returns a subset of `items`, where items are chosen by an iterable yielding a
 * truthy or falsy value for each item.
 */
export declare function getItemSubset(items: Item[], picker: Iterable<unknown>): [Item[], Item[]];
export declare class SubSetEvaluator extends ga.Evaluator {
    packer: AbstractPacker;
    constructor(packer: AbstractPacker);
    evaluate(dna: ga.DNA): number;
    runPacker(dna: ga.DNA): AbstractPacker;
}
/** 3D Packer inherited from `AbstractPacker`. */
export declare class Packer extends AbstractPacker {
    /** Add a 3D `Box` container. */
    addBin(name: string, width: number, height: number, depth: number, maxWeight?: number): Box;
    /** Add a 3D `Item` to pack. */
    addItem(payload: unknown, width: number, height: number, depth: number, weight?: number): Item;
}
/**
 * 2D Packer inherited from `AbstractPacker`. All containers and items used by
 * this packer must have a depth of 1.
 */
export declare class FlatPacker extends AbstractPacker {
    /** Add a 2D `Envelope` container. */
    addBin(name: string, width: number, height: number, maxWeight?: number): Envelope;
    /** Add a 2D `FlatItem` to pack. */
    addItem(payload: unknown, width: number, height: number, weight?: number): Item;
    protected _axis(): Axis[];
}
export declare function exportDxf(layout: GenericLayoutType, bins: Bin[], offset?: UVec): void;
export {};
