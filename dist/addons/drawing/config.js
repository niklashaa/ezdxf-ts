// Port of upstream/src/ezdxf/addons/drawing/config.py
// Copyright (c) 2021-2024, Matthew Broadway
// License: MIT License
import { Primitive } from "../../disassemble.js";
// PORT: upstream uses `enum.Enum` with `auto()`. The integer values are never
// relied upon (members are only compared to each other), so plain TS numeric
// enums suffice. `auto()` starts at 1 in Python; the concrete values here are
// irrelevant and start at 0.
/** How to render linetypes. Text and shapes in linetypes are not supported. */
export var LinePolicy;
(function (LinePolicy) {
    LinePolicy[LinePolicy["SOLID"] = 0] = "SOLID";
    LinePolicy[LinePolicy["APPROXIMATE"] = 1] = "APPROXIMATE";
    LinePolicy[LinePolicy["ACCURATE"] = 2] = "ACCURATE";
})(LinePolicy || (LinePolicy = {}));
/** The action to take when an entity with a proxy graphic is encountered. */
export var ProxyGraphicPolicy;
(function (ProxyGraphicPolicy) {
    ProxyGraphicPolicy[ProxyGraphicPolicy["IGNORE"] = 0] = "IGNORE";
    ProxyGraphicPolicy[ProxyGraphicPolicy["SHOW"] = 1] = "SHOW";
    ProxyGraphicPolicy[ProxyGraphicPolicy["PREFER"] = 2] = "PREFER";
})(ProxyGraphicPolicy || (ProxyGraphicPolicy = {}));
/** The action to take when a HATCH entity is encountered. */
export var HatchPolicy;
(function (HatchPolicy) {
    HatchPolicy[HatchPolicy["NORMAL"] = 0] = "NORMAL";
    HatchPolicy[HatchPolicy["IGNORE"] = 1] = "IGNORE";
    HatchPolicy[HatchPolicy["SHOW_OUTLINE"] = 2] = "SHOW_OUTLINE";
    HatchPolicy[HatchPolicy["SHOW_SOLID"] = 3] = "SHOW_SOLID";
    HatchPolicy[HatchPolicy["SHOW_APPROXIMATE_PATTERN"] = 4] = "SHOW_APPROXIMATE_PATTERN";
})(HatchPolicy || (HatchPolicy = {}));
/** How to determine the lineweight. */
export var LineweightPolicy;
(function (LineweightPolicy) {
    LineweightPolicy[LineweightPolicy["ABSOLUTE"] = 0] = "ABSOLUTE";
    LineweightPolicy[LineweightPolicy["RELATIVE"] = 1] = "RELATIVE";
    LineweightPolicy[LineweightPolicy["RELATIVE_FIXED"] = 2] = "RELATIVE_FIXED";
})(LineweightPolicy || (LineweightPolicy = {}));
/** How to determine the line/fill color. */
export var ColorPolicy;
(function (ColorPolicy) {
    ColorPolicy[ColorPolicy["COLOR"] = 0] = "COLOR";
    ColorPolicy[ColorPolicy["COLOR_SWAP_BW"] = 1] = "COLOR_SWAP_BW";
    ColorPolicy[ColorPolicy["COLOR_NEGATIVE"] = 2] = "COLOR_NEGATIVE";
    ColorPolicy[ColorPolicy["MONOCHROME"] = 3] = "MONOCHROME";
    ColorPolicy[ColorPolicy["MONOCHROME_DARK_BG"] = 4] = "MONOCHROME_DARK_BG";
    ColorPolicy[ColorPolicy["MONOCHROME_LIGHT_BG"] = 5] = "MONOCHROME_LIGHT_BG";
    ColorPolicy[ColorPolicy["BLACK"] = 6] = "BLACK";
    ColorPolicy[ColorPolicy["WHITE"] = 7] = "WHITE";
    ColorPolicy[ColorPolicy["CUSTOM"] = 8] = "CUSTOM";
})(ColorPolicy || (ColorPolicy = {}));
/** How to determine the background color. */
export var BackgroundPolicy;
(function (BackgroundPolicy) {
    BackgroundPolicy[BackgroundPolicy["DEFAULT"] = 0] = "DEFAULT";
    BackgroundPolicy[BackgroundPolicy["WHITE"] = 1] = "WHITE";
    BackgroundPolicy[BackgroundPolicy["BLACK"] = 2] = "BLACK";
    BackgroundPolicy[BackgroundPolicy["PAPERSPACE"] = 3] = "PAPERSPACE";
    BackgroundPolicy[BackgroundPolicy["MODELSPACE"] = 4] = "MODELSPACE";
    BackgroundPolicy[BackgroundPolicy["OFF"] = 5] = "OFF";
    BackgroundPolicy[BackgroundPolicy["CUSTOM"] = 6] = "CUSTOM";
})(BackgroundPolicy || (BackgroundPolicy = {}));
/** How to render text. */
export var TextPolicy;
(function (TextPolicy) {
    TextPolicy[TextPolicy["FILLING"] = 0] = "FILLING";
    TextPolicy[TextPolicy["OUTLINE"] = 1] = "OUTLINE";
    TextPolicy[TextPolicy["REPLACE_RECT"] = 2] = "REPLACE_RECT";
    TextPolicy[TextPolicy["REPLACE_FILL"] = 3] = "REPLACE_FILL";
    TextPolicy[TextPolicy["IGNORE"] = 4] = "IGNORE";
})(TextPolicy || (TextPolicy = {}));
/** How to render images. */
export var ImagePolicy;
(function (ImagePolicy) {
    ImagePolicy[ImagePolicy["DISPLAY"] = 0] = "DISPLAY";
    ImagePolicy[ImagePolicy["RECT"] = 1] = "RECT";
    ImagePolicy[ImagePolicy["MISSING"] = 2] = "MISSING";
    ImagePolicy[ImagePolicy["PROXY"] = 3] = "PROXY";
    ImagePolicy[ImagePolicy["IGNORE"] = 4] = "IGNORE";
})(ImagePolicy || (ImagePolicy = {}));
/**
 * Configuration options for the drawing add-on.
 *
 * PORT: upstream `Configuration` is a frozen dataclass. Here it is an immutable
 * class; fields are readonly and {@link withChanges} returns a new instance.
 */
