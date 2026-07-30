// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
// Debugging tools to analyze DXF entities.
//
// Port of ezdxf/tools/analyze.py — the HatchAnalyzer (draws boundary markers and
// prints a structural report of a HATCH/MPOLYGON) and the MultileaderAnalyzer
// (prints the attributes of a MULTILEADER). See CONVENTIONS.md.
//
// PORT DEVIATIONS
// ---------------------------------------------------------------------------
// * The `print_*` methods write to stdout upstream; here they `console.log` the
//   corresponding `*_attributes()`/`report()` strings, which are unchanged.
// * The attribute reports iterate Python instance `__dict__`. The TS equivalent
//   (`ownDataEntries`) walks own enumerable data properties; field *names* are
//   the TS (camelCase / snake_case-as-ported) names, not the Python names, and
//   value formatting uses JS `String()`. There is no upstream test for this
//   module, so these report strings are best-effort, not byte-for-byte.
// * `textwrap.shorten` is reimplemented as a local `shorten` helper.
import * as ezdxf from "../index.js";
import * as colors from "../colors.js";
import { Vec2 } from "../math/index.js";
import * as const_ from "../lldxf/const.js";
import { TextEntityAlignment } from "../enums.js";
import { MLeaderStyleOverride, OVERRIDE_FLAG } from "../render/mleaderRenderer.js";
import { printBitmask } from "./debug.js";
import { EdgePath, PolylinePath, LineEdge, ArcEdge, EllipseEdge, SplineEdge, } from "../entities/boundaryPaths.js";
export const EDGE_START_MARKER = "EDGE_START_MARKER";
export const EDGE_END_MARKER = "EDGE_END_MARKER";
export const HATCH_LAYER = "HATCH";
export const POLYLINE_LAYER = "POLYLINE_MARKER";
export const LINE_LAYER = "LINE_MARKER";
export const ARC_LAYER = "ARC_MARKER";
export const ELLIPSE_LAYER = "ELLIPSE_MARKER";
export const SPLINE_LAYER = "SPLINE_MARKER";
export class HatchAnalyzer {
    markerSize;
    angle;
    doc;
    msp;
    constructor({ markerSize = 1.0, angle = 45, } = {}) {
        this.markerSize = markerSize;
        this.angle = angle;
        this.doc = ezdxf.new();
        this.msp = this.doc.modelspace();
        this.initLayers();
        this.initMarkers();
    }
    initLayers() {
        this.doc.layers.add(POLYLINE_LAYER, { color: colors.YELLOW });
        this.doc.layers.add(LINE_LAYER, { color: colors.RED });
        this.doc.layers.add(ARC_LAYER, { color: colors.GREEN });
        this.doc.layers.add(ELLIPSE_LAYER, { color: colors.MAGENTA });
        this.doc.layers.add(SPLINE_LAYER, { color: colors.CYAN });
        this.doc.layers.add(HATCH_LAYER);
    }
    initMarkers() {
        let blk = this.doc.blocks.new(EDGE_START_MARKER);
        const attribs = { layer: "0" }; // from INSERT
        const radius = this.markerSize / 2.0;
        const height = radius;
        // start marker: 0-- name
        blk.addCircle([0, 0], radius, attribs);
        const textStart = radius * 4;
        blk.addLine([radius, 0], [textStart - radius / 2.0, 0], attribs);
        let text = blk.addAttdef("NAME", [0, 0], "", { dxfattribs: attribs });
        text.dxf.height = height;
        text.setPlacement([textStart, 0], null, TextEntityAlignment.MIDDLE_LEFT);
        // end marker: name --X
        blk = this.doc.blocks.new(EDGE_END_MARKER);
        blk.addLine([-radius, -radius], [radius, radius], attribs);
        blk.addLine([-radius, radius], [radius, -radius], attribs);
        const textStart2 = -radius * 4;
        blk.addLine([-radius, 0], [textStart2 + radius / 2.0, 0], attribs);
        text = blk.addAttdef("NAME", [0, 0], "", { dxfattribs: attribs });
        text.dxf.height = height;
        text.setPlacement([textStart2, 0], null, TextEntityAlignment.MIDDLE_RIGHT);
    }
    // PORT: `export(name)` saves to disk — no filesystem in the browser. Use
    // `this.doc.dxfstr()` / the writer API to obtain the DXF text instead.
    addHatch(hatch) {
        hatch.dxf.discard("extrusion");
        hatch.dxf.layer = HATCH_LAYER;
        this.msp.addForeignEntity(hatch);
    }
    addBoundaryMarkers(hatch) {
        hatch.dxf.discard("extrusion");
        let pathNum = 0;
        for (const p of hatch.paths) {
            pathNum += 1;
            if (p instanceof PolylinePath) {
                this.addPolylineMarkers(p, pathNum);
            }
            else if (p instanceof EdgePath) {
                this.addEdgeMarkers(p, pathNum);
            }
            else {
                throw new TypeError(`unknown boundary path type: ${typeof p}`);
            }
        }
    }
    addStartMarker(location, name, layer) {
        this.addMarker(EDGE_START_MARKER, location, name, layer);
    }
    addEndMarker(location, name, layer) {
        this.addMarker(EDGE_END_MARKER, location, name, layer);
    }
    addMarker(blkName, location, name, layer) {
        const blkref = this.msp.addBlockref(blkName, location, {
            layer,
            rotation: this.angle,
        });
        blkref.addAutoAttribs({ NAME: name });
    }
    addPolylineMarkers(p, num) {
        this.addStartMarker(new Vec2(p.vertices[0]), `Poly-S(${num})`, POLYLINE_LAYER);
        this.addEndMarker(new Vec2(p.vertices[0]), `Poly-E(${num})`, POLYLINE_LAYER);
    }
    addEdgeMarkers(p, num) {
        let edgeNum = 0;
        for (const edge of p.edges) {
            edgeNum += 1;
            const name = `(${num}.${edgeNum})`;
            if (edge instanceof LineEdge) {
                this.addLineEdgeMarkers(edge, name);
            }
            else if (edge instanceof ArcEdge) {
                this.addArcEdgeMarkers(edge, name);
            }
            else if (edge instanceof EllipseEdge) {
                this.addEllipseEdgeMarkers(edge, name);
            }
            else if (edge instanceof SplineEdge) {
                this.addSplineEdgeMarkers(edge, name);
            }
            else {
                throw new TypeError(`unknown edge type: ${typeof edge}`);
            }
        }
    }
    addLineEdgeMarkers(line, name) {
        this.addStartMarker(line.startPoint, "Line-S" + name, LINE_LAYER);
        this.addEndMarker(line.endPoint, "Line-E" + name, LINE_LAYER);
    }
    addArcEdgeMarkers(arc, name) {
        this.addStartMarker(arc.startPoint, "Arc-S" + name, ARC_LAYER);
        this.addEndMarker(arc.endPoint, "Arc-E" + name, ARC_LAYER);
    }
    addEllipseEdgeMarkers(ellipse, name) {
        this.addStartMarker(ellipse.startPoint, "Ellipse-S" + name, ELLIPSE_LAYER);
        this.addEndMarker(ellipse.endPoint, "Ellipse-E" + name, ELLIPSE_LAYER);
    }
    addSplineEdgeMarkers(spline, name) {
        if (spline.control_points.length) {
            // Assuming a clamped B-spline, because this is the only practical
            // usable B-spline for edges.
            this.addStartMarker(spline.startPoint, "SplineS" + name, SPLINE_LAYER);
            this.addEndMarker(spline.endPoint, "SplineE" + name, SPLINE_LAYER);
        }
    }
    static report(hatch) {
        return hatchReport(hatch);
    }
    static printReport(hatch) {
        console.log(hatchReport(hatch).join("\n"));
    }
}
export function hatchReport(hatch) {
    const dxf = hatch.dxf;
    const style = const_.ISLAND_DETECTION[dxf.hatch_style];
    const patternType = const_.HATCH_PATTERN_TYPE[dxf.pattern_type];
    const text = [
        `${hatch.toString()}`,
        `   solid fill: ${Boolean(dxf.solid_fill)}`,
        `   pattern type: ${patternType}`,
        `   pattern name: ${dxf.pattern_name}`,
        `   associative: ${Boolean(dxf.associative)}`,
        `   island detection: ${style}`,
        `   has pattern data: ${hatch.pattern !== undefined}`,
        `   has gradient data: ${hatch.gradient !== undefined}`,
        `   seed value count: ${hatch.seeds.length}`,
        `   boundary path count: ${hatch.paths.length}`,
    ];
    let num = 0;
    for (const path of hatch.paths) {
        num += 1;
        if (path instanceof PolylinePath) {
            text.push(...polylinePathReport(path, num));
        }
        else if (path instanceof EdgePath) {
            text.push(...edgePathReport(path, num));
        }
    }
    return text;
}
export function polylinePathReport(p, num) {
    const pathType = const_
        .boundaryPathFlagNames(p.path_type_flags)
        .join(", ");
    return [
        `${num}. Polyline Path, vertex count: ${p.vertices.length}`,
        `   path type:                      ${pathType}`,
    ];
}
export function edgePathReport(p, num) {
    let closed = false;
    let connected = false;
    const pathType = const_
        .boundaryPathFlagNames(p.path_type_flags)
        .join(", ");
    const edges = p.edges;
    if (edges.length) {
        closed = edges[0].startPoint.isclose(edges[edges.length - 1].endPoint);
        connected = edges
            .slice(0, -1)
            .every((e1, i) => e1.endPoint.isclose(edges[i + 1].startPoint));
    }
    return [
        `${num}. Edge Path, edge count: ${p.edges.length}`,
        `   path type:                      ${pathType}`,
        `   continuously connected edges:   ${connected}`,
        `   closed edge loop:               ${closed}`,
    ];
}
export const MULTILEADER = "MULTILEADER_MARKER";
export const POINT_MARKER = "POINT_MARKER";
/**
 * Multileader can not be added as foreign entity to a new document. Annotations
 * have to be added to the source document.
 */
