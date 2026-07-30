// Port of upstream/src/ezdxf/addons/drawing/mtext_complex.py
// Copyright (c) 2021-2022, Manfred Moitzi
// License: MIT License
import * as colors from "../../colors.js";
import * as constNs from "../../lldxf/const.js";
import { Matrix44, Vec3 } from "../../math/index.js";
import { AbstractMTextRenderer } from "../../render/abstractMtextRenderer.js";
import * as tl from "../../tools/textLayout.js";
import { Properties, rgbToHex, } from "./properties.js";
function cornerVertices(left, bottom, right, top, m) {
    const corners = [
        // closed polygon: first vertex == last vertex
        [left, top],
        [right, top],
        [right, bottom],
        [left, bottom],
        [left, top],
    ];
    if (m === undefined) {
        return corners.map((c) => new Vec3(c[0], c[1], 0));
    }
    else {
        return [...m.transformVertices(corners)];
    }
}
export class FrameRenderer extends tl.ContentRenderer {
    properties;
    backend;
    constructor(properties, backend) {
        super();
        this.properties = properties;
        this.backend = backend;
    }
    render(left, bottom, right, top, m) {
        this._renderOutline(cornerVertices(left, bottom, right, top, m));
    }
    _renderOutline(vertices) {
        const backend = this.backend;
        const properties = this.properties;
        let prev = vertices.shift();
        for (const vertex of vertices) {
            backend.drawLine(prev, vertex, properties);
            prev = vertex;
        }
    }
    line(x1, y1, x2, y2, m) {
        const points = [
            [x1, y1],
            [x2, y2],
        ];
        let p1, p2;
        if (m !== undefined) {
            const [a, b] = [...m.transformVertices(points)];
            p1 = a;
            p2 = b;
        }
        else {
            p1 = new Vec3(x1, y1, 0);
            p2 = new Vec3(x2, y2, 0);
        }
        this.backend.drawLine(p1, p2, this.properties);
    }
}
export class ColumnBackgroundRenderer extends FrameRenderer {
    bgProperties;
    offset;
    hasTextFrame;
    constructor(properties, backend, bgProperties = null, offset = 0, hasTextFrame = false) {
        super(properties, backend);
        this.bgProperties = bgProperties;
        this.offset = offset;
        this.hasTextFrame = hasTextFrame;
    }
    render(left, bottom, right, top, m) {
        // Important: this is not a clipping box, anything outside can be rendered!
        const offset = this.offset;
        const vertices = cornerVertices(left - offset, bottom - offset, right + offset, top + offset, m);
        if (this.bgProperties !== null) {
            this.backend.drawFilledPolygon(vertices, this.bgProperties);
        }
        if (this.hasTextFrame) {
            this._renderOutline(vertices);
        }
    }
}
export class TextRenderer extends FrameRenderer {
    text;
    capHeight;
    widthFactor;
    oblique;
    constructor(text, capHeight, widthFactor, oblique, // angle in degrees
    properties, backend) {
        super(properties, backend);
        this.text = text;
        this.capHeight = capHeight;
        this.widthFactor = widthFactor;
        this.oblique = oblique;
    }
    render(left, bottom, _right, _top, m) {
        let sx = 1.0;
        let tx = 0.0;
        if (!isClose(this.widthFactor, 1.0)) {
            sx = this.widthFactor;
        }
        if (Math.abs(this.oblique) > 1e-3) {
            tx = Math.tan((this.oblique * Math.PI) / 180);
        }
        // fmt: off
        let t = new Matrix44([
            sx, 0.0, 0.0, 0.0,
            tx, 1.0, 0.0, 0.0,
            0.0, 0.0, 1.0, 0.0,
            left, bottom, 0.0, 1.0,
        ]);
        // fmt: on
        if (m !== undefined) {
            t = t.mul(m);
        }
        this.backend.drawText(this.text, t, this.properties, this.capHeight);
    }
}
export function complexMtextRenderer(ctx, backend, mtext, properties) {
    const cmr = new ComplexMTextRenderer(ctx, backend, properties);
    const align = mtext.dxf.attachment_point;
    const layoutEngine = cmr.layoutEngine(mtext);
    layoutEngine.place(0, 0, align);
    layoutEngine.render(mtext.ucs().matrix);
}
export class ComplexMTextRenderer extends AbstractMTextRenderer {
    _renderCtx;
    _backend;
    _properties;
    constructor(ctx, backend, properties) {
        super();
        this._renderCtx = ctx;
        this._backend = backend;
        this._properties = properties;
    }
    word(text, ctx) {
        return new tl.Text(this.getFont(ctx).textWidth(text), ctx.capHeight, ctx.align, this.getStroke(ctx), new TextRenderer(text, ctx.capHeight, ctx.widthFactor, ctx.oblique, this.newTextProperties(this._properties, ctx), this._backend));
    }
    fraction(data, ctx) {
        const [upr, lwr, type_] = data;
        if (type_) {
            return new tl.Fraction(this.word(upr, ctx), this.word(lwr, ctx), this.getStacking(type_), undefined, 
            // renders just the divider line:
            new FrameRenderer(this._properties, this._backend));
        }
        else {
            return this.word(upr, ctx);
        }
    }
    getFontFace(_mtext) {
        // PORT: the MTEXT layout machinery uses the tools/text FontFace stub while
        // Properties.font is a fonts.FontFace; bridge the two structurally.
        return this._properties.font;
    }
    makeBgRenderer(mtext) {
        const dxf = mtext.dxf;
        const bgFill = dxf.get("bg_fill", 0) ?? 0;
        let bgAci = null;
        let bgTrueColor = null;
        let bgProperties = null;
        let hasTextFrame = false;
        let offset = 0;
        if (bgFill) {
            // The fill scale is a multiple of the initial char height; a scale of 1
            // fits exactly the outer border of the column -> offset = 0
            offset = dxf.char_height * (dxf.get("box_fill_scale", 1.5) - 1);
            if (bgFill & constNs.MTEXT_BG_COLOR) {
                if (dxf.hasattr("bg_fill_color")) {
                    bgAci = dxf.bg_fill_color;
                }
                if (dxf.hasattr("bg_fill_true_color")) {
                    bgAci = null;
                    bgTrueColor = dxf.bg_fill_true_color;
                }
                if ((bgFill & 3) === 3) {
                    // canvas color = bit 0 and 1 set; cannot detect from DXF document
                    bgAci = null;
                    bgTrueColor = null;
                }
            }
            if (bgFill & constNs.MTEXT_TEXT_FRAME) {
                hasTextFrame = true;
            }
            bgProperties = this.newBgProperties(bgAci, bgTrueColor);
        }
        return new ColumnBackgroundRenderer(this._properties, this._backend, bgProperties, offset, hasTextFrame);
    }
    get backend() {
        return this._backend;
    }
    resolveAciColor(aci) {
        return this._renderCtx.resolveAciColor(aci, this._properties.layer);
    }
    newTextProperties(properties, ctx) {
        const newProperties = copyProperties(properties);
        if (ctx.rgb === null) {
            newProperties.color = this.resolveAciColor(ctx.aci);
        }
        else {
            newProperties.color = rgbToHex(ctx.rgb);
        }
        newProperties.font = ctx.fontFace;
        return newProperties;
    }
    newBgProperties(aci, trueColor) {
        const newProperties = copyProperties(this._properties);
        newProperties.color = this._renderCtx.currentLayoutProperties.backgroundColor;
        if (trueColor === null) {
            if (aci !== null) {
                newProperties.color = this.resolveAciColor(aci);
            }
            // else canvas background color
        }
        else {
            newProperties.color = rgbToHex(colors.int2rgb(trueColor));
        }
        return newProperties;
    }
}
function copyProperties(p) {
    const clone = new Properties();
    Object.assign(clone, p);
    return clone;
}
function isClose(a, b, relTol = 1e-6) {
    return Math.abs(a - b) <= relTol * Math.max(Math.abs(a), Math.abs(b));
}
