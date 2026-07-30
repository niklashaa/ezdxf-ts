//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// Port of upstream/src/ezdxf/addons/hpgl2/polygon_buffer.py
import { Backend } from "./backend.js";
import { Path } from "./deps.js";
export class PolygonBuffer extends Backend {
    path = new Path();
    startNewSubPolygon = false;
    drawPolyline(_properties, points) {
        if (points.length === 0) {
            return;
        }
        let index = 0;
        if (this.startNewSubPolygon) {
            this.startNewSubPolygon = false;
            const count = points.length;
            while (this.path.end.isclose(points[index])) {
                index += 1;
                if (index === count) {
                    return;
                }
            }
            this.path.moveTo(points[index]);
        }
        for (const p of points.slice(index + 1)) {
            this.path.lineTo(p);
        }
    }
    drawPaths(_properties, paths, filled) {
        if (filled) {
            throw new Error("NotImplementedError");
        }
        for (const p of paths) {
            if (p.length === 0) {
                continue;
            }
            if (this.startNewSubPolygon) {
                this.startNewSubPolygon = false;
                this.path.moveTo(p.start);
            }
            this.path.appendPath(p);
        }
    }
    getPaths() {
        return [...this.path.subPaths()];
    }
    closePath() {
        if (this.path.length) {
            this.path.closeSubPath();
            this.startNewSubPolygon = true;
        }
    }
    reset(location) {
        this.path = new Path(location);
        this.startNewSubPolygon = false;
    }
}
