// Copyright (c) 2019-2024, Manfred Moitzi
// License: MIT License
//
// PORT of ezdxf/addons/dxf2code.py — translates DXF entities into source code
// that recreates the entities with ezdxf.
//
// PORT (THE intentional behavioral adaptation): upstream emits *Python* source
// using the ezdxf Python API. This port emits *TypeScript/JavaScript* source
// using the ezdxf-ts API instead. The code-model structure (the `Code`
// container, the `_SourceCodeGenerator` with one translator method per DXF
// type, the `_fmt_*` formatting helpers) is mirrored 1:1; only the emitted
// snippets are translated:
//   - values render as evaluable JS literals: vectors/tuples → `[x, y, z]`
//     array literals (not `(x, y, z)`), strings → JSON-quoted, `None` → `null`,
//     `True`/`False` → `true`/`false`;
//   - object mappings render as JS object literals `{ 'key': value, ... }`;
//   - entities are created via the uniform `layout.newEntity(type, {...})`
//     factory rather than the specialised `add_*()` methods, because the
//     ezdxf-ts `add_*()` signatures are not uniformly `(positional…, dxfattribs)`
//     shaped (e.g. `addArc` takes an `isCounterClockwise` flag before the
//     attribs); `newEntity` recreates identical entities and evaluates
//     uniformly. The specialised `apiCall`/`_fmtApiCall` helpers are still
//     ported (and unit-tested) for API fidelity.
//   - snake_case → camelCase for the emitted API calls and this module's own
//     methods per CONVENTIONS.md; the emitted content-setters use the ported
//     ezdxf-ts names (`setPoints`, `fitPoints`, `appendVertex`, …).
import { BoundaryPathType, EdgeType } from "../entities/boundaryPaths.js";
// PORT: mirror of the (non-exported) `sections.tables.TABLENAMES` map — DXF
// table-entry type → the `TablesSection` accessor name used in emitted code.
const TABLENAMES = {
    LAYER: "layers",
    LTYPE: "linetypes",
    APPID: "appids",
    DIMSTYLE: "dimstyles",
    STYLE: "styles",
    UCS: "ucs",
    VIEW: "views",
    VPORT: "viewports",
    BLOCK_RECORD: "block_records",
};
// PORT: value formatter — renders a JS value as an evaluable source snippet.
function isVecLike(v) {
    return (typeof v === "object" &&
        v !== null &&
        typeof v.x === "number" &&
        typeof v.y === "number");
}
/** Render a value as an evaluable JavaScript literal. */
function jsRepr(value) {
    if (value === null || value === undefined) {
        return "null";
    }
    if (typeof value === "string") {
        return JSON.stringify(value);
    }
    if (typeof value === "boolean") {
        return value ? "true" : "false";
    }
    if (typeof value === "number") {
        return String(value);
    }
    if (isVecLike(value)) {
        const { x, y, z } = value;
        if (typeof z === "number") {
            return `[${x}, ${y}, ${z}]`;
        }
        return `[${x}, ${y}]`;
    }
    if (Array.isArray(value) || isIterable(value)) {
        const items = [...value].map((e) => jsRepr(e));
        return `[${items.join(", ")}]`;
    }
    if (typeof value === "object") {
        const entries = Object.entries(value).map(([k, v]) => `'${k}': ${jsRepr(v)}`);
        return `{${entries.join(", ")}}`;
    }
    return String(value);
}
function isIterable(v) {
    return (typeof v === "object" &&
        v !== null &&
        typeof v[Symbol.iterator] ===
            "function");
}
/**
 * Returns the source `code` formatted by a code formatter.
 *
 * PORT: upstream shells out to the Python `Black` formatter. No such formatter
 * is bundled here; this always throws.
 */
export function black(_code, _lineLength = 88, _fast = true) {
    throw new Error("code formatter (black) is not available in the TS port");
}
/**
 * Translates DXF entities into TypeScript source code to recreate these
 * entities with ezdxf-ts.
 *
 * @param entities iterable of DXFEntity
 * @param layout variable name of the layout (model space or block)
 * @param ignore iterable of entity types to ignore, like `['IMAGE', 'DIMENSION']`
 */
export function entitiesToCode(entities, layout = "layout", ignore = null) {
    const code = new SourceCodeGenerator(layout);
    code.translateEntities(entities, ignore);
    return code.code;
}
/**
 * Translates a BLOCK into TypeScript source code to recreate the BLOCK with
 * ezdxf-ts.
 */
