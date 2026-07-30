// Port of upstream/src/ezdxf/addons/drawing/recorder.py
// Copyright (c) 2023-2024, Manfred Moitzi
// License: MIT License
import { BoundingBox2d, Vec2, } from "../../math/index.js";
import { NumpyPoints2d, EmptyShapeError, } from "../../npshapes.js";
import { take2 } from "../../tools/utils.js";
import { ClippingRect } from "../../tools/clippingPortal.js";
import { BackendInterface } from "./backend.js";
import { Configuration } from "./config.js";
import { BackendProperties } from "./properties.js";
export { BackendProperties };
/** A recorded drawing primitive. */
export class DataRecord {
    propertyHash = "";
    handle = "";
    copyMetaTo(record) {
        record.propertyHash = this.propertyHash;
        record.handle = this.handle;
    }
}
/** n=1 point; n=2 line; n>2 filled polygon. */
export class PointsRecord extends DataRecord {
    points;
    constructor(points) {
        super();
        this.points = points;
    }
    bbox() {
        try {
            return this.points.bbox();
        }
        catch (e) {
            if (!(e instanceof EmptyShapeError))
                throw e;
        }
        return new BoundingBox2d();
    }
    transformInplace(m) {
        this.points.transformInplace(m);
    }
    deepcopy() {
        const r = new PointsRecord(this.points.clone());
        this.copyMetaTo(r);
        return r;
    }
}
export class SolidLinesRecord extends DataRecord {
    lines;
    constructor(lines) {
        super();
        this.lines = lines;
    }
    bbox() {
        try {
            return this.lines.bbox();
        }
        catch (e) {
            if (!(e instanceof EmptyShapeError))
                throw e;
        }
        return new BoundingBox2d();
    }
    transformInplace(m) {
        this.lines.transformInplace(m);
    }
    deepcopy() {
        const r = new SolidLinesRecord(this.lines.clone());
        this.copyMetaTo(r);
        return r;
    }
}
export class PathRecord extends DataRecord {
    path;
    constructor(path) {
        super();
        this.path = path;
    }
    bbox() {
        try {
            return this.path.bbox();
        }
        catch (e) {
            if (!(e instanceof EmptyShapeError))
                throw e;
        }
        return new BoundingBox2d();
    }
    transformInplace(m) {
        this.path.transformInplace(m);
    }
    deepcopy() {
        const r = new PathRecord(this.path.clone());
        this.copyMetaTo(r);
        return r;
    }
}
export class FilledPathsRecord extends DataRecord {
    paths;
    constructor(paths) {
        super();
        this.paths = paths;
    }
    bbox() {
        const bbox = new BoundingBox2d();
        for (const path of this.paths) {
            if (path.length) {
                bbox.extend(path.extents());
            }
        }
        return bbox;
    }
    transformInplace(m) {
        for (const path of this.paths) {
            path.transformInplace(m);
        }
    }
    deepcopy() {
        const r = new FilledPathsRecord(this.paths.map((p) => p.clone()));
        this.copyMetaTo(r);
        return r;
    }
}
export class ImageRecord extends DataRecord {
    boundary;
    imageData;
    constructor(boundary, imageData) {
        super();
        this.boundary = boundary;
        this.imageData = imageData;
    }
    bbox() {
        try {
            return this.boundary.bbox();
        }
        catch (e) {
            if (!(e instanceof EmptyShapeError))
                throw e;
        }
        return new BoundingBox2d();
    }
    transformInplace(m) {
        this.boundary.transformInplace(m);
        this.imageData.transform = this.imageData.transform.mul(m);
    }
    deepcopy() {
        const r = new ImageRecord(this.boundary.clone(), this.imageData);
        this.copyMetaTo(r);
        return r;
    }
}
/** Records the output of the Frontend class. */
export class Recorder extends BackendInterface {
    config = new Configuration();
    background = "#000000";
    records = [];
    properties = new Map();
    /**
     * Returns a Player with the original recordings. Make a copy of this player
     * to protect the original recordings from being modified.
     */
    player() {
        const player = new Player();
        player.config = this.config;
        player.background = this.background;
        player.records = this.records;
        player.properties = this.properties;
        player.hasSharedRecordings = true;
        return player;
    }
    configure(config) {
        this.config = config;
    }
    setBackground(color) {
        this.background = color;
    }
    store(record, properties) {
        // exclude top-level entity handle to reduce the variance:
        const propHash = properties.key4();
        record.propertyHash = propHash;
        record.handle = properties.handle;
        this.records.push(record);
        this.properties.set(propHash, properties);
    }
    drawPoint(pos, properties) {
        this.store(new PointsRecord(new NumpyPoints2d([pos])), properties);
    }
    drawLine(start, end, properties) {
        this.store(new PointsRecord(new NumpyPoints2d([start, end])), properties);
    }
    drawSolidLines(lines, properties) {
        const flat = [];
        for (const [s, e] of lines) {
            flat.push(s, e);
        }
        this.store(new SolidLinesRecord(new NumpyPoints2d(flat)), properties);
    }
    drawPath(path, properties) {
        this.store(new PathRecord(path), properties);
    }
    drawFilledPolygon(points, properties) {
        this.store(new PointsRecord(points), properties);
    }
    drawFilledPaths(paths, properties) {
        const list = [...paths];
        if (list.length === 0) {
            return;
        }
        this.store(new FilledPathsRecord(list), properties);
    }
    drawImage(imageData, properties) {
        // preserve the boundary in image_data in pixel coordinates
        const boundary = imageData.pixelBoundaryPath.clone();
        boundary.transformInplace(imageData.transform);
        this.store(new ImageRecord(boundary, imageData), properties);
    }
    enterEntity(_entity, _properties) { }
    exitEntity(_entity) { }
    clear() {
        throw new Error("NotImplementedError");
    }
    finalize() { }
}
/** The override state for a data record during replay. */
export class Override {
    properties;
    isVisible;
    constructor(properties, isVisible = true) {
        this.properties = properties;
        this.isVisible = isVisible;
    }
}
/** Plays the recordings of the Recorder backend on another backend. */
export class Player {
    config = new Configuration();
    background = "#000000";
    records = [];
    properties = new Map();
    _bbox = new BoundingBox2d();
    hasSharedRecordings = false;
    /** Returns a copy of the player with non-shared recordings. */
    copy() {
        const player = new Player();
        player.config = this.config;
        player.background = this.background;
        // recordings are mutable: transform and crop inplace
        player.records = this.records.map((r) => r.deepcopy());
        // the properties dict may grow, but entries will never be removed:
        player.properties = this.properties;
        player.hasSharedRecordings = false;
        return player;
    }
    /** Yields all recordings as [DataRecord, BackendProperties] tuples. */
    *recordings() {
        const props = this.properties;
        for (const record of this.records) {
            const base = props.get(record.propertyHash);
            const properties = new BackendProperties(base.color, base.lineweight, base.layer, base.pen, record.handle);
            yield [record, properties];
        }
    }
    /**
     * Replay the recording on another backend. The optional `override` function
     * can override the properties and visibility of data records.
     */
    replay(backend, override) {
        backend.configure(this.config);
        backend.setBackground(this.background);
        for (let [record, properties] of this.recordings()) {
            if (override) {
                const state = override(properties);
                if (!state.isVisible) {
                    continue;
                }
                properties = state.properties;
            }
            if (record instanceof PointsRecord) {
                const count = record.points.length;
                if (count === 0) {
                    continue;
                }
                if (count > 2) {
                    backend.drawFilledPolygon(record.points, properties);
                    continue;
                }
                const vertices = record.points.vertices();
                if (vertices.length === 1) {
                    backend.drawPoint(vertices[0], properties);
                }
                else {
                    backend.drawLine(vertices[0], vertices[1], properties);
                }
            }
            else if (record instanceof SolidLinesRecord) {
                backend.drawSolidLines(take2(record.lines.vertices()), properties);
            }
            else if (record instanceof PathRecord) {
                backend.drawPath(record.path, properties);
            }
            else if (record instanceof FilledPathsRecord) {
                backend.drawFilledPaths(record.paths, properties);
            }
            else if (record instanceof ImageRecord) {
                backend.drawImage(record.imageData, properties);
            }
        }
        backend.finalize();
    }
    /** Transforms the recordings inplace by a transformation matrix `m`. */
    transform(m) {
        for (const record of this.records) {
            record.transformInplace(m);
        }
        if (this._bbox.hasData) {
            // works for 90-, 180- and 270-degree rotation
            this._bbox = new BoundingBox2d([
                ...m.fast2dTransform(this._bbox.rectVertices()),
            ]);
        }
    }
    /** Returns the bounding box of all records. */
    bbox() {
        if (!this._bbox.hasData) {
            this.updateBbox();
        }
        return this._bbox;
    }
    updateBbox() {
        const bbox = new BoundingBox2d();
        for (const record of this.records) {
            bbox.extend(record.bbox());
        }
        this._bbox = bbox;
    }
    /** Crop recorded shapes inplace by a rectangle defined by two points. */
    cropRect(p1, p2, distance) {
        const cropRect = new BoundingBox2d([new Vec2(p1), new Vec2(p2)]);
        this.records = cropRecordsRect(this.records, cropRect, distance);
        this._bbox = new BoundingBox2d(); // determine new bounding box on demand
    }
}
/** Crop recorded shapes by a rectangle. */
export function cropRecordsRect(records, cropRect, distance) {
    // an undefined crop box crops nothing:
    if (!cropRect.hasData) {
        return records;
    }
    const cropped = [];
    const size = cropRect.size;
    // a crop box size of zero in any dimension crops everything:
    if (size.x < 1e-12 || size.y < 1e-12) {
        return cropped;
    }
    const clipper = new ClippingRect(cropRect.rectVertices());
    const sortPaths = (npPaths) => {
        const inside = [];
        const crop = [];
        for (const npPath of npPaths) {
            const bbox = new BoundingBox2d(npPath.extents());
            if (!cropRect.hasIntersection(bbox)) {
                // path is complete outside the cropping rectangle
            }
            else if (cropRect.inside(bbox.extmin) && cropRect.inside(bbox.extmax)) {
                inside.push(npPath);
            }
            else {
                crop.push(npPath);
            }
        }
        return [crop, inside];
    };
    for (const record of records) {
        const recordBox = record.bbox();
        if (!cropRect.hasIntersection(recordBox)) {
            // record is complete outside the cropping rectangle
            continue;
        }
        if (cropRect.inside(recordBox.extmin) &&
            cropRect.inside(recordBox.extmax)) {
            // record is complete inside the cropping rectangle
            cropped.push(record);
            continue;
        }
        if (record instanceof FilledPathsRecord) {
            const [pathsToCrop, inside] = sortPaths(record.paths);
            const croppedPaths = [
                ...clipper.clipFilledPaths(pathsToCrop, distance),
                ...inside,
            ];
            if (croppedPaths.length) {
                record.paths = croppedPaths;
                cropped.push(record);
            }
        }
        else if (record instanceof PathRecord) {
            // could be split into multiple parts
            for (const p of clipper.clipPaths([record.path], distance)) {
                const pathRecord = new PathRecord(p);
                pathRecord.propertyHash = record.propertyHash;
                pathRecord.handle = record.handle;
                cropped.push(pathRecord);
            }
        }
        else if (record instanceof PointsRecord) {
            const count = record.points.length;
            if (count === 1) {
                cropped.push(record);
            }
            else if (count === 2) {
                const [s, e] = record.points.vertices();
                for (const segment of clipper.clipLine(s, e)) {
                    if (!segment)
                        continue;
                    const r = new PointsRecord(new NumpyPoints2d(segment));
                    r.propertyHash = record.propertyHash;
                    r.handle = record.handle;
                    cropped.push(r);
                }
            }
            else {
                for (const polygon of clipper.clipPolygon(record.points)) {
                    if (!polygon.length)
                        continue;
                    const r = new PointsRecord(polygon);
                    r.propertyHash = record.propertyHash;
                    r.handle = record.handle;
                    cropped.push(r);
                }
            }
        }
        else if (record instanceof SolidLinesRecord) {
            const points = [];
            for (const [s, e] of take2(record.lines.vertices())) {
                for (const segment of clipper.clipLine(s, e)) {
                    points.push(...segment);
                }
            }
            record.lines = new NumpyPoints2d(points);
            cropped.push(record);
        }
        else if (record instanceof ImageRecord) {
            // TODO: Image cropping not supported
        }
        else {
            throw new Error("invalid record type");
        }
    }
    return cropped;
}
