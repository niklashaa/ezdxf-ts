// Copyright (c) 2008, Casey Duncan (casey dot duncan at gmail dot com)
// see LICENSE.txt for details
//
// TypeScript port of ezdxf/math/perlin.py — Perlin improved noise and Perlin
// simplex noise. The permutation tables and noise algorithm are replicated
// exactly per CONVENTIONS.md (tests assert concrete values).
import { pyMod } from "../python.js";
// 3D Gradient vectors
// prettier-ignore
const GRAD3 = [
    [1, 1, 0], [-1, 1, 0], [1, -1, 0], [-1, -1, 0],
    [1, 0, 1], [-1, 0, 1], [1, 0, -1], [-1, 0, -1],
    [0, 1, 1], [0, -1, 1], [0, 1, -1], [0, -1, -1],
    [1, 1, 0], [0, -1, 1], [-1, 1, 0], [0, -1, -1],
];
// 4D Gradient vectors
// prettier-ignore
const GRAD4 = [
    [0, 1, 1, 1], [0, 1, 1, -1], [0, 1, -1, 1], [0, 1, -1, -1],
    [0, -1, 1, 1], [0, -1, 1, -1], [0, -1, -1, 1], [0, -1, -1, -1],
    [1, 0, 1, 1], [1, 0, 1, -1], [1, 0, -1, 1], [1, 0, -1, -1],
    [-1, 0, 1, 1], [-1, 0, 1, -1], [-1, 0, -1, 1], [-1, 0, -1, -1],
    [1, 1, 0, 1], [1, 1, 0, -1], [1, -1, 0, 1], [1, -1, 0, -1],
    [-1, 1, 0, 1], [-1, 1, 0, -1], [-1, -1, 0, 1], [-1, -1, 0, -1],
    [1, 1, 1, 0], [1, 1, -1, 0], [1, -1, 1, 0], [1, -1, -1, 0],
    [-1, 1, 1, 0], [-1, 1, -1, 0], [-1, -1, 1, 0], [-1, -1, -1, 0],
];
// GRAD4 is retained for parity with upstream; currently unused.
void GRAD4;
// A lookup table to traverse the simplex around a given point in 4D.
// prettier-ignore
const SIMPLEX = [
    [0, 1, 2, 3], [0, 1, 3, 2], [0, 0, 0, 0], [0, 2, 3, 1], [0, 0, 0, 0],
    [0, 0, 0, 0], [0, 0, 0, 0], [1, 2, 3, 0], [0, 2, 1, 3], [0, 0, 0, 0],
    [0, 3, 1, 2], [0, 3, 2, 1], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
    [1, 3, 2, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
    [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [1, 2, 0, 3],
    [0, 0, 0, 0], [1, 3, 0, 2], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
    [2, 3, 0, 1], [2, 3, 1, 0], [1, 0, 2, 3], [1, 0, 3, 2], [0, 0, 0, 0],
    [0, 0, 0, 0], [0, 0, 0, 0], [2, 0, 3, 1], [0, 0, 0, 0], [2, 1, 3, 0],
    [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
    [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [2, 0, 1, 3], [0, 0, 0, 0],
    [0, 0, 0, 0], [0, 0, 0, 0], [3, 0, 1, 2], [3, 0, 2, 1], [0, 0, 0, 0],
    [3, 1, 2, 0], [2, 1, 0, 3], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0],
    [3, 1, 0, 2], [0, 0, 0, 0], [3, 2, 0, 1], [3, 2, 1, 0],
];
void SIMPLEX;
// Simplex skew constants
const F2 = 0.5 * (Math.sqrt(3.0) - 1.0);
const G2 = (3.0 - Math.sqrt(3.0)) / 6.0;
const F3 = 1.0 / 3.0;
const G3 = 1.0 / 6.0;
// prettier-ignore
const PERMUTATION = [
    151, 160, 137, 91, 90, 15, 131, 13, 201, 95, 96, 53, 194, 233, 7, 225,
    140, 36, 103, 30, 69, 142, 8, 99, 37, 240, 21, 10, 23, 190, 6, 148, 247,
    120, 234, 75, 0, 26, 197, 62, 94, 252, 219, 203, 117, 35, 11, 32, 57,
    177, 33, 88, 237, 149, 56, 87, 174, 20, 125, 136, 171, 168, 68, 175, 74,
    165, 71, 134, 139, 48, 27, 166, 77, 146, 158, 231, 83, 111, 229, 122,
    60, 211, 133, 230, 220, 105, 92, 41, 55, 46, 245, 40, 244, 102, 143, 54,
    65, 25, 63, 161, 1, 216, 80, 73, 209, 76, 132, 187, 208, 89, 18, 169,
    200, 196, 135, 130, 116, 188, 159, 86, 164, 100, 109, 198, 173, 186, 3,
    64, 52, 217, 226, 250, 124, 123, 5, 202, 38, 147, 118, 126, 255, 82, 85,
    212, 207, 206, 59, 227, 47, 16, 58, 17, 182, 189, 28, 42, 223, 183, 170,
    213, 119, 248, 152, 2, 44, 154, 163, 70, 221, 153, 101, 155, 167, 43,
    172, 9, 129, 22, 39, 253, 9, 98, 108, 110, 79, 113, 224, 232, 178, 185,
    112, 104, 218, 246, 97, 228, 251, 34, 242, 193, 238, 210, 144, 12, 191,
    179, 162, 241, 81, 51, 145, 235, 249, 14, 239, 107, 49, 192, 214, 31,
    181, 199, 106, 157, 184, 84, 204, 176, 115, 121, 50, 45, 127, 4, 150,
    254, 138, 236, 205, 93, 222, 114, 67, 29, 24, 72, 243, 141, 128, 195,
    78, 66, 215, 61, 156, 180,
];
/** Uniformly random integer in [0, high] inclusive (Python random.randint). */
function randint(low, high) {
    return low + Math.floor(Math.random() * (high - low + 1));
}
/** Noise abstract base class. */
export class BaseNoise {
    period = PERMUTATION.length;
    // Double permutation array so we don't need to wrap
    permutation = [...PERMUTATION, ...PERMUTATION];
    /**
     * Initialize the noise generator. With no arguments, the default period and
     * permutation table are used (256). The default permutation table generates
     * the exact same noise pattern each time.
     *
     * `period` and `permutationTable` may not be specified together.
     */
    constructor(period, permutationTable) {
        if (period !== undefined && permutationTable !== undefined) {
            throw new Error("Can specify either period or permutation_table, not both");
        }
        if (period !== undefined) {
            this.randomize(period);
        }
        else if (permutationTable !== undefined) {
            this.permutation = [...permutationTable, ...permutationTable];
            this.period = permutationTable.length;
        }
    }
    /**
     * Randomize the permutation table used by the noise functions. This makes
     * them generate a different noise pattern for the same inputs.
     */
    randomize(period) {
        if (period !== undefined) {
            this.period = period;
        }
        const perm = [];
        for (let i = 0; i < this.period; i++) {
            perm.push(i);
        }
        const permRight = this.period - 1;
        for (let i = 0; i < this.period; i++) {
            const j = randint(0, permRight);
            const tmp = perm[i];
            perm[i] = perm[j];
            perm[j] = tmp;
        }
        this.permutation = [...perm, ...perm];
    }
}
/**
 * Perlin simplex noise generator.
 *
 * Adapted from Stefan Gustavson's Java implementation described here:
 * http://staffwww.itn.liu.se/~stegu/simplexnoise/simplexnoise.pdf
 */
export class SimplexNoise extends BaseNoise {
    /**
     * 2D Perlin simplex noise. Returns a floating point value from -1 to 1 for
     * the given x, y coordinate.
     */
    noise2(x, y) {
        // Skew input space to determine which simplex (triangle) we are in
        const s = (x + y) * F2;
        const i = Math.floor(x + s);
        const j = Math.floor(y + s);
        const t = (i + j) * G2;
        const x0 = x - (i - t); // "Unskewed" distances from cell origin
        const y0 = y - (j - t);
        let i1;
        let j1;
        if (x0 > y0) {
            i1 = 1;
            j1 = 0; // Lower triangle, XY order: (0,0)->(1,0)->(1,1)
        }
        else {
            i1 = 0;
            j1 = 1; // Upper triangle, YX order: (0,0)->(0,1)->(1,1)
        }
        const x1 = x0 - i1 + G2; // Offsets for middle corner in (x,y) unskewed coords
        const y1 = y0 - j1 + G2;
        const x2 = x0 + G2 * 2.0 - 1.0; // Offsets for last corner in (x,y) unskewed coords
        const y2 = y0 + G2 * 2.0 - 1.0;
        // Determine hashed gradient indices of the three simplex corners
        const perm = this.permutation;
        const ii = pyMod(i, this.period);
        const jj = pyMod(j, this.period);
        const gi0 = perm[ii + perm[jj]] % 12;
        const gi1 = perm[ii + i1 + perm[jj + j1]] % 12;
        const gi2 = perm[ii + 1 + perm[jj + 1]] % 12;
        // Calculate the contribution from the three corners
        let noise;
        let tt = 0.5 - x0 ** 2 - y0 ** 2;
        if (tt > 0) {
            const g = GRAD3[gi0];
            noise = tt ** 4 * (g[0] * x0 + g[1] * y0);
        }
        else {
            noise = 0.0;
        }
        tt = 0.5 - x1 ** 2 - y1 ** 2;
        if (tt > 0) {
            const g = GRAD3[gi1];
            noise += tt ** 4 * (g[0] * x1 + g[1] * y1);
        }
        tt = 0.5 - x2 ** 2 - y2 ** 2;
        if (tt > 0) {
            const g = GRAD3[gi2];
            noise += tt ** 4 * (g[0] * x2 + g[1] * y2);
        }
        return noise * 70.0; // scale noise to [-1, 1]
    }
    /**
     * 3D Perlin simplex noise. Returns a floating point value from -1 to 1 for
     * the given x, y, z coordinate.
     */
    noise3(x, y, z) {
        // Skew the input space to determine which simplex cell we're in
        const s = (x + y + z) * F3;
        const i = Math.floor(x + s);
        const j = Math.floor(y + s);
        const k = Math.floor(z + s);
        const t = (i + j + k) * G3;
        const x0 = x - (i - t); // "Unskewed" distances from cell origin
        const y0 = y - (j - t);
        const z0 = z - (k - t);
        // For the 3D case, the simplex shape is a slightly irregular tetrahedron.
        // Determine which simplex we are in.
        let i1, j1, k1;
        let i2, j2, k2;
        if (x0 >= y0) {
            if (y0 >= z0) {
                i1 = 1;
                j1 = 0;
                k1 = 0;
                i2 = 1;
                j2 = 1;
                k2 = 0;
            }
            else if (x0 >= z0) {
                i1 = 1;
                j1 = 0;
                k1 = 0;
                i2 = 1;
                j2 = 0;
                k2 = 1;
            }
            else {
                i1 = 0;
                j1 = 0;
                k1 = 1;
                i2 = 1;
                j2 = 0;
                k2 = 1;
            }
        }
        else {
            // x0 < y0
            if (y0 < z0) {
                i1 = 0;
                j1 = 0;
                k1 = 1;
                i2 = 0;
                j2 = 1;
                k2 = 1;
            }
            else if (x0 < z0) {
                i1 = 0;
                j1 = 1;
                k1 = 0;
                i2 = 0;
                j2 = 1;
                k2 = 1;
            }
            else {
                i1 = 0;
                j1 = 1;
                k1 = 0;
                i2 = 1;
                j2 = 1;
                k2 = 0;
            }
        }
        // Offsets for remaining corners
        const x1 = x0 - i1 + G3;
        const y1 = y0 - j1 + G3;
        const z1 = z0 - k1 + G3;
        const x2 = x0 - i2 + 2.0 * G3;
        const y2 = y0 - j2 + 2.0 * G3;
        const z2 = z0 - k2 + 2.0 * G3;
        const x3 = x0 - 1.0 + 3.0 * G3;
        const y3 = y0 - 1.0 + 3.0 * G3;
        const z3 = z0 - 1.0 + 3.0 * G3;
        // Calculate the hashed gradient indices of the four simplex corners
        const perm = this.permutation;
        const ii = pyMod(i, this.period);
        const jj = pyMod(j, this.period);
        const kk = pyMod(k, this.period);
        const gi0 = perm[ii + perm[jj + perm[kk]]] % 12;
        const gi1 = perm[ii + i1 + perm[jj + j1 + perm[kk + k1]]] % 12;
        const gi2 = perm[ii + i2 + perm[jj + j2 + perm[kk + k2]]] % 12;
        const gi3 = perm[ii + 1 + perm[jj + 1 + perm[kk + 1]]] % 12;
        // Calculate the contribution from the four corners
        let noise = 0.0;
        let tt = 0.6 - x0 ** 2 - y0 ** 2 - z0 ** 2;
        if (tt > 0) {
            const g = GRAD3[gi0];
            noise = tt ** 4 * (g[0] * x0 + g[1] * y0 + g[2] * z0);
        }
        else {
            noise = 0.0;
        }
        tt = 0.6 - x1 ** 2 - y1 ** 2 - z1 ** 2;
        if (tt > 0) {
            const g = GRAD3[gi1];
            noise += tt ** 4 * (g[0] * x1 + g[1] * y1 + g[2] * z1);
        }
        tt = 0.6 - x2 ** 2 - y2 ** 2 - z2 ** 2;
        if (tt > 0) {
            const g = GRAD3[gi2];
            noise += tt ** 4 * (g[0] * x2 + g[1] * y2 + g[2] * z2);
        }
        tt = 0.6 - x3 ** 2 - y3 ** 2 - z3 ** 2;
        if (tt > 0) {
            const g = GRAD3[gi3];
            noise += tt ** 4 * (g[0] * x3 + g[1] * y3 + g[2] * z3);
        }
        return noise * 32.0;
    }
}
function lerp(t, a, b) {
    return a + t * (b - a);
}
function grad3(hash, x, y, z) {
    const g = GRAD3[pyMod(hash, 16)];
    return x * g[0] + y * g[1] + z * g[2];
}
/**
 * Tileable implementation of Perlin "improved" noise. Based on the reference
 * implementation published here: http://mrl.nyu.edu/~perlin/noise/
 */
export class TileableNoise extends BaseNoise {
    /**
     * Tileable 3D noise.
     *
     * @param repeat integer interval in each dimension when the noise pattern
     *   repeats.
     * @param base allows a different texture to be generated for the same repeat
     *   interval.
     */
    noise3(x, y, z, repeat, base = 0.0) {
        // Python: int(fmod(floor(x), repeat)) — fmod keeps sign of dividend
        let i = Math.trunc(fmod(Math.floor(x), repeat));
        let j = Math.trunc(fmod(Math.floor(y), repeat));
        let k = Math.trunc(fmod(Math.floor(z), repeat));
        let ii = pyMod(i + 1, repeat);
        let jj = pyMod(j + 1, repeat);
        let kk = pyMod(k + 1, repeat);
        if (base) {
            i += base;
            j += base;
            k += base;
            ii += base;
            jj += base;
            kk += base;
        }
        x -= Math.floor(x);
        y -= Math.floor(y);
        z -= Math.floor(z);
        const fx = x ** 3 * (x * (x * 6 - 15) + 10);
        const fy = y ** 3 * (y * (y * 6 - 15) + 10);
        const fz = z ** 3 * (z * (z * 6 - 15) + 10);
        const perm = this.permutation;
        const A = perm[i];
        const AA = perm[A + j];
        const AB = perm[A + jj];
        const B = perm[ii];
        const BA = perm[B + j];
        const BB = perm[B + jj];
        return lerp(fz, lerp(fy, lerp(fx, grad3(perm[AA + k], x, y, z), grad3(perm[BA + k], x - 1, y, z)), lerp(fx, grad3(perm[AB + k], x, y - 1, z), grad3(perm[BB + k], x - 1, y - 1, z))), lerp(fy, lerp(fx, grad3(perm[AA + kk], x, y, z - 1), grad3(perm[BA + kk], x - 1, y, z - 1)), lerp(fx, grad3(perm[AB + kk], x, y - 1, z - 1), grad3(perm[BB + kk], x - 1, y - 1, z - 1))));
    }
}
/** Python math.fmod: result has the sign of the dividend `a`. */
function fmod(a, b) {
    return a % b;
}
const _simplex = new SimplexNoise();
export const snoise2 = (x, y) => _simplex.noise2(x, y);
export const snoise3 = (x, y, z) => _simplex.noise3(x, y, z);
const _tileable = new TileableNoise();
export const tnoise3 = (x, y, z, repeat, base = 0.0) => _tileable.noise3(x, y, z, repeat, base);
