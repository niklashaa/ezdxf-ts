//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/page.py
//
// 1 plot unit (plu) = 0.025mm; 40 plu = 1 mm; 1016 plu = 1 inch; 3.39 plu = 1 dot @300 dpi
import { isClose } from "../../python.js";
import { Vec2, NULLVEC2 } from "./deps.js";
export const INCH_TO_PLU = 1016;
export const MM_TO_PLU = 40;
function copysign(magnitude, sign) {
    const a = Math.abs(magnitude);
    return sign < 0 || Object.is(sign, -0) ? -a : a;
}
export class Page {
    sizeX; // in plotter units (plu)
    sizeY; // plu
    p1 = NULLVEC2; // plu
    p2;
    userScaling = false;
    userScaleX = 1.0;
    userScaleY = 1.0;
    userOrigin = NULLVEC2; // plu
    constructor(sizeX, sizeY) {
        this.sizeX = Math.trunc(sizeX);
        this.sizeY = Math.trunc(sizeY);
        this.p2 = new Vec2(sizeX, sizeY);
    }
    setScalingPoints(p1, p2) {
        this.resetScaling();
        this.p1 = new Vec2(p1);
        this.p2 = new Vec2(p2);
    }
    applyScalingFactors(sx, sy) {
        this.setUcs(this.userOrigin, this.userScaleX * sx, this.userScaleY * sy);
    }
    setScalingPointsRelative1(xp1, yp1) {
        const size = this.p2.sub(this.p1);
        const p1 = new Vec2(this.sizeX * xp1, this.sizeY * yp1);
        this.setScalingPoints(p1, p1.add(size));
    }
    setScalingPointsRelative2(xp1, yp1, xp2, yp2) {
        const p1 = new Vec2(this.sizeX * xp1, this.sizeY * yp1);
        const p2 = new Vec2(this.sizeX * xp2, this.sizeY * yp2);
        this.setScalingPoints(p1, p2);
    }
    resetScaling() {
        this.p1 = NULLVEC2;
        this.p2 = new Vec2(this.sizeX, this.sizeY);
        this.setUcs(NULLVEC2);
    }
    setIsotropicScaling(xMin, xMax, yMin, yMax, left = 0.5, bottom = 0.5) {
        const size = this.p2.sub(this.p1);
        const deltaX = xMax - xMin;
        const deltaY = yMax - yMin;
        let scaleX = 1.0;
        if (Math.abs(deltaX) > 1e-9) {
            scaleX = size.x / deltaX;
        }
        let scaleY = 1.0;
        if (Math.abs(deltaY) > 1e-9) {
            scaleY = size.y / deltaY;
        }
        const scale = Math.min(Math.abs(scaleX), Math.abs(scaleY));
        scaleX = copysign(scale, scaleX);
        scaleY = copysign(scale, scaleY);
        const offsetX = (size.x - deltaX * scaleX) * left;
        const offsetY = (size.y - deltaY * scaleY) * bottom;
        const originX = this.p1.x + offsetX - xMin * scaleX;
        const originY = this.p1.y + offsetY - yMin * scaleY;
        this.setUcs(new Vec2(originX, originY), scaleX, scaleY);
    }
    setAnisotropicScaling(xMin, xMax, yMin, yMax) {
        const size = this.p2.sub(this.p1);
        const deltaX = xMax - xMin;
        const deltaY = yMax - yMin;
        let scaleX = 1.0;
        if (Math.abs(deltaX) > 1e-9) {
            scaleX = size.x / deltaX;
        }
        let scaleY = 1.0;
        if (Math.abs(deltaY) > 1e-9) {
            scaleY = size.y / deltaY;
        }
        const originX = this.p1.x - xMin * scaleX;
        const originY = this.p1.y - yMin * scaleY;
        this.setUcs(new Vec2(originX, originY), scaleX, scaleY);
    }
    setUcs(origin, sx = 1.0, sy = 1.0) {
        this.userOrigin = new Vec2(origin);
        this.userScaleX = sx;
        this.userScaleY = sy;
        if (Math.abs(this.userScaleX) < 1e-6) {
            this.userScaleX = 1.0;
        }
        if (Math.abs(this.userScaleY) < 1e-6) {
            this.userScaleY = 1.0;
        }
        if (isClose(this.userScaleX, 1.0) && isClose(this.userScaleY, 1.0)) {
            this.userScaling = false;
        }
        else {
            this.userScaling = true;
        }
    }
    /** Returns the page location as page point in plotter units. */
    pagePoint(x, y) {
        return this.pageVector(x, y).add(this.userOrigin);
    }
    /** Returns the user vector in page vector in plotter units. */
    pageVector(x, y) {
        if (this.userScaling) {
            x = this.userScaleX * x;
            y = this.userScaleY * y;
        }
        return new Vec2(x, y);
    }
    /** Returns all user points as page points in plotter units. */
    pagePoints(points) {
        return points.map((p) => this.pagePoint(p.x, p.y));
    }
    /** Returns all user vectors as page vectors in plotter units. */
    pageVectors(vectors) {
        return vectors.map((p) => this.pageVector(p.x, p.y));
    }
    /** Scale a length in user units to plotter units, scaling can be non-uniform. */
    scaleLength(length) {
        return [length * this.userScaleX, length * this.userScaleY];
    }
}
