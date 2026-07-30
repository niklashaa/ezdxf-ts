//  Copyright (c) 2022, Manfred Moitzi
//  License: MIT License
//
// Faithful TypeScript port of ezdxf/src/ezdxf/addons/openscad.py — the
// script-builder portion. Running the external `openscad` binary is impossible
// in this environment, so `run()` throws (see PORT note there).
import { Vec3, Vec2 } from "../math/index.js";
import { scadDumps } from "./meshex.js";
// PORT: `str(float)` — Python renders integral floats with a trailing ".0"
// (e.g. `str(1.0) == "1.0"`), which JS `String()` drops. Used by strMatrix44
// which formats float lists via `str(list(...))`.
function pyFloatStr(x) {
    if (Number.isFinite(x) && Number.isInteger(x) && Math.abs(x) < 1e16) {
        return `${x}.0`;
    }
    return String(x);
}
// PORT: Python `f"{value:g}"` — general float format, 6 significant digits,
// trailing zeros stripped.
function formatG(value, precision = 6) {
    if (!Number.isFinite(value)) {
        if (Number.isNaN(value))
            return "nan";
        return value > 0 ? "inf" : "-inf";
    }
    if (value === 0) {
        return Object.is(value, -0) ? "-0" : "0";
    }
    const exp = Math.floor(Math.log10(Math.abs(value)));
    let s;
    if (exp < -4 || exp >= precision) {
        s = value.toExponential(Math.max(0, precision - 1));
        s = s.replace(/\.?0+e/, "e");
        s = s.replace(/e([+-])(\d)$/, "e$10$2");
    }
    else {
        s = value.toFixed(Math.max(0, precision - 1 - exp));
        if (s.includes(".")) {
            s = s.replace(/\.?0+$/, "");
        }
    }
    return s;
}
export class Operation {
    name;
    value;
    static union = new Operation("union", 0);
    static difference = new Operation("difference", 1);
    static intersection = new Operation("intersection", 2);
    constructor(name, value) {
        this.name = name;
        this.value = value;
    }
}
export const CMD = "openscad";
export const UNION = Operation.union;
export const DIFFERENCE = Operation.difference;
export const INTERSECTION = Operation.intersection;
export function getOpenscadPath() {
    // PORT: resolving the OpenSCAD executable path (platform detection,
    // ezdxf.options "win_exec_path") relates to running the external binary,
    // which is not supported in the TypeScript port.
    throw new Error("PORT: running the external openscad binary is not supported in the TypeScript port");
}
export function isInstalled() {
    // PORT: detecting the external OpenSCAD installation (shutil.which / path
    // lookup) is not supported in the TypeScript port.
    throw new Error("PORT: running the external openscad binary is not supported in the TypeScript port");
}
/**
 * Executes the given `script` by OpenSCAD and returns the result mesh as
 * {@link MeshTransformer}.
 *
 * Args:
 *   script: the OpenSCAD script as string
 *   execPath: path to the executable as string or ``undefined`` to use the
 *     default installation path
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
export function run(script, execPath) {
    // PORT: this function shells out to the external `openscad` binary via a
    // subprocess, which is impossible in this environment.
    throw new Error("PORT: running the external openscad binary is not supported in the TypeScript port");
}
export function strMatrix44(m) {
    // OpenSCAD uses column major order!
    const s = [...m.columns()]
        .map((c) => `[${c.map(pyFloatStr).join(", ")}]`)
        .join(", ");
    return `[${s}]`;
}
/**
 * Returns a ``polygon()`` command as string. This is a 2D command, all
 * z-axis values of the input vertices are ignored and all paths and holes
 * are closed automatically.
 *
 * Args:
 *   path: exterior path
 *   holes: a sequence of one or more holes as vertices
 */
