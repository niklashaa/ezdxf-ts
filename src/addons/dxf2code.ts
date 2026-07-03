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
import type { DXFEntity } from "../entities/dxfentity.js";
import type { DXFTag } from "../lldxf/types.js";

// PORT: mirror of the (non-exported) `sections.tables.TABLENAMES` map — DXF
// table-entry type → the `TablesSection` accessor name used in emitted code.
const TABLENAMES: Record<string, string> = {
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
function isVecLike(v: unknown): v is { x: number; y: number; z?: number } {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as { x?: unknown }).x === "number" &&
    typeof (v as { y?: unknown }).y === "number"
  );
}

/** Render a value as an evaluable JavaScript literal. */
function jsRepr(value: unknown): string {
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
    const { x, y, z } = value as { x: number; y: number; z?: number };
    if (typeof z === "number") {
      return `[${x}, ${y}, ${z}]`;
    }
    return `[${x}, ${y}]`;
  }
  if (Array.isArray(value) || isIterable(value)) {
    const items = [...(value as Iterable<unknown>)].map((e) => jsRepr(e));
    return `[${items.join(", ")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>).map(
      ([k, v]) => `'${k}': ${jsRepr(v)}`,
    );
    return `{${entries.join(", ")}}`;
  }
  return String(value);
}

function isIterable(v: unknown): v is Iterable<unknown> {
  return (
    typeof v === "object" &&
    v !== null &&
    typeof (v as { [Symbol.iterator]?: unknown })[Symbol.iterator] ===
      "function"
  );
}

/**
 * Returns the source `code` formatted by a code formatter.
 *
 * PORT: upstream shells out to the Python `Black` formatter. No such formatter
 * is bundled here; this always throws.
 */
export function black(_code: string, _lineLength = 88, _fast = true): string {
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
export function entitiesToCode(
  entities: Iterable<DXFEntity>,
  layout = "layout",
  ignore: Iterable<string> | null = null,
): Code {
  const code = new SourceCodeGenerator(layout);
  code.translateEntities(entities, ignore);
  return code.code;
}

/**
 * Translates a BLOCK into TypeScript source code to recreate the BLOCK with
 * ezdxf-ts.
 */
export function blockToCode(
  block: BlockLayoutLike,
  drawing = "doc",
  ignore: Iterable<string> | null = null,
): Code {
  if (block.block == null) {
    throw new Error("block.block is null");
  }
  const dxfattribs = _purgeHandles(block.block.dxfattribs());
  const blockName = dxfattribs["name"];
  delete dxfattribs["name"];
  const basePoint = dxfattribs["base_point"];
  delete dxfattribs["base_point"];
  const code = new SourceCodeGenerator("b");
  const prolog = `b = ${drawing}.blocks.new(${jsRepr(blockName)}, ${jsRepr(
    basePoint,
  )}, {`;
  code.addSourceCodeLine(prolog);
  code.addSourceCodeLines(_fmtMapping(dxfattribs, 4));
  code.addSourceCodeLine("    }");
  code.addSourceCodeLine(")");
  code.translateEntities(block, ignore);
  return code.code;
}

export function tableEntriesToCode(
  entities: Iterable<DXFEntity>,
  drawing = "doc",
): Code {
  const code = new SourceCodeGenerator("layout", drawing);
  code.translateEntities(entities);
  return code.code;
}

// PORT: minimal structural type for `BlockLayout` (avoids a hard dependency on
// the layouts package here).
interface BlockLayoutLike extends Iterable<DXFEntity> {
  block: { dxfattribs(): Record<string, unknown> } | null;
}

/** Source code container. */
export class Code {
  code: string[] = [];
  imports: Set<string> = new Set();
  layers: Set<string> = new Set();
  styles: Set<string> = new Set();
  linetypes: Set<string> = new Set();
  dimstyles: Set<string> = new Set();
  blocks: Set<string> = new Set();

  /** Returns the source code as a single string. */
  codeStr(indent = 0): string {
    const leadStr = " ".repeat(indent);
    return this.code.map((line) => leadStr + line).join("\n");
  }

  toString(): string {
    return this.codeStr();
  }

  /** Returns required imports as a single string. */
  importStr(indent = 0): string {
    const leadStr = " ".repeat(indent);
    return [...this.imports].map((line) => leadStr + line).join("\n");
  }

  /** Add import statement, identical import statements are merged together. */
  addImport(statement: string): void {
    this.imports.add(statement);
  }

  /** Add a single source code line without line ending. */
  addLine(code: string, indent = 0): void {
    this.code.push(" ".repeat(indent) + code);
  }

  /** Add multiple source code lines without line ending. */
  addLines(code: Iterable<string>, indent = 0): void {
    for (const line of code) {
      this.addLine(line, indent);
    }
  }

  /** Add another `Code` object. */
  merge(code: Code, indent = 0): void {
    for (const s of code.imports) this.imports.add(s);
    for (const s of code.layers) this.layers.add(s);
    for (const s of code.linetypes) this.linetypes.add(s);
    for (const s of code.styles) this.styles.add(s);
    for (const s of code.dimstyles) this.dimstyles.add(s);
    for (const s of code.blocks) this.blocks.add(s);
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
function _purgeHandles(attribs: Record<string, unknown>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(attribs)) {
    if (!_PURGE_DXF_ATTRIBUTES.has(k)) {
      result[k] = v;
    }
  }
  return result;
}

export function _fmtMapping(
  mapping: Record<string, unknown>,
  indent = 0,
): string[] {
  const lead = " ".repeat(indent);
  const out: string[] = [];
  for (const [k, v] of Object.entries(mapping)) {
    out.push(`${lead}'${k}': ${jsRepr(v)},`);
  }
  return out;
}

export function _fmtList(l: Iterable<unknown>, indent = 0): string[] {
  const lead = " ".repeat(indent);
  const out: string[] = [];
  for (const v of l) {
    if (typeof v === "number" || typeof v === "string") {
      out.push(`${lead}${String(v)},`);
    } else {
      out.push(`${lead}${jsRepr(v)},`);
    }
  }
  return out;
}

export function _fmtApiCall(
  funcCall: string,
  args: Iterable<string>,
  dxfattribs: Record<string, unknown>,
): string[] {
  const attributes: Record<string, unknown> = { ...dxfattribs };
  const argList = args ? [...args] : [];

  const s: string[] = [funcCall];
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

export function _fmtDxfTags(tags: Iterable<DXFTag>, indent = 0): string[] {
  const lead = " ".repeat(indent);
  const out: string[] = [];
  for (const tag of tags) {
    const code = (tag as unknown as { code: number }).code;
    const value = (tag as unknown as { value: unknown }).value;
    out.push(`${lead}dxftag(${code}, ${jsRepr(value)}),`);
  }
  return out;
}

/**
 * Translates DXF entities into TypeScript source code for recreating the same
 * DXF entity in another model space or block definition.
 */
export class SourceCodeGenerator {
  doc: string;
  layout: string;
  code: Code;

  constructor(layout = "layout", doc = "doc") {
    this.doc = doc;
    this.layout = layout;
    this.code = new Code();
  }

  /** Translates one DXF entity into TypeScript source code. */
  translateEntity(entity: DXFEntity): void {
    const dxftype = entity.dxftype();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const translator = (this as any)["_" + dxftype.toLowerCase()] as
      | ((e: DXFEntity) => void)
      | undefined;
    if (typeof translator !== "function") {
      this.addSourceCodeLine(`// unsupported DXF entity "${dxftype}"`);
    } else {
      translator.call(this, entity);
    }
  }

  /** Translates multiple DXF entities into TypeScript source code. */
  translateEntities(
    entities: Iterable<DXFEntity>,
    ignore: Iterable<string> | null = null,
  ): void {
    const ignoreSet = new Set(ignore ? [...ignore] : []);
    for (const entity of entities) {
      if (!ignoreSet.has(entity.dxftype())) {
        this.translateEntity(entity);
      }
    }
  }

  /** Register used resources like layers, line types, text and dim styles. */
  addUsedResources(dxfattribs: Record<string, unknown>): void {
    if ("layer" in dxfattribs) this.code.layers.add(dxfattribs["layer"] as string);
    if ("linetype" in dxfattribs)
      this.code.linetypes.add(dxfattribs["linetype"] as string);
    if ("style" in dxfattribs) this.code.styles.add(dxfattribs["style"] as string);
    if ("dimstyle" in dxfattribs)
      this.code.dimstyles.add(dxfattribs["dimstyle"] as string);
  }

  addImportStatement(statement: string): void {
    this.code.addImport(statement);
  }

  addSourceCodeLine(code: string): void {
    this.code.addLine(code);
  }

  addSourceCodeLines(code: Iterable<string>): void {
    this.code.addLines(code);
  }

  addListSourceCode(
    values: Iterable<unknown>,
    prolog = "[",
    epilog = "]",
    indent = 0,
  ): void {
    const lead = " ".repeat(indent);
    this.addSourceCodeLine(lead + prolog);
    this.addSourceCodeLines(_fmtList(values, 4 + indent));
    this.addSourceCodeLine(lead + epilog);
  }

  addDictSourceCode(
    mapping: Record<string, unknown>,
    prolog = "{",
    epilog = "}",
    indent = 0,
  ): void {
    const lead = " ".repeat(indent);
    this.addSourceCodeLine(lead + prolog);
    this.addSourceCodeLines(_fmtMapping(mapping, 4 + indent));
    this.addSourceCodeLine(lead + epilog);
  }

  addTagsSourceCode(
    tags: Iterable<DXFTag>,
    prolog = "tags = new Tags(",
    epilog = ")",
    indent = 4,
  ): void {
    const lead = " ".repeat(indent);
    this.addSourceCodeLine(lead + prolog);
    this.addSourceCodeLines(_fmtDxfTags(tags, 4 + indent));
    this.addSourceCodeLine(lead + epilog);
  }

  /**
   * Returns the source code strings to create a DXF entity via a generic
   * `newEntity()` call.
   */
  genericApiCall(
    dxftype: string,
    dxfattribs: Record<string, unknown>,
    prefix = "e = ",
  ): string[] {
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
  apiCall(
    apiCall: string,
    args: Iterable<string>,
    dxfattribs: Record<string, unknown>,
    prefix = "e = ",
  ): string[] {
    dxfattribs = _purgeHandles(dxfattribs);
    const funcCall = `${prefix}${this.layout}.${apiCall}`;
    return _fmtApiCall(funcCall, args, dxfattribs);
  }

  /** Returns the source code strings to create a new table entity. */
  newTableEntry(dxftype: string, dxfattribs: Record<string, unknown>): string[] {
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

  _line(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("LINE", entity.dxfattribs()));
  }

  _point(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("POINT", entity.dxfattribs()));
  }

  _circle(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("CIRCLE", entity.dxfattribs()));
  }

  _arc(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("ARC", entity.dxfattribs()));
  }

  _text(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("TEXT", entity.dxfattribs()));
  }

  _solid(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("SOLID", entity.dxfattribs()));
  }

  _trace(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("TRACE", entity.dxfattribs()));
  }

  _3dface(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("3DFACE", entity.dxfattribs()));
  }

  _shape(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("SHAPE", entity.dxfattribs()));
  }

  _attrib(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("ATTRIB", entity.dxfattribs()));
  }

  _attdef(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("ATTDEF", entity.dxfattribs()));
  }

  _ellipse(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("ELLIPSE", entity.dxfattribs()));
  }

  _viewport(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("VIEWPORT", entity.dxfattribs()));
    this.addSourceCodeLine(
      '// Set valid handles or remove attributes ending with "_handle", ' +
        "otherwise the DXF file is invalid for AutoCAD",
    );
  }

  // complex graphical types

  _insert(entity: DXFEntity): void {
    const insert = entity as unknown as {
      dxf: { name: string; layer: string };
      attribs: { dxfattribs(): Record<string, unknown> }[];
    };
    this.code.blocks.add(insert.dxf.name);
    this.addSourceCodeLines(this.genericApiCall("INSERT", entity.dxfattribs()));
    if (insert.attribs.length) {
      for (const attrib of insert.attribs) {
        const dxfattribs = attrib.dxfattribs();
        // set ATTRIB layer to same as INSERT
        dxfattribs["layer"] = insert.dxf.layer;
        this.addSourceCodeLines(
          this.genericApiCall("ATTRIB", attrib.dxfattribs(), "a = "),
        );
        this.addSourceCodeLine("e.attribs.push(a)");
      }
    }
  }

  _mtext(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("MTEXT", entity.dxfattribs()));
    // MTEXT content 'text' is not a single DXF tag and therefore not a DXF attribute
    const text = (entity as unknown as { text: string }).text;
    this.addSourceCodeLine(`e.text = ${JSON.stringify(text)}`);
  }

  _lwpolyline(entity: DXFEntity): void {
    this.addSourceCodeLines(
      this.genericApiCall("LWPOLYLINE", entity.dxfattribs()),
    );
    // lwpolyline points are not DXF attributes
    const points = (entity as unknown as { getPoints(): unknown[] }).getPoints();
    this.addListSourceCode(points, "e.setPoints([", "])");
  }

  _spline(entity: DXFEntity): void {
    const spline = entity as unknown as {
      fitPoints: { length: number } & Iterable<unknown>;
      controlPoints: { length: number } & Iterable<unknown>;
      knots: { length: number } & Iterable<unknown>;
      weights: { length: number } & Iterable<unknown>;
    };
    this.addSourceCodeLines(this.genericApiCall("SPLINE", entity.dxfattribs()));
    // spline points, knots and weights are not DXF attributes
    if (spline.fitPoints.length) {
      this.addListSourceCode([...spline.fitPoints], "e.fitPoints = [", "]");
    }
    if (spline.controlPoints.length) {
      this.addListSourceCode(
        [...spline.controlPoints],
        "e.controlPoints = [",
        "]",
      );
    }
    if (spline.knots.length) {
      this.addListSourceCode([...spline.knots], "e.knots = [", "]");
    }
    if (spline.weights.length) {
      this.addListSourceCode([...spline.weights], "e.weights = [", "]");
    }
  }

  _polyline(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("POLYLINE", entity.dxfattribs()));
    // polyline vertices are separate DXF entities and therefore not DXF attributes
    const polyline = entity as unknown as {
      vertices: { dxfattribs(): Record<string, unknown> }[];
    };
    for (const v of polyline.vertices) {
      const attribs = _purgeHandles(v.dxfattribs());
      const location = attribs["location"];
      delete attribs["location"];
      if ("layer" in attribs) {
        // layer is automatically set to the POLYLINE layer
        delete attribs["layer"];
      }
      // each VERTEX can have different DXF attributes: bulge, start_width, ...
      this.addSourceCodeLine(
        `e.appendVertex(${jsRepr(location)}, ${jsRepr(attribs)})`,
      );
    }
  }

  _leader(entity: DXFEntity): void {
    this.addSourceCodeLine(
      "// Dimension style attribute overriding is not supported!",
    );
    this.addSourceCodeLines(this.genericApiCall("LEADER", entity.dxfattribs()));
    const vertices = (entity as unknown as { vertices: unknown[] }).vertices;
    this.addListSourceCode(vertices, "e.setVertices([", "])");
  }

  _dimension(entity: DXFEntity): void {
    this.addImportStatement(
      "import { DimStyleOverride } from 'ezdxf-ts/dimstyleoverride'",
    );
    this.addSourceCodeLine(
      "// Dimension style attribute overriding is not supported!",
    );
    this.addSourceCodeLines(
      this.genericApiCall("DIMENSION", entity.dxfattribs()),
    );
    this.addSourceCodeLines([
      "// You have to create the required graphical representation for ",
      "// the DIMENSION entity as anonymous block, otherwise the DXF file",
      "// is invalid for AutoCAD (but not for BricsCAD):",
      "// new DimStyleOverride(e).render()",
      "",
    ]);
  }

  _image(entity: DXFEntity): void {
    this.addSourceCodeLine(
      "// Image requires IMAGEDEF and IMAGEDEFREACTOR objects in the " +
        "OBJECTS section!",
    );
    this.addSourceCodeLines(this.genericApiCall("IMAGE", entity.dxfattribs()));
    const boundaryPath = (entity as unknown as { boundaryPath: unknown[] })
      .boundaryPath;
    if (boundaryPath.length) {
      this.addListSourceCode(
        [...boundaryPath], // just x, y axis
        "e.setBoundaryPath([",
        "])",
      );
    }
    this.addSourceCodeLine(
      "// Set valid imageDefHandle and imageDefReactorHandle, " +
        "otherwise the DXF file is invalid for AutoCAD",
    );
  }

  _wipeout(entity: DXFEntity): void {
    this.addSourceCodeLines(this.genericApiCall("WIPEOUT", entity.dxfattribs()));
    const boundaryPath = (entity as unknown as { boundaryPath: unknown[] })
      .boundaryPath;
    if (boundaryPath.length) {
      this.addListSourceCode([...boundaryPath], "e.setBoundaryPath([", "])");
    }
  }

  _mesh(entity: DXFEntity): void {
    const mesh = entity as unknown as {
      vertices: { length: number } & Iterable<unknown>;
      edges: { length: number } & Iterable<Iterable<number>>;
      faces: { length: number } & Iterable<Iterable<number>>;
      creases: { length: number } & Iterable<unknown>;
    };
    this.addSourceCodeLines(this.genericApiCall("MESH", entity.dxfattribs()));
    if (mesh.vertices.length) {
      this.addListSourceCode([...mesh.vertices], "e.vertices = [", "]");
    }
    if (mesh.edges.length) {
      this.addListSourceCode(
        [...mesh.edges].map((e) => [...e]),
        "e.edges = [",
        "]",
      );
    }
    if (mesh.faces.length) {
      this.addListSourceCode(
        [...mesh.faces].map((f) => [...f]),
        "e.faces = [",
        "]",
      );
    }
    if (mesh.creases.length) {
      this.addListSourceCode([...mesh.creases], "e.creases = [", "]");
    }
  }

  _hatch(entity: DXFEntity): void {
    const dxfattribs = entity.dxfattribs();
    dxfattribs["associative"] = 0; // associative hatch not supported
    this.addSourceCodeLines(this.genericApiCall("HATCH", dxfattribs));
    this._polygon(entity);
  }

  _mpolygon(entity: DXFEntity): void {
    const dxfattribs = entity.dxfattribs();
    this.addSourceCodeLines(this.genericApiCall("MPOLYGON", dxfattribs));
    const dxf = (entity as unknown as { dxf: { solid_fill: number; fill_color: number } }).dxf;
    if (dxf.solid_fill) {
      this.addSourceCodeLine(`e.setSolidFill(${dxf.fill_color})\n`);
    }
    this._polygon(entity);
  }

  _polygon(entity: DXFEntity): void {
    const addLine = (s: string): void => this.addSourceCodeLine(s);
    const poly = entity as unknown as {
      seeds: unknown[];
      pattern: { lines: unknown[] } | null;
      gradient: GradientLike | null;
      paths: Iterable<PathLike>;
    };
    if (poly.seeds.length) {
      addLine(`e.seeds = ${jsRepr(poly.seeds)}`);
    }
    if (poly.pattern) {
      // PORT: each PatternLine emits as `[angle, [bx, by], [ox, oy], [dashes]]`
      // (the `HatchPatternType` shape `setPatternDefinition` expects).
      const lines = (poly.pattern.lines as PatternLineLike[]).map((l) => [
        l.angle,
        l.base_point,
        l.offset,
        l.dash_length_items,
      ]);
      this.addListSourceCode(lines, "e.setPatternDefinition([", "])");
      this.addSourceCodeLine("e.dxf.solid_fill = 0");
    }
    const arg = (name: string, v: unknown): string => `    ${name}: ${jsRepr(v)},`;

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
        this.addListSourceCode(
          (path as PolylinePathLike).vertices,
          "e.paths.addPolylinePath([",
          "    ],",
        );
        // PORT: `addPolylinePath(vertices, isClosed, flags)` — positional args.
        addLine(`    ${jsRepr((path as PolylinePathLike).is_closed)},`);
        addLine(`    ${jsRepr(path.path_type_flags)},`);
        addLine(")");
      } else {
        // EdgePath
        addLine(`// ${count}. edge path: associative hatch not supported`);
        addLine(`ep = e.paths.addEdgePath(${path.path_type_flags})`);
        for (const edge of (path as EdgePathLike).edges) {
          this._emitEdge(edge, arg, addLine);
        }
      }
    }
  }

  private _emitEdge(
    edge: EdgeLike,
    arg: (name: string, v: unknown) => string,
    addLine: (s: string) => void,
  ): void {
    if (edge.type === EdgeType.LINE) {
      const e = edge as LineEdgeLike;
      addLine(`ep.addLine(${jsRepr(e.start)}, ${jsRepr(e.end)})`);
    } else if (edge.type === EdgeType.ARC) {
      const e = edge as ArcEdgeLike;
      addLine("ep.addArc({");
      addLine(arg("center", e.center));
      addLine(arg("radius", e.radius));
      addLine(arg("startAngle", e.start_angle));
      addLine(arg("endAngle", e.end_angle));
      addLine(arg("ccw", e.ccw));
      addLine("})");
    } else if (edge.type === EdgeType.ELLIPSE) {
      const e = edge as EllipseEdgeLike;
      addLine("ep.addEllipse({");
      addLine(arg("center", e.center));
      addLine(arg("majorAxis", e.major_axis));
      addLine(arg("ratio", e.ratio));
      addLine(arg("startAngle", e.start_angle));
      addLine(arg("endAngle", e.end_angle));
      addLine(arg("ccw", e.ccw));
      addLine("})");
    } else if (edge.type === EdgeType.SPLINE) {
      const e = edge as SplineEdgeLike;
      addLine("ep.addSpline({");
      if (e.fit_points) addLine(arg("fitPoints", [...e.fit_points]));
      if (e.control_points) addLine(arg("controlPoints", [...e.control_points]));
      if (e.knot_values) addLine(arg("knotValues", [...e.knot_values]));
      if (e.weights) addLine(arg("weights", [...e.weights]));
      addLine(arg("degree", e.degree));
      addLine(arg("periodic", e.periodic));
      if (e.start_tangent != null) addLine(arg("startTangent", e.start_tangent));
      if (e.end_tangent != null) addLine(arg("endTangent", e.end_tangent));
      addLine("})");
    }
  }

  // simple table entries
  _layer(layer: DXFEntity): void {
    this.addSourceCodeLines(this.newTableEntry("LAYER", layer.dxfattribs()));
  }

  _ltype(ltype: DXFEntity): void {
    this.addImportStatement("import { Tags } from 'ezdxf-ts/lldxf/tags'");
    this.addImportStatement("import { dxftag } from 'ezdxf-ts/lldxf/types'");
    this.addImportStatement(
      "import { LinetypePattern } from 'ezdxf-ts/entities/ltype'",
    );
    this.addSourceCodeLines(this.newTableEntry("LTYPE", ltype.dxfattribs()));
    const patternTags = (
      ltype as unknown as { patternTags: { tags: Iterable<DXFTag> } }
    ).patternTags;
    this.addTagsSourceCode(patternTags.tags, "tags = new Tags([", "])", 4);
    this.addSourceCodeLine("    t.patternTags = new LinetypePattern(tags)");
  }

  _style(style: DXFEntity): void {
    this.addSourceCodeLines(this.newTableEntry("STYLE", style.dxfattribs()));
  }

  _dimstyle(dimstyle: DXFEntity): void {
    this.addSourceCodeLines(this.newTableEntry("DIMSTYLE", dimstyle.dxfattribs()));
  }

  _appid(appid: DXFEntity): void {
    this.addSourceCodeLines(this.newTableEntry("APPID", appid.dxfattribs()));
  }
}

