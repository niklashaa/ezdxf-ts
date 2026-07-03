// Port of upstream/src/ezdxf/addons/drawing/config.py
// Copyright (c) 2021-2024, Matthew Broadway
// License: MIT License
import { Primitive } from "../../disassemble.js";
import { Measurement } from "../../enums.js";
import type { Color } from "./typeHints.js";

// PORT: upstream uses `enum.Enum` with `auto()`. The integer values are never
// relied upon (members are only compared to each other), so plain TS numeric
// enums suffice. `auto()` starts at 1 in Python; the concrete values here are
// irrelevant and start at 0.

/** How to render linetypes. Text and shapes in linetypes are not supported. */
export enum LinePolicy {
  SOLID,
  APPROXIMATE, // ignored since v0.18.1
  ACCURATE,
}

/** The action to take when an entity with a proxy graphic is encountered. */
export enum ProxyGraphicPolicy {
  IGNORE,
  SHOW,
  PREFER,
}

/** The action to take when a HATCH entity is encountered. */
export enum HatchPolicy {
  NORMAL,
  IGNORE,
  SHOW_OUTLINE,
  SHOW_SOLID,
  SHOW_APPROXIMATE_PATTERN, // ignored since v0.18.1 == NORMAL
}

/** How to determine the lineweight. */
export enum LineweightPolicy {
  ABSOLUTE,
  RELATIVE,
  RELATIVE_FIXED,
}

/** How to determine the line/fill color. */
export enum ColorPolicy {
  COLOR,
  COLOR_SWAP_BW,
  COLOR_NEGATIVE,
  MONOCHROME,
  MONOCHROME_DARK_BG,
  MONOCHROME_LIGHT_BG,
  BLACK,
  WHITE,
  CUSTOM,
}

/** How to determine the background color. */
export enum BackgroundPolicy {
  DEFAULT,
  WHITE,
  BLACK,
  PAPERSPACE,
  MODELSPACE,
  OFF,
  CUSTOM,
}

/** How to render text. */
export enum TextPolicy {
  FILLING,
  OUTLINE,
  REPLACE_RECT,
  REPLACE_FILL,
  IGNORE,
}

/** How to render images. */
export enum ImagePolicy {
  DISPLAY,
  RECT,
  MISSING,
  PROXY,
  IGNORE,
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
export class Configuration implements ConfigurationFields {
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

  constructor(fields: Partial<ConfigurationFields> = {}) {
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
  static defaults(): Configuration {
    return new Configuration();
  }

  /** Returns a new immutable Configuration with modified values. */
  withChanges(kwargs: Partial<ConfigurationFields>): Configuration {
    const params: ConfigurationFields = {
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
