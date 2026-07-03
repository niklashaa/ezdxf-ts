// Copyright (c) 2010-2022, Manfred Moitzi
// License: MIT License
//
// PORT of ezdxf/addons/dimlines.py — dimension lines as composite entities
// built up by DXF primitives. This add-on exists just for an easy transition
// from `dxfwrite` to `ezdxf`. snake_case → camelCase per CONVENTIONS.md.
//
// This code was written long before I had any understanding of the DIMENSION
// entity and therefore, the classes have completely different implementations
// and styling features than the dimensions based on the DIMENSION entity.
//
// .. warning::
//     Try to not use these classes beside porting `dxfwrite` code to `ezdxf`
//     and even for that case the usage of the regular DIMENSION entity is
//     preferred.

import { TextEntityAlignment } from "../enums.js";
import {
  Vec3,
  Vec2,
  distance,
  lerp,
  ConstructionRay,
} from "../math/index.js";
import type { UVec } from "../math/index.js";
import type { CreatorInterface } from "../graphicsfactory.js";

// PORT: `GenericLayoutType` is the layout target (`CreatorInterface`).
type GenericLayoutType = CreatorInterface;

// PORT: minimal document interface needed by `DimStyles.setup`.
interface DrawingLike {
  blocks: { new: (name: string) => GenericLayoutType };
}

export const DIMENSIONS_MIN_DISTANCE = 0.05;
export const DIMENSIONS_FLOATINGPOINT = ".";

export const ANGLE_DEG = 180.0 / Math.PI;
export const ANGLE_GRAD = 200.0 / Math.PI;
export const ANGLE_RAD = 1.0;

const DEFAULT_VALUES: ReadonlyArray<readonly [string, unknown]> = [
  // tick block name, use setup to generate default blocks
  ["tick", "DIMTICK_ARCH"],
  // scale factor for ticks-block <dimtsz> <dimasz>
  ["tickfactor", 1.0],
  // tick2x means tick is drawn only for one side, insert tick a second time
  // rotated about 180 degree, but only one time at the dimension line ends,
  // this is useful for arrow-like ticks. hint: set dimlineext to 0. <none>
  ["tick2x", false],
  // dimension value scale factor, value = drawing-units * scale <dimlfac>
  ["scale", 100.0],
  // round dimension value to roundval fractional digits <dimdec>
  ["roundval", 0],
  // round dimension value to half units, round 0.4, 0.6 to 0.5 <dimrnd>
  ["roundhalf", false],
  // dimension value text color <dimclrt>
  ["textcolor", 7],
  // dimension value text height <dimtxt>
  ["height", 0.5],
  // dimension text prefix and suffix like 'x=' ... ' cm' <dimpost>
  ["prefix", ""],
  ["suffix", ""],
  // dimension value text style <dimtxsty>
  ["style", "OpenSansCondensed-Light"],
  // default layer for whole dimension object
  ["layer", "DIMENSIONS"],
  // dimension line color index (0 from layer) <dimclrd>
  ["dimlinecolor", 7],
  // dimension line extensions (in dimline direction, left and right) <dimdle>
  ["dimlineext", 0.3],
  // draw dimension value text `textabove` drawing-units above the dimension
  // line <dimgap>
  ["textabove", 0.2],
  // switch extension line False=off, True=on <dimse1> <dimse2>
  ["dimextline", true],
  // dimension extension line color index (0 from layer) <dimclre>
  ["dimextlinecolor", 5],
  // gap between measure target point and end of extension line <dimexo>
  ["dimextlinegap", 0.3],
];

/**
 * DimStyle parameter struct, a dumb object just to store values.
 *
 * PORT: upstream subclasses `dict` with `__getattr__`/`__setattr__`. Here the
 * values live in a plain record accessed via `get`/`set`.
 */
export class DimStyle {
  private values: Record<string, unknown> = {};

  constructor(name: string, kwargs: Record<string, unknown> = {}) {
    for (const [k, v] of DEFAULT_VALUES) {
      this.values[k] = v;
    }
    // dimstyle name
    this.values["name"] = name;
    Object.assign(this.values, kwargs);
  }

  get(key: string): unknown {
    return this.values[key];
  }

  set(key: string, value: unknown): void {
    this.values[key] = value;
  }
}

/** DimStyle container. */
export class DimStyles {
  private _styles: Map<string, DimStyle> = new Map();
  default: DimStyle;