// PORT: structural helper types for the HATCH/MPOLYGON polygon translator.
interface GradientLike {
  color1: unknown;
  color2: unknown;
  rotation: unknown;
  centered: unknown;
  one_color: unknown;
  name: unknown;
}
interface PatternLineLike {
  angle: number;
  base_point: unknown;
  offset: unknown;
  dash_length_items: number[];
}
interface PathLike {
  type: number;
  path_type_flags: number;
}
interface PolylinePathLike extends PathLike {
  vertices: Iterable<unknown>;
  is_closed: boolean;
}
interface EdgePathLike extends PathLike {
  edges: Iterable<EdgeLike>;
}
interface EdgeLike {
  type: number;
}
interface LineEdgeLike extends EdgeLike {
  start: unknown;
  end: unknown;
}
interface ArcEdgeLike extends EdgeLike {
  center: unknown;
  radius: unknown;
  start_angle: unknown;
  end_angle: unknown;
  ccw: unknown;
}
interface EllipseEdgeLike extends EdgeLike {
  center: unknown;
  major_axis: unknown;
  ratio: unknown;
  start_angle: unknown;
  end_angle: unknown;
  ccw: unknown;
}
interface SplineEdgeLike extends EdgeLike {
  fit_points: Iterable<unknown> | null;
  control_points: Iterable<unknown> | null;
  knot_values: Iterable<unknown> | null;
  weights: Iterable<unknown> | null;
  degree: unknown;
  periodic: unknown;
  start_tangent: unknown;
  end_tangent: unknown;
}
