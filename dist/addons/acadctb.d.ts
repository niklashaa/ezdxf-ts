export declare const END_STYLE_BUTT = 0;
export declare const END_STYLE_SQUARE = 1;
export declare const END_STYLE_ROUND = 2;
export declare const END_STYLE_DIAMOND = 3;
export declare const END_STYLE_OBJECT = 4;
export declare const JOIN_STYLE_MITER = 0;
export declare const JOIN_STYLE_BEVEL = 1;
export declare const JOIN_STYLE_ROUND = 2;
export declare const JOIN_STYLE_DIAMOND = 3;
export declare const JOIN_STYLE_OBJECT = 5;
export declare const FILL_STYLE_SOLID = 64;
export declare const FILL_STYLE_CHECKERBOARD = 65;
export declare const FILL_STYLE_CROSSHATCH = 66;
export declare const FILL_STYLE_DIAMONDS = 67;
export declare const FILL_STYLE_HORIZONTAL_BARS = 68;
export declare const FILL_STYLE_SLANT_LEFT = 69;
export declare const FILL_STYLE_SLANT_RIGHT = 70;
export declare const FILL_STYLE_SQUARE_DOTS = 71;
export declare const FILL_STYLE_VERICAL_BARS = 72;
export declare const FILL_STYLE_OBJECT = 73;
export declare const DITHERING_ON = 1;
export declare const GRAYSCALE_ON = 2;
export declare const NAMED_COLOR = 4;
export declare const AUTOMATIC = 0;
export declare const OBJECT_LINEWEIGHT = 0;
export declare const OBJECT_LINETYPE = 31;
export declare const OBJECT_COLOR = -1;
export declare const OBJECT_COLOR2 = -1006632961;
export declare const STYLE_COUNT = 255;
export declare const DEFAULT_LINE_WEIGHTS: readonly number[];
export declare const COLOR_BY_LAYER = 192;
export declare const COLOR_BY_BLOCK = 193;
export declare const COLOR_RGB = 194;
export declare const COLOR_ACI = 195;
export declare function colorName(index: number): string;
export declare function getBool(value: string | boolean): boolean;
/**
 * A file-like text stream. PORT of Python's `io.StringIO` for the `write()`
 * methods which take a text stream argument.
 */
