//  Copyright (c) 2023, Manfred Moitzi
//  License: MIT License
//
// xplayer = cross backend player.
// Port of upstream/src/ezdxf/addons/xplayer.py
//
// DRAWING-BACKEND COUPLING (PORT note)
// ------------------------------------
// Upstream imports `BackendInterface`, `BkPath2d` and `BackendProperties` from
// `ezdxf.addons.drawing.{backend,properties}`. That add-on lives in
// `src/addons/drawing/` and is owned by a concurrent porting agent. To keep this
// module functional and type-checked standalone, it types against the STRUCTURAL
// interfaces the player actually uses (`DrawingBackend`, `BackendProperties`)
// declared below, and uses `NumpyPath2d` as `BkPath2d` (upstream aliases
// `BkPath2d = NumpyPath2d`). When the drawing add-on lands, its concrete
// `BackendInterface` implementation and `BackendProperties` satisfy these
// structural types unchanged — the record data yielded by `Player.recordings()`
// is already `NumpyPoints2d` / `NumpyPath2d[]` as the drawing backend expects.
import { pyRound } from "../python.js";
import { RGB } from "../colors.js";
import { NumpyPath2d } from "../npshapes.js";
import { RecordType } from "./hpgl2/backend.js";
/** Replays the recordings of the HPGL2 Recorder on a backend of the drawing add-on. */
export function hpgl2ToDrawing(player, backend, bgColor = "#ffffff", override) {
    if (bgColor) {
        backend.setBackground(bgColor);
    }
    for (const [recordType, properties, recordData] of player.recordings()) {
        let backendProperties = makeDrawingBackendProperties(properties);
        if (override) {
            backendProperties = override(backendProperties);
        }
        if (recordType === RecordType.POLYLINE) {
            const points = recordData.vertices();
            const size = points.length;
            if (size === 1) {
                backend.drawPoint(points[0], backendProperties);
            }
            else if (size === 2) {
                backend.drawLine(points[0], points[1], backendProperties);
            }
            else {
                backend.drawPath(NumpyPath2d.fromVertices(points), backendProperties);
            }
        }
        else if (recordType === RecordType.FILLED_PATHS) {
            backend.drawFilledPaths(recordData, backendProperties);
        }
        else if (recordType === RecordType.OUTLINE_PATHS) {
            for (const p of recordData) {
                backend.drawPath(p, backendProperties);
            }
        }
    }
    backend.finalize();
}
/** Make BackendProperties() for the drawing add-on. */
function makeDrawingBackendProperties(properties) {
    return {
        color: properties.penColor.toHex(),
        lineweight: properties.penWidth,
        layer: "0",
        pen: properties.penIndex,
        handle: "",
    };
}
export function mapColor(color) {
    return (properties) => ({
        color,
        lineweight: properties.lineweight,
        layer: properties.layer,
        pen: properties.pen,
        handle: properties.handle,
    });
}
export function mapMonochrome(darkMode = true) {
    function toGray(color) {
        let gray = pyRound(RGB.fromHex(color).luminance * 255);
        if (darkMode) {
            gray = 255 - gray;
        }
        return new RGB(gray, gray, gray).toHex();
    }
    return (properties) => {
        const color = properties.color;
        const alpha = color.slice(7, 9);
        return {
            color: toGray(color.slice(0, 7)) + alpha,
            lineweight: properties.lineweight,
            layer: properties.layer,
            pen: properties.pen,
            handle: properties.handle,
        };
    };
}