export function blockToCode(block, drawing = "doc", ignore = null) {
    if (block.block == null) {
        throw new Error("block.block is null");
    }
    const dxfattribs = _purgeHandles(block.block.dxfattribs());
    const blockName = dxfattribs["name"];
    delete dxfattribs["name"];
    const basePoint = dxfattribs["base_point"];
    delete dxfattribs["base_point"];
    const code = new SourceCodeGenerator("b");
    const prolog = `b = ${drawing}.blocks.new(${jsRepr(blockName)}, ${jsRepr(basePoint)}, {`;
    code.addSourceCodeLine(prolog);
    code.addSourceCodeLines(_fmtMapping(dxfattribs, 4));
    code.addSourceCodeLine("    }");
    code.addSourceCodeLine(")");
    code.translateEntities(block, ignore);
    return code.code;
}
export function tableEntriesToCode(entities, drawing = "doc") {
    const code = new SourceCodeGenerator("layout", drawing);
    code.translateEntities(entities);
    return code.code;
}
/** Source code container. */
export class Code {
    code = [];
    imports = new Set();
    layers = new Set();
    styles = new Set();
    linetypes = new Set();
    dimstyles = new Set();
    blocks = new Set();
    /** Returns the source code as a single string. */
    codeStr(indent = 0) {
        const leadStr = " ".repeat(indent);
        return this.code.map((line) => leadStr + line).join("\n");
    }
    toString() {
        return this.codeStr();
    }
    /** Returns required imports as a single string. */
    importStr(indent = 0) {
        const leadStr = " ".repeat(indent);
        return [...this.imports].map((line) => leadStr + line).join("\n");
    }
    /** Add import statement, identical import statements are merged together. */
    addImport(statement) {
        this.imports.add(statement);
    }
    /** Add a single source code line without line ending. */
    addLine(code, indent = 0) {
        this.code.push(" ".repeat(indent) + code);
    }
    /** Add multiple source code lines without line ending. */
    addLines(code, indent = 0) {
        for (const line of code) {
            this.addLine(line, indent);
        }
    }
    /** Add another `Code` object. */
    merge(code, indent = 0) {
        for (const s of code.imports)
            this.imports.add(s);
        for (const s of code.layers)
            this.layers.add(s);
        for (const s of code.linetypes)
            this.linetypes.add(s);
        for (const s of code.styles)
            this.styles.add(s);
        for (const s of code.dimstyles)
            this.dimstyles.add(s);
        for (const s of code.blocks)
            this.blocks.add(s);
        this.addLines(code.code, indent);
    }
}
const _PURGE_DXF_ATTRIBUTES = new Set([
    "handle",
    "owner",
    "paperspace",
    "material_handle",
    "visualstyle_handle",
    "plotstyle_handle",
]);
/**
 * Purge handles from DXF attributes which will be invalid in a new document,
 * or which will be set automatically by adding an entity to a layout.
 */
function _purgeHandles(attribs) {
    const result = {};
    for (const [k, v] of Object.entries(attribs)) {
        if (!_PURGE_DXF_ATTRIBUTES.has(k)) {
            result[k] = v;
        }
    }
    return result;
}
export function _fmtMapping(mapping, indent = 0) {
    const lead = " ".repeat(indent);
    const out = [];
    for (const [k, v] of Object.entries(mapping)) {
        out.push(`${lead}'${k}': ${jsRepr(v)},`);
    }
    return out;
}
export function _fmtList(l, indent = 0) {
    const lead = " ".repeat(indent);
    const out = [];
    for (const v of l) {
        if (typeof v === "number" || typeof v === "string") {
            out.push(`${lead}${String(v)},`);
        }
        else {
            out.push(`${lead}${jsRepr(v)},`);
        }
    }
    return out;
}
export function _fmtApiCall(funcCall, args, dxfattribs) {
    const attributes = { ...dxfattribs };
    const argList = args ? [...args] : [];
    const s = [funcCall];
    for (const arg of argList) {
        if (!(arg in attributes)) {
            continue;
        }
        const value = attributes[arg];
        delete attributes[arg];
        s.push(`    ${arg}=${jsRepr(value)},`);
    }
    s.push("    dxfattribs={");
    s.push(..._fmtMapping(attributes, 8));
    s.push("    },", ")");
    return s;
}
export function _fmtDxfTags(tags, indent = 0) {
    const lead = " ".repeat(indent);
    const out = [];
    for (const tag of tags) {
        const code = tag.code;
        const value = tag.value;
        out.push(`${lead}dxftag(${code}, ${jsRepr(value)}),`);
    }
    return out;
}
/**
 * Translates DXF entities into TypeScript source code for recreating the same
 * DXF entity in another model space or block definition.
 */
