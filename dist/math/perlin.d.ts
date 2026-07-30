/** Noise abstract base class. */
export declare class BaseNoise {
    period: number;
    permutation: readonly number[];
    /**
     * Initialize the noise generator. With no arguments, the default period and
     * permutation table are used (256). The default permutation table generates
     * the exact same noise pattern each time.
     *
     * `period` and `permutationTable` may not be specified together.
     */
    constructor(period?: number, permutationTable?: readonly number[]);
    /**
     * Randomize the permutation table used by the noise functions. This makes
     * them generate a different noise pattern for the same inputs.
     */
    randomize(period?: number): void;
}
/**
 * Perlin simplex noise generator.
 *
 * Adapted from Stefan Gustavson's Java implementation described here:
 * http://staffwww.itn.liu.se/~stegu/simplexnoise/simplexnoise.pdf
 */
export declare class SimplexNoise extends BaseNoise {
    /**
     * 2D Perlin simplex noise. Returns a floating point value from -1 to 1 for
     * the given x, y coordinate.
     */
    noise2(x: number, y: number): number;
    /**
     * 3D Perlin simplex noise. Returns a floating point value from -1 to 1 for
     * the given x, y, z coordinate.
     */
    noise3(x: number, y: number, z: number): number;
}
/**
 * Tileable implementation of Perlin "improved" noise. Based on the reference
 * implementation published here: http://mrl.nyu.edu/~perlin/noise/
 */
export declare class TileableNoise extends BaseNoise {
    /**
     * Tileable 3D noise.
     *
     * @param repeat integer interval in each dimension when the noise pattern
     *   repeats.
     * @param base allows a different texture to be generated for the same repeat
     *   interval.
     */
    noise3(x: number, y: number, z: number, repeat: number, base?: number): number;
}
export declare const snoise2: (x: number, y: number) => number;
export declare const snoise3: (x: number, y: number, z: number) => number;
export declare const tnoise3: (x: number, y: number, z: number, repeat: number, base?: number) => number;
