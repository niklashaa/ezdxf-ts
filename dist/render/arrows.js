// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/arrows.py — the ARROWS registry: arrow shape classes,
// block-name mapping, block creation, and the insert/render/virtual helpers.
// See CONVENTIONS.md.
import { Vec2, Shape2d, NULLVEC } from "../math/index.js";
import { openArrow, arrow2 } from "./forms.js";
export const DEFAULT_ARROW_ANGLE = 18.924644;
export const DEFAULT_BETA = 45.0;
// PORT: upstream imports `VirtualLayout` function-locally inside
// `virtual_entities` (`from ezdxf.layouts import VirtualLayout`). A static
// top-level import here would create an eval-time cycle
// (graphicsfactory -> arrows -> layouts/base -> graphicsfactory, where
// `AbstractLayout extends CreatorInterface` needs graphicsfactory fully
// initialized). Instead `layouts/base.ts` registers the class via
// `_setVirtualLayout` at its own init, keeping this module a leaf.
let VirtualLayoutCtor;
/** PORT: injection hook used by layouts/base.ts to break the import cycle. */
export function _setVirtualLayout(ctor) {
    VirtualLayoutCtor = ctor;
}
// The base arrow is oriented for the right hand side ->| of the dimension line,
// reverse is the left hand side |<-.
export class BaseArrow {
    shape;
    constructor(vertices) {
        this.shape = new Shape2d(vertices);
    }
    render(_layout, _dxfattribs) {
        // pass
    }
    place(insert, angle) {
        this.shape.rotate(angle);
        this.shape.translate(insert);
    }
}
export class NoneStroke extends BaseArrow {
    constructor(insert, _size = 1.0, _angle = 0) {
        super([new Vec2(insert)]);
    }
}
export class ObliqueStroke extends BaseArrow {
    size;
    constructor(insert, size = 1.0, angle = 0) {
        const s2 = size / 2;
        // shape = [center, lower left, upper right]
        super([new Vec2(-s2, -s2), new Vec2(s2, s2)]);
        this.size = size;
        this.place(insert, angle);
    }
    render(layout, dxfattribs) {
        layout.addLine(this.shape.at(0), this.shape.at(1), dxfattribs);
    }
}
export class ArchTick extends ObliqueStroke {
    render(layout, dxfattribs) {
        const width = this.size * 0.15;
        dxfattribs = dxfattribs ?? {};
        if (layout.dxfversion > "AC1009") {
            dxfattribs["const_width"] = width;
            layout.addLwpolyline(this.shape, "xy", { dxfattribs });
        }
        else {
            dxfattribs["default_start_width"] = width;
            dxfattribs["default_end_width"] = width;
            layout.addPolyline2d(this.shape, null, { dxfattribs });
        }
    }
}
export class ClosedArrowBlank extends BaseArrow {
    constructor(insert, size = 1.0, angle = 0) {
        super(openArrow(size, DEFAULT_ARROW_ANGLE));
        this.place(insert, angle);
    }
    render(layout, dxfattribs) {
        let polyline;
        if (layout.dxfversion > "AC1009") {
            polyline = layout.addLwpolyline(this.shape, "xyseb", { dxfattribs });
        }
        else {
            polyline = layout.addPolyline2d(this.shape, null, { dxfattribs });
        }
        polyline.close(true);
    }
}
export class ClosedArrow extends ClosedArrowBlank {
    render(layout, dxfattribs) {
        super.render(layout, dxfattribs);
        const endPoint = this.shape.at(0).lerp(this.shape.at(2));
        layout.addLine(this.shape.at(1), endPoint, dxfattribs);
    }
}
export class ClosedArrowFilled extends ClosedArrow {
    render(layout, dxfattribs) {
        layout.addSolid(this.shape, dxfattribs);
    }
}
class OpenArrowBase extends BaseArrow {
    constructor(arrowAngle, insert, size = 1.0, angle = 0) {
        const points = [...openArrow(size, arrowAngle)];
        points.push([-1, 0]);
        super(points);
        this.place(insert, angle);
    }
    render(layout, dxfattribs) {
        if (layout.dxfversion > "AC1009") {
            layout.addLwpolyline(this.shape.vertices.slice(0, -1), "xyseb", { dxfattribs });
        }
        else {
            layout.addPolyline2d(this.shape.vertices.slice(0, -1), null, { dxfattribs });
        }
        layout.addLine(this.shape.at(1), this.shape.at(-1), dxfattribs);
    }
}
export class OpenArrow extends OpenArrowBase {
    constructor(insert, size = 1.0, angle = 0) {
        super(DEFAULT_ARROW_ANGLE, insert, size, angle);
    }
}
export class OpenArrow30 extends OpenArrowBase {
    constructor(insert, size = 1.0, angle = 0) {
        super(30, insert, size, angle);
    }
}
export class OpenArrow90 extends OpenArrowBase {
    constructor(insert, size = 1.0, angle = 0) {
        super(90, insert, size, angle);
    }
}
export class Circle extends BaseArrow {
    radius;
    constructor(insert, size = 1.0, angle = 0) {
        const radius = size / 2;
        // shape = [center point, connection point]
        super([new Vec2(0, 0), new Vec2(-radius, 0), new Vec2(-size, 0)]);
        this.radius = radius;
        this.place(insert, angle);
    }
    render(layout, dxfattribs) {
        layout.addCircle(this.shape.at(0), this.radius, dxfattribs);
    }
}
export class Origin extends Circle {
    render(layout, dxfattribs) {
        super.render(layout, dxfattribs);
        layout.addLine(this.shape.at(0), this.shape.at(2), dxfattribs);
    }
}
export class CircleBlank extends Circle {
    render(layout, dxfattribs) {
        super.render(layout, dxfattribs);
        layout.addLine(this.shape.at(1), this.shape.at(2), dxfattribs);
    }
}
export class Origin2 extends Circle {
    render(layout, dxfattribs) {
        layout.addCircle(this.shape.at(0), this.radius, dxfattribs);
        layout.addCircle(this.shape.at(0), this.radius / 2, dxfattribs);
        layout.addLine(this.shape.at(1), this.shape.at(2), dxfattribs);
    }
}
export class DotSmall extends Circle {
    render(layout, dxfattribs) {
        const center = this.shape.at(0);
        const d = new Vec2(this.radius / 2, 0);
        const p1 = center.sub(d);
        const p2 = center.add(d);
        dxfattribs = dxfattribs ?? {};
        if (layout.dxfversion > "AC1009") {
            dxfattribs["const_width"] = this.radius;
            // PORT: format "vb" points are (vertex, bulge) tuples; the add_lwpolyline
            // signature types points as Iterable<UVec>, so cast for the tuple form.
            layout.addLwpolyline([
                [p1, 1],
                [p2, 1],
            ], "vb", { close: true, dxfattribs });
        }
        else {
            dxfattribs["default_start_width"] = this.radius;
            dxfattribs["default_end_width"] = this.radius;
            const polyline = layout.addPolyline2d([p1, p2], null, {
                close: true,
                dxfattribs,
            });
            polyline.at(0).dxf.set("bulge", 1);
            polyline.at(1).dxf.set("bulge", 1);
        }
    }
}
export class Dot extends DotSmall {
    render(layout, dxfattribs) {
        layout.addLine(this.shape.at(1), this.shape.at(2), dxfattribs);
        super.render(layout, dxfattribs);
    }
}
export class Box extends BaseArrow {
    constructor(insert, size = 1.0, angle = 0) {
        // shape = [lower_left, lower_right, upper_right, upper_left, connection point]
        const s2 = size / 2;
        super([
            new Vec2(-s2, -s2),
            new Vec2(+s2, -s2),
            new Vec2(+s2, +s2),
            new Vec2(-s2, +s2),
            new Vec2(-s2, 0),
            new Vec2(-size, 0),
        ]);
        this.place(insert, angle);
    }
    render(layout, dxfattribs) {
        let polyline;
        if (layout.dxfversion > "AC1009") {
            polyline = layout.addLwpolyline(this.shape.vertices.slice(0, 4), "xyseb", {
                dxfattribs,
            });
        }
        else {
            polyline = layout.addPolyline2d(this.shape.vertices.slice(0, 4), null, {
                dxfattribs,
            });
        }
        polyline.close(true);
        layout.addLine(this.shape.at(4), this.shape.at(5), dxfattribs);
    }
}
export class BoxFilled extends Box {
    render(layout, dxfattribs) {
        const v = this.shape.vertices;
        layout.addSolid([v[0], v[1], v[3], v[2]], dxfattribs);
        layout.addLine(this.shape.at(4), this.shape.at(5), dxfattribs);
    }
}
export class Integral extends BaseArrow {
    radius;
    angle;
    constructor(insert, size = 1.0, angle = 0) {
        const radius = size * 0.3535534;
        // shape = [center, left_center, right_center]
        super([new Vec2(0, 0), new Vec2(-radius, 0), new Vec2(radius, 0)]);
        this.radius = radius;
        this.angle = angle;
        this.place(insert, angle);
    }
    render(layout, dxfattribs) {
        const angle = this.angle;
        layout.addArc(this.shape.at(1), this.radius, -90 + angle, angle, true, dxfattribs);
        layout.addArc(this.shape.at(2), this.radius, 90 + angle, 180 + angle, true, dxfattribs);
    }
}
export class DatumTriangle extends BaseArrow {
    static REVERSE_ANGLE = 180;
    constructor(insert, size = 1.0, angle = 0) {
        const d = 0.577350269 * size; // tan(30)
        // shape = [upper_corner, lower_corner, connection_point]
        super([new Vec2(0, d), new Vec2(0, -d), new Vec2(-size, 0)]);
        this.place(insert, angle);
    }
    render(layout, dxfattribs) {
        let polyline;
        if (layout.dxfversion > "AC1009") {
            polyline = layout.addLwpolyline(this.shape, "xyseb", { dxfattribs });
        }
        else {
            polyline = layout.addPolyline2d(this.shape, null, { dxfattribs });
        }
        polyline.close(true);
    }
}
export class DatumTriangleFilled extends DatumTriangle {
    render(layout, dxfattribs) {
        layout.addSolid(this.shape, dxfattribs);
    }
}
class EzArrowBase extends BaseArrow {
    constructor(insert, size = 1.0, angle = 0) {
        const points = [...arrow2(size, DEFAULT_ARROW_ANGLE)];
        points.push([-1, 0]);
        super(points);
        this.place(insert, angle);
    }
    render(layout, dxfattribs) {
        let polyline;
        if (layout.dxfversion > "AC1009") {
            polyline = layout.addLwpolyline(this.shape.vertices.slice(0, -1), "xyseb", {
                dxfattribs,
            });
        }
        else {
            polyline = layout.addPolyline2d(this.shape.vertices.slice(0, -1), null, {
                dxfattribs,
            });
        }
        polyline.close(true);
    }
}
export class EzArrowBlank extends EzArrowBase {
    render(layout, dxfattribs) {
        super.render(layout, dxfattribs);
        layout.addLine(this.shape.at(-2), this.shape.at(-1), dxfattribs);
    }
}
export class EzArrow extends EzArrowBase {
    render(layout, dxfattribs) {
        super.render(layout, dxfattribs);
        layout.addLine(this.shape.at(1), this.shape.at(-1), dxfattribs);
    }
}
export class EzArrowFilled extends EzArrowBase {
    render(layout, dxfattribs) {
        const points = this.shape.vertices;
        layout.addSolid([points[0], points[1], points[3], points[2]], dxfattribs);
        layout.addLine(this.shape.at(-2), this.shape.at(-1), dxfattribs);
    }
}
export class _Arrows {
    closed_filled = "";
    dot = "DOT";
    dot_small = "DOTSMALL";
    dot_blank = "DOTBLANK";
    origin_indicator = "ORIGIN";
    origin_indicator_2 = "ORIGIN2";
    open = "OPEN";
    right_angle = "OPEN90";
    open_30 = "OPEN30";
    closed = "CLOSED";
    dot_smallblank = "SMALL";
    none = "NONE";
    oblique = "OBLIQUE";
    box_filled = "BOXFILLED";
    box = "BOXBLANK";
    closed_blank = "CLOSEDBLANK";
    datum_triangle_filled = "DATUMFILLED";
    datum_triangle = "DATUMBLANK";
    integral = "INTEGRAL";
    architectural_tick = "ARCHTICK";
    // ezdxf special arrows
    ez_arrow = "EZ_ARROW";
    ez_arrow_blank = "EZ_ARROW_BLANK";
    ez_arrow_filled = "EZ_ARROW_FILLED";
    CLASSES = {
        [this.closed_filled]: ClosedArrowFilled,
        [this.dot]: Dot,
        [this.dot_small]: DotSmall,
        [this.dot_blank]: CircleBlank,
        [this.origin_indicator]: Origin,
        [this.origin_indicator_2]: Origin2,
        [this.open]: OpenArrow,
        [this.right_angle]: OpenArrow90,
        [this.open_30]: OpenArrow30,
        [this.closed]: ClosedArrow,
        [this.dot_smallblank]: Circle,
        [this.none]: NoneStroke,
        [this.oblique]: ObliqueStroke,
        [this.box_filled]: BoxFilled,
        [this.box]: Box,
        [this.closed_blank]: ClosedArrowBlank,
        [this.datum_triangle]: DatumTriangle,
        [this.datum_triangle_filled]: DatumTriangleFilled,
        [this.integral]: Integral,
        [this.architectural_tick]: ArchTick,
        [this.ez_arrow]: EzArrow,
        [this.ez_arrow_blank]: EzArrowBlank,
        [this.ez_arrow_filled]: EzArrowFilled,
    };
    // arrows with origin at dimension line start/end
    ORIGIN_ZERO = new Set([
        this.architectural_tick,
        this.oblique,
        this.dot_small,
        this.dot_smallblank,
        this.integral,
        this.none,
    ]);
    _acad = new Set([
        this.closed_filled,
        this.dot,
        this.dot_small,
        this.dot_blank,
        this.origin_indicator,
        this.origin_indicator_2,
        this.open,
        this.right_angle,
        this.open_30,
        this.closed,
        this.dot_smallblank,
        this.none,
        this.oblique,
        this.box_filled,
        this.box,
        this.closed_blank,
        this.datum_triangle,
        this.datum_triangle_filled,
        this.integral,
        this.architectural_tick,
    ]);
    /** PORT: upstream `ARROWS.__acad__` — set of standard AutoCAD arrow names. */
    get acadArrows() {
        return this._acad;
    }
    _ezdxf = new Set([
        this.ez_arrow,
        this.ez_arrow_blank,
        this.ez_arrow_filled,
    ]);
    _allArrows = new Set([
        ...this._acad,
        ...this._ezdxf,
    ]);
    EXTENSIONS_ALLOWED = new Set([
        this.architectural_tick,
        this.oblique,
        this.none,
        this.dot_smallblank,
        this.integral,
        this.dot_small,
    ]);
    /** Returns `true` if `item` is a standard AutoCAD arrow. */
    isAcadArrow(item) {
        return this._acad.has(item.toUpperCase());
    }
    /** Returns `true` if `item` is a special `ezdxf` arrow. */
    isEzdxfArrow(item) {
        return this._ezdxf.has(item.toUpperCase());
    }
    /** Returns `true` if the arrow `name` supports extension lines. */
    hasExtensionLine(name) {
        return this.EXTENSIONS_ALLOWED.has(name);
    }
    /**
     * PORT: `__contains__`. Returns `true` if `item` is an arrow managed by this
     * class.
     */
    contains(item) {
        if (item == null) {
            return false;
        }
        return this._allArrows.has(item.toUpperCase());
    }
    /** Creates the BLOCK definition for arrow `name`. */
    createBlock(blocks, name) {
        const blockName = this.blockName(name);
        if (!blocks.has(blockName)) {
            const block = blocks.new(blockName);
            const arrow = this.arrowShape(name, [0, 0], 1, 0);
            arrow.render(block, { color: 0, linetype: "BYBLOCK" });
        }
        return blockName;
    }
    /** Returns the BLOCK_RECORD handle for arrow `name`. */
    arrowHandle(blocks, name) {
        const arrowName = this.arrowName(name);
        const blockName = this.createBlock(blocks, arrowName);
        const block = blocks.get(blockName);
        return block.blockRecordHandle;
    }
    /** Returns the block name. */
    blockName(name) {
        if (!this.isAcadArrow(name)) {
            // common BLOCK definition
            // e.g. Dimension.dxf.bkl = 'EZ_ARROW' == Insert.dxf.name
            return name.toUpperCase();
        }
        else if (name === "") {
            // special AutoCAD arrow symbol 'CLOSED_FILLED' has no name
            // ezdxf uses blocks for ALL arrows, but '_' (closed filled) as block name?
            return "_CLOSEDFILLED"; // Dimension.dxf.bkl = '' != Insert.dxf.name = '_CLOSED_FILLED'
        }
        else {
            // add preceding '_' to AutoCAD arrow symbol names
            // Dimension.dxf.bkl = 'DOT' != Insert.dxf.name = '_DOT'
            return "_" + name.toUpperCase();
        }
    }
    /** Returns the arrow name. */
    arrowName(blockName) {
        if (blockName.startsWith("_")) {
            const name = blockName.slice(1).toUpperCase();
            if (name === "CLOSEDFILLED") {
                return "";
            }
            else if (this.isAcadArrow(name)) {
                return name;
            }
        }
        return blockName;
    }
    /** Insert arrow as block reference into `layout`. */
    insertArrow(layout, name, insert = NULLVEC, size = 1.0, rotation = 0, dxfattribs) {
        const blockName = this.createBlock(layout.doc.blocks, name);
        const attribs = { ...(dxfattribs ?? {}) };
        attribs["rotation"] = rotation;
        attribs["xscale"] = size;
        attribs["yscale"] = size;
        layout.addBlockref(blockName, insert, attribs);
        return connectionPoint(name, insert, size, rotation);
    }
    /** Render arrow as basic DXF entities into `layout`. */
    renderArrow(layout, name, insert = NULLVEC, size = 1.0, rotation = 0, dxfattribs) {
        const attribs = { ...(dxfattribs ?? {}) };
        const arrow = this.arrowShape(name, insert, size, rotation);
        arrow.render(layout, attribs);
        return connectionPoint(name, insert, size, rotation);
    }
    /** Returns all arrow components as virtual DXF entities. */
    *virtualEntities(name, insert = NULLVEC, size = 0.625, rotation = 0, dxfattribs) {
        if (this.contains(name)) {
            if (VirtualLayoutCtor === undefined) {
                throw new Error("VirtualLayout not registered; import ezdxf-ts layouts before calling ARROWS.virtualEntities");
            }
            const layout = new VirtualLayoutCtor();
            ARROWS.renderArrow(layout, name, insert, size, rotation, dxfattribs);
            yield* layout;
        }
    }
    /** Returns an instance of the shape management class for arrow `name`. */
    arrowShape(name, insert, size, rotation) {
        // size depending shapes
        name = name.toUpperCase();
        if (name === this.dot_small) {
            size *= 0.25;
        }
        else if (name === this.dot_smallblank) {
            size *= 0.5;
        }
        const cls = this.CLASSES[name];
        return new cls(insert, size, rotation);
    }
}
/** Returns the connection point for `arrowName`. */
export function connectionPoint(arrowName, insert, scale = 1.0, rotation = 0.0) {
    const insertVec = new Vec2(insert);
    if (ARROWS.ORIGIN_ZERO.has(ARROWS.arrowName(arrowName))) {
        return insertVec;
    }
    else {
        return insertVec.sub(Vec2.fromDegAngle(rotation, scale));
    }
}
/** Returns the scaled arrow length of `arrowName`. */
export function arrowLength(arrowName, scale = 1.0) {
    if (ARROWS.ORIGIN_ZERO.has(ARROWS.arrowName(arrowName))) {
        return 0.0;
    }
    else {
        return scale;
    }
}
export const ARROWS = new _Arrows();
