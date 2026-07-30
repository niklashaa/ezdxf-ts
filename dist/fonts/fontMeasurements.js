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
    baseline;
    capHeight;
    xHeight;
    descenderHeight;
    constructor(baseline, capHeight, xHeight, descenderHeight) {
        this.baseline = baseline;
        this.capHeight = capHeight;
        this.xHeight = xHeight;
        this.descenderHeight = descenderHeight;
    }
    scale(factor = 1.0) {
        return new FontMeasurements(this.baseline * factor, this.capHeight * factor, this.xHeight * factor, this.descenderHeight * factor);
    }
    shift(distance = 0.0) {
        return new FontMeasurements(this.baseline + distance, this.capHeight, this.xHeight, this.descenderHeight);
    }
    scaleFromBaseline(desiredCapHeight) {
        const factor = desiredCapHeight / this.capHeight;
        return new FontMeasurements(this.baseline, desiredCapHeight, this.xHeight * factor, this.descenderHeight * factor);
    }
    get capTop() {
        return this.baseline + this.capHeight;
    }
    get xTop() {
        return this.baseline + this.xHeight;
    }
    get bottom() {
        return this.baseline - this.descenderHeight;
    }
    get totalHeight() {
        return this.capHeight + this.descenderHeight;
    }
}