export function strPolygon(path, holes) {
    const points = [];
    const addVertices = (vertices) => {
        let index = points.length;
        const indices = [];
        const vlist = Vec2.list(vertices);
        if (!vlist[0].isclose(vlist[vlist.length - 1])) {
            vlist.push(vlist[0]);
        }
        for (const v of vlist) {
            indices.push(index);
            points.push(`  [${formatG(v.x)}, ${formatG(v.y)}],`);
            index += 1;
        }
        return indices;
    };
    const paths = [addVertices(path)];
    if (holes !== undefined) {
        for (const hole of holes) {
            paths.push(addVertices(hole));
        }
    }
    const lines = ["polygon(points = ["];
    lines.push(...points);
    lines.push("],");
    if (holes !== undefined) {
        lines.push("paths = [");
        for (const indices of paths) {
            lines.push(`  [${indices.join(", ")}],`);
        }
        lines.push("],");
    }
    lines.push("convexity = 10);");
    return lines.join("\n");
}
export class Script {
    data = [];
    /** Add a string. */
    add(data) {
        this.data.push(data);
    }
    /** Add `mesh` as ``polyhedron()`` command. */
    addPolyhedron(mesh) {
        this.add(scadDumps(mesh));
    }
    /**
     * Add a ``polygon()`` command. This is a 2D command, all z-axis values of
     * the input vertices are ignored and all paths and holes are closed
     * automatically.
     *
     * Args:
     *   path: exterior path
     *   holes: a sequence of one or more holes as vertices, or ``undefined`` for
     *     no holes
     */
    addPolygon(path, holes) {
        this.add(strPolygon(path, holes));
    }
    /**
     * Add a transformation matrix of type {@link Matrix44} as ``multmatrix()``
     * operation.
     */
    addMultmatrix(m) {
        this.add(`multmatrix(m = ${strMatrix44(m)})`); // no pending ";"
    }
    /**
     * Add a ``translate()`` operation.
     *
     * Args:
     *   v: translation vector
     */
    addTranslate(v) {
        const vec = new Vec3(v);
        this.add(`translate(v = [${formatG(vec.x)}, ${formatG(vec.y)}, ${formatG(vec.z)}])`);
    }
    /**
     * Add a ``rotate()`` operation.
     *
     * Args:
     *   ax: rotation about the x-axis in degrees
     *   ay: rotation about the y-axis in degrees
     *   az: rotation about the z-axis in degrees
     */
    addRotate(ax, ay, az) {
        this.add(`rotate(a = [${formatG(ax)}, ${formatG(ay)}, ${formatG(az)}])`);
    }
    /**
     * Add a ``rotate()`` operation about the given axis `v`.
     *
     * Args:
     *   a: rotation angle about axis `v` in degrees
     *   v: rotation axis as {@link Vec3} object
     */
    addRotateAboutAxis(a, v) {
        const vec = new Vec3(v);
        this.add(`rotate(a = ${formatG(a)}, v = [${formatG(vec.x)}, ${formatG(vec.y)}, ${formatG(vec.z)}])`);
    }
    /**
     * Add a ``scale()`` operation.
     *
     * Args:
     *   sx: scaling factor for the x-axis
     *   sy: scaling factor for the y-axis
     *   sz: scaling factor for the z-axis
     */
    addScale(sx, sy, sz) {
        this.add(`scale(v = [${formatG(sx)}, ${formatG(sy)}, ${formatG(sz)}])`);
    }
    /**
     * Add a ``resize()`` operation.
     *
     * Args:
     *   nx: new size in x-axis
     *   ny: new size in y-axis
     *   nz: new size in z-axis
     *   auto: If the `auto` argument is set to ``true``, the operation auto-scales
     *     any 0-dimensions to match. Set the `auto` argument as a 3-tuple of bool
     *     values to auto-scale individual axis.
     */
    addResize(nx, ny, nz, auto) {
        const main = `resize(newsize = [${formatG(nx)}, ${formatG(ny)}, ${formatG(nz)}]`;
        if (auto === undefined || auto === null) {
            this.add(main + ")");
            return;
        }
        let flags;
        if (typeof auto === "boolean") {
            flags = String(auto).toLowerCase();
        }
        else {
            flags = auto.map((a) => String(a).toLowerCase()).join(", ");
            flags = `[${flags}]`;
        }
        this.add(main + `, auto = ${flags})`);
    }
    /**
     * Add a ``mirror()`` operation.
     *
     * Args:
     *   v: the normal vector of a plane intersecting the origin through which to
     *     mirror the object
     */
    addMirror(v) {
        const n = new Vec3(v).normalize();
        this.add(`mirror(v = [${formatG(n.x)}, ${formatG(n.y)}, ${formatG(n.z)}])`);
    }
    /** Returns the OpenSCAD build script. */
    getString() {
        return this.data.join("\n");
    }
}
/**
 * Returns an OpenSCAD script to apply the given boolean operation to the given
 * meshes.
 *
 * The supported operations are:
 *   - UNION
 *   - DIFFERENCE
 *   - INTERSECTION
 */
export function booleanOperation(op, mesh1, mesh2) {
    if (!(op instanceof Operation)) {
        throw new Error("enum of type Operation expected");
    }
    const script = new Script();
    script.add(`${op.name}() {`);
    script.addPolyhedron(mesh1);
    script.addPolyhedron(mesh2);
    script.add("}");
    return script.getString();
}
