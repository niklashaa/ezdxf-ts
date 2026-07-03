//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/plotter.py

import { pyRound, isClose } from "../../python.js";
import { Vec2, Path, NULLVEC2, ConstructionCircle } from "./deps.js";
import { RGB, Properties } from "./properties.js";
import { Backend } from "./backend.js";
import { PolygonBuffer } from "./polygonBuffer.js";
import { Page } from "./page.js";

/**
 * The `Plotter` class represents a virtual plotter device.
 *
 * The HPGL/2 commands sent by the `Interpreter` are processed into simple
 * polylines and filled polygons and sent to a low level `Backend`.
 *
 * HPGL/2 uses a units system called "Plot Units":
 * 1 plot unit (plu) = 0.025mm; 40 plu = 1 mm; 1016 plu = 1 inch
 *
 * The Plotter device does not support font rendering and page rotation (RO).
 * The scaling commands IP, RP, SC are supported.
 */
export class Plotter {
  backend: Backend;
  private _outputBackend: Backend;
  private _polygonBuffer = new PolygonBuffer();
  page = new Page(1189, 841);
  properties = new Properties();
  isPenDown = false;
  isAbsoluteMode = true;
  isPolygonMode = false;
  hasMergeControl = false;
  private _userLocation: Vec2 = NULLVEC2;
  private _penStateStack: boolean[] = [];

  constructor(backend: Backend) {
    this.backend = backend;
    this._outputBackend = backend;
  }

  /** Returns the current pen location as point in the user coordinate system. */
  get userLocation(): Vec2 {
    return this._userLocation;
  }

  /** Returns the current pen location as page point in plotter units. */
  get pageLocation(): Vec2 {
    const location = this.userLocation;
    return this.page.pagePoint(location.x, location.y);
  }

  setupPage(sizeX: number, sizeY: number): void {
    this.page = new Page(sizeX, sizeY);
  }

  setScalingPoints(p1: Vec2, p2: Vec2): void {
    this.page.setScalingPoints(p1, p2);
  }

  setScalingPointsRelative1(xp1: number, yp1: number): void {
    this.page.setScalingPointsRelative1(xp1, yp1);
  }

  setScalingPointsRelative2(xp1: number, yp1: number, xp2: number, yp2: number): void {
    this.page.setScalingPointsRelative2(xp1, yp1, xp2, yp2);
  }

  resetScaling(): void {
    this.page.resetScaling();
  }

  setPointFactor(origin: Vec2, scaleX: number, scaleY: number): void {
    this.page.setUcs(origin, scaleX, scaleY);
  }

  setIsotropicScaling(
    xMin: number,
    xMax: number,
    yMin: number,
    yMax: number,
    left = 0.5,
    bottom = 0.5,
  ): void {
    this.page.setIsotropicScaling(xMin, xMax, yMin, yMax, left, bottom);
  }

  setAnisotropicScaling(xMin: number, xMax: number, yMin: number, yMax: number): void {
    this.page.setAnisotropicScaling(xMin, xMax, yMin, yMax);
  }

  setMergeControl(status: boolean): void {
    this.hasMergeControl = status;
  }

  penUp(): void {
    this.isPenDown = false;
  }

  penDown(): void {
    this.isPenDown = true;
  }

  pushPenState(): void {
    this._penStateStack.push(this.isPenDown);
  }

  popPenState(): void {
    if (this._penStateStack.length) {
      this.isPenDown = this._penStateStack.pop()!;
    }
  }

  moveTo(location: Vec2): void {
    if (this.isAbsoluteMode) {
      this.moveToAbs(location);
    } else {
      this.moveToRel(location);
    }
  }

  moveToAbs(userLocation: Vec2): void {
    this._userLocation = userLocation;
  }

  moveToRel(userLocation: Vec2): void {
    this._userLocation = this._userLocation.add(userLocation);
  }

  setAbsoluteMode(): void {
    this.isAbsoluteMode = true;
  }

  setRelativeMode(): void {
    this.isAbsoluteMode = false;
  }

