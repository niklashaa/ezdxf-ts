export declare class FontMeasurements {
    readonly baseline: number;
    readonly capHeight: number;
    readonly xHeight: number;
    readonly descenderHeight: number;
    constructor(baseline: number, capHeight: number, xHeight: number, descenderHeight: number);
    scale(factor?: number): FontMeasurements;
    shift(distance?: number): FontMeasurements;
    scaleFromBaseline(desiredCapHeight: number): FontMeasurements;
    get capTop(): number;
    get xTop(): number;
    get bottom(): number;
    get totalHeight(): number;
}
