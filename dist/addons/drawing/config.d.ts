import { Measurement } from "../../enums.js";
import type { Color } from "./typeHints.js";
/** How to render linetypes. Text and shapes in linetypes are not supported. */
export declare enum LinePolicy {
    SOLID = 0,
    APPROXIMATE = 1,// ignored since v0.18.1
    ACCURATE = 2
}
/** The action to take when an entity with a proxy graphic is encountered. */
export declare enum ProxyGraphicPolicy {
    IGNORE = 0,
    SHOW = 1,
    PREFER = 2
}
/** The action to take when a HATCH entity is encountered. */
export declare enum HatchPolicy {
    NORMAL = 0,
    IGNORE = 1,
    SHOW_OUTLINE = 2,
    SHOW_SOLID = 3,
    SHOW_APPROXIMATE_PATTERN = 4
}
/** How to determine the lineweight. */
export declare enum LineweightPolicy {
    ABSOLUTE = 0,
    RELATIVE = 1,
    RELATIVE_FIXED = 2
}
/** How to determine the line/fill color. */
export declare enum ColorPolicy {
    COLOR = 0,
    COLOR_SWAP_BW = 1,
    COLOR_NEGATIVE = 2,
    MONOCHROME = 3,
    MONOCHROME_DARK_BG = 4,
    MONOCHROME_LIGHT_BG = 5,
    BLACK = 6,
    WHITE = 7,
    CUSTOM = 8
}
/** How to determine the background color. */
export declare enum BackgroundPolicy {
    DEFAULT = 0,
    WHITE = 1,
    BLACK = 2,
    PAPERSPACE = 3,
    MODELSPACE = 4,
    OFF = 5,
    CUSTOM = 6
}
/** How to render text. */
export declare enum TextPolicy {
    FILLING = 0,
    OUTLINE = 1,
    REPLACE_RECT = 2,
    REPLACE_FILL = 3,
    IGNORE = 4
}
/** How to render images. */
export declare enum ImagePolicy {
    DISPLAY = 0,
    RECT = 1,
    MISSING = 2,
    PROXY = 3,
    IGNORE = 4
}
/** Fields of {@link Configuration}, all optional for {@link Configuration.withChanges}. */
export interface ConfigurationFields {
    pdsize: number | null;
    pdmode: number | null;
    measurement: Measurement | null;
    showDefpoints: boolean;
    proxyGraphicPolicy: ProxyGraphicPolicy;
    linePolicy: LinePolicy;
    hatchPolicy: HatchPolicy;
    infiniteLineLength: number;
    lineweightScaling: number;
    minLineweight: number | null;
    minDashLength: number;
    maxFlatteningDistance: number;
    circleApproximationCount: number;
    hatchingTimeout: number;
    minHatchLineDistance: number;
    colorPolicy: ColorPolicy;
    customFgColor: Color;
    backgroundPolicy: BackgroundPolicy;
    customBgColor: Color;
    lineweightPolicy: LineweightPolicy;
    textPolicy: TextPolicy;
    imagePolicy: ImagePolicy;
}
/**
 * Configuration options for the drawing add-on.
 *
 * PORT: upstream `Configuration` is a frozen dataclass. Here it is an immutable
 * class; fields are readonly and {@link withChanges} returns a new instance.
 */
export declare class Configuration implements ConfigurationFields {
    readonly pdsize: number | null;
    readonly pdmode: number | null;
    readonly measurement: Measurement | null;
    readonly showDefpoints: boolean;
    readonly proxyGraphicPolicy: ProxyGraphicPolicy;
    readonly linePolicy: LinePolicy;
    readonly hatchPolicy: HatchPolicy;
    readonly infiniteLineLength: number;
    readonly lineweightScaling: number;
    readonly minLineweight: number | null;
    readonly minDashLength: number;
    readonly maxFlatteningDistance: number;
    readonly circleApproximationCount: number;
    readonly hatchingTimeout: number;
    readonly minHatchLineDistance: number;
    readonly colorPolicy: ColorPolicy;
    readonly customFgColor: Color;
    readonly backgroundPolicy: BackgroundPolicy;
    readonly customBgColor: Color;
    readonly lineweightPolicy: LineweightPolicy;
    readonly textPolicy: TextPolicy;
    readonly imagePolicy: ImagePolicy;
    constructor(fields?: Partial<ConfigurationFields>);
    /** @deprecated use `new Configuration()` instead. */
    static defaults(): Configuration;
    /** Returns a new immutable Configuration with modified values. */
    withChanges(kwargs: Partial<ConfigurationFields>): Configuration;
}