  setCurrentPen(index: number): void {
    this.properties.setCurrentPen(index);
  }

  setMaxPenCount(index: number): void {
    this.properties.setMaxPenCount(index);
  }

  setPenWidth(index: number, width: number): void {
    this.properties.setPenWidth(index, width);
  }

  setPenColor(index: number, color: RGB): void {
    this.properties.setPenColor(index, color);
  }

  setFillType(fillType: number, spacing: number, angle: number): void {
    if (fillType === 3 || fillType === 4) {
      // adjust spacing between hatching lines
      spacing = Math.max(...this.page.scaleLength(spacing));
    }
    this.properties.setFillType(fillType, spacing, angle);
  }

  enterPolygonMode(status: number): void {
    this.isPolygonMode = true;
    this.backend = this._polygonBuffer;
    if (status === 0) {
      this._polygonBuffer.reset(this.pageLocation);
    } else if (status === 1) {
      this._polygonBuffer.closePath();
    }
  }

  exitPolygonMode(): void {
    this.isPolygonMode = false;
    this._polygonBuffer.closePath();
    this.backend = this._outputBackend;
  }

  fillPolygon(fillMethod: number): void {
    this.properties.setFillMethod(fillMethod);
    this.plotFilledPolygonBuffer(this._polygonBuffer.getPaths());
  }

  edgePolygon(): void {
    this.plotOutlinePolygonBuffer(this._polygonBuffer.getPaths());
  }

  plotPolyline(points: readonly Vec2[]): void {
    if (points.length === 0) {
      return;
    }
    if (this.isAbsoluteMode) {
      this.plotAbsPolyline(points);
    } else {
      this.plotRelPolyline(points);
    }
  }

  plotAbsPolyline(points: readonly Vec2[]): void {
    // input coordinates are user coordinates
    if (points.length === 0) {
      return;
    }
    const currentPageLocation = this.pageLocation;
    this.moveToAbs(points[points.length - 1]!); // user coordinates!
    if (this.isPenDown) {
      // convert to page coordinates:
      const pagePoints = this.page.pagePoints(points);
      // insert current page location as starting point:
      pagePoints.unshift(currentPageLocation);
      // draw polyline in absolute page coordinates:
      this.backend.drawPolyline(this.properties, pagePoints);
    }
  }

  plotRelPolyline(points: readonly Vec2[]): void {
    // input coordinates are user coordinates
    if (points.length === 0) {
      return;
    }
    // convert to absolute user coordinates:
    this.plotAbsPolyline([...relToAbsPointsDynamic(this.userLocation, points)]);
  }

  plotAbsCircle(radius: number, chordAngle: number): void {
    // radius in user units
    if (this.isPenDown) {
      const center = this.userLocation;
      const vertices: Vec2[] = [];
      for (const a of arcAngles(0, 360.0, chordAngle)) {
        vertices.push(center.add(Vec2.fromDegAngle(a, radius)));
      }
      // draw circle in absolute page coordinates:
      this.backend.drawPolyline(this.properties, vertices);
    }
  }

  plotAbsArc(center: Vec2, sweepAngle: number, chordAngle: number): void {
    const startPoint = this.userLocation;
    const radiusVec = startPoint.sub(center);
    const radius = radiusVec.magnitude;
    const startAngle = radiusVec.angleDeg;
    const endAngle = startAngle + sweepAngle;
    const endPoint = center.add(Vec2.fromDegAngle(endAngle, radius));

    this.moveToAbs(endPoint);
    if (this.isPenDown) {
      const vertices: Vec2[] = [];
      for (const a of arcAngles(startAngle, sweepAngle, chordAngle)) {
        vertices.push(center.add(Vec2.fromDegAngle(a, radius)));
      }
      this.backend.drawPolyline(this.properties, vertices);
    }
  }

  plotRelArc(centerRel: Vec2, sweepAngle: number, chordAngle: number): void {
    this.plotAbsArc(centerRel.add(this.userLocation), sweepAngle, chordAngle);
  }