  constructor() {
    this.default = new DimStyle("Default");

    this.new("angle.deg", {
      scale: ANGLE_DEG,
      suffix: "°",
      roundval: 0,
      tick: "DIMTICK_RADIUS",
      tick2x: true,
      dimlineext: 0.0,
      dimextline: false,
    });
    this.new("angle.grad", {
      scale: ANGLE_GRAD,
      suffix: "gon",
      roundval: 0,
      tick: "DIMTICK_RADIUS",
      tick2x: true,
      dimlineext: 0.0,
      dimextline: false,
    });
    this.new("angle.rad", {
      scale: ANGLE_RAD,
      suffix: "rad",
      roundval: 3,
      tick: "DIMTICK_RADIUS",
      tick2x: true,
      dimlineext: 0.0,
      dimextline: false,
    });
  }

  /** Get DimStyle object by name. */
  get(name: string): DimStyle {
    return this._styles.get(name) ?? this.default;
  }

  /** Create a new dimstyle. */
  new(name: string, kwargs: Record<string, unknown> = {}): DimStyle {
    const style = new DimStyle(name, kwargs);
    this._styles.set(name, style);
    return style;
  }

  /** Insert necessary definitions into drawing: ticks. */
  static setup(drawing: DrawingLike): void {
    // default pen assignment:
    // 1 : 1.40mm - red / 2 : 0.35mm - yellow / 3 : 0.70mm - green
    // 4 : 0.50mm - cyan / 5 : 0.13mm - blue / 6 : 1.00mm - magenta
    // 7 : 0.25mm - white/black / 8, 9 : 2.00mm / >=10 : 1.40mm
    const dimcolor = {
      color: dimstyles.default.get("dimextlinecolor"),
      layer: "BYBLOCK",
    };
    const color4 = { color: 4, layer: "BYBLOCK" };
    const color7 = { color: 7, layer: "BYBLOCK" };

    let block = drawing.blocks.new("DIMTICK_ARCH");
    block.addLine([0.0, +0.5], [0.0, -0.5], dimcolor);
    block.addLine([-0.2, -0.2], [0.2, +0.2], color4);

    block = drawing.blocks.new("DIMTICK_DOT");
    block.addLine([0.0, 0.5], [0.0, -0.5], dimcolor);
    block.addCircle([0, 0], 0.1, color4);

    block = drawing.blocks.new("DIMTICK_ARROW");
    block.addLine([0.0, 0.5], [0.0, -0.5], dimcolor);
    block.addSolid(
      [
        [0, 0],
        [0.3, 0.05],
        [0.3, -0.05],
      ],
      color7,
    );

    block = drawing.blocks.new("DIMTICK_RADIUS");
    block.addSolid(
      [
        [0, 0],
        [0.3, 0.05],
        [0.25, 0.0],
        [0.3, -0.05],
      ],
      color7,
    );
  }
}

/** use this factory to create new dimstyles */
export const dimstyles = new DimStyles();

/** Abstract base class for dimension lines. */
abstract class DimensionBase {
  dimstyle: DimStyle;
  layer: string | null;
  roundval: number | null;

  constructor(dimstyle: string, layer: string | null, roundval: number | null) {
    this.dimstyle = dimstyles.get(dimstyle);
    this.layer = layer;
    this.roundval = roundval;
  }

  /**
   * Get dimension line properties by `propertyName` with the possibility to
   * override several properties.
   */
  prop(propertyName: string): unknown {
    if (propertyName === "layer") {
      return this.layer !== null ? this.layer : this.dimstyle.get("layer");
    } else if (propertyName === "roundval") {
      return this.roundval !== null
        ? this.roundval
        : this.dimstyle.get("roundval");
    } else {
      // pass through self.dimstyle object DimStyle()
      return this.dimstyle.get(propertyName);
    }
  }

  /** Format the dimension text. */
  formatDimtext(dimvalue: number): string {
    const dimtext = dimvalue.toFixed(this.prop("roundval") as number);
    // PORT: upstream calls `dimtext.rstrip(...)` here but discards the result
    // (a no-op bug), so the trailing-zero stripping never happens — replicated.
    return (
      (this.prop("prefix") as string) + dimtext + (this.prop("suffix") as string)
    );
  }

  abstract render(layout: GenericLayoutType): void;
}

