// Copyright (c) 2019-2026 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/polygon.py — `DXFPolygon`, the shared base class for
// the HATCH and MPOLYGON entities (paths/pattern/gradient/seeds, solid vs
// pattern fill, transform, audit). See CONVENTIONS.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `bgcolor` is a Python read/write/del property; ported as `getBgcolor` /
//   `setBgcolor` / `delBgcolor` since a JS accessor cannot signal the deleter.
// * `$MEASUREMENT` header access — `doc` is typed `DrawingLike` (no header
//   member); read through a structural cast, matching dimstyle.ts.
// ============================================================================

import { RGB, int2rgb, rgb2int } from "../colors.js";
import {
  DXFValueError,
  DXFStructureError,
  DXFVersionError,
  DXF2004,
  GRADIENT_TYPES,
  HATCH_TYPE_PREDEFINED,
} from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import { Vec3 } from "../math/index.js";
import type { Matrix44 } from "../math/index.js";
import { OCSTransform } from "../math/index.js";
import { AuditError } from "../audit.js";
import type { Auditor } from "../audit.js";
import {
  ISO_PATTERN,
  IMPERIAL_PATTERN,
  scalePattern,
} from "../tools/pattern.js";
import type { HatchPatternType } from "../tools/pattern.js";
import { BoundaryPaths } from "./boundaryPaths.js";
import type { SubclassProcessor, DXFNamespace } from "./dxfns.js";
import { DXFGraphic } from "./dxfgfx.js";
import { Gradient } from "./gradient.js";
import { Pattern, PatternLine } from "./pattern.js";
import { default_copy, type CopyStrategy } from "./copy.js";

// Group codes belonging to boundary path data (also see load_paths):
const PATH_CODES: ReadonlySet<number> = new Set([
  10, 11, 12, 13, 40, 42, 50, 51, 72, 73, 74, 92, 93, 94, 95, 96, 97, 330,
]);
const PATTERN_DEFINITION_LINE_CODES: ReadonlySet<number> = new Set([
  53, 43, 44, 45, 46, 79, 49,
]);

// PORT: a doc that exposes the HEADER section (for the $MEASUREMENT lookup).
interface DocWithHeader {
  header: { get(name: string, def?: unknown): unknown };
}

// PORT: hatch-pattern rendering and triangulation are implemented in
// ./polygonRender.js, which transitively imports `path/converter` (and thus
// every entity). Importing that from this core, early-initialized module would
// reorder ESM module initialization and break unrelated lldxf init, so the
// implementations are injected here instead. ./polygonRender.js is loaded last
// by ./index.js, after all entities and the lldxf/path modules are ready.
export interface PolygonRenderImpls {
  triangulate(
    polygon: DXFPolygon,
    maxSagitta: number,
    minSegments: number,
  ): IterableIterator<readonly Vec3[]>;
  renderPatternLines(
    polygon: DXFPolygon,
  ): IterableIterator<readonly [Vec3, Vec3]>;
}
let polygonRenderImpls: PolygonRenderImpls | undefined;
export function _registerPolygonRender(impls: PolygonRenderImpls): void {
  polygonRenderImpls = impls;
}

/** Base class for the HATCH and the MPOLYGON entity. */
export abstract class DXFPolygon extends DXFGraphic {
  static LOAD_GROUP_CODES: ReadonlyMap<number, string | string[]> = new Map();

  paths: BoundaryPaths;
  pattern: Pattern | undefined;
  gradient: Gradient | undefined;
  seeds: Array<readonly [number, number]>; // not supported/exported by MPOLYGON

  constructor() {
    super();
    this.paths = new BoundaryPaths();
    this.pattern = undefined;
    this.gradient = undefined;
    this.seeds = [];
  }

  // PORT: instance view of the per-subclass LOAD_GROUP_CODES static.
  get LOAD_GROUP_CODES(): ReadonlyMap<number, string | string[]> {
    return (this.constructor as typeof DXFPolygon).LOAD_GROUP_CODES;
  }

