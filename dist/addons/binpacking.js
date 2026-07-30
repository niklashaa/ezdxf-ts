// Source package: "py3dbp" hosted on PyPI
// (c) Enzo Ruiz Pelaez
// https://github.com/enzoruiz/3dbinpacking
// License: MIT License
//
// ezdxf add-on:
// License: MIT License
// (c) 2022, Manfred Moitzi
//
// Faithful port of ezdxf/addons/binpacking.py.
//
// PORT: `_shuffle` reads the global `random` module in Python. Here the packer
// carries an injectable `Random` (see ./rng.ts) threaded through `pack()` and
// preserved by `copy()`. Default is `defaultRandom` (Math.random).
import { TextEntityAlignment } from "../enums.js";
import { Vec2, Vec3, BoundingBox, BoundingBox2d, Matrix44, } from "../math/index.js";
import * as ga from "./geneticAlgorithm.js";
import { defaultRandom } from "./rng.js";
import * as colors from "../colors.js";
import { cube } from "../render/forms.js";
export const UNLIMITED_WEIGHT = 1e99;
const PI_2 = Math.PI / 2;
/**
 * Rotation type of an item: W = width, H = height, D = depth.
 */
export var RotationType;
(function (RotationType) {
    RotationType[RotationType["WHD"] = 1] = "WHD";
    RotationType[RotationType["HWD"] = 2] = "HWD";
    RotationType[RotationType["HDW"] = 3] = "HDW";
    RotationType[RotationType["DHW"] = 4] = "DHW";
    RotationType[RotationType["DWH"] = 5] = "DWH";
    RotationType[RotationType["WDH"] = 6] = "WDH";
})(RotationType || (RotationType = {}));
// PORT: iteration order of the Python `Enum` members.
const ALL_ROTATIONS = [
    RotationType.WHD,
    RotationType.HWD,
    RotationType.HDW,
    RotationType.DHW,
    RotationType.DWH,
    RotationType.WDH,
];
export var Axis;
(function (Axis) {
    Axis[Axis["WIDTH"] = 1] = "WIDTH";
    Axis[Axis["HEIGHT"] = 2] = "HEIGHT";
    Axis[Axis["DEPTH"] = 3] = "DEPTH";
})(Axis || (Axis = {}));
const ALL_AXIS = [Axis.WIDTH, Axis.HEIGHT, Axis.DEPTH];
/** Order of how to pick items for placement. */
export var PickStrategy;
(function (PickStrategy) {
    PickStrategy[PickStrategy["SMALLER_FIRST"] = 1] = "SMALLER_FIRST";
    PickStrategy[PickStrategy["BIGGER_FIRST"] = 2] = "BIGGER_FIRST";
    PickStrategy[PickStrategy["SHUFFLE"] = 3] = "SHUFFLE";
})(PickStrategy || (PickStrategy = {}));
const START_POSITION = [0, 0, 0];
/** 3D container item. */
export class Item {
    payload;
    width;
    height;
    depth;
    weight;
    _rotationType = RotationType.WHD;
    _position = START_POSITION;
    _bbox = null;
    constructor(payload, width, height, depth, weight = 0.0) {
        this.payload = payload; // arbitrary associated object
        this.width = Number(width);
        this.height = Number(height);
        this.depth = Number(depth);
        this.weight = Number(weight);
    }
    toString() {
        return (`${String(this.payload)}(${this.width}x${this.height}x${this.depth}, ` +
            `weight: ${this.weight}) pos(${String(this.position)}) ` +
            `rt(${this.rotationType}) vol(${this.getVolume()})`);
    }
    /** Returns a copy; all copies reference the same payload object. */
    copy() {
        // PORT: copy.copy() shallow copy — shares payload and _bbox references.
        const c = Object.create(Object.getPrototypeOf(this));
        Object.assign(c, this);
        return c;
    }
    get bbox() {
        if (this._bbox === null)
            this._updateBbox();
        return this._bbox;
    }
    _updateBbox() {
        const v1 = new Vec3(this._position);
        this._bbox = new BoundingBox([v1, v1.add(new Vec3(this.getDimension()))]);
    }
    _taint() {
        this._bbox = null;
    }
    get rotationType() {
        return this._rotationType;
    }
    set rotationType(value) {
        this._rotationType = value;
        this._taint();
    }
    /**
     * Returns the position of the lower left corner of the item in the container,
     * the lower left corner is the origin (0, 0, 0).
     */
    get position() {
        return this._position;
    }
    set position(value) {
        this._position = value;
        this._taint();
    }
    /** Returns the volume of the item. */
    getVolume() {
        return this.width * this.height * this.depth;
    }
    /** Returns the item dimension according to the `rotationType`. */
    getDimension() {
        const rt = this.rotationType;
        switch (rt) {
            case RotationType.WHD:
                return [this.width, this.height, this.depth];
            case RotationType.HWD:
                return [this.height, this.width, this.depth];
            case RotationType.HDW:
                return [this.height, this.depth, this.width];
            case RotationType.DHW:
                return [this.depth, this.height, this.width];
            case RotationType.DWH:
                return [this.depth, this.width, this.height];
            case RotationType.WDH:
                return [this.width, this.depth, this.height];
        }
        throw new Error(String(rt));
    }
    /**
     * Returns the transformation matrix to transform the source entity located
     * with the minimum extension corner of its bounding box in (0, 0, 0) to the
     * final location including the required rotation.
     */
    getTransformation() {
        const [x, y, z] = this.position;
        const rt = this.rotationType;
        if (rt === RotationType.WHD) {
            // width, height, depth
            return Matrix44.translate(x, y, z);
        }
        if (rt === RotationType.HWD) {
            // height, width, depth
            return Matrix44.zRotate(PI_2).matmul(Matrix44.translate(x + this.height, y, z));
        }
        if (rt === RotationType.HDW) {
            // height, depth, width
            return Matrix44.xyzRotate(PI_2, 0, PI_2).matmul(Matrix44.translate(x + this.height, y + this.depth, z));
        }
        if (rt === RotationType.DHW) {
            // depth, height, width
            return Matrix44.yRotate(-PI_2).matmul(Matrix44.translate(x + this.depth, y, z));
        }
        if (rt === RotationType.DWH) {
            // depth, width, height
            return Matrix44.xyzRotate(0, PI_2, PI_2).matmul(Matrix44.translate(x, y, z));
        }
        if (rt === RotationType.WDH) {
            // width, depth, height
            return Matrix44.xRotate(PI_2).matmul(Matrix44.translate(x, y + this.depth, z));
        }
        throw new TypeError(String(rt));
    }
}
/** 2D container item, inherited from `Item`. Has a default depth of 1.0. */
export class FlatItem extends Item {
    constructor(payload, width, height, weight = 0.0) {
        super(payload, width, height, 1.0, weight);
    }
    _updateBbox() {
        const v1 = new Vec2(this._position);
        this._bbox = new BoundingBox2d([v1, v1.add(new Vec2(this.getDimension()))]);
    }
    toString() {
        return (`${String(this.payload)}(${this.width}x${this.height}, ` +
            `weight: ${this.weight}) pos(${String(this.position)}) ` +
            `rt(${this.rotationType}) area(${this.getVolume()})`);
    }
}
export class Bin {
    name;
    width;
    height;
    depth;
    maxWeight;
    items = [];
    constructor(name, width, height, depth, maxWeight = UNLIMITED_WEIGHT) {
        this.name = name;
        this.width = Number(width);
        if (this.width <= 0.0)
            throw new Error("invalid width");
        this.height = Number(height);
        if (this.height <= 0.0)
            throw new Error("invalid height");
        this.depth = Number(depth);
        if (this.depth <= 0.0)
            throw new Error("invalid depth");
        this.maxWeight = Number(maxWeight);
    }
    get length() {
        return this.items.length;
    }
    [Symbol.iterator]() {
        return this.items[Symbol.iterator]();
    }
    /** Returns a copy. */
    copy() {
        const c = Object.create(Object.getPrototypeOf(this));
        Object.assign(c, this);
        c.items = [...this.items];
        return c;
    }
    /** Reset the container to empty state. */
    reset() {
        this.items.length = 0;
    }
    get isEmpty() {
        return this.items.length === 0;
    }
    toString() {
        return (`${String(this.name)}(${this.width.toFixed(3)}x${this.height.toFixed(3)}x${this.depth.toFixed(3)}, ` +
            `max_weight:${this.maxWeight}) ` +
            `vol(${this.getCapacity().toFixed(3)})`);
    }
    putItem(item, pivot) {
        const validItemPosition = item.position;
        item.position = pivot;
        const [x, y, z] = pivot;
        // Try all possible rotations:
        for (const rotationType of this.rotations()) {
            item.rotationType = rotationType;
            const [w, h, d] = item.getDimension();
            if (this.width < x + w || this.height < y + h || this.depth < z + d) {
                continue;
            }
            // new item fits inside the box at the current location and rotation:
            const itemBbox = item.bbox;
            if (!this.items.some((i) => itemBbox.hasIntersection(i.bbox)) &&
                this.getTotalWeight() + item.weight <= this.maxWeight) {
                this.items.push(item);
                return true;
            }
        }
        item.position = validItemPosition;
        return false;
    }
    /** Returns the maximum fill volume of the bin. */
    getCapacity() {
        return this.width * this.height * this.depth;
    }
    /** Returns the total weight of all fitted items. */
    getTotalWeight() {
        let sum = 0.0;
        for (const item of this.items)
            sum += item.weight;
        return sum;
    }
    /** Returns the total volume of all fitted items. */
    getTotalVolume() {
        let sum = 0.0;
        for (const item of this.items)
            sum += item.getVolume();
        return sum;
    }
    /** Return the fill ratio. */
    getFillRatio() {
        const capacity = this.getCapacity();
        if (capacity === 0.0)
            return 0.0; // PORT: ZeroDivisionError -> 0.0
        return this.getTotalVolume() / capacity;
    }
    rotations() {
        return ALL_ROTATIONS;
    }
}
/** 3D container inherited from `Bin`. */
export class Box extends Bin {
}
/** 2D container inherited from `Bin`. */
export class Envelope extends Bin {
    constructor(name, width, height, maxWeight = UNLIMITED_WEIGHT) {
        super(name, width, height, 1.0, maxWeight);
    }
    toString() {
        return (`${String(this.name)}(${this.width.toFixed(3)}x${this.height.toFixed(3)}, ` +
            `max_weight:${this.maxWeight}) ` +
            `area(${this.getCapacity().toFixed(3)})`);
    }
    rotations() {
        return [RotationType.WHD, RotationType.HWD];
    }
}
function _smallerFirst(bins, items, _rng) {
    // SMALLER_FIRST is often very bad! Especially for many in small amounts
    // increasing sizes.
    bins.sort((a, b) => a.getCapacity() - b.getCapacity());
    items.sort((a, b) => a.getVolume() - b.getVolume());
}
function _biggerFirst(bins, items, _rng) {
    // BIGGER_FIRST is the best strategy
    bins.sort((a, b) => b.getCapacity() - a.getCapacity());
    items.sort((a, b) => b.getVolume() - a.getVolume());
}
function _shuffle(bins, items, rng) {
    // Better as SMALLER_FIRST
    rng.shuffle(bins);
    rng.shuffle(items);
}
const PICK_STRATEGY = {
    [PickStrategy.SMALLER_FIRST]: _smallerFirst,
    [PickStrategy.BIGGER_FIRST]: _biggerFirst,
    [PickStrategy.SHUFFLE]: _shuffle,
};
export class AbstractPacker {
    bins = [];
    items = [];
    _initState = true;
    rng;
    constructor(rng = defaultRandom) {
        this.rng = rng;
    }
    /** Copy packer in init state to apply different pack strategies. */
    copy() {
        if (this.isPacked)
            throw new TypeError("cannot copy packed state");
        if (!this.bins.every((box) => box.isEmpty)) {
            throw new TypeError("bins contain data in unpacked state");
        }
        const ctor = this.constructor;
        const packer = new ctor(this.rng);
        packer.bins = this.bins.map((box) => box.copy());
        packer.items = this.items.map((item) => item.copy());
        return packer;
    }
    /** Returns true if packer is packed; each packer can only be used once. */
    get isPacked() {
        return !this._initState;
    }
    /** Returns the unfitted items (alias of `items`). */
    get unfittedItems() {
        return this.items;
    }
    toString() {
        let fill = "";
        if (this.isPacked)
            fill = `, fill ratio: ${this.getFillRatio()}`;
        return `${this.constructor.name}, ${this.bins.length} bins${fill}`;
    }
    /** Append a container. */
    appendBin(box) {
        if (this.isPacked)
            throw new TypeError("cannot append bins to packed state");
        if (!box.isEmpty)
            throw new TypeError("cannot append bins with content");
        this.bins.push(box);
    }
    /** Append an item. */
    appendItem(item) {
        if (this.isPacked)
            throw new TypeError("cannot append items to packed state");
        this.items.push(item);
    }
    /** Return the fill ratio of all bins. */
    getFillRatio() {
        const totalCapacity = this.getCapacity();
        if (totalCapacity === 0.0)
            return 0.0;
        return this.getTotalVolume() / totalCapacity;
    }
    /** Returns the maximum fill volume of all bins. */
    getCapacity() {
        let sum = 0.0;
        for (const box of this.bins)
            sum += box.getCapacity();
        return sum;
    }
    /** Returns the total weight of all fitted items in all bins. */
    getTotalWeight() {
        let sum = 0.0;
        for (const box of this.bins)
            sum += box.getTotalWeight();
        return sum;
    }
    /** Returns the total volume of all fitted items in all bins. */
    getTotalVolume() {
        let sum = 0.0;
        for (const box of this.bins)
            sum += box.getTotalVolume();
        return sum;
    }
    /** Returns the total volume of all unfitted items. */
    getUnfittedVolume() {
        let sum = 0.0;
        for (const item of this.items)
            sum += item.getVolume();
        return sum;
    }
    /** Pack items into bins. Distributes all items across all bins. */
    pack(pick = PickStrategy.BIGGER_FIRST) {
        PICK_STRATEGY[pick](this.bins, this.items, this.rng);
        // items are removed from this.items while packing!
        this._pack(this.bins, [...this.items]);
        // unfitted items remain in this.items
    }
    /** Pack items into bins, removes packed items from this.items! */
    _pack(bins, items) {
        this._initState = false;
        for (const box of bins) {
            for (const item of items) {
                if (this.packToBin(box, item)) {
                    const idx = this.items.indexOf(item);
                    if (idx >= 0)
                        this.items.splice(idx, 1);
                }
            }
        }
        // unfitted items remain in this.items
    }
    packToBin(box, item) {
        if (box.items.length === 0) {
            return box.putItem(item, START_POSITION);
        }
        for (const axis of this._axis()) {
            for (const placedItem of box.items) {
                const [w, h, d] = placedItem.getDimension();
                const [x, y, z] = placedItem.position;
                let pivot;
                if (axis === Axis.WIDTH) {
                    pivot = [x + w, y, z]; // new item right of the placed item
                }
                else if (axis === Axis.HEIGHT) {
                    pivot = [x, y + h, z]; // new item above the placed item
                }
                else if (axis === Axis.DEPTH) {
                    pivot = [x, y, z + d]; // new item on top of the placed item
                }
                else {
                    throw new TypeError(String(axis));
                }
                if (box.putItem(item, pivot))
                    return true;
            }
        }
        return false;
    }
    _axis() {
        return ALL_AXIS;
    }
}
/**
 * Random shuffle packing. Returns a new packer with the best packing result;
 * the input packer is unchanged.
 */
