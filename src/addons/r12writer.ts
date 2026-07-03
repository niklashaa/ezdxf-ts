// Copyright (c) 2016-2022, Manfred Moitzi
// License: MIT License
// Purpose: fast & simple but restricted DXF R12 writer, with no in-memory
// drawing, and without dependencies to other ezdxf modules.
// The created DXF file contains no HEADER, TABLES or BLOCKS section only the
// ENTITIES section is present.
//
// Port of ezdxf/addons/r12writer.py
//
// PORT NOTE — I/O surface
// ----------------------------------------------------------------------------
// The browser has no filesystem, so `r12writer` no longer accepts a filename;
// pass a text collector for ASCII output (`StringWriter`, or any `TextWriter`
// = "optional streaming callback") or a binary collector for binary output
// (`BytesWriter`, wrapped internally by `BinaryDXFWriter`). Because the stream
// is owned by the caller, its content survives even if the body throws — this
// is what the upstream context manager guarantees by closing the file in a
// `finally` block. Read the result with `stream.getValue()` after the call.

import {
  BinaryTagWriter,
  type TextWriter,
  type BinaryWriter,
} from "../lldxf/tagwriter.js";
import { pyRound } from "../python.js";

/** PORT: `Sequence[float]`. */
export type Vertex = readonly number[];

// PORT: `rnd = partial(round, ndigits=6)` — Python banker's rounding.
function rnd(value: number): number {
  return pyRound(value, 6);
}

const TEXT_ALIGN_FLAGS: Record<string, readonly [number, number]> = {
  LEFT: [0, 0],
  CENTER: [1, 0],
  RIGHT: [2, 0],
  BOTTOM_LEFT: [0, 1],
  BOTTOM_CENTER: [1, 1],
  BOTTOM_RIGHT: [2, 1],
  MIDDLE_LEFT: [0, 2],
  MIDDLE_CENTER: [1, 2],
  MIDDLE_RIGHT: [2, 2],
  TOP_LEFT: [0, 3],
  TOP_CENTER: [1, 3],
  TOP_RIGHT: [2, 3],
};

const VERTEX_GROUP_CODES: Record<string, number> = {
  x: 10,
  y: 20,
  s: 40,
  e: 41,
  b: 42,
};

/**
 * Adapts a binary output stream to the {@link TextWriter} `write(s)` protocol
 * used by {@link R12FastStreamWriter}, encoding written strings as binary DXF
 * tags via {@link BinaryTagWriter}.
 *
 * PORT: upstream uses the "cp1252" encoding; only utf-8/ascii is supported here
 * (CONVENTIONS.md defers legacy codepages) — R12FastStreamWriter output is
 * ASCII, so this is lossless for the supported entity set.
 */
export class BinaryDXFWriter implements TextWriter {
  private readonly _tagwriter: BinaryTagWriter;

  constructor(stream: BinaryWriter) {
    this._tagwriter = new BinaryTagWriter(
      stream,
      "AC1009",
      /* writeHandles */ false,
      "utf8",
    );
    this._tagwriter.writeSignature();
  }

  write(s: string): void {
    this._tagwriter.writeStr(s);
  }
}

/**
 * Fast stream writer to create simple DXF R12 drawings.
 *
 * @param stream a text collector with a `write(s)` method
 * @param fixedTables if `true`, a standard TABLES section is written in front
 *   of the ENTITIES section and some predefined text styles and line types can
 *   be used.
 */
export class R12FastStreamWriter {
  private readonly stream: TextWriter;

  constructor(stream: TextWriter, fixedTables = false) {
    this.stream = stream;
    if (fixedTables) {
      stream.write(PREFACE);
    }
    stream.write("0\nSECTION\n2\nENTITIES\n"); // write header
  }

  /**
   * Writes the DXF tail. Call is not necessary when using the context helper
   * {@link r12writer}.
   */
  close(): void {
    this.stream.write("0\nENDSEC\n0\nEOF\n"); // write tail
  }

  /** Add a LINE entity from `start` to `end`. */
  addLine(
    start: Vertex,
    end: Vertex,
    opts: { layer?: string; color?: number; linetype?: string } = {},
  ): void {
    const dxf = ["0\nLINE\n"];
    dxf.push(dxfAttribs(opts.layer ?? "0", opts.color, opts.linetype));
    dxf.push(dxfVertex(start, 10));
    dxf.push(dxfVertex(end, 11));
    this.stream.write(dxf.join(""));
  }