  /** Copy paths, pattern, gradient, seeds. */
  override copyData(entity: this, _copyStrategy: CopyStrategy = default_copy): void {
    entity.paths = this.paths.clone();
    entity.pattern = this.pattern ? this.pattern.clone() : undefined;
    entity.gradient = this.gradient ? this.gradient.clone() : undefined;
    entity.seeds = this.seeds.map((s) => [s[0], s[1]] as const);
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      // Copy without subclass marker:
      let tags = new Tags(processor.subclasses[2]!.slice(1));
      // Removes boundary path data from tags:
      tags = this.loadPaths(tags);
      // Removes gradient data from tags:
      tags = this.loadGradient(tags);
      // Removes pattern from tags:
      tags = this.loadPattern(tags);
      // Removes seeds from tags:
      tags = this.loadSeeds(tags);

      // Load HATCH DXF attributes from remaining tags:
      processor.fastLoadDxfattribs(dxf, this.LOAD_GROUP_CODES, tags, {
        recover: true,
      });
    }
    return dxf;
  }

  loadPaths(tags: Tags): Tags {
    // Find first group code 91 = count of loops, Spline data also contains
    // group code 91!
    let startIndex: number;
    try {
      startIndex = tags.tagIndex(91);
    } catch (e) {
      if (e instanceof DXFValueError) {
        throw new DXFStructureError(
          `${this.dxftype()}: Missing required DXF tag 'Number of ` +
            `boundary paths (loops)' (code=91).`,
        );
      }
      throw e;
    }
    const pathTags = tags.collectConsecutiveTags(PATH_CODES, startIndex + 1);
    if (pathTags.length) {
      this.paths = BoundaryPaths.loadTags(pathTags);
    }
    const endIndex = startIndex + pathTags.length + 1;
    tags.splice(startIndex, endIndex - startIndex);
    return tags;
  }

  loadPattern(tags: Tags): Tags {
    let index: number;
    try {
      // Group code 78 = Number of pattern definition lines
      index = tags.tagIndex(78);
    } catch (e) {
      if (e instanceof DXFValueError) {
        // No pattern definition lines found.
        return tags;
      }
      throw e;
    }

    const patternTags = tags.collectConsecutiveTags(
      PATTERN_DEFINITION_LINE_CODES,
      index + 1,
    );
    this.pattern = Pattern.loadTags(patternTags);

    // Delete pattern data including length tag 78
    tags.splice(index, patternTags.length + 1);
    return tags;
  }

  loadGradient(tags: Tags): Tags {
    let index: number;
    try {
      index = tags.tagIndex(450);
    } catch (e) {
      if (e instanceof DXFValueError) {
        // No gradient data present
        return tags;
      }
      throw e;
    }

    // Gradient data is always at the end of the AcDbHatch subclass.
    this.gradient = Gradient.loadTags(new Tags(tags.slice(index)));
    // Remove gradient data from tags
    tags.splice(index, tags.length - index);
    return tags;
  }

  loadSeeds(tags: Tags): Tags {
    return tags;
  }

  /** `true` if entity has a solid fill. (read only) */
  get hasSolidFill(): boolean {
    return Boolean(this.dxf.solid_fill);
  }

  /** `true` if entity has a pattern fill. (read only) */
  get hasPatternFill(): boolean {
    return !this.dxf.solid_fill;
  }

  /**
   * `true` if entity has a gradient fill. A hatch with gradient fill has also a
   * solid fill. (read only)
   */
  get hasGradientData(): boolean {
    return Boolean(this.gradient);
  }

  /**
   * Get the pattern fill background color as an {@link RGB}, or `null` if not
   * set.
   */
  getBgcolor(): RGB | null {
    let xdataBgcolor: Tags;
    try {
      xdataBgcolor = this.getXdata("HATCHBACKGROUNDCOLOR");
    } catch (e) {
      if (e instanceof DXFValueError) {
        return null;
      }
      throw e;
    }
    const color = xdataBgcolor.getFirstValue(1071, 0);
    const n = Math.trunc(Number(color));
    if (!Number.isFinite(n)) {
      return new RGB(0, 0, 0);
    }
    return int2rgb(n);
  }

  /** Set the pattern fill background color as (r, g, b). */
  setBgcolor(rgb: RGB | readonly number[]): void {
    const colorValue = rgb2int(rgb) | -0b111110000000000000000000000000; // it's magic
    this.discardXdata("HATCHBACKGROUNDCOLOR");
    this.setXdata("HATCHBACKGROUNDCOLOR", [[1071, colorValue]]);
  }

  /** Delete the pattern fill background color. */
  delBgcolor(): void {
    this.discardXdata("HATCHBACKGROUNDCOLOR");
  }

  /**
   * Sets the gradient fill mode and removes all pattern fill related data,
   * requires DXF R2004 or newer. A gradient filled hatch is also a solid filled
   * hatch.
   */
  setGradient(
    opts: {
      color1?: RGB;
      color2?: RGB;
      rotation?: number;
      centered?: number;
      oneColor?: number;
      tint?: number;
      name?: string;
    } = {},
  ): void {
    const {
      color1 = new RGB(0, 0, 0),
      color2 = new RGB(255, 255, 255),
      rotation = 0.0,
      centered = 0.0,
      oneColor = 0,
      tint = 0.0,
      name = "LINEAR",
    } = opts;
    if (this.doc !== null && this.doc.dxfversion < DXF2004) {
      throw new DXFVersionError("Gradient support requires DXF R2004");
    }
    if (name && !GRADIENT_TYPES.has(name)) {
      throw new DXFValueError(`Invalid gradient type name: ${name}`);
    }

    this.pattern = undefined;
    this.dxf.solid_fill = 1;
    this.dxf.pattern_name = "SOLID";
    this.dxf.pattern_type = HATCH_TYPE_PREDEFINED;

    const gradient = new Gradient();
    gradient.color1 = color1;
    gradient.color2 = color2;
    gradient.one_color = oneColor;
    gradient.rotation = rotation;
    gradient.centered = centered;
    gradient.tint = tint;
    gradient.name = name;
    this.gradient = gradient;
  }

  /**
   * Sets the pattern fill mode and removes all gradient related data.
   *
   * The pattern definition should be designed for a scale factor 1 and a
   * rotation angle of 0 degrees.
   */
  setPatternFill(
    name: string,
    opts: {
      color?: number;
      angle?: number;
      scale?: number;
      double?: number;
      style?: number;
      patternType?: number;
      definition?: HatchPatternType | null;
    } = {},
  ): void {
    const {
      color = 7,
      angle = 0.0,
      scale = 1.0,
      double = 0,
      style = 1,
      patternType = 1,
    } = opts;
    let definition = opts.definition ?? null;

    this.gradient = undefined;
    this.dxf.solid_fill = 0;
    this.dxf.pattern_name = name;
    this.dxf.color = color;
    this.dxf.pattern_scale = Number(scale);
    this.dxf.pattern_angle = Number(angle);
    this.dxf.pattern_double = Math.trunc(double);
    this.dxf.hatch_style = style;
    this.dxf.pattern_type = patternType;

    if (definition === null) {
      let measurement: unknown = 1;
      if (this.doc) {
        measurement = (this.doc as unknown as DocWithHeader).header.get(
          "$MEASUREMENT",
          measurement,
        );
      }
      const predefinedPattern = measurement ? ISO_PATTERN : IMPERIAL_PATTERN;
      definition = predefinedPattern[name] ?? predefinedPattern["ANSI31"]!;
    }
    this.setPatternDefinition(
      definition,
      this.dxf.pattern_scale as number,
      this.dxf.pattern_angle as number,
    );
  }

  /**
   * Setup pattern definition by a list of definition lines. The definition line
   * is a 4-tuple `(angle, base_point, offset, dash_length_items)`. The pattern
   * definition should be designed for a pattern scale factor of 1 and a pattern
   * rotation angle of 0.
   */
  setPatternDefinition(
    lines: HatchPatternType,
    factor = 1,
    angle = 0,
  ): void {
    let definitionLines = lines;
    if (factor !== 1 || angle) {
      definitionLines = scalePattern(lines, factor, angle);
    }
    this.pattern = new Pattern(
      definitionLines.map(
        (line) => new PatternLine(line[0], line[1], line[2], line[3]),
      ),
    );
  }

  /** Sets the pattern scale factor and scales the pattern definition. */
  setPatternScale(scale: number): void {
    if (!this.hasPatternFill) {
      return;
    }
    const dxf = this.dxf;
    this.pattern!.scale((1.0 / (dxf.pattern_scale as number)) * scale);
    dxf.pattern_scale = scale;
  }

  /** Sets the pattern rotation angle and rotates the pattern definition. */
  setPatternAngle(angle: number): void {
    if (!this.hasPatternFill) {
      return;
    }
    const dxf = this.dxf;
    this.pattern!.scale(1, angle - (dxf.pattern_angle as number));
    dxf.pattern_angle = ((angle % 360.0) + 360.0) % 360.0;
  }

  /** Transform entity by transformation matrix `m` inplace. */
  override transform(m: Matrix44): this {
    const dxf = this.dxf;
    const ocs = new OCSTransform(new Vec3(dxf.extrusion), m);

    const elevation = new Vec3(dxf.elevation).z;
    this.paths.transform(ocs, elevation);
    dxf.elevation = ocs
      .transformVertex(new Vec3(0, 0, elevation))
      .replace(0.0, 0.0);
    dxf.extrusion = ocs.newExtrusion;
    if (this.pattern) {
      // todo: non-uniform pattern scaling is not supported
      const angle = ocs.transformDegAngle(dxf.pattern_angle as number);

      // scale pattern relative to current state: dxf.pattern_scale is already
      // applied to the pattern!
      const relativeFactor = ocs.transformLength([1, 0, 0]);
      this.pattern.scale(relativeFactor, angle);

      // The pattern_scale factor has to be applied to the base pattern to get
      // the final scaling.
      dxf.pattern_scale = (dxf.pattern_scale as number) * relativeFactor;
      dxf.pattern_angle = angle;
    }
    this.postTransform(m);
    return this;
  }

  /**
   * Triangulate the HATCH/MPOLYGON in OCS coordinates, elevation and offset is
   * applied to all vertices.
   *
   * @param maxSagitta maximum distance from the center of the curve to the
   *   center of the line segment between two approximation points to determine
   *   if a segment should be subdivided.
   * @param minSegments minimum segment count per Bézier curve
   */
  *triangulate(
    maxSagitta: number,
    minSegments = 16,
  ): IterableIterator<readonly Vec3[]> {
    // Implementation injected by ./polygonRender.js; see _registerPolygonRender.
    if (polygonRenderImpls === undefined) {
      throw new Error(
        "PORT: DXFPolygon.triangulate needs the entities/polygonRender wiring",
      );
    }
    yield* polygonRenderImpls.triangulate(this, maxSagitta, minSegments);
  }

  /** Yields the pattern lines in WCS coordinates. */
  *renderPatternLines(): IterableIterator<readonly [Vec3, Vec3]> {
    // Implementation injected by ./polygonRender.js; see _registerPolygonRender.
    if (polygonRenderImpls !== undefined) {
      yield* polygonRenderImpls.renderPatternLines(this);
    }
  }

  abstract setSolidFill(color?: number, style?: number, rgb?: RGB | null): void;

  override audit(auditor: Auditor): void {
    super.audit(auditor);
    if (!this.isAlive) {
      return;
    }
    if (!this.paths.isValid()) {
      auditor.fixedError(
        AuditError.INVALID_HATCH_BOUNDARY_PATH,
        `Deleted entity ${this.toString()} containing invalid boundary paths.`,
      );
      auditor.trash(this);
    }
  }
}