export function shufflePack(packer, attempts) {
    if (attempts < 1)
        throw new Error("expected attempts >= 1");
    let bestRatio = 0.0;
    let bestPacker = packer;
    for (let i = 0; i < attempts; i++) {
        const newPacker = packer.copy();
        newPacker.pack(PickStrategy.SHUFFLE);
        const newRatio = newPacker.getFillRatio();
        if (newRatio > bestRatio) {
            bestRatio = newRatio;
            bestPacker = newPacker;
        }
    }
    return bestPacker;
}
/**
 * Pack a subset of `packer.items`, chosen by an iterable yielding a truthy or
 * falsy value for each item.
 */
export function packItemSubset(packer, picker, strategy = PickStrategy.BIGGER_FIRST) {
    if (packer.isPacked)
        throw new Error("assert packer.is_packed is False");
    const [chosen, rejects] = getItemSubset(packer.items, picker);
    packer.items = chosen;
    packer.pack(strategy); // unfitted items remain in packer.items
    packer.items.push(...rejects); // append rejects as unfitted items
}
/**
 * Returns a subset of `items`, where items are chosen by an iterable yielding a
 * truthy or falsy value for each item.
 */
export function getItemSubset(items, picker) {
    const chosen = [];
    const rejects = [];
    let count = 0;
    const it = picker[Symbol.iterator]();
    for (const item of items) {
        const r = it.next();
        if (r.done)
            break; // zip() stops at the shorter iterable
        count += 1;
        if (r.value)
            chosen.push(item);
        else
            rejects.push(item);
    }
    if (count < items.length) {
        // too few pick values given
        rejects.push(...items.slice(count));
    }
    return [chosen, rejects];
}
export class SubSetEvaluator extends ga.Evaluator {
    packer;
    constructor(packer) {
        super();
        this.packer = packer;
    }
    evaluate(dna) {
        const packer = this.runPacker(dna);
        return packer.getFillRatio();
    }
    runPacker(dna) {
        const packer = this.packer.copy();
        packItemSubset(packer, dna);
        return packer;
    }
}
/** 3D Packer inherited from `AbstractPacker`. */
export class Packer extends AbstractPacker {
    /** Add a 3D `Box` container. */
    addBin(name, width, height, depth, maxWeight = UNLIMITED_WEIGHT) {
        const box = new Box(name, width, height, depth, maxWeight);
        this.appendBin(box);
        return box;
    }
    /** Add a 3D `Item` to pack. */
    addItem(payload, width, height, depth, weight = 0.0) {
        const item = new Item(payload, width, height, depth, weight);
        this.appendItem(item);
        return item;
    }
}
/**
 * 2D Packer inherited from `AbstractPacker`. All containers and items used by
 * this packer must have a depth of 1.
 */