export class Configuration {
    pdsize;
    pdmode;
    measurement;
    showDefpoints;
    proxyGraphicPolicy;
    linePolicy;
    hatchPolicy;
    infiniteLineLength;
    lineweightScaling;
    minLineweight;
    minDashLength;
    maxFlatteningDistance;
    circleApproximationCount;
    hatchingTimeout;
    minHatchLineDistance;
    colorPolicy;
    customFgColor;
    backgroundPolicy;
    customBgColor;
    lineweightPolicy;
    textPolicy;
    imagePolicy;
    constructor(fields = {}) {
        this.pdsize = fields.pdsize ?? null;
        this.pdmode = fields.pdmode ?? null;
        this.measurement = fields.measurement ?? null;
        this.showDefpoints = fields.showDefpoints ?? false;
        this.proxyGraphicPolicy = fields.proxyGraphicPolicy ?? ProxyGraphicPolicy.SHOW;
        this.linePolicy = fields.linePolicy ?? LinePolicy.ACCURATE;
        this.hatchPolicy = fields.hatchPolicy ?? HatchPolicy.NORMAL;
        this.infiniteLineLength = fields.infiniteLineLength ?? 20;
        this.lineweightScaling = fields.lineweightScaling ?? 1.0;
        this.minLineweight = fields.minLineweight ?? null;
        this.minDashLength = fields.minDashLength ?? 0.1;
        this.maxFlatteningDistance =
            fields.maxFlatteningDistance ?? Primitive.maxFlatteningDistance;
        this.circleApproximationCount = fields.circleApproximationCount ?? 128;
        this.hatchingTimeout = fields.hatchingTimeout ?? 30.0;
        // Keep in sync with render/hatching MIN_HATCH_LINE_DISTANCE
        this.minHatchLineDistance = fields.minHatchLineDistance ?? 1e-4;
        this.colorPolicy = fields.colorPolicy ?? ColorPolicy.COLOR;
        this.customFgColor = fields.customFgColor ?? "#000000";
        this.backgroundPolicy = fields.backgroundPolicy ?? BackgroundPolicy.DEFAULT;
        this.customBgColor = fields.customBgColor ?? "#ffffff";
        this.lineweightPolicy = fields.lineweightPolicy ?? LineweightPolicy.ABSOLUTE;
        this.textPolicy = fields.textPolicy ?? TextPolicy.FILLING;
        this.imagePolicy = fields.imagePolicy ?? ImagePolicy.DISPLAY;
    }
    // PORT: `minLineweight` etc. use `?? null` above so an explicit `null` passed
    // through withChanges is preserved. But `??` treats an explicit null as
    // absent; that is fine because the defaults for those two fields are null.
    /** @deprecated use `new Configuration()` instead. */
    static defaults() {
        return new Configuration();
    }
    /** Returns a new immutable Configuration with modified values. */
    withChanges(kwargs) {
        const params = {
            pdsize: this.pdsize,
            pdmode: this.pdmode,
            measurement: this.measurement,
            showDefpoints: this.showDefpoints,
            proxyGraphicPolicy: this.proxyGraphicPolicy,
            linePolicy: this.linePolicy,
            hatchPolicy: this.hatchPolicy,
            infiniteLineLength: this.infiniteLineLength,
            lineweightScaling: this.lineweightScaling,
            minLineweight: this.minLineweight,
            minDashLength: this.minDashLength,
            maxFlatteningDistance: this.maxFlatteningDistance,
            circleApproximationCount: this.circleApproximationCount,
            hatchingTimeout: this.hatchingTimeout,
            minHatchLineDistance: this.minHatchLineDistance,
            colorPolicy: this.colorPolicy,
            customFgColor: this.customFgColor,
            backgroundPolicy: this.backgroundPolicy,
            customBgColor: this.customBgColor,
            lineweightPolicy: this.lineweightPolicy,
            textPolicy: this.textPolicy,
            imagePolicy: this.imagePolicy,
        };
        return new Configuration({ ...params, ...kwargs });
    }
}
