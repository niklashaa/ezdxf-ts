// Port of upstream/src/ezdxf/fonts/font_measurements.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// A Visual Guide to the Anatomy of Typography: https://visme.co/blog/type-anatomy/
// Anatomy of a Character:
//   https://www.fonts.com/content/learning/fontology/level-1/type-anatomy/anatomy
//
// PORT: upstream `FontMeasurements` is a `NamedTuple`; here it is an immutable
// class. It structurally satisfies the `FontMeasurements` interface declared in
// `tools/text.ts` (baseline/capHeight/xHeight/descenderHeight + scale/capTop/
// bottom/totalHeight), so instances flow into `TextLine` and friends unchanged.

export class FontMeasurements {
  readonly baseline: number;
  readonly capHeight: number;
  readonly xHeight: number;
  readonly descenderHeight: number;

  constructor(
    baseline: number,
    capHeight: number,
    xHeight: number,
    descenderHeight: number,
  ) {
    this.baseline = baseline;
    this.capHeight = capHeight;
    this.xHeight = xHeight;
    this.descenderHeight = descenderHeight;
  }

  scale(factor = 1.0): FontMeasurements {
    return new FontMeasurements(
      this.baseline * factor,
      this.capHeight * factor,
      this.xHeight * factor,
      this.descenderHeight * factor,
    );
  }

  shift(distance = 0.0): FontMeasurements {
    return new FontMeasurements(
      this.baseline + distance,
      this.capHeight,
      this.xHeight,
      this.descenderHeight,
    );
  }

  scaleFromBaseline(desiredCapHeight: number): FontMeasurements {
    const factor = desiredCapHeight / this.capHeight;
    return new FontMeasurements(
      this.baseline,
      desiredCapHeight,
      this.xHeight * factor,
      this.descenderHeight * factor,
    );
  }

  get capTop(): number {
    return this.baseline + this.capHeight;
  }

  get xTop(): number {
    return this.baseline + this.xHeight;
  }

  get bottom(): number {
    return this.baseline - this.descenderHeight;
  }

  get totalHeight(): number {
    return this.capHeight + this.descenderHeight;
  }
}