/**
 * Simple straight dimension line with two or more measure points, built with
 * basic DXF entities. This is NOT a DXF dimension entity. And this is a 2D
 * element, so all z-values will be ignored!
 */
export class LinearDimension extends DimensionBase {
  angle: number;
  measurePoints: Vec3[];
  textOverride: string[];
  dimlinepos: Vec3;
  layout: GenericLayoutType | null;

  // computed in _setup()
  private dimlinePoints!: Vec2[];
  private pointOrder!: number[];
  private parallelVector!: Vec3;
  private normalVector!: Vec3;

  /**
   * @param pos location of dimension line, line goes through this point
   * @param measurePoints points to dimension (two or more)
   * @param angle angle (in degree) of dimension line
   * @param dimstyle dimstyle name, 'Default' is the default value
   * @param layer dimension line layer, overrides the dimstyle default
   * @param roundval count of decimal places
   */
  constructor(
    pos: UVec,
    measurePoints: Iterable<UVec>,
    angle = 0.0,
    dimstyle = "Default",
    layer: string | null = null,
    roundval: number | null = null,
  ) {
    super(dimstyle, layer, roundval);
    this.angle = angle;
    this.measurePoints = [...measurePoints].map((p) => new Vec3(p));
    this.textOverride = new Array<string>(this.sectionCount).fill("");
    this.dimlinepos = new Vec3(pos);
    this.layout = null;
  }

  /** Set and override the text of the given dimension line section. */
  setText(section: number, text: string): void {
    this.textOverride[section] = text;
  }

  /** Calc setup values and determine the point order of the points. */
  private _setup(): void {
    this.measurePoints = this.measurePoints.map((point) => new Vec3(point));
    const dimlineray = new ConstructionRay(
      this.dimlinepos,
      null,
      (this.angle * Math.PI) / 180,
    );
    this.dimlinePoints = this.measurePoints.map((point) =>
      LinearDimension._getPointOnDimline(point, dimlineray),
    );
    this.pointOrder = LinearDimension._indicesOfSortedPoints(this.dimlinePoints);
    this._buildVectors();
  }

  /** Get point on the dimension line, index runs left to right. */
  private _getDimlinePoint(index: number): Vec2 {
    const order =
      index < 0 ? this.pointOrder[this.pointOrder.length + index] : this.pointOrder[index];
    return this.dimlinePoints[order!]!;
  }

  /** Get start and end point on the dimension line of dimension section. */
  private _getSectionPoints(section: number): [Vec2, Vec2] {
    return [this._getDimlinePoint(section), this._getDimlinePoint(section + 1)];
  }

  /** Get the first and the last point of dimension line. */
  private _getDimlineBounds(): [Vec2, Vec2] {
    return [this._getDimlinePoint(0), this._getDimlinePoint(-1)];
  }

  /** count of dimline sections */
  get sectionCount(): number {
    return this.measurePoints.length - 1;
  }

  /** count of dimline points */
  get pointCount(): number {
    return this.measurePoints.length;
  }

  /** build dimension line object with basic dxf entities */
  override render(layout: GenericLayoutType): void {
    this._setup();
    this._drawDimline(layout);
    if (this.prop("dimextline")) {
      this._drawExtensionLines(layout);
    }
    this._drawText(layout);
    this._drawTicks(layout);
  }

  /** get indices of points, for points sorted by x, y values */
  private static _indicesOfSortedPoints(points: readonly Vec2[]): number[] {
    const indexed = points.map((point, idx) => ({ point, idx }));
    indexed.sort((a, b) => {
      if (a.point.lt(b.point)) return -1;
      if (b.point.lt(a.point)) return 1;
      return a.idx - b.idx;
    });
    return indexed.map((e) => e.idx);
  }

  /** build unit vectors, parallel and normal to dimension line */
  private _buildVectors(): void {
    const [point1, point2] = this._getDimlineBounds();
    this.parallelVector = new Vec3(point2).sub(new Vec3(point1)).normalize();
    this.normalVector = this.parallelVector.orthogonal();
  }

  /** get the measure target point projection on the dimension line */
  private static _getPointOnDimline(point: UVec, dimray: ConstructionRay): Vec2 {
    return dimray.intersect(dimray.orthogonal(point));
  }