  /** Add a CIRCLE entity. */
  addCircle(
    center: Vertex,
    radius: number,
    opts: { layer?: string; color?: number; linetype?: string } = {},
  ): void {
    const dxf = ["0\nCIRCLE\n"];
    dxf.push(dxfAttribs(opts.layer ?? "0", opts.color, opts.linetype));
    dxf.push(dxfVertex(center));
    dxf.push(dxfTag(40, String(rnd(radius))));
    this.stream.write(dxf.join(""));
  }

  /**
   * Add an ARC entity. The arc goes counter-clockwise from `start` angle to
   * `end` angle.
   */
  addArc(
    center: Vertex,
    radius: number,
    opts: {
      start?: number;
      end?: number;
      layer?: string;
      color?: number;
      linetype?: string;
    } = {},
  ): void {
    const start = opts.start ?? 0;
    const end = opts.end ?? 360;
    const dxf = ["0\nARC\n"];
    dxf.push(dxfAttribs(opts.layer ?? "0", opts.color, opts.linetype));
    dxf.push(dxfVertex(center));
    dxf.push(dxfTag(40, String(rnd(radius))));
    dxf.push(dxfTag(50, String(rnd(start))));
    dxf.push(dxfTag(51, String(rnd(end))));
    this.stream.write(dxf.join(""));
  }

  /** Add a POINT entity. */
  addPoint(
    location: Vertex,
    opts: { layer?: string; color?: number; linetype?: string } = {},
  ): void {
    const dxf = ["0\nPOINT\n"];
    dxf.push(dxfAttribs(opts.layer ?? "0", opts.color, opts.linetype));
    dxf.push(dxfVertex(location));
    this.stream.write(dxf.join(""));
  }

  /**
   * Add a 3DFACE entity. 3DFACE is a spatial area with 3 or 4 vertices, all
   * vertices have to be in the same plane.
   */
  add3dface(
    vertices: Iterable<Vertex>,
    opts: {
      invisible?: number;
      layer?: string;
      color?: number;
      linetype?: string;
    } = {},
  ): void {
    this._addQuadrilateral(
      "3DFACE",
      vertices,
      opts.invisible ?? 0,
      opts.layer ?? "0",
      opts.color,
      opts.linetype,
    );
  }

  /**
   * Add a SOLID entity. SOLID is a solid filled area with 3 or 4 edges and
   * SOLID is a 2D entity.
   */
  addSolid(
    vertices: Iterable<Vertex>,
    opts: { layer?: string; color?: number; linetype?: string } = {},
  ): void {
    this._addQuadrilateral(
      "SOLID",
      vertices,
      0,
      opts.layer ?? "0",
      opts.color,
      opts.linetype,
    );
  }

  private _addQuadrilateral(
    dxftype: string,
    vertices: Iterable<Vertex>,
    flags: number,
    layer: string,
    color: number | undefined,
    linetype: string | undefined,
  ): void {
    const dxf = [`0\n${dxftype}\n`];
    dxf.push(dxfAttribs(layer, color, linetype));
    const verts = [...vertices];
    if (verts.length < 3) {
      throw new Error(`${dxftype} needs 3 or 4 vertices.`);
    } else if (verts.length === 3) {
      verts.push(verts[verts.length - 1]!); // double last vertex
    }
    let code = 10;
    for (const vertex of verts) {
      dxf.push(dxfVertex(vertex, code));
      code += 1;
    }
    if (flags) {
      dxf.push(dxfTag(70, String(flags)));
    }
    this.stream.write(dxf.join(""));
  }

  /** Add a 3D POLYLINE entity. */
  addPolyline(
    vertices: Iterable<Vertex>,
    opts: {
      closed?: boolean;
      layer?: string;
      color?: number;
      linetype?: string;
    } = {},
  ): void {
    const layer = opts.layer ?? "0";
    const closed = opts.closed ?? false;
    const dxf = ["0\nPOLYLINE\n"];
    dxf.push(dxfAttribs(layer, opts.color, opts.linetype));
    dxf.push(dxfTag(66, 1)); // entities follow
    dxf.push(dxfTag(70, 8 + (closed ? 1 : 0))); // bit 1 is the closed state
    this.stream.write(dxf.join(""));

    const vertexTemplate = "0\nVERTEX\n" + dxfAttribs(layer) + dxfTag(70, 32);
    for (const vertexIn of vertices) {
      this.stream.write(vertexTemplate);
      let vertex = [...vertexIn];
      const lenVertex = vertex.length;
      if (lenVertex < 2) {
        throw new Error("Vertices require at least a x- and a y-axis.");
      } else if (lenVertex === 2) {
        vertex = [vertex[0]!, vertex[1]!, 0];
      }
      this.stream.write(dxfVertex(vertex.slice(0, 3)));
    }
    this.stream.write("0\nSEQEND\n");
  }

