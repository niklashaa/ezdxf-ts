// Copyright (c) 2019-2021 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/pattern.py — the HATCH/MPOLYGON pattern fill
// definition (`Pattern` and `PatternLine`).
import { groupTags } from "../lldxf/tags.js";
import { Vec2 } from "../math/index.js";
import { scalePattern } from "../tools/pattern.js";
export class Pattern {
    lines;
    constructor(lines) {
        this.lines = lines ? [...lines] : [];
    }
    /** PORT: `copy.deepcopy` — deep-copies each pattern line. */
    clone() {
        return new Pattern(this.lines.map((line) => line.clone()));
    }
    static loadTags(tags) {
        const groupedLineTags = groupTags(tags, 53);
        const lines = [];
        for (const lineTags of groupedLineTags) {
            lines.push(PatternLine.loadTags(lineTags));
        }
        return new Pattern(lines);
    }
    /** Delete all pattern definition lines. */
    clear() {
        this.lines = [];
    }
    /**
     * Create a new pattern definition line and add the line to the
     * {@link Pattern.lines} attribute.
     */
    addLine(angle = 0, basePoint = [0, 0], offset = [0, 0], dashLengthItems) {
        if (dashLengthItems === undefined) {
            throw new Error("argument 'dash_length_items' is None");
        }
        this.lines.push(new PatternLine(angle, basePoint, offset, dashLengthItems));
    }
    exportDxf(tagwriter, force = false) {
        if (this.lines.length || force) {
            tagwriter.writeTag2(78, this.lines.length);
            for (const line of this.lines) {
                line.exportDxf(tagwriter);
            }
        }
    }
    toString() {
        return "[" + this.lines.map((line) => line.toString()).join(",") + "]";
    }
    asList() {
        return this.lines.map((line) => line.asList());
    }
    /**
     * Scale and rotate pattern.
     *
     * Be careful, this changes the base pattern definition, maybe better use
     * {@link DXFPolygon.setPatternScale} or {@link DXFPolygon.setPatternAngle}.
     *
     * @param factor scaling factor
     * @param angle rotation angle in degrees
     */
    scale(factor = 1, angle = 0) {
        const scaledPattern = scalePattern(this.asList(), factor, angle);
        this.clear();
        for (const line of scaledPattern) {
            this.addLine(line[0], line[1], line[2], line[3]);
        }
    }
}
export class PatternLine {
    angle; // in degrees
    base_point;
    offset;
    dash_length_items;
    constructor(angle = 0, basePoint = [0, 0], offset = [0, 0], dashLengthItems) {
        this.angle = Number(angle);
        this.base_point = new Vec2(basePoint);
        this.offset = new Vec2(offset);
        // dash_length_items = [item0, item1, ...]
        // item > 0 is line, < 0 is gap, 0.0 = dot;
        this.dash_length_items =
            dashLengthItems === undefined ? [] : [...dashLengthItems];
    }
    /** PORT: `copy.deepcopy` — Vec2 is immutable; the dash list is copied. */
    clone() {
        return new PatternLine(this.angle, this.base_point, this.offset, [
            ...this.dash_length_items,
        ]);
    }
    static loadTags(tags) {
        const p = { 53: 0, 43: 0, 44: 0, 45: 0, 46: 0 };
        const dashLengthItems = [];
        for (const tag of tags) {
            const { code, value } = tag;
            if (code === 49) {
                dashLengthItems.push(value);
            }
            else {
                p[code] = value;
            }
        }
        return new PatternLine(p[53], [p[43], p[44]], [p[45], p[46]], dashLengthItems);
    }
    exportDxf(tagwriter) {
        const writeTag = tagwriter.writeTag2.bind(tagwriter);
        writeTag(53, this.angle);
        writeTag(43, this.base_point.x);
        writeTag(44, this.base_point.y);
        writeTag(45, this.offset.x);
        writeTag(46, this.offset.y);
        writeTag(79, this.dash_length_items.length);
        for (const item of this.dash_length_items) {
            writeTag(49, item);
        }
    }
    toString() {
        return `[${this.angle}, ${this.base_point.toString()}, ${this.offset.toString()}, ${JSON.stringify(this.dash_length_items)}]`;
    }
    asList() {
        return [this.angle, this.base_point, this.offset, this.dash_length_items];
    }
}
