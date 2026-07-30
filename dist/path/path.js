// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
// Port of ezdxf/path/path.py
import { Vec3, NULLVEC, Bezier3P, Bezier4P, hasClockwiseOrientation, BoundingBox, } from "../math/index.js";
import { Command, LineTo, MoveTo, Curve3To, Curve4To, } from "./commands.js";
export const MAX_DISTANCE = 0.01;
export const MIN_SEGMENTS = 4;
export const G1_TOL = 1e-4;
export class Path {
    // stores all command vertices in a contiguous list:
    _vertices;
    // start index of each command
    _startIndex = [];
    _commands = [];
    _hasSubPaths = false;
    // should be immutable data!
    _userData = null;
    constructor(start = NULLVEC) {
        this._vertices = [new Vec3(start)];
    }
    /** Create path instances from a list of vertices and a list of commands. */
    static fromVerticesAndCommands(vertices, commandCodes, userData = null) {
        // Used for fast conversion from NumpyPath2d to Path.
        const newPath = new Path();
        if (vertices.length === 0) {
            return newPath;
        }
        newPath._vertices = vertices;
        newPath._commands = commandCodes;
        newPath._startIndex = makeVertexIndex(commandCodes);
        newPath._hasSubPaths = commandCodes.some((cmd) => cmd === Command.MOVE_TO);
        newPath._userData = userData;
        return newPath;
    }
    /** Returns a new transformed path. */
    transform(m) {
        const newPath = this.clone();
        newPath._vertices = [...m.transformVertices(this._vertices)];
        return newPath;
    }
    /** Returns the bounding box of all control vertices. */
    bbox() {
        return new BoundingBox(this.controlVertices());
    }
    /** Returns count of path elements. */
    get length() {
        return this._commands.length;
    }
    /** Returns the path element at given index, slicing is not supported. */
    at(item) {
        const cmd = this._commands[item];
        const index = this._startIndex[item];
        const vertices = this._vertices;
        if (cmd === Command.MOVE_TO) {
            return new MoveTo(vertices[index]);
        }
        if (cmd === Command.LINE_TO) {
            return new LineTo(vertices[index]);
        }
        if (cmd === Command.CURVE3_TO) {
            // end, ctrl
            return new Curve3To(vertices[index + 1], vertices[index]);
        }
        if (cmd === Command.CURVE4_TO) {
            // end, ctrl1, ctrl2
            return new Curve4To(vertices[index + 2], vertices[index], vertices[index + 1]);
        }
        throw new Error(`Invalid command: ${cmd}`);
    }
    *[Symbol.iterator]() {
        for (let i = 0; i < this._commands.length; i++) {
            yield this.at(i);
        }
    }
    /** Returns all path elements as list. */
    commands() {
        return [...this];
    }
    /** Returns a new copy of Path with shared immutable data. */
    clone() {
        const copy = new Path();
        // vertices itself are immutable - no copying required
        copy._vertices = this._vertices.slice();
        this._copyProperties(copy);
        return copy;
    }
    _copyProperties(clone) {
        clone._commands = this._commands.slice();
        clone._startIndex = this._startIndex.slice();
        clone._hasSubPaths = this._hasSubPaths;
        // copy by reference: user data should be immutable data!
        clone._userData = this._userData;
    }
    /**
     * Attach arbitrary user data to a Path object. The user data is copied by
     * reference, no deep copy is applied.
     */
    get userData() {
        return this._userData;
    }
    set userData(data) {
        this._userData = data;
    }
    /** Path start point, resetting the start point of an empty path is possible. */
    get start() {
        return this._vertices[0];
    }
    set start(location) {
        if (this._commands.length) {
            throw new Error("Requires an empty path.");
        }
        this._vertices[0] = new Vec3(location);
    }
    /** Path end point. */
    get end() {
        return this._vertices[this._vertices.length - 1];
    }
    /** Returns all path control vertices in consecutive order. */
    controlVertices() {
        if (this._commands.length) {
            return [...this._vertices];
        }
        return [];
    }
    /** Internal API. */
    commandCodes() {
        return [...this._commands];
    }
    /** Returns true if the start point is close to the end point. */
    get isClosed() {
        const vertices = this._vertices;
        if (vertices.length > 1) {
            return vertices[0].isclose(vertices[vertices.length - 1]);
        }
        return false;
    }
    /** Returns true if the path has any line segments. */
    get hasLines() {
        return this._commands.includes(Command.LINE_TO);
    }
    /** Returns true if the path has any curve segments. */
    get hasCurves() {
        return (this._commands.includes(Command.CURVE4_TO) ||
            this._commands.includes(Command.CURVE3_TO));
    }
    /** Returns true if the path is a Multi-Path object with multiple sub-paths. */
    get hasSubPaths() {
        return this._hasSubPaths;
    }
    /**
     * Returns true if 2D path has clockwise orientation, ignores z-axis of all
     * control vertices.
     *
     * @throws Error can't detect orientation of a Multi-Path object
     */
    hasClockwiseOrientation() {
        if (this.hasSubPaths) {
            throw new TypeError("can't detect orientation of a multi-path object");
        }
        return hasClockwiseOrientation(this._vertices);
    }
    /** Append a single path element. */
    appendPathElement(cmd) {
        const t = cmd.type;
        if (t === Command.LINE_TO) {
            this.lineTo(cmd.end);
        }
        else if (t === Command.MOVE_TO) {
            this.moveTo(cmd.end);
        }
        else if (t === Command.CURVE3_TO) {
            this.curve3To(cmd.end, cmd.ctrl);
        }
        else if (t === Command.CURVE4_TO) {
            this.curve4To(cmd.end, cmd.ctrl1, cmd.ctrl2);
        }
        else {
            throw new Error(`Invalid command: ${t}`);
        }
    }
    /** Add a line from actual path end point to `location`. */
    lineTo(location) {
        this._commands.push(Command.LINE_TO);
        this._startIndex.push(this._vertices.length);
        this._vertices.push(new Vec3(location));
    }
    /**
     * Start a new sub-path at `location`. This creates a gap between the current
     * end-point and the start-point of the new sub-path. This converts the
     * instance into a Multi-Path object.
     *
     * If the move_to command is the first command, the start point of the path
     * will be reset to `location`.
     */
    moveTo(location) {
        const commands = this._commands;
        if (commands.length === 0) {
            this._vertices[0] = new Vec3(location);
            return;
        }
        this._hasSubPaths = true;
        if (commands[commands.length - 1] === Command.MOVE_TO) {
            // replace last move to command
            commands.pop();
            this._vertices.pop();
            this._startIndex.pop();
        }
        commands.push(Command.MOVE_TO);
        this._startIndex.push(this._vertices.length);
        this._vertices.push(new Vec3(location));
    }
    /**
     * Add a quadratic Bézier-curve from actual path end point to `location`,
     * `ctrl` is the control point for the quadratic Bézier-curve.
     */
    curve3To(location, ctrl) {
        this._commands.push(Command.CURVE3_TO);
        this._startIndex.push(this._vertices.length);
        this._vertices.push(new Vec3(ctrl), new Vec3(location));
    }
    /**
     * Add a cubic Bézier-curve from actual path end point to `location`, `ctrl1`
     * and `ctrl2` are the control points for the cubic Bézier-curve.
     */
    curve4To(location, ctrl1, ctrl2) {
        this._commands.push(Command.CURVE4_TO);
        this._startIndex.push(this._vertices.length);
        this._vertices.push(new Vec3(ctrl1), new Vec3(ctrl2), new Vec3(location));
    }
    /** Close path by adding a line segment from the end point to the start point. */
    close() {
        if (!this.isClosed) {
            this.lineTo(this.start);
        }
    }
    /**
     * Close last sub-path by adding a line segment from the end point to the
     * start point of the last sub-path. Behaves like close() for Single-Path
     * instances.
     */
    closeSubPath() {
        if (this.hasSubPaths) {
            const startPoint = this._startOfLastSubPath();
            if (startPoint === null) {
                throw new Error("internal error: required MOVE_TO command not found");
            }
            if (!this.end.isclose(startPoint)) {
                this.lineTo(startPoint);
            }
        }
        else {
            this.close();
        }
    }
    _startOfLastSubPath() {
        const moveTo = Command.MOVE_TO;
        const commands = this._commands;
        let index = commands.length - 1;
        // The first command at index 0 is never MOVE_TO!
        while (index > 0) {
            if (commands[index] === moveTo) {
                return this._vertices[this._startIndex[index]];
            }
            index -= 1;
        }
        return null;
    }
    /** Returns a new Path with reversed commands and control vertices. */
    reversed() {
        const path = this.clone();
        if (!path._commands.length) {
            return path;
        }
        if (path._commands[path._commands.length - 1] === Command.MOVE_TO) {
            // The last move_to will become the first move_to.
            // A move_to as first command just moves the start point and can be
            // removed! There are never two consecutive MOVE_TO commands in a Path!
            path._commands.pop();
            path._vertices.pop();
            path._startIndex.pop();
            // is still a multi-path?
            path._hasSubPaths = path._commands.some((cmd) => cmd === Command.MOVE_TO);
        }
        path._commands.reverse();
        path._vertices.reverse();
        path._startIndex = makeVertexIndex(path._commands);
        return path;
    }
    /**
     * Returns new Path in clockwise orientation.
     *
     * @throws Error can't detect orientation of a Multi-Path object
     */
    clockwise() {
        if (this.hasClockwiseOrientation()) {
            return this.clone();
        }
        return this.reversed();
    }
    /**
     * Returns new Path in counter-clockwise orientation.
     *
     * @throws Error can't detect orientation of a Multi-Path object
     */
    counterClockwise() {
        if (this.hasClockwiseOrientation()) {
            return this.reversed();
        }
        return this.clone();
    }
    /**
     * Approximate path by vertices, `segments` is the count of approximation
     * segments for each Bézier curve.
     *
     * Does not yield any vertices for empty paths, where only a start point is
     * present!
     */
    approximate(segments = 20) {
        const curve3 = (p0, p1, p2) => new Bezier3P([p0, p1, p2]).approximate(segments);
        const curve4 = (p0, p1, p2, p3) => new Bezier4P([p0, p1, p2, p3]).approximate(segments);
        return this._approximate(curve3, curve4);
    }
    /**
     * Approximate path by vertices and use adaptive recursive flattening to
     * approximate Bézier curves. The argument `segments` is the minimum count of
     * approximation segments for each curve.
     *
     * Does not yield any vertices for empty paths, where only a start point is
     * present!
     */
    flattening(distance, segments = 4) {
        const curve3 = (p0, p1, p2) => {
            if (distance === 0.0) {
                throw new Error("invalid max distance: 0.0");
            }
            return new Bezier3P([p0, p1, p2]).flattening(distance, segments);
        };
        const curve4 = (p0, p1, p2, p3) => {
            if (distance === 0.0) {
                throw new Error("invalid max distance: 0.0");
            }
            return new Bezier4P([p0, p1, p2, p3]).flattening(distance, segments);
        };
        return this._approximate(curve3, curve4);
    }
    *_approximate(curve3, curve4) {
        if (!this._commands.length) {
            return;
        }
        let start = this._vertices[0];
        yield start;
        const vertices = this._vertices;
        for (let i = 0; i < this._commands.length; i++) {
            const si = this._startIndex[i];
            const cmd = this._commands[i];
            let endLocation;
            if (cmd === Command.LINE_TO || cmd === Command.MOVE_TO) {
                endLocation = vertices[si];
                yield endLocation;
            }
            else if (cmd === Command.CURVE3_TO) {
                const ctrl = vertices[si];
                endLocation = vertices[si + 1];
                const pts = curve3(start, ctrl, endLocation);
                pts.next(); // skip first vertex
                for (let r = pts.next(); !r.done; r = pts.next()) {
                    yield r.value;
                }
            }
            else if (cmd === Command.CURVE4_TO) {
                const ctrl1 = vertices[si];
                const ctrl2 = vertices[si + 1];
                endLocation = vertices[si + 2];
                const pts = curve4(start, ctrl1, ctrl2, endLocation);
                pts.next(); // skip first vertex
                for (let r = pts.next(); !r.done; r = pts.next()) {
                    yield r.value;
                }
            }
            else {
                throw new Error(`Invalid command: ${cmd}`);
            }
            start = endLocation;
        }
    }
    /** Transform path from given `ocs` to WCS coordinates inplace. */
    toWcs(ocs, elevation) {
        this._vertices = this._vertices.map((v) => ocs.toWcs(v.replace(undefined, undefined, elevation)));
    }
    /** Yield all sub-paths as Single-Path objects. */
    *subPaths() {
        let path = new Path(this.start);
        path._userData = this._userData;
        const moveTo = Command.MOVE_TO;
        for (const cmd of this.commands()) {
            if (cmd.type === moveTo) {
                yield path;
                path = new Path(cmd.end);
                path._userData = this._userData;
            }
            else {
                path.appendPathElement(cmd);
            }
        }
        yield path;
    }
    /**
     * Extend the path by another path. The source path is automatically a
     * Multi-Path object. Ignores paths without any commands (empty paths).
     */
    extendMultiPath(path) {
        if (path.length) {
            this.moveTo(path.start);
            for (const cmd of path.commands()) {
                this.appendPathElement(cmd);
            }
        }
    }
    /**
     * Append another path to this path. Adds a line_to(path.start) if the end of
     * this path != the start of appended path.
     */
    appendPath(path) {
        if (path.length === 0) {
            return; // do not append an empty path
        }
        if (this._commands.length) {
            if (!this.end.isclose(path.start)) {
                this.lineTo(path.start);
            }
        }
        else {
            this.start = path.start;
        }
        for (const cmd of path.commands()) {
            this.appendPathElement(cmd);
        }
    }
}
const CMD_SIZE = {
    [Command.MOVE_TO]: 1,
    [Command.LINE_TO]: 1,
    [Command.CURVE3_TO]: 2,
    [Command.CURVE4_TO]: 3,
};
export function makeVertexIndex(commandCodes) {
    let start = 1;
    const startIndex = [];
    for (const code of commandCodes) {
        startIndex.push(start);
        start += CMD_SIZE[code];
    }
    return startIndex;
}