  /**
   * Add a 2D POLYLINE entity with start width, end width and bulge value
   * support.
   *
   * Format codes: `x` x-coordinate, `y` y-coordinate, `s` start width,
   * `e` end width, `b` bulge value, `v` (x, y) tuple (z-axis is ignored).
   */
  addPolyline2d(
    points: Iterable<readonly unknown[]>,
    opts: {
      format?: string;
      closed?: boolean;
      startWidth?: number;
      endWidth?: number;
      layer?: string;
      color?: number;
      linetype?: string;
    } = {},
  ): void {
    const format = opts.format ?? "xy";
    const closed = opts.closed ?? false;
    const startWidth = opts.startWidth ?? 0;
    const endWidth = opts.endWidth ?? 0;
    const layer = opts.layer ?? "0";

    function vertexAttribs(data: readonly unknown[]): Record<string, number> {
      const attribs: Record<string, number> = {};
      const n = Math.min(format.length, data.length);
      for (let i = 0; i < n; i++) {
        const code = format[i]!;
        const value = data[i];
        if (code === "v") {
          const location = [...(value as Iterable<number>)];
          attribs["x"] = location[0]!;
          attribs["y"] = location[1]!;
        } else {
          attribs[code] = value as number;
        }
      }
      return attribs;
    }

    const dxf = ["0\nPOLYLINE\n"];
    dxf.push(dxfAttribs(layer, opts.color, opts.linetype));
    dxf.push(dxfTag(66, 1)); // entities follow
    dxf.push(dxfTag(70, closed ? 1 : 0)); // bit 1 is the closed state
    if (startWidth) {
      // default start width
      dxf.push(dxfTag(40, startWidth));
    }
    if (endWidth) {
      // default end width
      dxf.push(dxfTag(41, endWidth));
    }
    this.stream.write(dxf.join(""));

    const vertexTemplate = "0\nVERTEX\n" + dxfAttribs(layer) + dxfTag(70, 0);
    for (const point of points) {
      this.stream.write(vertexTemplate);
      const attribs = vertexAttribs(point);
      for (const formatCode of format) {
        const value = attribs[formatCode] ?? 0;
        if (value === 0 && "seb".includes(formatCode)) {
          continue; // do not write default values
        }
        this.stream.write(dxfTag(VERTEX_GROUP_CODES[formatCode]!, value));
      }
    }
    this.stream.write("0\nSEQEND\n");
  }

  /**
   * Add a POLYFACE entity. The POLYFACE entity supports only faces of maximum
   * 4 vertices, more indices will be ignored.
   */
  addPolyface(
    vertices: Iterable<Vertex>,
    faces: Iterable<readonly number[]>,
    opts: { layer?: string; color?: number; linetype?: string } = {},
  ): void {
    const layer = opts.layer ?? "0";
    const color = opts.color;
    const linetype = opts.linetype;

    const writePolyline = (
      vertexCount: number,
      faceCount: number,
      flags = 64,
    ): void => {
      const dxf = ["0\nPOLYLINE\n"];
      dxf.push(dxfAttribs(layer, color, linetype));
      dxf.push(dxfTag(66, 1)); // entities follow
      dxf.push(dxfTag(70, flags));
      dxf.push(dxfTag(71, vertexCount));
      dxf.push(dxfTag(72, faceCount));
      this.stream.write(dxf.join(""));
    };

    const writeVertices = (flags = 64 + 128): [number, string] => {
      const buf: string[] = [];
      let count = 0;
      const s = "0\nVERTEX\n" + dxfAttribs(layer) + dxfTag(70, flags);
      for (const vertex of vertices) {
        count += 1;
        buf.push(s);
        buf.push(dxfVertex(vertex));
      }
      return [count, buf.join("")];
    };

    const writeFaces = (flags = 128): [number, string] => {
      const buf: string[] = [];
      let count = 0;
      const s =
        "0\nVERTEX\n" +
        dxfAttribs(layer, color) +
        dxfTag(70, flags) +
        dxfVertex([0, 0, 0]);
      for (const face of faces) {
        count += 1;
        buf.push(s);
        const codes = [71, 72, 73, 74];
        const n = Math.min(codes.length, face.length);
        for (let i = 0; i < n; i++) {
          buf.push(dxfTag(codes[i]!, face[i]! + 1));
        }
      }
      return [count, buf.join("")];
    };

    const [vertexCount, vertexStr] = writeVertices();
    const [faceCount, faceStr] = writeFaces();
    writePolyline(vertexCount, faceCount);
    this.stream.write(vertexStr);
    this.stream.write(faceStr);
    this.stream.write("0\nSEQEND\n");
  }