export class MultileaderAnalyzer {
    markerSize;
    reportWidth;
    multileader;
    doc;
    msp;
    constructor(multileader, { markerSize = 1.0, reportWidth = 79, } = {}) {
        this.markerSize = markerSize;
        this.reportWidth = reportWidth;
        this.multileader = multileader;
        if (multileader.doc == null) {
            throw new Error("valid DXF document required");
        }
        this.doc = multileader.doc;
        this.msp = this.doc.modelspace();
        this.initLayers();
        this.initMarkers();
    }
    initLayers() {
        if (this.doc.layers.hasEntry(MULTILEADER)) {
            return;
        }
        this.doc.layers.add(MULTILEADER, { color: colors.RED });
    }
    initMarkers() {
        if (!this.doc.blocks.has(POINT_MARKER)) {
            const blk = this.doc.blocks.new(POINT_MARKER);
            const attribs = { layer: "0" }; // from INSERT
            const size = this.markerSize;
            const size2 = size / 2.0;
            const radius = size / 4.0;
            blk.addCircle([0, 0], radius, { dxfattribs: attribs });
            blk.addLine([-size2, 0], [size2, 0], { dxfattribs: attribs });
            blk.addLine([0, -size2], [0, size2], { dxfattribs: attribs });
        }
    }
    get context() {
        return this.multileader.context;
    }
    get mleaderstyle() {
        const handle = this.multileader.dxf.get("style_handle");
        if (handle == null)
            return undefined;
        return this.doc.entitydb.get(handle);
    }
    dividerLine(symbol = "-") {
        return symbol.repeat(this.reportWidth);
    }
    shortenLines(lines) {
        return [...lines].map((line) => shorten(line, this.reportWidth));
    }
    report() {
        const report = [
            this.multileader.toString(),
            this.dividerLine(),
            "Existing DXF attributes:",
            this.dividerLine(),
        ];
        report.push(...this.multileaderAttributes());
        report.push(...this.contextAttributes());
        if (this.context.mtext != null) {
            report.push(...this.mtextAttributes());
        }
        if (this.context.block != null) {
            report.push(...this.blockAttributes());
            if (this.multileader.block_attribs.length) {
                report.push(...this.blockReferenceAttribs());
            }
        }
        if (this.multileader.context.leaders.length) {
            report.push(...this.leaderAttributes());
        }
        if (this.multileader.arrow_heads.length) {
            report.push(...this.arrowHeads());
        }
        return this.shortenLines(report);
    }
    printReport() {
        const width = this.reportWidth;
        console.log();
        console.log("=".repeat(width));
        console.log(this.report().join("\n"));
        console.log("=".repeat(width));
    }
    printOverriddenProperties() {
        console.log(this.overriddenAttributes().join("\n"));
    }
    overriddenAttributes() {
        const multileader = this.multileader;
        const style = this.mleaderstyle;
        let report;
        if (style !== undefined) {
            report = [
                this.dividerLine(),
                `Override attributes of ${style.toString()}: '${style.dxf.name}'`,
                this.dividerLine(),
            ];
            const override = new MLeaderStyleOverride(style, multileader);
            for (const name of Object.keys(OVERRIDE_FLAG)) {
                if (override.isOverridden(name)) {
                    report.push(`${name}: ${String(override.get(name))}`);
                }
            }
            if (override.use_mtext_default_content) {
                report.push("use_mtext_default_content: 1");
            }
        }
        else {
            const handle = this.multileader.dxf.get("style_handle");
            report = [this.dividerLine(), `MLEADERSTYLE(#${handle}) not found`];
        }
        return report;
    }
    multileaderAttributes() {
        const attribs = this.multileader.dxf.allExistingDxfAttribs();
        const keys = Object.keys(attribs).sort();
        return keys.map((key) => `${key}: ${String(attribs[key])}`);
    }
    printOverrideState() {
        const flags = this.multileader.dxf.property_override_flags;
        console.log(`\nproperty_override_flags:`);
        console.log(`dec: ${flags}`);
        console.log(`hex: 0x${flags.toString(16)}`);
        // PORT: `print_bitmask` → `printBitmask` from tools/debug.
        printBitmask(flags);
    }
    printContextAttributes() {
        console.log(this.contextAttributes().join("\n"));
    }
    contextAttributes() {
        const context = this.context;
        if (context == null) {
            return [];
        }
        const report = [
            this.dividerLine(),
            "CONTEXT object attributes:",
            this.dividerLine(),
            `has MTEXT content: ${yesOrNo(context.mtext)}`,
            `has BLOCK content: ${yesOrNo(context.block)}`,
            this.dividerLine(),
        ];
        const attributes = ownDataEntries(context)
            .filter(([key]) => !["mtext", "block", "leaders"].includes(key))
            .map(([name, value]) => `${name}: ${String(value)}`);
        attributes.sort();
        report.push(...attributes);
        return this.shortenLines(report);
    }
    printMtextAttributes() {
        console.log(this.mtextAttributes().join("\n"));
    }
    mtextAttributes() {
        const report = [
            this.dividerLine(),
            "MTEXT content attributes:",
            this.dividerLine(),
        ];
        const mtext = this.context.mtext;
        if (mtext != null) {
            report.push(...contentAttributes(mtext));
        }
        return this.shortenLines(report);
    }
    printBlockAttributes() {
        console.log(this.blockAttributes().join("\n"));
    }
    blockAttributes() {
        const report = [
            this.dividerLine(),
            "BLOCK content attributes:",
            this.dividerLine(),
        ];
        const block = this.context.block;
        if (block != null) {
            report.push(...contentAttributes(block));
        }
        return this.shortenLines(report);
    }
    printLeaderAttributes() {
        console.log(this.leaderAttributes().join("\n"));
    }
    leaderAttributes() {
        const report = [];
        const leaders = this.context.leaders;
        if (leaders != null) {
            leaders.forEach((leader, index) => {
                report.push(...this._leaderAttributes(index, leader));
            });
        }
        return this.shortenLines(report);
    }
    _leaderAttributes(index, leader) {
        const report = [
            this.dividerLine(),
            `${index + 1}. LEADER attributes:`,
            this.dividerLine(),
        ];
        report.push(...contentAttributes(leader, ["lines", "breaks"]));
        const s = leader.breaks.map((b) => String(b)).join(", ");
        report.push(`breaks: [${s}]`);
        if (leader.lines.length) {
            report.push(...this._leaderLines(leader.lines));
        }
        return report;
    }
    _leaderLines(lines) {
        const report = [];
        lines.forEach((line, num) => {
            report.push(this.dividerLine(), `${num + 1}. LEADER LINE attributes:`, this.dividerLine());
            for (const [name, value] of ownDataEntries(line)) {
                let vstr;
                if (name === "vertices" || name === "breaks") {
                    let inner = "";
                    if (value != null) {
                        inner = value.map((v) => String(v)).join(", ");
                    }
                    vstr = `[${inner}]`;
                }
                else {
                    vstr = String(value);
                }
                report.push(`${name}: ${vstr}`);
            }
        });
        return report;
    }
    printBlockAttribs() {
        console.log(this.blockReferenceAttribs().join("\n"));
    }
    blockReferenceAttribs() {
        const report = [
            this.dividerLine(),
            `BLOCK reference attributes:`,
            this.dividerLine(),
        ];
        this.multileader.block_attribs.forEach((attr, index) => {
            report.push(`${index + 1}. Attributes`, this.dividerLine());
            report.push(`handle: ${attr.handle}`);
            report.push(`index: ${attr.index}`);
            report.push(`width: ${attr.width}`);
            report.push(`text: ${attr.text}`);
        });
        return report;
    }
    arrowHeads() {
        const report = [
            this.dividerLine(),
            `ARROW HEAD attributes:`,
            this.dividerLine(),
        ];
        this.multileader.arrow_heads.forEach((attr, index) => {
            report.push(`${index + 1}. Arrow Head`, this.dividerLine());
            report.push(`handle: ${attr.handle}`);
            report.push(`index: ${attr.index}`);
        });
        return report;
    }
    printMleaderstyle() {
        console.log(this.mleaderstyleAttributes().join("\n"));
    }
    mleaderstyleAttributes() {
        const report = [];
        const style = this.mleaderstyle;
        if (style !== undefined) {
            report.push(this.dividerLine("="), style.toString(), this.dividerLine("="));
            const attribs = style.dxf.allExistingDxfAttribs();
            const keys = Object.keys(attribs).sort();
            report.push(...keys.map((name) => `${name}: ${String(attribs[name])}`));
        }
        else {
            const handle = this.multileader.dxf.get("style_handle");
            report.push(`MLEADERSTYLE(#${handle}) not found`);
        }
        return this.shortenLines(report);
    }
}
/**
 * PORT: iterate Python instance `__dict__` — own enumerable *data* properties
 * (functions/getters excluded), in insertion order.
 */
function ownDataEntries(obj) {
    return Object.entries(obj).filter(([, value]) => typeof value !== "function");
}
function contentAttributes(entity, exclude) {
    const ex = exclude ?? [];
    if (entity != null) {
        return ownDataEntries(entity)
            .filter(([name]) => !ex.includes(name))
            .map(([name, value]) => `${name}: ${String(value)}`);
    }
    return [];
}
function yesOrNo(data) {
    return data ? "yes" : "no";
}
/**
 * PORT: `textwrap.shorten(text, width)` — collapse all runs of whitespace to a
 * single space; if the result fits in `width` return it, else drop trailing
 * words so the survivors plus the placeholder " [...]" fit within `width`.
 */
function shorten(text, width, placeholder = " [...]") {
    const words = text.split(/\s+/).filter((w) => w.length > 0);
    const collapsed = words.join(" ");
    if (collapsed.length <= width) {
        return collapsed;
    }
    const kept = [];
    for (const word of words) {
        const candidate = [...kept, word].join(" ");
        if (candidate.length + placeholder.length <= width) {
            kept.push(word);
        }
        else {
            break;
        }
    }
    if (kept.length === 0) {
        return placeholder.trimStart();
    }
    return kept.join(" ") + placeholder;
}