export class FlatPacker extends AbstractPacker {
    /** Add a 2D `Envelope` container. */
    addBin(name, width, height, maxWeight = UNLIMITED_WEIGHT) {
        const envelope = new Envelope(name, width, height, maxWeight);
        this.appendBin(envelope);
        return envelope;
    }
    /** Add a 2D `FlatItem` to pack. */
    addItem(payload, width, height, weight = 0.0) {
        const item = new FlatItem(payload, width, height, weight);
        this.appendItem(item);
        return item;
    }
    _axis() {
        return [Axis.WIDTH, Axis.HEIGHT];
    }
}
export function exportDxf(layout, bins, offset = [1, 0, 0]) {
    const offsetVec = new Vec3(offset);
    let start = new Vec3();
    let index = 0;
    const rgb = [
        colors.RED,
        colors.GREEN,
        colors.BLUE,
        colors.MAGENTA,
        colors.CYAN,
    ];
    for (const box of bins) {
        const m = Matrix44.translate(start.x, start.y, start.z);
        _addFrame(layout, box, "FRAME", m);
        for (const item of box.items) {
            _addMesh(layout, item, "ITEMS", rgb[index], m);
            index += 1;
            if (index >= rgb.length)
                index = 0;
        }
        start = start.add(offsetVec);
    }
}
function _addFrame(layout, box, layer, m) {
    const attribs = { layer };
    const addLine = (v1, v2) => {
        const line = layout.addLine(v1, v2, attribs);
        line.transform(m);
    };
    const [x0, y0, z0] = [0.0, 0.0, 0.0];
    const x1 = Number(box.width);
    const y1 = Number(box.height);
    const z1 = Number(box.depth);
    const corners = [
        [x0, y0],
        [x1, y0],
        [x1, y1],
        [x0, y1],
        [x0, y0],
    ];
    for (let i = 0; i < corners.length - 1; i++) {
        const [sx, sy] = corners[i];
        const [ex, ey] = corners[i + 1];
        addLine([sx, sy, z0], [ex, ey, z0]);
        addLine([sx, sy, z1], [ex, ey, z1]);
    }
    for (const [x, y] of corners.slice(0, -1)) {
        addLine([x, y, z0], [x, y, z1]);
    }
    const text = layout.addText(String(box.name), {
        height: 0.25,
        dxfattribs: attribs,
    });
    text.setPlacement([x0 + 0.25, y1 - 0.5, z1]);
    text.transform(m);
}
function _addMesh(layout, item, layer, color, m) {
    const attribs = { layer, color };
    const mesh = cube(false);
    const [sx, sy, sz] = item.getDimension();
    mesh.scale(sx, sy, sz);
    const [x, y, z] = item.position;
    mesh.translate(x, y, z);
    mesh.renderPolyface(layout, attribs, m);
    const text = layout.addText(String(item.payload), {
        height: 0.25,
        dxfattribs: { layer: "TEXT" },
    });
    let align;
    if (sy > sx) {
        text.dxf.rotation = 90;
        align = TextEntityAlignment.TOP_LEFT;
    }
    else {
        align = TextEntityAlignment.BOTTOM_LEFT;
    }
    text.setPlacement([x + 0.25, y + 0.25, z + sz], null, align);
    text.transform(m);
}