  /**
   * Add a POLYMESH entity. A POLYMESH is a mesh of m rows and n columns, each
   * mesh vertex has its own x-, y- and z coordinates. The vertices have to be
   * in column order.
   */
  addPolymesh(
    vertices: Iterable<Vertex>,
    size: readonly [number, number],
    opts: {
      closed?: readonly [boolean, boolean];
      layer?: string;
      color?: number;
      linetype?: string;
    } = {},
  ): void {
    const layer = opts.layer ?? "0";
    const [m, n] = size;
    const [mClosed, nClosed] = opts.closed ?? [false, false];

    const writePolyline = (): void => {
      let flags = 16;
      if (mClosed) flags += 1;
      if (nClosed) flags += 32;

      const dxf = ["0\nPOLYLINE\n"];
      dxf.push(dxfAttribs(layer, opts.color, opts.linetype));
      dxf.push(dxfTag(66, 1)); // entities follow
      dxf.push(dxfTag(70, flags));
      dxf.push(dxfTag(71, m));
      dxf.push(dxfTag(72, n));
      this.stream.write(dxf.join(""));
    };

    const writeVertices = (flags = 64): number => {
      let count = 0;
      const s = "0\nVERTEX\n" + dxfAttribs(layer) + dxfTag(70, flags);
      for (const vertex of vertices) {
        count += 1;
        this.stream.write(s);
        this.stream.write(dxfVertex(vertex));
      }
      return count;
    };

    writePolyline();
    const count = writeVertices();
    if (m * n !== count) {
      throw new Error("Invalid mesh dimensions.");
    }
    this.stream.write("0\nSEQEND\n");
  }

  /** Add a one line TEXT entity. */
  addText(
    text: string,
    opts: {
      insert?: Vertex;
      height?: number;
      width?: number;
      align?: string;
      rotation?: number;
      oblique?: number;
      style?: string;
      layer?: string;
      color?: number;
    } = {},
  ): void {
    const insert = opts.insert ?? [0, 0];
    const height = opts.height ?? 1.0;
    const width = opts.width ?? 1.0;
    const align = opts.align ?? "LEFT";
    const rotation = opts.rotation ?? 0.0;
    const oblique = opts.oblique ?? 0.0;
    const style = opts.style ?? "STANDARD";
    const layer = opts.layer ?? "0";

    // text style is always STANDARD without a TABLES section
    const dxf = ["0\nTEXT\n"];
    dxf.push(dxfAttribs(layer, opts.color));
    dxf.push(dxfVertex(insert, 10));
    dxf.push(dxfTag(1, String(text)));
    dxf.push(dxfTag(40, String(rnd(height))));
    if (width !== 1.0) {
      dxf.push(dxfTag(41, String(rnd(width))));
    }
    if (rotation !== 0.0) {
      dxf.push(dxfTag(50, String(rnd(rotation))));
    }
    if (oblique !== 0.0) {
      dxf.push(dxfTag(51, String(rnd(oblique))));
    }
    if (style !== "STANDARD") {
      dxf.push(dxfTag(7, String(style)));
    }
    const [halign, valign] = TEXT_ALIGN_FLAGS[align.toUpperCase()]!;
    dxf.push(dxfTag(72, String(halign)));
    dxf.push(dxfTag(73, String(valign)));
    dxf.push(dxfVertex(insert, 11)); // align point
    this.stream.write(dxf.join(""));
  }
}