export class SourceCodeGenerator {
    doc;
    layout;
    code;
    constructor(layout = "layout", doc = "doc") {
        this.doc = doc;
        this.layout = layout;
        this.code = new Code();
    }
    /** Translates one DXF entity into TypeScript source code. */
    translateEntity(entity) {
        const dxftype = entity.dxftype();
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const translator = this["_" + dxftype.toLowerCase()];
        if (typeof translator !== "function") {
            this.addSourceCodeLine(`// unsupported DXF entity "${dxftype}"`);
        }
        else {
            translator.call(this, entity);
        }
    }
    /** Translates multiple DXF entities into TypeScript source code. */
    translateEntities(entities, ignore = null) {
        const ignoreSet = new Set(ignore ? [...ignore] : []);
        for (const entity of entities) {
            if (!ignoreSet.has(entity.dxftype())) {
                this.translateEntity(entity);
            }
        }
    }
    /** Register used resources like layers, line types, text and dim styles. */
    addUsedResources(dxfattribs) {
        if ("layer" in dxfattribs)
            this.code.layers.add(dxfattribs["layer"]);
        if ("linetype" in dxfattribs)
            this.code.linetypes.add(dxfattribs["linetype"]);
        if ("style" in dxfattribs)
            this.code.styles.add(dxfattribs["style"]);
        if ("dimstyle" in dxfattribs)
            this.code.dimstyles.add(dxfattribs["dimstyle"]);
    }
    addImportStatement(statement) {
        this.code.addImport(statement);
    }
    addSourceCodeLine(code) {
        this.code.addLine(code);
    }
    addSourceCodeLines(code) {
        this.code.addLines(code);
    }
    addListSourceCode(values, prolog = "[", epilog = "]", indent = 0) {
        const lead = " ".repeat(indent);
        this.addSourceCodeLine(lead + prolog);
        this.addSourceCodeLines(_fmtList(values, 4 + indent));
        this.addSourceCodeLine(lead + epilog);
    }
    addDictSourceCode(mapping, prolog = "{", epilog = "}", indent = 0) {
        const lead = " ".repeat(indent);
        this.addSourceCodeLine(lead + prolog);
        this.addSourceCodeLines(_fmtMapping(mapping, 4 + indent));
        this.addSourceCodeLine(lead + epilog);
    }
    addTagsSourceCode(tags, prolog = "tags = new Tags(", epilog = ")", indent = 4) {
        const lead = " ".repeat(indent);
        this.addSourceCodeLine(lead + prolog);
        this.addSourceCodeLines(_fmtDxfTags(tags, 4 + indent));
        this.addSourceCodeLine(lead + epilog);
    }
    /**
     * Returns the source code strings to create a DXF entity via a generic
     * `newEntity()` call.
     */
    genericApiCall(dxftype, dxfattribs, prefix = "e = ") {
        dxfattribs = _purgeHandles(dxfattribs);
        this.addUsedResources(dxfattribs);
        const s = [
            `${prefix}${this.layout}.newEntity(`,
            `    '${dxftype}',`,
            "    {",
        ];
        s.push(..._fmtMapping(dxfattribs, 8));
        s.push("    },", ")");
        return s;
    }
    /**
     * Returns the source code strings to create a DXF entity via the specialised
     * API call. PORT: retained for fidelity + the `_fmtApiCall` unit test; the
     * entity translators use `genericApiCall` (see the module header note).
     */
    apiCall(apiCall, args, dxfattribs, prefix = "e = ") {
        dxfattribs = _purgeHandles(dxfattribs);
        const funcCall = `${prefix}${this.layout}.${apiCall}`;
        return _fmtApiCall(funcCall, args, dxfattribs);
    }
    /** Returns the source code strings to create a new table entity. */
    newTableEntry(dxftype, dxfattribs) {
        const table = `${this.doc}.${TABLENAMES[dxftype]}`;
        dxfattribs = _purgeHandles(dxfattribs);
        const name = dxfattribs["name"];
        delete dxfattribs["name"];
        const s = [
            `if (!${table}.hasEntry(${jsRepr(name)})) {`,
            `    t = ${table}.new(`,
            `        ${jsRepr(name)},`,
            "        {",
        ];
        s.push(..._fmtMapping(dxfattribs, 12));
        s.push("        },", "    )", "}");
        return s;
    }
    // simple graphical types
    _line(entity) {
        this.addSourceCodeLines(this.genericApiCall("LINE", entity.dxfattribs()));
    }
    _point(entity) {
        this.addSourceCodeLines(this.genericApiCall("POINT", entity.dxfattribs()));
    }
    _circle(entity) {
        this.addSourceCodeLines(this.genericApiCall("CIRCLE", entity.dxfattribs()));
    }
    _arc(entity) {
        this.addSourceCodeLines(this.genericApiCall("ARC", entity.dxfattribs()));
    }
    _text(entity) {
        this.addSourceCodeLines(this.genericApiCall("TEXT", entity.dxfattribs()));
    }
    _solid(entity) {
        this.addSourceCodeLines(this.genericApiCall("SOLID", entity.dxfattribs()));
    }
    _trace(entity) {
        this.addSourceCodeLines(this.genericApiCall("TRACE", entity.dxfattribs()));
    }
    _3dface(entity) {
        this.addSourceCodeLines(this.genericApiCall("3DFACE", entity.dxfattribs()));
    }
    _shape(entity) {
        this.addSourceCodeLines(this.genericApiCall("SHAPE", entity.dxfattribs()));
    }
    _attrib(entity) {
        this.addSourceCodeLines(this.genericApiCall("ATTRIB", entity.dxfattribs()));
    }
    _attdef(entity) {
        this.addSourceCodeLines(this.genericApiCall("ATTDEF", entity.dxfattribs()));
    }
    _ellipse(entity) {
        this.addSourceCodeLines(this.genericApiCall("ELLIPSE", entity.dxfattribs()));
    }
    _viewport(entity) {
        this.addSourceCodeLines(this.genericApiCall("VIEWPORT", entity.dxfattribs()));
        this.addSourceCodeLine('// Set valid handles or remove attributes ending with "_handle", ' +
            "otherwise the DXF file is invalid for AutoCAD");
    }
    // complex graphical types
    _insert(entity) {
        const insert = entity;
        this.code.blocks.add(insert.dxf.name);
        this.addSourceCodeLines(this.genericApiCall("INSERT", entity.dxfattribs()));
        if (insert.attribs.length) {
            for (const attrib of insert.attribs) {
                const dxfattribs = attrib.dxfattribs();
                // set ATTRIB layer to same as INSERT
                dxfattribs["layer"] = insert.dxf.layer;
                this.addSourceCodeLines(this.genericApiCall("ATTRIB", attrib.dxfattribs(), "a = "));
                this.addSourceCodeLine("e.attribs.push(a)");
            }
        }
    }
    _mtext(entity) {
        this.addSourceCodeLines(this.genericApiCall("MTEXT", entity.dxfattribs()));
        // MTEXT content 'text' is not a single DXF tag and therefore not a DXF attribute
        const text = entity.text;
        this.addSourceCodeLine(`e.text = ${JSON.stringify(text)}`);
    }
    _lwpolyline(entity) {
        this.addSourceCodeLines(this.genericApiCall("LWPOLYLINE", entity.dxfattribs()));
        // lwpolyline points are not DXF attributes
        const points = entity.getPoints();
        this.addListSourceCode(points, "e.setPoints([", "])");
    }
    _spline(entity) {
        const spline = entity;
        this.addSourceCodeLines(this.genericApiCall("SPLINE", entity.dxfattribs()));
        // spline points, knots and weights are not DXF attributes
        if (spline.fitPoints.length) {
            this.addListSourceCode([...spline.fitPoints], "e.fitPoints = [", "]");
        }
        if (spline.controlPoints.length) {
            this.addListSourceCode([...spline.controlPoints], "e.controlPoints = [", "]");
        }
        if (spline.knots.length) {
            this.addListSourceCode([...spline.knots], "e.knots = [", "]");
        }
        if (spline.weights.length) {
            this.addListSourceCode([...spline.weights], "e.weights = [", "]");
        }
    }
    _polyline(entity) {
        this.addSourceCodeLines(this.genericApiCall("POLYLINE", entity.dxfattribs()));
        // polyline vertices are separate DXF entities and therefore not DXF attributes
        const polyline = entity;
        for (const v of polyline.vertices) {
            const attribs = _purgeHandles(v.dxfattribs());
            const location = attribs["location"];
            delete attribs["location"];
            if ("layer" in attribs) {
                // layer is automatically set to the POLYLINE layer
                delete attribs["layer"];
            }
            // each VERTEX can have different DXF attributes: bulge, start_width, ...
            this.addSourceCodeLine(`e.appendVertex(${jsRepr(location)}, ${jsRepr(attribs)})`);
        }
    }
    _leader(entity) {
        this.addSourceCodeLine("// Dimension style attribute overriding is not supported!");
        this.addSourceCodeLines(this.genericApiCall("LEADER", entity.dxfattribs()));
        const vertices = entity.vertices;
        this.addListSourceCode(vertices, "e.setVertices([", "])");
    }
    _dimension(entity) {
        this.addImportStatement("import { DimStyleOverride } from 'ezdxf-ts/dimstyleoverride'");
        this.addSourceCodeLine("// Dimension style attribute overriding is not supported!");
        this.addSourceCodeLines(this.genericApiCall("DIMENSION", entity.dxfattribs()));
        this.addSourceCodeLines([
            "// You have to create the required graphical representation for ",
            "// the DIMENSION entity as anonymous block, otherwise the DXF file",
            "// is invalid for AutoCAD (but not for BricsCAD):",
            "// new DimStyleOverride(e).render()",
            "",
        ]);
    }
    _image(entity) {
        this.addSourceCodeLine("// Image requires IMAGEDEF and IMAGEDEFREACTOR objects in the " +
            "OBJECTS section!");
        this.addSourceCodeLines(this.genericApiCall("IMAGE", entity.dxfattribs()));
        const boundaryPath = entity
            .boundaryPath;
        if (boundaryPath.length) {
            this.addListSourceCode([...boundaryPath], // just x, y axis
            "e.setBoundaryPath([", "])");
        }
        this.addSourceCodeLine("// Set valid imageDefHandle and imageDefReactorHandle, " +
            "otherwise the DXF file is invalid for AutoCAD");
    }
    _wipeout(entity) {
        this.addSourceCodeLines(this.genericApiCall("WIPEOUT", entity.dxfattribs()));
        const boundaryPath = entity
            .boundaryPath;
        if (boundaryPath.length) {
            this.addListSourceCode([...boundaryPath], "e.setBoundaryPath([", "])");
        }
    }
    _mesh(entity) {
        const mesh = entity;
        this.addSourceCodeLines(this.genericApiCall("MESH", entity.dxfattribs()));
        if (mesh.vertices.length) {
            this.addListSourceCode([...mesh.vertices], "e.vertices = [", "]");
        }
        if (mesh.edges.length) {
            this.addListSourceCode([...mesh.edges].map((e) => [...e]), "e.edges = [", "]");
        }
        if (mesh.faces.length) {
            this.addListSourceCode([...mesh.faces].map((f) => [...f]), "e.faces = [", "]");
        }
        if (mesh.creases.length) {
            this.addListSourceCode([...mesh.creases], "e.creases = [", "]");
        }
    }
    _hatch(entity) {
        const dxfattribs = entity.dxfattribs();
        dxfattribs["associative"] = 0; // associative hatch not supported
        this.addSourceCodeLines(this.genericApiCall("HATCH", dxfattribs));
        this._polygon(entity);
    }
    _mpolygon(entity) {
        const dxfattribs = entity.dxfattribs();
        this.addSourceCodeLines(this.genericApiCall("MPOLYGON", dxfattribs));
        const dxf = entity.dxf;
        if (dxf.solid_fill) {
            this.addSourceCodeLine(`e.setSolidFill(${dxf.fill_color})\n`);
        }
        this._polygon(entity);
    }
    _polygon(entity) {
        const addLine = (s) => this.addSourceCodeLine(s);
        const poly = entity;
        if (poly.seeds.length) {
            addLine(`e.seeds = ${jsRepr(poly.seeds)}`);
        }
        if (poly.pattern) {
            // PORT: each PatternLine emits as `[angle, [bx, by], [ox, oy], [dashes]]`
            // (the `HatchPatternType` shape `setPatternDefinition` expects).
            const lines = poly.pattern.lines.map((l) => [
                l.angle,
                l.base_point,
                l.offset,
                l.dash_length_items,
            ]);
            this.addListSourceCode(lines, "e.setPatternDefinition([", "])");
            this.addSourceCodeLine("e.dxf.solid_fill = 0");
        }
        const arg = (name, v) => `    ${name}: ${jsRepr(v)},`;
        if (poly.gradient != null) {
            const g = poly.gradient;
            addLine("e.setGradient({");
            addLine(arg("color1", g.color1));
            addLine(arg("color2", g.color2));
            addLine(arg("rotation", g.rotation));
            addLine(arg("centered", g.centered));
            addLine(arg("oneColor", g.one_color));
            addLine(arg("name", g.name));
            addLine("})");
        }
        let count = 0;
        for (const path of poly.paths) {
            count += 1;
            if (path.type === BoundaryPathType.POLYLINE) {
                addLine(`// ${count}. polyline path`);
                this.addListSourceCode(path.vertices, "e.paths.addPolylinePath([", "    ],");
                // PORT: `addPolylinePath(vertices, isClosed, flags)` — positional args.
                addLine(`    ${jsRepr(path.is_closed)},`);
                addLine(`    ${jsRepr(path.path_type_flags)},`);
                addLine(")");
            }
            else {
                // EdgePath
                addLine(`// ${count}. edge path: associative hatch not supported`);
                addLine(`ep = e.paths.addEdgePath(${path.path_type_flags})`);
                for (const edge of path.edges) {
                    this._emitEdge(edge, arg, addLine);
                }
            }
        }
    }
    _emitEdge(edge, arg, addLine) {
        if (edge.type === EdgeType.LINE) {
            const e = edge;
            addLine(`ep.addLine(${jsRepr(e.start)}, ${jsRepr(e.end)})`);
        }
        else if (edge.type === EdgeType.ARC) {
            const e = edge;
            addLine("ep.addArc({");
            addLine(arg("center", e.center));
            addLine(arg("radius", e.radius));
            addLine(arg("startAngle", e.start_angle));
            addLine(arg("endAngle", e.end_angle));
            addLine(arg("ccw", e.ccw));
            addLine("})");
        }
        else if (edge.type === EdgeType.ELLIPSE) {
            const e = edge;
            addLine("ep.addEllipse({");
            addLine(arg("center", e.center));
            addLine(arg("majorAxis", e.major_axis));
            addLine(arg("ratio", e.ratio));
            addLine(arg("startAngle", e.start_angle));
            addLine(arg("endAngle", e.end_angle));
            addLine(arg("ccw", e.ccw));
            addLine("})");
        }
        else if (edge.type === EdgeType.SPLINE) {
            const e = edge;
            addLine("ep.addSpline({");
            if (e.fit_points)
                addLine(arg("fitPoints", [...e.fit_points]));
            if (e.control_points)
                addLine(arg("controlPoints", [...e.control_points]));
            if (e.knot_values)
                addLine(arg("knotValues", [...e.knot_values]));
            if (e.weights)
                addLine(arg("weights", [...e.weights]));
            addLine(arg("degree", e.degree));
            addLine(arg("periodic", e.periodic));
            if (e.start_tangent != null)
                addLine(arg("startTangent", e.start_tangent));
            if (e.end_tangent != null)
                addLine(arg("endTangent", e.end_tangent));
            addLine("})");
        }
    }
    // simple table entries
    _layer(layer) {
        this.addSourceCodeLines(this.newTableEntry("LAYER", layer.dxfattribs()));
    }
    _ltype(ltype) {
        this.addImportStatement("import { Tags } from 'ezdxf-ts/lldxf/tags'");
        this.addImportStatement("import { dxftag } from 'ezdxf-ts/lldxf/types'");
        this.addImportStatement("import { LinetypePattern } from 'ezdxf-ts/entities/ltype'");
        this.addSourceCodeLines(this.newTableEntry("LTYPE", ltype.dxfattribs()));
        const patternTags = ltype.patternTags;
        this.addTagsSourceCode(patternTags.tags, "tags = new Tags([", "])", 4);
        this.addSourceCodeLine("    t.patternTags = new LinetypePattern(tags)");
    }
    _style(style) {
        this.addSourceCodeLines(this.newTableEntry("STYLE", style.dxfattribs()));
    }
    _dimstyle(dimstyle) {
        this.addSourceCodeLines(this.newTableEntry("DIMSTYLE", dimstyle.dxfattribs()));
    }
    _appid(appid) {
        this.addSourceCodeLines(this.newTableEntry("APPID", appid.dxfattribs()));
    }
}
