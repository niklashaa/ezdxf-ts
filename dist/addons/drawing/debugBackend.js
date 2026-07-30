import { Backend } from "./backend.js";
import { Configuration } from "./config.js";
/**
 * The basic backend has no drawPath() support and approximates all curves by
 * lines.
 */
export class BasicBackend extends Backend {
    collector = [];
    constructor() {
        super();
        this.configure(new Configuration());
    }
    drawPoint(pos, properties) {
        this.collector.push(["point", pos, properties]);
    }
    drawLine(start, end, properties) {
        this.collector.push(["line", start, end, properties]);
    }
    drawFilledPolygon(points, properties) {
        this.collector.push(["filled_polygon", points, properties]);
    }
    drawImage(imageData, properties) {
        this.collector.push(["image", imageData, properties]);
    }
    setBackground(color) {
        this.collector.push(["bgcolor", color]);
    }
    clear() {
        this.collector = [];
    }
}
export class PathBackend extends BasicBackend {
    drawPath(path, properties) {
        this.collector.push(["path", path, properties]);
    }
    drawFilledPaths(paths, properties) {
        this.collector.push(["filled_path", [...paths], properties]);
    }
}