  /** build dimension line entity */
  private _drawDimline(layout: GenericLayoutType): void {
    let [startPoint, endPoint] = this._getDimlineBounds().map((p) => new Vec3(p));

    const dimlineext = this.prop("dimlineext") as number;
    if (dimlineext > 0) {
      startPoint = startPoint!.sub(this.parallelVector.mul(dimlineext));
      endPoint = endPoint!.add(this.parallelVector.mul(dimlineext));
    }

    const attribs = {
      color: this.prop("dimlinecolor"),
      layer: this.prop("layer"),
    };
    layout.addLine(startPoint!, endPoint!, attribs);
  }

  /** build the extension lines entities */
  private _drawExtensionLines(layout: GenericLayoutType): void {
    const dimextlinegap = this.prop("dimextlinegap") as number;
    const attribs = {
      color: this.prop("dimlinecolor"),
      layer: this.prop("layer"),
    };

    for (let i = 0; i < this.dimlinePoints.length; i++) {
      const dimlinePoint = new Vec3(this.dimlinePoints[i]!);
      let targetPoint = this.measurePoints[i]!;
      if (
        distance(dimlinePoint, targetPoint) >
        Math.max(dimextlinegap, DIMENSIONS_MIN_DISTANCE)
      ) {
        const directionVector = targetPoint.sub(dimlinePoint).normalize();
        targetPoint = targetPoint.sub(directionVector.mul(dimextlinegap));
        layout.addLine(dimlinePoint, targetPoint, attribs);
      }
    }
  }

  /** build the dimension value text entity */
  private _drawText(layout: GenericLayoutType): void {
    const attribs = {
      height: this.prop("height"),
      color: this.prop("textcolor"),
      layer: this.prop("layer"),
      rotation: this.angle,
      style: this.prop("style"),
    };
    for (let section = 0; section < this.sectionCount; section++) {
      const dimvalueText = this._getDimvalueText(section);
      const insertPoint = this._getTextInsertPoint(section);
      layout
        .addText(dimvalueText, { dxfattribs: attribs })
        .setPlacement(insertPoint, null, TextEntityAlignment.MIDDLE_CENTER);
    }
  }

  /** get the dimension value as text, distance from point1 to point2 */
  private _getDimvalueText(section: number): string {
    const override = this.textOverride[section]!;
    if (override.length) {
      return override;
    }
    const [point1, point2] = this._getSectionPoints(section);
    const dimvalue = distance(point1, point2) * (this.prop("scale") as number);
    return this.formatDimtext(dimvalue);
  }

  /** get the dimension value text insert point */
  private _getTextInsertPoint(section: number): Vec3 {
    const [point1, point2] = this._getSectionPoints(section);
    const dist =
      (this.prop("height") as number) / 2.0 + (this.prop("textabove") as number);
    return lerp(point1, point2).add(this.normalVector.mul(dist));
  }

  /** insert the dimension line ticks (markers on the dimension line) */
  private _drawTicks(layout: GenericLayoutType): void {
    const attribs: Record<string, unknown> = {
      xscale: this.prop("tickfactor"),
      yscale: this.prop("tickfactor"),
      layer: this.prop("layer"),
    };

    const addTick = (index: number, rotate = false): void => {
      attribs["rotation"] = this.angle + (rotate ? 180.0 : 0.0);
      layout.addBlockref(this.prop("tick") as string, this._getDimlinePoint(index), attribs);
    };

    if (this.prop("tick2x")) {
      for (let index = 0; index < this.pointCount - 1; index++) {
        addTick(index, false);
      }
      for (let index = 1; index < this.pointCount; index++) {
        addTick(index, true);
      }
    } else {
      for (let index = 0; index < this.pointCount; index++) {
        addTick(index, false);
      }
    }
  }
}

/**
 * Draw an angle dimensioning line at dimline pos from start to end, dimension
 * text is the angle built of the three points start-center-end.
 */
export class AngularDimension extends DimensionBase {
  static readonly DEG = ANGLE_DEG;
  static readonly GRAD = ANGLE_GRAD;
  static readonly RAD = ANGLE_RAD;

  dimlinepos: Vec3;
  center: Vec3;
  start: Vec3;
  end: Vec3;

  // computed in _setup()
  protected posRadius!: number;
  protected radius!: number;
  protected startVector!: Vec3;
  protected endVector!: Vec3;
  protected startAngle!: number;
  protected endAngle!: number;

