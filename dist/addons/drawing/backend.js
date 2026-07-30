// Port of upstream/src/ezdxf/addons/drawing/backend.py
// Copyright (c) 2020-2023, Matthew Broadway
// License: MIT License
import { Matrix44 } from "../../math/index.js";
import { NumpyPath2d, NumpyPoints2d, singlePaths, } from "../../npshapes.js";
import { makePolygonStructure, windingDeconstruction } from "../../path/nesting.js";
import { Configuration } from "./config.js";
export const BkPath2d = NumpyPath2d;
export const BkPoints2d = NumpyPoints2d;
// PORT: upstream mutates a module-level list at index 13 (image height). Here
// `flipMatrix()` builds a fresh array instead, to avoid shared mutable state
// across concurrent image draws (identical result).
/** Image data. */
export class ImageData {
    image;
    transform;
    pixelBoundaryPath;
    useClippingBoundary;
    removeOutside;
    constructor(args) {
        this.image = args.image;
        this.transform = args.transform;
        this.pixelBoundaryPath = args.pixelBoundaryPath;
        this.useClippingBoundary = args.useClippingBoundary ?? false;
        this.removeOutside = args.removeOutside ?? true;
    }
    /** Returns the image size as tuple [width, height]. */
    imageSize() {
        const [imageHeight, imageWidth] = this.image.shape;
        return [imageWidth, imageHeight];
    }
    /**
     * Returns the transformation matrix to align the image coordinate system
     * with the WCS.
     */
    flipMatrix() {
        const [, imageHeight] = this.imageSize();
        // index 13: image height
        return new Matrix44([
            1.0, 0.0, 0.0, 0.0,
            0.0, -1.0, 0.0, 0.0,
            0.0, 0.0, 1.0, 0.0,
            0.0, imageHeight, 0.0, 1.0,
        ]);
    }
}
/** Public interface for 2D rendering backends. */
export class BackendInterface {
}
/** Abstract base backend with default implementations. */
export class Backend extends BackendInterface {
    entityStack = [];
    config = new Configuration();
    configure(config) {
        this.config = config;
    }
    enterEntity(entity, properties) {
        this.entityStack.push([entity, properties]);
    }
    exitEntity(entity) {
        const popped = this.entityStack.pop();
        if (!popped || popped[0] !== entity) {
            throw new Error("entity stack mismatch");
        }
    }
    /** Obtain the current entity being drawn. */
    get currentEntity() {
        return this.entityStack.length
            ? this.entityStack[this.entityStack.length - 1][0]
            : null;
    }
    /** Fast method to draw a bunch of solid lines with the same properties. */
    drawSolidLines(lines, properties) {
        for (const [s, e] of lines) {
            if (e.isclose(s)) {
                this.drawPoint(s, properties);
            }
            else {
                this.drawLine(s, e, properties);
            }
        }
    }
    /**
     * Draw an outline path. Fall-back implementation which approximates Bezier
     * curves by flattening as line segments.
     */
    drawPath(path, properties) {
        if (path.length) {
            const vertices = path.flattening(this.config.maxFlatteningDistance);
            let prev;
            for (const vertex of vertices) {
                if (prev !== undefined) {
                    this.drawLine(prev, vertex, properties);
                }
                prev = vertex;
            }
        }
    }
    /** Draw multiple filled paths. Default: draw all paths as filled polygons. */
    drawFilledPaths(paths, properties) {
        for (const path of paths) {
            this.drawFilledPolygon(new NumpyPoints2d(path.flattening(this.config.maxFlatteningDistance)), properties);
        }
    }
    finalize() { }
}
/**
 * Separate paths into exterior paths and holes. Exterior paths are oriented
 * counter-clockwise, holes are oriented clockwise.
 */
export function orientedPaths(paths) {
    // PORT: nesting expects SupportsBoundingBox; NumpyPath2d provides extents().
    const polygons = makePolygonStructure(singlePaths(paths));
    const [externalPaths, holes] = windingDeconstruction(polygons);
    for (const p of externalPaths) {
        p.counterClockwise();
    }
    for (const p of holes) {
        p.clockwise();
    }
    return [externalPaths, holes];
}