/**
 * Context helper for writing DXF entities to a `stream`. Mirrors the upstream
 * `with r12writer(...) as dxf:` context manager: the writer is created, `body`
 * runs, and the DXF tail is written in a `finally` block even if `body` throws.
 *
 * @param stream ASCII: a {@link TextWriter}; binary: a {@link BinaryWriter}
 *   (wrapped in a {@link BinaryDXFWriter}). The caller owns `stream` and reads
 *   the result via its `getValue()` after the call, so partial output survives
 *   a thrown `body`.
 * @param body callback receiving the writer
 * @param opts.fixedTables write a standard TABLES section, default false
 * @param opts.fmt "asc" (default) for ASCII output, "bin" for binary output
 */
export function r12writer(
  stream: TextWriter | BinaryWriter,
  body: (dxf: R12FastStreamWriter) => void,
  opts: { fixedTables?: boolean; fmt?: string } = {},
): void {
  const fmt = opts.fmt ?? "asc";
  let textStream: TextWriter;
  if (fmt.startsWith("asc")) {
    textStream = stream as TextWriter;
  } else if (fmt.startsWith("bin")) {
    textStream = new BinaryDXFWriter(stream as BinaryWriter);
  } else {
    throw new Error(`Unknown format '${fmt}'.`);
  }
  const writer = new R12FastStreamWriter(textStream, opts.fixedTables ?? false);
  try {
    body(writer);
  } finally {
    writer.close();
  }
}

export function dxfAttribs(
  layer: string,
  color?: number,
  linetype?: string,
): string {
  const dxf = [`8\n${layer}\n`]; // layer is required
  if (linetype !== undefined && linetype !== null) {
    dxf.push(`6\n${linetype}\n`);
  }
  if (color !== undefined && color !== null) {
    if (Math.trunc(color) >= 0 && Math.trunc(color) < 257) {
      dxf.push(`62\n${Math.trunc(color)}\n`);
    } else {
      throw new Error(
        "color has to be an integer in the range from 0 to 256.",
      );
    }
  }
  return dxf.join("");
}

export function dxfVertex(vertex: Vertex, code = 10): string {
  const dxf: string[] = [];
  for (const c of vertex) {
    dxf.push(`${code}\n${String(rnd(c))}\n`);
    code += 10;
  }
  return dxf.join("");
}

export function dxfTag(code: number, value: unknown): string {
  return `${code}\n${value}\n`;
}