  constructor(
    pos: UVec,
    center: UVec,
    start: UVec,
    end: UVec,
    dimstyle = "angle.deg",
    layer: string | null = null,
    roundval: number | null = null,
  ) {
    super(dimstyle, layer, roundval);
    this.dimlinepos = new Vec3(pos);
    this.center = new Vec3(center);
    this.start = new Vec3(start);
    this.end = new Vec3(end);
  }

  /** setup calculation values */
  protected _setup(): void {
    this.posRadius = distance(this.center, this.dimlinepos);
    this.radius = distance(this.center, this.start);
    this.startVector = this.start.sub(this.center).normalize();
    this.endVector = this.end.sub(this.center).normalize();
    this.startAngle = this.startVector.angle;
    this.endAngle = this.endVector.angle;
  }

  /** build dimension line object with basic dxf entities */
  override render(layout: GenericLayoutType): void {
    this._setup();
    this._drawDimensionLine(layout);
    if (this.prop("dimextline")) {
      this._drawExtensionLines(layout);
    }
    this._drawDimensionText(layout);
    this._drawTicks(layout);
  }

  /** draw the dimension line from start- to endangle. */
  protected _drawDimensionLine(layout: GenericLayoutType): void {
    layout.addArc(
      this.center,
      this.posRadius,
      (this.startAngle * 180) / Math.PI,
      (this.endAngle * 180) / Math.PI,
      true,
      {
        layer: this.prop("layer"),
        color: this.prop("dimlinecolor"),
      },
    );
  }

  /** build the extension lines entities */
  protected _drawExtensionLines(layout: GenericLayoutType): void {
    for (const vector of [this.startVector, this.endVector]) {
      layout.addLine(this._getExtlineStart(vector), this._getExtlineEnd(vector), {
        layer: this.prop("layer"),
        color: this.prop("dimextlinecolor"),
      });
    }
  }

  protected _getExtlineStart(vector: Vec3): Vec3 {
    return this.center.add(vector.mul(this.prop("dimextlinegap") as number));
  }

  protected _getExtlineEnd(vector: Vec3): Vec3 {
    return this.center.add(vector.mul(this.posRadius));
  }

  protected _drawDimensionText(layout: GenericLayoutType): void {
    const attribs = {
      height: this.prop("height"),
      rotation:
        (((this.startAngle + this.endAngle) / 2 - Math.PI / 2.0) * 180) / Math.PI,
      layer: this.prop("layer"),
      style: this.prop("style"),
      color: this.prop("textcolor"),
    };
    layout
      .addText(this._getDimtext(), { dxfattribs: attribs })
      .setPlacement(
        this._getTextInsertPoint(),
        null,
        TextEntityAlignment.MIDDLE_CENTER,
      );
  }

  protected _getTextInsertPoint(): Vec3 {
    const midvector = this.startVector.add(this.endVector).div(2.0).normalize();
    const length =
      this.posRadius +
      (this.prop("textabove") as number) +
      (this.prop("height") as number) / 2.0;
    return this.center.add(midvector.mul(length));
  }

  protected _drawTicks(layout: GenericLayoutType): void {
    const attribs: Record<string, unknown> = {
      xscale: this.prop("tickfactor"),
      yscale: this.prop("tickfactor"),
      layer: this.prop("layer"),
    };
    const items: [Vec3, boolean][] = [
      [this.startVector, false],
      [this.endVector, this.prop("tick2x") as boolean],
    ];
    for (const [vector, mirror] of items) {
      const insertPoint = this.center.add(vector.mul(this.posRadius));
      const rotation = vector.angle + Math.PI / 2.0;
      attribs["rotation"] = ((rotation + (mirror ? Math.PI : 0.0)) * 180) / Math.PI;
      layout.addBlockref(this.prop("tick") as string, insertPoint, attribs);
    }
  }

  protected _getDimtext(): string {
    // set scale = ANGLE_DEG for degrees (circle = 360 deg)
    // set scale = ANGLE_GRAD for grad (circle = 400 grad)
    // set scale = ANGLE_RAD for rad (circle = 2*pi)
    const angle = (this.endAngle - this.startAngle) * (this.prop("scale") as number);
    return this.formatDimtext(angle);
  }
}