export interface TextStream {
    write(s: string): void;
}
export declare class StringIO implements TextStream {
    private buf;
    write(s: string): void;
    getvalue(): string;
    close(): void;
}
type PlotStyleData = Record<string, unknown>;
export declare class PlotStyle {
    parent: PlotStyleTable | null;
    index: number;
    name: string;
    localizedName: string;
    description: string;
    private _color;
    private _colorType;
    private _modeColor;
    private _colorPolicy;
    physicalPenNumber: number;
    virtualPenNumber: number;
    screen: number;
    linepatternSize: number;
    linetype: number;
    adaptiveLinetype: boolean;
    lineweight: number;
    endStyle: number;
    joinStyle: number;
    fillStyle: number;
    constructor(index: number, data?: PlotStyleData | null, parent?: PlotStyleTable | null);
    /**
     * Get style color as `[r, g, b]` tuple or `null`, if style has object color.
     */
    get color(): readonly [number, number, number] | null;
    /** Set color as RGB values. */
    set color(rgb: readonly [number, number, number]);
    get colorType(): number | null;
    set colorType(value: number);
    /** Set color to object color. */
    setObjectColor(): void;
    /**
     * Set `lineweight` in millimeters. Use `0.0` to set lineweight by object.
     */
    setLineweight(lineweight: number): void;
    /**
     * Returns the lineweight in millimeters or `0.0` for use entity lineweight.
     */
    getLineweight(): number;
    /** `true` if style has object color. */
    hasObjectColor(): boolean;
    /** ACI in range from 1 to 255. Has no meaning for named plot styles. */
    get aci(): number;
    get dithering(): boolean;
    set dithering(status: boolean);
    get grayscale(): boolean;
    set grayscale(status: boolean);
    get namedColor(): boolean;
    set namedColor(status: boolean);
    /** Write style data to file-like object `stream`. */
    write(stream: TextStream): void;
}
/** PlotStyle container */
export declare abstract class PlotStyleTable {
    description: string;
    scaleFactor: number;
    applyFactor: boolean;
    customLineweightDisplayUnits: number;
    lineweights: number[];
    constructor(description?: string, scaleFactor?: number, applyFactor?: boolean);
    /**
     * Get index of `lineweight` in the lineweight table or append `lineweight`
     * to lineweight table.
     */
    getLineweightIndex(lineweight: number): number;
    /** Argument `index` is the lineweight table index, not the ACI. */
    setTableLineweight(index: number, lineweight: number): number;
    /** Returns lineweight in millimeters of lineweight table entry `index`. */
    getTableLineweight(index: number): number;
    /** Save CTB or STB file as `filename` to the file system. (Node-only) */
    save(filename: string): void;
    /** Compress and write the CTB or STB file to binary `stream`. */
    write(stream: BinaryStream): void;
    abstract writeContent(stream: TextStream): void;
    /** Write custom lineweight table to text `stream`. */
    _writeLineweights(stream: TextStream): void;
    /** Parse plot styles from CTB string `text`. */
    parse(text: string): void;
    abstract loadStyles(styles: Record<string, PlotStyleData>): void;
}
export declare class ColorDependentPlotStyles extends PlotStyleTable {
    private _styles;
    constructor(description?: string, scaleFactor?: number, applyFactor?: boolean);
    /** Returns PlotStyle for ACI `aci`. (Python `__getitem__`) */
    get(aci: number): PlotStyle;
    /** Set plot `style` for `aci`. (Python `__setitem__`) */
    set(aci: number, style: PlotStyle): void;
    /** Iterable of all plot styles. */
    [Symbol.iterator](): IterableIterator<PlotStyle>;
    /** Set `aci` to new attributes defined by `data` dict. */
    newStyle(aci: number, data?: PlotStyleData | null): PlotStyle;
    /** Returns the assigned lineweight for PlotStyle `aci` in millimeter. */
    getLineweight(aci: number): number | null;
    /** Write the CTB-file to text `stream`. */
    writeContent(stream: TextStream): void;
    /** Write header values of CTB-file to text `stream`. */
    _writeHeader(stream: TextStream): void;
    /** Write AutoCAD Color Index table to text `stream`. */
    _writeAciTable(stream: TextStream): void;
    /** Write user styles to text `stream`. */
    _writePlotStyles(stream: TextStream): void;
    loadStyles(styles: Record<string, PlotStyleData>): void;
}
export declare class NamedPlotStyles extends PlotStyleTable {
    private _styles;
    constructor(description?: string, scaleFactor?: number, applyFactor?: boolean);
    /** Iterable of all plot style names. */
    [Symbol.iterator](): IterableIterator<string>;
    /** Returns PlotStyle by `name`. (Python `__getitem__`) */
    get(name: string): PlotStyle;
    /** Delete plot style `name`. Plot style 'Normal' is not deletable. */
    del(name: string): void;
    /** Iterable of all plot style names. */
    keys(): IterableIterator<string>;
    /** Iterable of all plot styles as [name, PlotStyle] tuples. */
    items(): IterableIterator<[string, PlotStyle]>;
    /** Iterable of all PlotStyle objects. */
    values(): IterableIterator<PlotStyle>;
    /**
     * Create new PlotStyle `name` by attribute dict `data`, replaces existing
     * PlotStyle objects.
     */
    newStyle(name: string, data?: PlotStyleData | null, localizedName?: string | null): PlotStyle;
    /** Returns the assigned lineweight for PlotStyle `name` in millimeter. */
    getLineweight(name: string): number | null;
    /** Write the STB-file to text `stream`. */
    writeContent(stream: TextStream): void;
    /** Write header values of STB-file to text `stream`. */
    _writeHeader(stream: TextStream): void;
    /** Write user styles to text `stream`. */
    _writePlotStyles(stream: TextStream): void;
    loadStyles(styles: Record<string, PlotStyleData>): void;
}
/** Read a CTB-file from a pre-inflated (decompressed) payload. */
export declare function readCtbInflated(content: Uint8Array): ColorDependentPlotStyles;
/** Read a STB-file from a pre-inflated (decompressed) payload. */
export declare function readStbInflated(content: Uint8Array): NamedPlotStyles;
/** Load the CTB or STB file `filename` from file system. (Node-only) */
export declare function load(filename: string): ColorDependentPlotStyles | NamedPlotStyles;
/** Create a new CTB file. */
export declare function newCtb(): ColorDependentPlotStyles;
/** Create a new STB file. */
export declare function newStb(): NamedPlotStyles;
/** A binary output stream. PORT of Python's binary `BinaryIO` for `write()`. */
export interface BinaryStream {
    write(data: Uint8Array): void;
}
/**
 * A very simple CTB/STB file parser. CTB/STB files are created by
 * applications, so the file structure should be correct in the most cases.
 */
export declare class PlotStyleFileParser {
    data: Record<string, unknown>;
    constructor(text: string);
    /** Iterate over all first level (start at col 0) elements. */
    static iteritems(text: string): Generator<[string, string | Record<string, unknown>]>;
    get(name: string, dflt: unknown): unknown;
}
export declare function sanitizedValue(value: string): string;
/** Convert color integer value from CTB-file to `[r, g, b, color_type]`. */
export declare function int2color(color: number): [number, number, number, number];
/** Convert mode_color (r, g, b, color_type) tuple to integer. */
export declare function modeColor2int(red: number, green: number, blue: number, colorType?: number): number;
/** Convert color (r, g, b, color_type) to integer. */
export declare function color2int(red: number, green: number, blue: number, colorType: number): number;
export {};
