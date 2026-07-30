import { Command, Curve3To, Curve4To } from "../../path/index.js";
import { pyRound } from "../../python.js";
import { BackendInterface, } from "./backend.js";
import { LineweightPolicy } from "./config.js";
import * as layout from "./layout.js";
import * as recorder from "./recorder.js";
/** Minimal ElementTree-compatible XML element. */
export class XmlElement {
    tag;
    attrib = new Map();
    children = [];
    text = null;
    constructor(tag, attrib = {}) {
        this.tag = tag;
        for (const [k, v] of Object.entries(attrib)) {
            this.attrib.set(k, v);
        }
    }
    set(key, value) {
        this.attrib.set(key, value);
    }
    get(key) {
        return this.attrib.get(key);
    }
    append(child) {
        this.children.push(child);
    }
    get length() {
        return this.children.length;
    }
    /** ET.SubElement(parent, tag, **attribs). */
    static subElement(parent, tag, attrib = {}) {
        const element = new XmlElement(tag, attrib);
        parent.append(element);
        return element;
    }
    /** ET.tostring(self, encoding="unicode", xml_declaration=...). */
    toString(xmlDeclaration = false) {
        let s = this._serialize();
        if (xmlDeclaration) {
            s = "<?xml version='1.0' encoding='utf-8'?>\n" + s;
        }
        return s;
    }
    _serialize() {
        let attrs = "";
        for (const [k, v] of this.attrib) {
            attrs += ` ${k}="${escapeAttr(v)}"`;
        }
        const hasContent = this.children.length > 0 || (this.text !== null && this.text !== "");
        if (!hasContent) {
            return `<${this.tag}${attrs} />`;
        }
        let inner = "";
        if (this.text !== null) {
            inner += escapeText(this.text);
        }
        for (const child of this.children) {
            inner += child._serialize();
        }
        return `<${this.tag}${attrs}>${inner}</${this.tag}>`;
    }
}
function escapeAttr(s) {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
function escapeText(s) {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
/**
 * Native SVG rendering backend. Records the frontend output via the Recorder
 * backend and replays it onto {@link SVGRenderBackend}.
 */
export class SVGBackend extends recorder.Recorder {
    _initFlipY = true;
    transformationMatrix = null;
    getXmlRootElement(page, opts = {}) {
        const topOrigin = true;
        let settings = (opts.settings ?? new layout.Settings()).copy();
        // This player changes the original recordings!
        const player = this.player();
        let renderBox = opts.renderBox ?? null;
        if (renderBox === null) {
            renderBox = player.bbox();
        }
        // the page origin (0, 0) is in the top-left corner.
        const outputLayout = new layout.Layout(renderBox, this._initFlipY);
        page = outputLayout.getFinalPage(page, settings);
        if (page.width === 0 || page.height === 0) {
            return new XmlElement("svg"); // empty page
        }
        this.transformationMatrix = outputLayout.getPlacementMatrix(page, settings, topOrigin);
        // transform content to the output coordinate space:
        player.transform(this.transformationMatrix);
        if (settings.cropAtMargins) {
            const [p1, p2] = page.getMarginRect(topOrigin); // in mm
            const outputScale = settings.pageOutputScaleFactor(page);
            const maxSagitta = 0.1 * outputScale; // curve approximation 0.1 mm
            player.cropRect(p1.mul(outputScale), p2.mul(outputScale), maxSagitta);
        }
        this._initFlipY = false;
        const backend = SVGBackend.makeBackend(page, settings);
        player.replay(backend);
        return backend.getXmlRootElement();
    }
    /** Returns the XML data as a string. */
    getString(page, opts = {}) {
        const xml = this.getXmlRootElement(page, {
            settings: opts.settings,
            renderBox: opts.renderBox,
        });
        return xml.toString(opts.xmlDeclaration ?? true);
    }
    /** Override this method to use a customized render backend. */
    static makeBackend(page, settings) {
        return new SVGRenderBackend(page, settings);
    }
}
export function makeViewBox(page, outputCoordinateSpace) {
    const size = pyRound(outputCoordinateSpace);
    if (page.width > page.height) {
        return [size, pyRound(size * (page.height / page.width))];
    }
    return [pyRound(size * (page.width / page.height)), size];
}
export function scalePageToViewBox(page, outputCoordinateSpace) {
    return Math.min(outputCoordinateSpace / page.width, outputCoordinateSpace / page.height);
}
export class Styles {
    _xml;
    _classNames = new Map();
    _counter = 1;
    constructor(xml) {
        this._xml = xml;
    }
    getClass(opts = {}) {
        const stroke = opts.stroke ?? "none";
        const strokeWidth = opts.strokeWidth ?? "none";
        const strokeOpacity = opts.strokeOpacity ?? 1.0;
        const fill = opts.fill ?? "none";
        const fillOpacity = opts.fillOpacity ?? 1.0;
        const style = `{stroke: ${stroke}; ` +
            `stroke-width: ${strokeWidth}; ` +
            `stroke-opacity: ${strokeOpacity.toFixed(3)}; ` +
            `fill: ${fill}; ` +
            `fill-opacity: ${fillOpacity.toFixed(3)};}`;
        const existing = this._classNames.get(style);
        if (existing !== undefined) {
            return existing;
        }
        const name = `C${this._counter.toString(16).toUpperCase()}`;
        this._counter += 1;
        this._addClass(name, style);
        this._classNames.set(style, name);
        return name;
    }
    _addClass(name, styleStr) {
        const style = new XmlElement("style");
        style.text = `.${name} ${styleStr}`;
        this._xml.append(style);
    }
}
function fmt0(v) {
    // Python "{:.0f}" — round half to even, then no fractional part.
    const r = pyRound(v, 0);
    return Object.is(r, -0) ? "0" : String(r);
}
export class SVGRenderBackend extends BackendInterface {
    settings;
    _strokeWidthCache = new Map();
    strokeWidthScale;
    minLineweight = 0.05; // in mm, set by configure()
    lineweightScaling = 1.0; // set by configure()
    lineweightPolicy = LineweightPolicy.ABSOLUTE; // set by configure()
    maxStrokeWidth;
    minStrokeWidth;
    fixedStrokeWidth;
    root;
    styles;
    background;
    entities;
    constructor(page, settings) {
        super();
        this.settings = settings;
        const [viewBoxWidth, viewBoxHeight] = makeViewBox(page, settings.outputCoordinateSpace);
        // StrokeWidthPolicy.absolute: stroke-width in mm as resolved by the frontend
        this.strokeWidthScale = viewBoxWidth / page.widthInMm;
        this.maxStrokeWidth = Math.trunc(settings.outputCoordinateSpace * settings.maxStrokeWidth);
        this.minStrokeWidth = Math.trunc(this.maxStrokeWidth * settings.minStrokeWidth);
        this.fixedStrokeWidth = Math.trunc(this.maxStrokeWidth * settings.fixedStrokeWidth);
        this.root = new XmlElement("svg", {
            xmlns: "http://www.w3.org/2000/svg",
            width: `${gfmt(page.widthInMm)}mm`,
            height: `${gfmt(page.heightInMm)}mm`,
            viewBox: `0 0 ${viewBoxWidth} ${viewBoxHeight}`,
        });
        this.styles = new Styles(XmlElement.subElement(this.root, "defs"));
        this.background = XmlElement.subElement(this.root, "rect", {
            fill: "white",
            x: "0",
            y: "0",
            width: String(viewBoxWidth),
            height: String(viewBoxHeight),
        });
        this.entities = XmlElement.subElement(this.root, "g");
        this.entities.set("stroke-linecap", "round");
        this.entities.set("stroke-linejoin", "round");
        this.entities.set("fill-rule", "evenodd");
    }
    getXmlRootElement() {
        return this.root;
    }
    addStrokes(d, properties) {
        if (!d) {
            return;
        }
        const element = XmlElement.subElement(this.entities, "path", { d });
        const strokeWidth = this.resolveStrokeWidth(properties.lineweight);
        const [strokeColor, strokeOpacity] = this.resolveColor(properties.color);
        const cls = this.styles.getClass({
            stroke: strokeColor,
            strokeWidth,
            strokeOpacity,
        });
        element.set("class", cls);
    }
    addFilling(d, properties) {
        if (!d) {
            return;
        }
        const element = XmlElement.subElement(this.entities, "path", { d });
        const [fillColor, fillOpacity] = this.resolveColor(properties.color);
        const cls = this.styles.getClass({ fill: fillColor, fillOpacity });
        element.set("class", cls);
    }
    resolveColor(color) {
        return [color.slice(0, 7), alphaToOpacity(color.slice(7, 9))];
    }
    resolveStrokeWidth(width) {
        const cached = this._strokeWidthCache.get(width);
        if (cached !== undefined) {
            return cached;
        }
        let strokeWidth = this.fixedStrokeWidth;
        const policy = this.lineweightPolicy;
        if (policy === LineweightPolicy.ABSOLUTE) {
            if (this.lineweightScaling) {
                width = Math.max(this.minLineweight, width) * this.lineweightScaling;
            }
            else {
                width = this.minLineweight;
            }
            strokeWidth = pyRound(width * this.strokeWidthScale);
        }
        else if (policy === LineweightPolicy.RELATIVE) {
            strokeWidth = mapLineweightToStrokeWidth(width, this.minStrokeWidth, this.maxStrokeWidth);
        }
        this._strokeWidthCache.set(width, strokeWidth);
        return strokeWidth;
    }
    setBackground(color) {
        const colorStr = color.slice(0, 7);
        const opacity = alphaToOpacity(color.slice(7, 9));
        this.background.set("fill", colorStr);
        this.background.set("fill-opacity", String(opacity));
    }
    drawPoint(pos, properties) {
        this.addStrokes(SVGRenderBackend.makePolylineStr([pos, pos]), properties);
    }
    drawLine(start, end, properties) {
        this.addStrokes(SVGRenderBackend.makePolylineStr([start, end]), properties);
    }
    drawSolidLines(lines, properties) {
        const list = [...lines];
        if (list.length === 0) {
            return;
        }
        this.addStrokes(SVGRenderBackend.makeMultiLineStr(list), properties);
    }
    drawPath(path, properties) {
        this.addStrokes(SVGRenderBackend.makePathStr(path), properties);
    }
    drawFilledPaths(paths, properties) {
        const d = [];
        for (const path of paths) {
            if (path.length) {
                d.push(SVGRenderBackend.makePathStr(path, true));
            }
        }
        this.addFilling(d.join(" "), properties);
    }
    drawFilledPolygon(points, properties) {
        this.addFilling(SVGRenderBackend.makePolylineStr(points.vertices(), true), properties);
    }
    drawImage(_imageData, _properties) {
        // TODO: not implemented
    }
    static makePolylineStr(points, close = false) {
        if (points.length < 2) {
            return "";
        }
        let current = points[0];
        // first move is absolute, consecutive lines are relative:
        const d = [`M ${fmt0(current.x)} ${fmt0(current.y)}`, "l"];
        for (const point of points.slice(1)) {
            const relative = point.sub(current);
            current = point;
            d.push(`${fmt0(relative.x)} ${fmt0(relative.y)}`);
        }
        if (close) {
            d.push("Z");
        }
        return d.join(" ");
    }
    static makeMultiLineStr(lines) {
        let [start, end] = lines[0];
        const d = [
            `M ${fmt0(start.x)} ${fmt0(start.y)}`,
            `l ${fmt0(end.sub(start).x)} ${fmt0(end.sub(start).y)}`,
        ];
        let current = end;
        for (const [s, e] of lines.slice(1)) {
            d.push(`m ${fmt0(s.sub(current).x)} ${fmt0(s.sub(current).y)}`);
            current = s;
            d.push(`l ${fmt0(e.sub(current).x)} ${fmt0(e.sub(current).y)}`);
            current = e;
        }
        return d.join(" ");
    }
    static makePathStr(path, close = false) {
        if (path.length === 0) {
            return "";
        }
        const d = [`M ${fmt0(path.start.x)} ${fmt0(path.start.y)}`];
        let current = path.start;
        for (const cmd of path.commands()) {
            const end = cmd.end;
            if (cmd.type === Command.MOVE_TO) {
                d.push(`m ${fmt0(end.sub(current).x)} ${fmt0(end.sub(current).y)}`);
            }
            else if (cmd.type === Command.LINE_TO) {
                d.push(`l ${fmt0(end.sub(current).x)} ${fmt0(end.sub(current).y)}`);
            }
            else if (cmd instanceof Curve3To) {
                const c = cmd.ctrl.sub(current);
                const e = end.sub(current);
                d.push(`q ${fmt0(c.x)} ${fmt0(c.y)} ${fmt0(e.x)} ${fmt0(e.y)}`);
            }
            else if (cmd instanceof Curve4To) {
                const c1 = cmd.ctrl1.sub(current);
                const c2 = cmd.ctrl2.sub(current);
                const e = end.sub(current);
                d.push(`c ${fmt0(c1.x)} ${fmt0(c1.y)} ${fmt0(c2.x)} ${fmt0(c2.y)} ${fmt0(e.x)} ${fmt0(e.y)}`);
            }
            current = end;
        }
        if (close) {
            d.push("Z");
        }
        return d.join(" ");
    }
    configure(config) {
        this.lineweightPolicy = config.lineweightPolicy;
        if (config.minLineweight) {
            // config.min_lineweight in 1/300 inch!
            const minLineweightMm = (config.minLineweight * 25.4) / 300;
            this.minLineweight = Math.max(0.05, minLineweightMm);
        }
        this.lineweightScaling = config.lineweightScaling;
    }
    clear() { }
    finalize() { }
    enterEntity() { }
    exitEntity() { }
}
export function alphaToOpacity(alpha) {
    // stroke-opacity: 0.0 = transparent; 1.0 = opaque
    if (alpha.length) {
        const v = parseInt(alpha, 16);
        if (!Number.isNaN(v)) {
            return v / 255;
        }
    }
    return 1.0;
}
export function mapLineweightToStrokeWidth(lineweight, minStrokeWidth, maxStrokeWidth, minLineweight = 0.05, // defined by DXF
maxLineweight = 2.11) {
    lineweight =
        Math.max(Math.min(lineweight, maxLineweight), minLineweight) - minLineweight;
    const factor = (maxStrokeWidth - minStrokeWidth) / (maxLineweight - minLineweight);
    return minStrokeWidth + pyRound(lineweight * factor);
}
/** Python "{:g}" formatting for the values used here (page dimensions in mm). */
function gfmt(x) {
    if (Number.isInteger(x)) {
        return String(x);
    }
    // 6 significant digits like Python %g, trailing zeros stripped.
    let s = x.toPrecision(6);
    if (s.includes(".")) {
        s = s.replace(/0+$/, "").replace(/\.$/, "");
    }
    return s;
}
