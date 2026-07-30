// Port of upstream/src/ezdxf/addons/drawing/dxf.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import * as colors from "../../colors.js";
import { RGB } from "../../colors.js";
import { VALID_DXF_LINEWEIGHTS } from "../../lldxf/const.js";
import { Vec2 } from "../../math/index.js";
import { toSplinesAndPolylines, toHatches } from "../../path/converter.js";
import { BackendInterface, } from "./backend.js";
/** Color output mode of the {@link DXFBackend}. */
export var ColorMode;
(function (ColorMode) {
    ColorMode[ColorMode["ACI"] = 0] = "ACI";
    ColorMode[ColorMode["RGB"] = 1] = "RGB";
})(ColorMode || (ColorMode = {}));
const DARK_COLOR_THRESHOLD = 0.2;
const RGB_BLACK = new RGB(0, 0, 0);
const BYLAYER = 256;
/**
 * Creates simple DXF files of POINT, LINE, LWPOLYLINE and HATCH entities.
 */
export class DXFBackend extends BackendInterface {
    layout;
    doc;
    colorMode;
    bgColor = RGB_BLACK;
    isDarkBg = true;
    _layers = new Map();
    _dxfattribs = new Map();
    constructor(layout, colorMode = ColorMode.RGB) {
        super();
        if (layout.doc === null || layout.doc === undefined) {
            throw new Error("valid DXF document required");
        }
        this.layout = layout;
        this.doc = layout.doc;
        this.colorMode = colorMode;
    }
    setBackground(color) {
        this.bgColor = RGB.fromHex(color);
        this.isDarkBg = this.bgColor.luminance < DARK_COLOR_THRESHOLD;
    }
    getLayerName(pen) {
        const cached = this._layers.get(pen);
        if (cached !== undefined) {
            return cached;
        }
        const layerName = `PEN_${String(pen).padStart(3, "0")}`;
        this._layers.set(pen, layerName);
        if (!this.doc.layers.hasEntry(layerName)) {
            this.doc.layers.add(layerName, { color: pen });
        }
        return layerName;
    }
    resolveProperties(properties) {
        const key = properties.key();
        const cached = this._dxfattribs.get(key);
        if (cached !== undefined) {
            return cached;
        }
        const rgb = properties.rgb;
        let pen = properties.pen;
        if (pen < 1 || pen > 255) {
            pen = 7;
        }
        let aci = pen;
        if (this.colorMode === ColorMode.ACI) {
            aci = BYLAYER;
        }
        const attribs = {
            color: aci,
            layer: this.getLayerName(pen),
            lineweight: makeLineweight(properties.lineweight),
        };
        if (this.colorMode === ColorMode.RGB) {
            attribs.true_color = colors.rgb2int(rgb);
        }
        const alpha = properties.color.slice(7, 9);
        if (alpha) {
            const f = parseInt(alpha, 16);
            if (!Number.isNaN(f)) {
                attribs.transparency = colors.float2transparency(f / 255);
            }
        }
        this._dxfattribs.set(key, attribs);
        return attribs;
    }
    setSolidFill(hatch, properties) {
        let rgb = null;
        let aci = BYLAYER;
        if (this.colorMode === ColorMode.RGB) {
            rgb = properties.rgb;
            aci = properties.pen;
        }
        hatch.setSolidFill(aci, 0, rgb);
    }
    drawPoint(pos, properties) {
        this.layout.addPoint(pos, this.resolveProperties(properties));
    }
    drawLine(start, end, properties) {
        this.layout.addLine(start, end, this.resolveProperties(properties));
    }
    drawSolidLines(lines, properties) {
        const list = [...lines];
        if (list.length === 0) {
            return;
        }
        const attribs = this.resolveProperties(properties);
        for (const [start, end] of list) {
            this.layout.addLine(start, end, attribs);
        }
    }
    drawPath(path, properties) {
        const attribs = this.resolveProperties(properties);
        if (path.hasCurves) {
            for (const entity of toSplinesAndPolylines(path.toPath(), {
                dxfattribs: attribs,
            })) {
                this.layout.addEntity(entity);
            }
        }
        else {
            this.layout.addLwpolyline(path.controlVertices(), "xyseb", {
                dxfattribs: attribs,
            });
        }
    }
    drawFilledPaths(paths, properties) {
        const attribs = this.resolveProperties(properties);
        const pyPaths = [...paths].map((p) => p.toPath());
        for (const hatch of toHatches(pyPaths, { dxfattribs: attribs })) {
            this.layout.addEntity(hatch);
            this.setSolidFill(hatch, properties);
        }
    }
    drawFilledPolygon(points, properties) {
        const hatch = this.layout.addHatch(7, this.resolveProperties(properties));
        hatch.paths.addPolylinePath(points.vertices().map((v) => [v.x, v.y]), true);
        this.setSolidFill(hatch, properties);
    }
    drawImage(_imageData, _properties) {
        // TODO: not implemented
    }
    configure(_config) { }
    clear() { }
    finalize() { }
    enterEntity() { }
    exitEntity() { }
}
export function alphaToTransparency(alpha) {
    return colors.float2transparency(alpha / 255);
}
const lineweightCache = new Map();
export function makeLineweight(width) {
    const cached = lineweightCache.get(width);
    if (cached !== undefined) {
        return cached;
    }
    const widthInt = Math.trunc(width * 100);
    let result = VALID_DXF_LINEWEIGHTS[VALID_DXF_LINEWEIGHTS.length - 1];
    for (const lw of VALID_DXF_LINEWEIGHTS) {
        if (widthInt <= lw) {
            result = lw;
            break;
        }
    }
    lineweightCache.set(width, result);
    return result;
}
export function updateExtents(doc, box) {
    doc.header.set("$EXTMIN", [box.extmin.x, box.extmin.y, 0]);
    doc.header.set("$EXTMAX", [box.extmax.x, box.extmax.y, 0]);
}
export function addBackground(msp, box, color) {
    const v = box.rectVertices();
    return msp.addSolid([v[0], v[1], v[3], v[2]], {
        true_color: colors.rgb2int(color),
    });
}
// PORT: `setup_paperspace` (viewport/page_setup wiring) is intentionally not
// ported here — it is untested and relies on paperspace page-setup surface that
// varies across the ported layout API.
export { Vec2 };
