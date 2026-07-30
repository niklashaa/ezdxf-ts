// Port of upstream/src/ezdxf/npshapes.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// PORT SCOPE / DEVIATIONS
// -----------------------
// Upstream stores the path control vertices/commands in numpy ndarrays for a
// compact, vectorized representation. Here they are plain `number[][]` (a list
// of `[x, y]` pairs) and `number[]` (Command codes). The public surface and the
// inplace-mutation semantics (transform/reverse/extend mutate `this`) are kept
// exactly — this class is deliberately NOT a drop-in for `ezdxf.path.Path`, same
// as upstream. Build paths with `Path` and convert via `new NumpyPath2d(path)`.
//
// `GlyphPath` (see fonts/glyphs.ts) is a type alias of `NumpyPath2d`.
//
// Not ported: `NumpyPoints3d`/`NumpyShape3d` (unused by the fonts stack),
// `to_qpainter_path`/`to_matplotlib_path` (GUI addons — deferred).
import { Vec2, Vec3, BoundingBox2d, hasClockwiseOrientation as hasClockwiseOrientationVertices, Bezier3P, Bezier4P, } from "./math/index.js";
import { Path, Command, LineTo, MoveTo, Curve3To, Curve4To, } from "./path/index.js";
import { makePolygonStructure, windingDeconstruction, } from "./path/nesting.js";
const CMD_MOVE_TO = Command.MOVE_TO;
const CMD_LINE_TO = Command.LINE_TO;
const CMD_CURVE3_TO = Command.CURVE3_TO;
const CMD_CURVE4_TO = Command.CURVE4_TO;
export class NumpyShapesException extends Error {
}
export class EmptyShapeError extends NumpyShapesException {
}
/**
 * Represents a 2D path; the control vertices and commands are stored as flat
 * arrays. Cannot build paths from scratch (not a drop-in replacement for
 * {@link Path}). Transform/reverse/extend are done inplace.
 */