  plotAbsArcThreePoints(inter: Vec2, end: Vec2, chordAngle: number): void {
    // input coordinates are user coordinates
    const start = this.userLocation;
    const circle = ConstructionCircle.from3p(start, inter, end);
    const center = circle.center;
    const startAngle = start.sub(center).angleDeg;
    const endAngle = end.sub(center).angleDeg;
    const interAngle = inter.sub(center).angleDeg;
    const sweepAngle = sweepingAngle(startAngle, interAngle, endAngle);
    this.plotAbsArc(center, sweepAngle, chordAngle);
  }

  plotRelArcThreePoints(inter: Vec2, end: Vec2, chordAngle: number): void {
    // input coordinates are user coordinates
    const current = this.userLocation;
    this.plotAbsArcThreePoints(current.add(inter), current.add(end), chordAngle);
  }

  plotAbsCubicBezier(ctrl1: Vec2, ctrl2: Vec2, end: Vec2): void {
    // input coordinates are user coordinates
    const currentPageLocation = this.pageLocation;
    this.moveToAbs(end); // user coordinates!
    if (this.isPenDown) {
      // convert to page coordinates:
      const [c1, c2, e] = this.page.pagePoints([ctrl1, ctrl2, end]);
      // draw cubic bezier curve in absolute page coordinates:
      const p = new Path(currentPageLocation);
      p.curve4To(e!, c1!, c2!);
      this.backend.drawPaths(this.properties, [p], false);
    }
  }

  plotRelCubicBezier(ctrl1: Vec2, ctrl2: Vec2, end: Vec2): void {
    // input coordinates are user coordinates
    const [c1, c2, e] = relToAbsPointsStatic(this.userLocation, [ctrl1, ctrl2, end]);
    this.plotAbsCubicBezier(c1!, c2!, e!);
  }

  plotFilledPolygonBuffer(paths: readonly Path[]): void {
    // input coordinates are page coordinates!
    this.backend.drawPaths(this.properties, paths, true);
  }

  plotOutlinePolygonBuffer(paths: readonly Path[]): void {
    // input coordinates are page coordinates!
    this.backend.drawPaths(this.properties, paths, false);
  }
}

/**
 * Returns the absolute location of increment points, each point is an increment
 * of the previous point starting at the current pen location.
 */
export function* relToAbsPointsDynamic(
  current: Vec2,
  points: readonly Vec2[],
): IterableIterator<Vec2> {
  for (const point of points) {
    current = current.add(point);
    yield current;
  }
}

/**
 * Returns the absolute location of increment points, all points are relative to
 * the current pen location.
 */
export function relToAbsPointsStatic(current: Vec2, points: readonly Vec2[]): Vec2[] {
  return points.map((point) => current.add(point));
}

export function* arcAngles(
  start: number,
  sweepAngle: number,
  chordAngle: number,
): IterableIterator<number> {
  // clamp to 0.5 .. 180
  chordAngle = Math.min(180.0, Math.max(0.5, chordAngle));
  const count = Math.abs(pyRound(sweepAngle / chordAngle));
  const delta = sweepAngle / count;
  for (let index = 0; index < count + 1; index++) {
    yield start + delta * index;
  }
}

/**
 * Returns the sweeping angle from start angle to end angle passing the
 * intermediate angle.
 */
export function sweepingAngle(
  start: number,
  intermediate: number,
  end: number,
): number {
  start = pyMod(start, 360.0);
  intermediate = pyMod(intermediate, 360.0);
  end = pyMod(end, 360.0);
  const angle = end - start;
  const iToS = start - intermediate;
  const iToE = end - intermediate;
  if (isClose(Math.abs(iToE) + Math.abs(iToS), Math.abs(angle))) {
    return angle;
  } else {
    // return complementary angle with opposite orientation
    if (angle < 0) {
      return 360.0 + angle;
    } else {
      return angle - 360.0;
    }
  }
}

function pyMod(a: number, b: number): number {
  return ((a % b) + b) % b;
}
