//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/plotter.py
import { pyRound, isClose } from "../../python.js";
import { Vec2, Path, NULLVEC2, ConstructionCircle } from "./deps.js";
import { Properties } from "./properties.js";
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
    backend;
    _outputBackend;
    _polygonBuffer = new PolygonBuffer();
    page = new Page(1189, 841);
    properties = new Properties();
    isPenDown = false;
    isAbsoluteMode = true;
    isPolygonMode = false;
    hasMergeControl = false;
    _userLocation = NULLVEC2;
    _penStateStack = [];
    constructor(backend) {
        this.backend = backend;
        this._outputBackend = backend;
    }
    /** Returns the current pen location as point in the user coordinate system. */
    get userLocation() {
        return this._userLocation;
    }
    /** Returns the current pen location as page point in plotter units. */
    get pageLocation() {
        const location = this.userLocation;
        return this.page.pagePoint(location.x, location.y);
    }
    setupPage(sizeX, sizeY) {
        this.page = new Page(sizeX, sizeY);
    }
    setScalingPoints(p1, p2) {
        this.page.setScalingPoints(p1, p2);
    }
    setScalingPointsRelative1(xp1, yp1) {
        this.page.setScalingPointsRelative1(xp1, yp1);
    }
    setScalingPointsRelative2(xp1, yp1, xp2, yp2) {
        this.page.setScalingPointsRelative2(xp1, yp1, xp2, yp2);
    }
    resetScaling() {
        this.page.resetScaling();
    }
    setPointFactor(origin, scaleX, scaleY) {
        this.page.setUcs(origin, scaleX, scaleY);
    }
    setIsotropicScaling(xMin, xMax, yMin, yMax, left = 0.5, bottom = 0.5) {
        this.page.setIsotropicScaling(xMin, xMax, yMin, yMax, left, bottom);
    }
    setAnisotropicScaling(xMin, xMax, yMin, yMax) {
        this.page.setAnisotropicScaling(xMin, xMax, yMin, yMax);
    }
    setMergeControl(status) {
        this.hasMergeControl = status;
    }
    penUp() {
        this.isPenDown = false;
    }
    penDown() {
        this.isPenDown = true;
    }
    pushPenState() {
        this._penStateStack.push(this.isPenDown);
    }
    popPenState() {
        if (this._penStateStack.length) {
            this.isPenDown = this._penStateStack.pop();
        }
    }
    moveTo(location) {
        if (this.isAbsoluteMode) {
            this.moveToAbs(location);
        }
        else {
            this.moveToRel(location);
        }
    }
    moveToAbs(userLocation) {
        this._userLocation = userLocation;
    }
    moveToRel(userLocation) {
        this._userLocation = this._userLocation.add(userLocation);
    }
    setAbsoluteMode() {
        this.isAbsoluteMode = true;
    }
    setRelativeMode() {
        this.isAbsoluteMode = false;
    }
    setCurrentPen(index) {
        this.properties.setCurrentPen(index);
    }
    setMaxPenCount(index) {
        this.properties.setMaxPenCount(index);
    }
    setPenWidth(index, width) {
        this.properties.setPenWidth(index, width);
    }
    setPenColor(index, color) {
        this.properties.setPenColor(index, color);
    }
    setFillType(fillType, spacing, angle) {
        if (fillType === 3 || fillType === 4) {
            // adjust spacing between hatching lines
            spacing = Math.max(...this.page.scaleLength(spacing));
        }
        this.properties.setFillType(fillType, spacing, angle);
    }
    enterPolygonMode(status) {
        this.isPolygonMode = true;
        this.backend = this._polygonBuffer;
        if (status === 0) {
            this._polygonBuffer.reset(this.pageLocation);
        }
        else if (status === 1) {
            this._polygonBuffer.closePath();
        }
    }
    exitPolygonMode() {
        this.isPolygonMode = false;
        this._polygonBuffer.closePath();
        this.backend = this._outputBackend;
    }
    fillPolygon(fillMethod) {
        this.properties.setFillMethod(fillMethod);
        this.plotFilledPolygonBuffer(this._polygonBuffer.getPaths());
    }
    edgePolygon() {
        this.plotOutlinePolygonBuffer(this._polygonBuffer.getPaths());
    }
    plotPolyline(points) {
        if (points.length === 0) {
            return;
        }
        if (this.isAbsoluteMode) {
            this.plotAbsPolyline(points);
        }
        else {
            this.plotRelPolyline(points);
        }
    }
    plotAbsPolyline(points) {
        // input coordinates are user coordinates
        if (points.length === 0) {
            return;
        }
        const currentPageLocation = this.pageLocation;
        this.moveToAbs(points[points.length - 1]); // user coordinates!
        if (this.isPenDown) {
            // convert to page coordinates:
            const pagePoints = this.page.pagePoints(points);
            // insert current page location as starting point:
            pagePoints.unshift(currentPageLocation);
            // draw polyline in absolute page coordinates:
            this.backend.drawPolyline(this.properties, pagePoints);
        }
    }
    plotRelPolyline(points) {
        // input coordinates are user coordinates
        if (points.length === 0) {
            return;
        }
        // convert to absolute user coordinates:
        this.plotAbsPolyline([...relToAbsPointsDynamic(this.userLocation, points)]);
    }
    plotAbsCircle(radius, chordAngle) {
        // radius in user units
        if (this.isPenDown) {
            const center = this.userLocation;
            const vertices = [];
            for (const a of arcAngles(0, 360.0, chordAngle)) {
                vertices.push(center.add(Vec2.fromDegAngle(a, radius)));
            }
            // draw circle in absolute page coordinates:
            this.backend.drawPolyline(this.properties, vertices);
        }
    }
    plotAbsArc(center, sweepAngle, chordAngle) {
        const startPoint = this.userLocation;
        const radiusVec = startPoint.sub(center);
        const radius = radiusVec.magnitude;
        const startAngle = radiusVec.angleDeg;
        const endAngle = startAngle + sweepAngle;
        const endPoint = center.add(Vec2.fromDegAngle(endAngle, radius));
        this.moveToAbs(endPoint);
        if (this.isPenDown) {
            const vertices = [];
            for (const a of arcAngles(startAngle, sweepAngle, chordAngle)) {
                vertices.push(center.add(Vec2.fromDegAngle(a, radius)));
            }
            this.backend.drawPolyline(this.properties, vertices);
        }
    }
    plotRelArc(centerRel, sweepAngle, chordAngle) {
        this.plotAbsArc(centerRel.add(this.userLocation), sweepAngle, chordAngle);
    }
    plotAbsArcThreePoints(inter, end, chordAngle) {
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
    plotRelArcThreePoints(inter, end, chordAngle) {
        // input coordinates are user coordinates
        const current = this.userLocation;
        this.plotAbsArcThreePoints(current.add(inter), current.add(end), chordAngle);
    }
    plotAbsCubicBezier(ctrl1, ctrl2, end) {
        // input coordinates are user coordinates
        const currentPageLocation = this.pageLocation;
        this.moveToAbs(end); // user coordinates!
        if (this.isPenDown) {
            // convert to page coordinates:
            const [c1, c2, e] = this.page.pagePoints([ctrl1, ctrl2, end]);
            // draw cubic bezier curve in absolute page coordinates:
            const p = new Path(currentPageLocation);
            p.curve4To(e, c1, c2);
            this.backend.drawPaths(this.properties, [p], false);
        }
    }
    plotRelCubicBezier(ctrl1, ctrl2, end) {
        // input coordinates are user coordinates
        const [c1, c2, e] = relToAbsPointsStatic(this.userLocation, [ctrl1, ctrl2, end]);
        this.plotAbsCubicBezier(c1, c2, e);
    }
    plotFilledPolygonBuffer(paths) {
        // input coordinates are page coordinates!
        this.backend.drawPaths(this.properties, paths, true);
    }
    plotOutlinePolygonBuffer(paths) {
        // input coordinates are page coordinates!
        this.backend.drawPaths(this.properties, paths, false);
    }
}
/**
 * Returns the absolute location of increment points, each point is an increment
 * of the previous point starting at the current pen location.
 */
export function* relToAbsPointsDynamic(current, points) {
    for (const point of points) {
        current = current.add(point);
        yield current;
    }
}
/**
 * Returns the absolute location of increment points, all points are relative to
 * the current pen location.
 */
export function relToAbsPointsStatic(current, points) {
    return points.map((point) => current.add(point));
}
export function* arcAngles(start, sweepAngle, chordAngle) {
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
export function sweepingAngle(start, intermediate, end) {
    start = pyMod(start, 360.0);
    intermediate = pyMod(intermediate, 360.0);
    end = pyMod(end, 360.0);
    const angle = end - start;
    const iToS = start - intermediate;
    const iToE = end - intermediate;
    if (isClose(Math.abs(iToE) + Math.abs(iToS), Math.abs(angle))) {
        return angle;
    }
    else {
        // return complementary angle with opposite orientation
        if (angle < 0) {
            return 360.0 + angle;
        }
        else {
            return angle - 360.0;
        }
    }
}
function pyMod(a, b) {
    return ((a % b) + b) % b;
}
