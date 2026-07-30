// Copyright (c) 2019-2022 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/gradient.py — the HATCH/MPOLYGON gradient fill data.
import { RGB, int2rgb, rgb2int } from "../colors.js";
// PORT: `math.degrees` / `math.radians` — local helpers (the math package keeps
// these module-private), matching the other entity ports.
function degrees(rad) {
    return (rad * 180) / Math.PI;
}
function radians(deg) {
    return (deg * Math.PI) / 180;
}
export const GRADIENT_CODES = new Set([
    450, 451, 452, 453, 460, 461, 462, 463, 470, 421, 63,
]);
export var GradientType;
(function (GradientType) {
    GradientType[GradientType["NONE"] = 0] = "NONE";
    GradientType[GradientType["LINEAR"] = 1] = "LINEAR";
    GradientType[GradientType["CYLINDER"] = 2] = "CYLINDER";
    GradientType[GradientType["INVCYLINDER"] = 3] = "INVCYLINDER";
    GradientType[GradientType["SPHERICAL"] = 4] = "SPHERICAL";
    GradientType[GradientType["INVSPHERICAL"] = 5] = "INVSPHERICAL";
    GradientType[GradientType["HEMISPHERICAL"] = 6] = "HEMISPHERICAL";
    GradientType[GradientType["INVHEMISPHERICAL"] = 7] = "INVHEMISPHERICAL";
    GradientType[GradientType["CURVED"] = 8] = "CURVED";
    GradientType[GradientType["INVCURVED"] = 9] = "INVCURVED";
})(GradientType || (GradientType = {}));
const gradientNames = [
    "",
    "LINEAR",
    "CYLINDER",
    "INVCYLINDER",
    "SPHERICAL",
    "INVSPHERICAL",
    "HEMISPHERICAL",
    "INVHEMISPHERICAL",
    "CURVED",
    "INVCURVED",
];
export class Gradient {
    // 1 for gradient by default, 0 for Solid
    kind;
    number_of_colors;
    color1 = new RGB(0, 0, 0);
    aci1 = undefined;
    color2 = new RGB(255, 255, 255);
    aci2 = undefined;
    // 1 = use a smooth transition between color1 and a specified tint
    one_color = 0;
    // Use degree NOT radians for rotation, because there should be one system
    // for all angles:
    rotation = 0.0;
    centered = 0.0;
    tint = 0.0;
    name;
    constructor(kind = 1, num = 2, type = GradientType.LINEAR) {
        this.kind = kind;
        this.number_of_colors = num;
        this.name = gradientNames[type];
    }
    /** PORT: `copy.deepcopy` — RGB values are immutable and may be shared. */
    clone() {
        const g = new Gradient(this.kind, this.number_of_colors);
        g.color1 = this.color1;
        g.aci1 = this.aci1;
        g.color2 = this.color2;
        g.aci2 = this.aci2;
        g.one_color = this.one_color;
        g.rotation = this.rotation;
        g.centered = this.centered;
        g.tint = this.tint;
        g.name = this.name;
        return g;
    }
    static loadTags(tags) {
        const gdata = new Gradient();
        // assert tags[0].code == 450
        gdata.kind = tags[0].value; // 0 = solid; 1 = gradient
        let firstColorValue = true;
        let firstAciValue = true;
        for (const tag of tags) {
            const { code, value } = tag;
            if (code === 460) {
                gdata.rotation = degrees(value);
            }
            else if (code === 461) {
                gdata.centered = value;
            }
            else if (code === 452) {
                gdata.one_color = value;
            }
            else if (code === 462) {
                gdata.tint = value;
            }
            else if (code === 470) {
                gdata.name = value;
            }
            else if (code === 453) {
                gdata.number_of_colors = value;
            }
            else if (code === 63) {
                if (firstAciValue) {
                    gdata.aci1 = value;
                    firstAciValue = false;
                }
                else {
                    gdata.aci2 = value;
                }
            }
            else if (code === 421) {
                if (firstColorValue) {
                    gdata.color1 = int2rgb(value);
                    firstColorValue = false;
                }
                else {
                    gdata.color2 = int2rgb(value);
                }
            }
        }
        return gdata;
    }
    exportDxf(tagwriter) {
        // Tag order matters!
        const writeTag = tagwriter.writeTag2.bind(tagwriter);
        writeTag(450, this.kind); // gradient or solid
        writeTag(451, 0); // reserved for the future
        // rotation angle in radians:
        writeTag(460, radians(this.rotation));
        writeTag(461, this.centered);
        writeTag(452, this.one_color);
        writeTag(462, this.tint);
        writeTag(453, this.number_of_colors);
        if (this.number_of_colors > 0) {
            writeTag(463, 0); // first value, see DXF standard
            if (this.aci1 !== undefined) {
                // code 63 "color as ACI" could be left off
                writeTag(63, this.aci1);
            }
            writeTag(421, rgb2int(this.color1)); // first color
        }
        if (this.number_of_colors > 1) {
            writeTag(463, 1); // second value, see DXF standard
            if (this.aci2 !== undefined) {
                // code 63 "color as ACI" could be left off
                writeTag(63, this.aci2);
            }
            writeTag(421, rgb2int(this.color2)); // second color
        }
        writeTag(470, this.name);
    }
}