export class NumpyPath2d {
    // list of [x, y] pairs
    _vertices;
    _commands;
    constructor(path) {
        if (path === null) {
            this._vertices = [];
            this._commands = [];
            return;
        }
        let vertices = path.controlVertices().map((v) => [v.x, v.y]);
        if (vertices.length === 0) {
            // control_vertices() does not return the start point of empty paths
            try {
                const s = path.start;
                vertices = [[s.x, s.y]];
            }
            catch {
                vertices = [];
            }
        }
        this._vertices = vertices;
        this._commands = [...path.commandCodes()];
    }
    // --- NumpyShape2d surface ---------------------------------------------------
    /** Returns the extents of the bounding box as tuple `[extmin, extmax]`. */
    extents() {
        const v = this._vertices;
        if (v.length > 0) {
            let minX = Infinity;
            let minY = Infinity;
            let maxX = -Infinity;
            let maxY = -Infinity;
            for (const [x, y] of v) {
                if (x < minX)
                    minX = x;
                if (y < minY)
                    minY = y;
                if (x > maxX)
                    maxX = x;
                if (y > maxY)
                    maxY = y;
            }
            return [new Vec2(minX, minY), new Vec2(maxX, maxY)];
        }
        throw new EmptyShapeError("empty shape has no extends");
    }
    npVertices() {
        return this._vertices;
    }
    /** Transforms the vertices of the shape inplace. */
    transformInplace(m) {
        const v = this._vertices;
        if (v.length === 0) {
            return;
        }
        m.transformArrayInplace(v, 2);
    }
    /** Returns the shape vertices as list of {@link Vec2}. */
    vertices() {
        return this._vertices.map((v) => new Vec2(v[0], v[1]));
    }
    /** Returns the shape vertices as list of 2-tuples. */
    toTuples() {
        return this._vertices.map((v) => [v[0], v[1]]);
    }
    /** Returns the shape vertices as list of lists. */
    toList() {
        return this._vertices.map((v) => [v[0], v[1]]);
    }
    /** Returns the bounding box of all vertices. */
    bbox() {
        return new BoundingBox2d(this.extents());
    }
    // --- NumpyPath2d surface ----------------------------------------------------
    get length() {
        return this._commands.length;
    }
    /** Returns the start point as {@link Vec2}. */
    get start() {
        const v = this._vertices[0];
        if (v === undefined) {
            throw new RangeError("empty path has no start point");
        }
        return new Vec2(v[0], v[1]);
    }
    /** Returns the end point as {@link Vec2}. */
    get end() {
        const v = this._vertices[this._vertices.length - 1];
        if (v === undefined) {
            throw new RangeError("empty path has no end point");
        }
        return new Vec2(v[0], v[1]);
    }
    controlVertices() {
        return this.vertices();
    }
    clone() {
        const clone = new NumpyPath2d(null);
        clone._commands = this._commands.slice();
        clone._vertices = this._vertices.map((v) => v.slice());
        return clone;
    }
    /** Internal API. */
    commandCodes() {
        return this._commands.slice();
    }
    *commands() {
        const vertices = this.vertices();
        let index = 1;
        for (const cmd of this._commands) {
            if (cmd === CMD_LINE_TO) {
                yield new LineTo(vertices[index]);
                index += 1;
            }
            else if (cmd === CMD_CURVE3_TO) {
                yield new Curve3To(vertices[index + 1], vertices[index]);
                index += 2;
            }
            else if (cmd === CMD_CURVE4_TO) {
                yield new Curve4To(vertices[index + 2], vertices[index], vertices[index + 1]);
                index += 3;
            }
            else if (cmd === CMD_MOVE_TO) {
                yield new MoveTo(vertices[index]);
                index += 1;
            }
        }
    }
    /** Returns a new {@link Path} instance. */
    toPath() {
        const vertices = this._vertices.map((v) => new Vec3(v[0], v[1], 0));
        const commands = this._commands.map((c) => c);
        return Path.fromVerticesAndCommands(vertices, commands);
    }
    static fromVertices(verticesIn, close = false) {
        const newPath = new NumpyPath2d(null);
        const vertices = [...verticesIn];
        if (vertices.length === 0) {
            return newPath;
        }
        if (close && !vertices[0].isclose(vertices[vertices.length - 1])) {
            vertices.push(vertices[0]);
        }
        newPath._vertices = vertices.map((v) => [v.x, v.y]);
        newPath._commands = new Array(vertices.length - 1).fill(CMD_LINE_TO);
        return newPath;
    }
    /** Returns `true` if the path contains multiple sub-paths. */
    get hasSubPaths() {
        return this._commands.includes(CMD_MOVE_TO);
    }
    /** Returns `true` if the start point is close to the end point. */
    get isClosed() {
        if (this._vertices.length > 1) {
            return this.start.isclose(this.end);
        }
        return false;
    }
    /** Returns `true` if the path has any line segments. */
    get hasLines() {
        return this._commands.includes(CMD_LINE_TO);
    }
    /** Returns `true` if the path has any curve segments. */
    get hasCurves() {
        return (this._commands.includes(CMD_CURVE3_TO) ||
            this._commands.includes(CMD_CURVE4_TO));
    }
    /** Yields all sub-paths as Single-Path objects. */
    subPaths() {
        const commands = this._commands;
        if (commands.length === 0) {
            return [];
        }
        if (!commands.includes(CMD_MOVE_TO)) {
            return [this];
        }
        const subPathsList = [];
        const vertices = this._vertices;
        let vtxStartIndex = 0;
        let vtxIndex = 0;
        let cmdStartIndex = 0;
        let cmdIndex = 0;
        const appendSubPath = () => {
            const s = new NumpyPath2d(null);
            s._vertices = vertices.slice(vtxStartIndex, vtxIndex + 1);
            s._commands = commands.slice(cmdStartIndex, cmdIndex);
            subPathsList.push(s);
        };
        for (const cmd of commands) {
            if (cmd === CMD_LINE_TO) {
                vtxIndex += 1;
            }
            else if (cmd === CMD_CURVE3_TO) {
                vtxIndex += 2;
            }
            else if (cmd === CMD_CURVE4_TO) {
                vtxIndex += 3;
            }
            else if (cmd === CMD_MOVE_TO) {
                appendSubPath();
                vtxIndex += 1;
                vtxStartIndex = vtxIndex;
                cmdStartIndex = cmdIndex + 1;
            }
            cmdIndex += 1;
        }
        if (commands[commands.length - 1] !== CMD_MOVE_TO) {
            appendSubPath();
        }
        return subPathsList;
    }
    /** Returns `true` if 2D path has clockwise orientation. */
    hasClockwiseOrientation() {
        if (this.hasSubPaths) {
            throw new TypeError("can't detect orientation of a multi-path object");
        }
        return hasClockwiseOrientationVertices(this.vertices());
    }
    /** Reverse path orientation inplace. */
    reverse() {
        const commands = this._commands;
        if (commands.length === 0) {
            return this;
        }
        if (commands[commands.length - 1] === CMD_MOVE_TO) {
            // The last move_to becomes the first move_to; a leading move_to just
            // moves the start point and can be removed.
            this._commands = commands.slice(0, -1).reverse();
            this._vertices = this._vertices.slice(0, -1).reverse();
        }
        else {
            this._commands = commands.slice().reverse();
            this._vertices = this._vertices.slice().reverse();
        }
        return this;
    }
    /** Apply clockwise orientation inplace. */
    clockwise() {
        if (!this.hasClockwiseOrientation()) {
            this.reverse();
        }
        return this;
    }
    /** Apply counter-clockwise orientation inplace. */
    counterClockwise() {
        if (this.hasClockwiseOrientation()) {
            this.reverse();
        }
        return this;
    }
    /** Flatten path to vertices as {@link Vec2} instances. */
    *flattening(distance, segments = 4) {
        if (this._commands.length === 0) {
            return;
        }
        const vertices = this.vertices();
        let start = vertices[0];
        yield start;
        let index = 1;
        for (const cmd of this._commands) {
            let endLocation;
            if (cmd === CMD_LINE_TO || cmd === CMD_MOVE_TO) {
                endLocation = vertices[index];
                index += 1;
                yield endLocation;
            }
            else if (cmd === CMD_CURVE3_TO) {
                const ctrl = vertices[index];
                endLocation = vertices[index + 1];
                index += 2;
                const pts = new Bezier3P([start, ctrl, endLocation]).flattening(distance, segments);
                let first = true;
                for (const p of pts) {
                    if (first) {
                        first = false;
                        continue;
                    }
                    yield new Vec2(p);
                }
            }
            else if (cmd === CMD_CURVE4_TO) {
                const ctrl1 = vertices[index];
                const ctrl2 = vertices[index + 1];
                endLocation = vertices[index + 2];
                index += 3;
                const pts = new Bezier4P([
                    start,
                    ctrl1,
                    ctrl2,
                    endLocation,
                ]).flattening(distance, segments);
                let first = true;
                for (const p of pts) {
                    if (first) {
                        first = false;
                        continue;
                    }
                    yield new Vec2(p);
                }
            }
            else {
                throw new Error(`Invalid command: ${cmd}`);
            }
            start = endLocation;
        }
    }
    /**
     * Extend an existing path by appending additional paths. The paths are
     * connected by MOVE_TO commands if the end- and start point of sequential
     * paths are not coincident (multi-path).
     */
    extend(pathsIn) {
        if (pathsIn.length === 0) {
            return;
        }
        let paths = pathsIn;
        let first;
        if (this._commands.length === 0) {
            first = paths[0];
            paths = paths.slice(1);
        }
        else {
            first = this;
        }
        const vertices = [first._vertices];
        const commands = [first._commands];
        let end = first.end;
        for (const nextPath of paths) {
            if (nextPath._commands.length === 0) {
                continue;
            }
            if (!end.isclose(nextPath.start)) {
                commands.push([CMD_MOVE_TO]);
                vertices.push(nextPath._vertices);
            }
            else {
                vertices.push(nextPath._vertices.slice(1));
            }
            end = nextPath.end;
            commands.push(nextPath._commands);
        }
        this._vertices = [].concat(...vertices);
        this._commands = [].concat(...commands);
    }
    /**
     * Returns a new path of concatenated paths. The paths are connected by
     * MOVE_TO commands if the end- and start point of sequential paths are not
     * coincident (multi-path).
     */
    static concatenate(paths) {
        if (paths.length === 0) {
            return new NumpyPath2d(null);
        }
        const first = paths[0].clone();
        first.extend(paths.slice(1));
        return first;
    }
}
/** Represents an array of 2D points. */
export class NumpyPoints2d {
    _vertices;
    constructor(points) {
        this._vertices = [];
        if (points) {
            this._vertices = [...points].map((v) => [v.x, v.y]);
        }
    }
    extents() {
        const v = this._vertices;
        if (v.length === 0) {
            throw new EmptyShapeError("empty shape has no extends");
        }
        let minX = Infinity;
        let minY = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        for (const [x, y] of v) {
            if (x < minX)
                minX = x;
            if (y < minY)
                minY = y;
            if (x > maxX)
                maxX = x;
            if (y > maxY)
                maxY = y;
        }
        return [new Vec2(minX, minY), new Vec2(maxX, maxY)];
    }
    npVertices() {
        return this._vertices;
    }
    transformInplace(m) {
        if (this._vertices.length === 0) {
            return;
        }
        m.transformArrayInplace(this._vertices, 2);
    }
    vertices() {
        return this._vertices.map((v) => new Vec2(v[0], v[1]));
    }
    toTuples() {
        return this._vertices.map((v) => [v[0], v[1]]);
    }
    toList() {
        return this._vertices.map((v) => [v[0], v[1]]);
    }
    bbox() {
        return new BoundingBox2d(this.extents());
    }
    clone() {
        const clone = new NumpyPoints2d(null);
        clone._vertices = this._vertices.map((v) => v.slice());
        return clone;
    }
    get length() {
        return this._vertices.length;
    }
}
/** Represents an array of 3D points. */
export class NumpyPoints3d {
    _vertices;
    constructor(points) {
        this._vertices = [];
        if (points) {
            this._vertices = [...points].map((v) => {
                const p = new Vec3(v);
                return [p.x, p.y, p.z];
            });
        }
    }
    extents() {
        const v = this._vertices;
        if (v.length === 0) {
            throw new EmptyShapeError("empty shape has no extends");
        }
        let minX = Infinity;
        let minY = Infinity;
        let minZ = Infinity;
        let maxX = -Infinity;
        let maxY = -Infinity;
        let maxZ = -Infinity;
        for (const [x, y, z] of v) {
            if (x < minX)
                minX = x;
            if (y < minY)
                minY = y;
            if (z < minZ)
                minZ = z;
            if (x > maxX)
                maxX = x;
            if (y > maxY)
                maxY = y;
            if (z > maxZ)
                maxZ = z;
        }
        return [new Vec3(minX, minY, minZ), new Vec3(maxX, maxY, maxZ)];
    }
    npVertices() {
        return this._vertices;
    }
    transformInplace(m) {
        if (this._vertices.length === 0) {
            return;
        }
        m.transformArrayInplace(this._vertices, 3);
    }
    vertices() {
        return this._vertices.map((v) => new Vec3(v[0], v[1], v[2]));
    }
    clone() {
        const clone = new NumpyPoints3d(null);
        clone._vertices = this._vertices.map((v) => v.slice());
        return clone;
    }
    get length() {
        return this._vertices.length;
    }
}
export function singlePaths(paths) {
    const out = [];
    for (const p of paths) {
        const sub = p.subPaths();
        if (sub.length) {
            out.push(...sub);
        }
    }
    return out;
}
/**
 * Returns a new list of paths, with outer paths oriented counter-clockwise and
 * holes oriented clockwise.
 */
export function orientPaths(paths) {
    const subPathsList = singlePaths(paths);
    if (subPathsList.length < 2) {
        return paths;
    }
    // PORT: nesting's SupportsBoundingBox expects a 3D BoundingBox; NumpyPath2d
    // yields a BoundingBox2d, which is structurally compatible for the 2D nesting
    // logic. Bridge the type via SupportsBoundingBox and cast the results back.
    const polygons = makePolygonStructure(subPathsList);
    const [outerPathsRaw, holesRaw] = windingDeconstruction(polygons);
    const outerPaths = outerPathsRaw;
    const holes = holesRaw;
    for (const p of outerPaths) {
        p.counterClockwise();
    }
    for (const p of holes) {
        p.clockwise();
    }
    return outerPaths.concat(holes);
}