/**
 * Arc is defined by start- and endpoint on arc and the center point, or by
 * three points lying on the arc if arc3points is true. Measured length goes
 * from start- to endpoint. The dimension line goes through the dimlinepos.
 */
export class ArcDimension extends AngularDimension {
  arc3points: boolean;

  constructor(
    pos: UVec,
    center: UVec,
    start: UVec,
    end: UVec,
    arc3points = false,
    dimstyle = "Default",
    layer: string | null = null,
    roundval: number | null = null,
  ) {
    super(pos, center, start, end, dimstyle, layer, roundval);
    this.arc3points = arc3points;
  }

  protected override _setup(): void {
    super._setup();
    if (this.arc3points) {
      this.center = new Vec3(
        centerOf3pointsArc(this.center, this.start, this.end),
      );
    }
  }

  protected override _getExtlineStart(vector: Vec3): Vec3 {
    return this.center.add(
      vector.mul(this.radius + (this.prop("dimextlinegap") as number)),
    );
  }

  protected override _getExtlineEnd(vector: Vec3): Vec3 {
    return this.center.add(vector.mul(this.posRadius));
  }

  protected override _getDimtext(): string {
    const arcLength =
      (this.endAngle - this.startAngle) *
      this.radius *
      (this.prop("scale") as number);
    return this.formatDimtext(arcLength);
  }
}

/**
 * Draw a radius dimension line from `target` in direction of `center` with
 * length drawing units. RadialDimension has a special tick!!
 */
export class RadialDimension extends DimensionBase {
  center: Vec3;
  target: Vec3;
  length: number;

  // computed in _setup()
  private targetVector!: Vec3;
  private radius!: number;

  constructor(
    center: UVec,
    target: UVec,
    length = 1.0,
    dimstyle = "Default",
    layer: string | null = null,
    roundval: number | null = null,
  ) {
    super(dimstyle, layer, roundval);
    this.center = new Vec3(center);
    this.target = new Vec3(target);
    this.length = Number(length);
  }

  private _setup(): void {
    this.targetVector = this.target.sub(this.center).normalize();
    this.radius = distance(this.center, this.target);
  }

  /** build dimension line object with basic dxf entities */
  override render(layout: GenericLayoutType): void {
    this._setup();
    this._drawDimensionLine(layout);
    this._drawDimensionText(layout);
    this._drawTicks(layout);
  }

  private _drawDimensionLine(layout: GenericLayoutType): void {
    const startPoint = this.center.add(
      this.targetVector.mul(this.radius - this.length),
    );
    layout.addLine(startPoint, this.target, {
      color: this.prop("dimlinecolor"),
      layer: this.prop("layer"),
    });
  }

  private _drawDimensionText(layout: GenericLayoutType): void {
    layout
      .addText(this._getDimtext(), {
        dxfattribs: {
          height: this.prop("height"),
          rotation: this.targetVector.angleDeg,
          layer: this.prop("layer"),
          style: this.prop("style"),
          color: this.prop("textcolor"),
        },
      })
      .setPlacement(
        this._getInsertPoint(),
        null,
        TextEntityAlignment.MIDDLE_RIGHT,
      );
  }

  private _getInsertPoint(): Vec3 {
    return this.target.sub(
      this.targetVector.mul(this.length + (this.prop("textabove") as number)),
    );
  }

  private _getDimtext(): string {
    return this.formatDimtext(this.radius * (this.prop("scale") as number));
  }

  private _drawTicks(layout: GenericLayoutType): void {
    layout.addBlockref("DIMTICK_RADIUS", this.target, {
      rotation: this.targetVector.angleDeg + 180,
      xscale: this.prop("tickfactor"),
      yscale: this.prop("tickfactor"),
      layer: this.prop("layer"),
    });
  }
}

/**
 * Calc center point of 3 point arc. ConstructionCircle is defined by 3 points
 * on the circle: point1, point2 and point3.
 */
export function centerOf3pointsArc(
  point1: UVec,
  point2: UVec,
  point3: UVec,
): Vec2 {
  const ray1 = new ConstructionRay(point1, point2);
  const ray2 = new ConstructionRay(point1, point3);
  const midpoint1 = lerp(point1, point2);
  const midpoint2 = lerp(point1, point3);
  const centerRay1 = ray1.orthogonal(midpoint1);
  const centerRay2 = ray2.orthogonal(midpoint2);
  return centerRay1.intersect(centerRay2);
}