const PREFACE = `  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1009
  9
$DWGCODEPAGE
  3
ANSI_1252
  0
ENDSEC
  0
SECTION
  2
TABLES
  0
TABLE
  2
LTYPE
  5
431
 70
20
  0
LTYPE
  5
40F
  2
CONTINUOUS
 70
0
  3
Solid line
 72
65
 73
0
 40
0.0
  0
LTYPE
  5
410
  2
CENTER
 70
0
  3
Center ____ _ ____ _ ____ _ ____ _ ____ _ ____
 72
65
 73
4
 40
2.0
 49
1.25
 49
-0.25
 49
0.25
 49
-0.25
  0
LTYPE
  5
411
  2
DASHED
 70
0
  3
Dashed __ __ __ __ __ __ __ __ __ __ __ __ __ _
 72
65
 73
2
 40
0.75
 49
0.5
 49
-0.25
  0
LTYPE
  5
412
  2
PHANTOM
 70
0
  3
Phantom ______  __  __  ______  __  __  ______
 72
65
 73
6
 40
2.5
 49
1.25
 49
-0.25
 49
0.25
 49
-0.25
 49
0.25
 49
-0.25
  0
LTYPE
  5
413
  2
HIDDEN
 70
0
  3
Hidden __ __ __ __ __ __ __ __ __ __ __ __ __ __
 72
65
 73
2
 40
9.525
 49
6.345
 49
-3.175
  0
LTYPE
  5
43B
  2
CENTERX2
 70
0
  3
Center (2x) ________  __  ________  __  ________
 72
65
 73
4
 40
3.5
 49
2.5
 49
-0.25
 49
0.5
 49
-0.25
  0
LTYPE
  5
43C
  2
CENTER2
 70
0
  3
Center (.5x) ____ _ ____ _ ____ _ ____ _ ____
 72
65
 73
4
 40
1.0
 49
0.625
 49
-0.125
 49
0.125
 49
-0.125
  0
LTYPE
  5
43D
  2
DASHEDX2
 70
0
  3
Dashed (2x) ____  ____  ____  ____  ____  ____
 72
65
 73
2
 40
1.2
 49
1.0
 49
-0.2
  0
LTYPE
  5
43E
  2
DASHED2
 70
0
  3
Dashed (.5x) _ _ _ _ _ _ _ _ _ _ _ _ _ _
 72
65
 73
2
 40
0.3
 49
0.25
 49
-0.05
  0
LTYPE
  5
43F
  2
PHANTOMX2
 70
0
  3
Phantom (2x)____________    ____    ____    ____________
 72
65
 73
6
 40
4.25
 49
2.5
 49
-0.25
 49
0.5
 49
-0.25
 49
0.5
 49
-0.25
  0
LTYPE
  5
440
  2
PHANTOM2
 70
0
  3
Phantom (.5x) ___ _ _ ___ _ _ ___ _ _ ___ _ _ ___
 72
65
 73
6
 40
1.25
 49
0.625
 49
-0.125
 49
0.125
 49
-0.125
 49
0.125
 49
-0.125
  0
LTYPE
  5
441
  2
DASHDOT
 70
0
  3
Dash dot __ . __ . __ . __ . __ . __ . __ . __
 72
65
 73
4
 40
1.4
 49
1.0
 49
-0.2
 49
0.0
 49
-0.2
  0
LTYPE
  5
442
  2
DASHDOTX2
 70
0
  3
Dash dot (2x) ____  .  ____  .  ____  .  ____
 72
65
 73
4
 40
2.4
 49
2.0
 49
-0.2
 49
0.0
 49
-0.2
  0
LTYPE
  5
443
  2
DASHDOT2
 70
0
  3
Dash dot (.5x) _ . _ . _ . _ . _ . _ . _ . _
 72
65
 73
4
 40
0.7
 49
0.5
 49
-0.1
 49
0.0
 49
-0.1
  0
LTYPE
  5
444
  2
DOT
 70
0
  3
Dot .  .  .  .  .  .  .  .  .  .  .  .  .  .  .  .
 72
65
 73
2
 40
0.2
 49
0.0
 49
-0.2
  0
LTYPE
  5
445
  2
DOTX2
 70
0
  3
Dot (2x) .    .    .    .    .    .    .    .
 72
65
 73
2
 40
0.4
 49
0.0
 49
-0.4
  0
LTYPE
  5
446
  2
DOT2
 70
0
  3
Dot (.5) . . . . . . . . . . . . . . . . . . .
 72
65
 73
2
 40
0.1
 49
0.0
 49
-0.1
  0
LTYPE
  5
447
  2
DIVIDE
 70
0
  3
Divide __ . . __ . . __ . . __ . . __ . . __
 72
65
 73
6
 40
1.6
 49
1.0
 49
-0.2
 49
0.0
 49
-0.2
 49
0.0
 49
-0.2
  0
LTYPE
  5
448
  2
DIVIDEX2
 70
0
  3
Divide (2x) ____  . .  ____  . .  ____  . .  ____
 72
65
 73
6
 40
2.6
 49
2.0
 49
-0.2
 49
0.0
 49
-0.2
 49
0.0
 49
-0.2
  0
LTYPE
  5
449
  2
DIVIDE2
 70
0
  3
Divide(.5x) _ . _ . _ . _ . _ . _ . _ . _
 72
65
 73
6
 40
0.8
 49
0.5
 49
-0.1
 49
0.0
 49
-0.1
 49
0.0
 49
-0.1
  0
ENDTAB
  0
TABLE
  2
STYLE
  5
433
 70
18
  0
STYLE
  5
417
  2
STANDARD
 70
0
 40
0.0
 41
1.0
 50
0.0
 71
0
 42
0.2
  3
txt
  4

  0
STYLE
  5
44A
  2
OpenSans
 70
0
 40
0.0
 41
1.0
 50
0.0
 71
0
 42
1.0
  3
OpenSans-Regular.ttf
  4

  0
STYLE
  5
44F
  2
OpenSansCondensed-Light
 70
0
 40
0.0
 41
1.0
 50
0.0
 71
0
 42
1.0
  3
OpenSansCondensed-Light.ttf
  4

  0
ENDTAB
  0
TABLE
  2
VIEW
  5
434
 70
0
  0
ENDTAB
  0
ENDSEC
`;
