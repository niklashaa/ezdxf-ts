// Copyright (c) 2015-2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/tools/pattern.py — predefined hatch pattern scaling/rotation
// helpers, the pattern file compiler (`parse`) and the `PatternAnalyser`.
//
// Predefined hatch pattern prior to ezdxf v0.11 were scaled for imperial units,
// and were too small for ISO units by a factor of 1/25.4, to replicate this
// pattern scaling use load(measurement=0).
import { Vec2 } from "../math/vector.js";
import { pyRound } from "../python.js";
import { ISO_PATTERN } from "./_isoPattern.js";
export { ISO_PATTERN };
const IMPERIAL_SCALE_FACTOR = 1.0 / 25.4;
/**
 * Load hatch pattern definition, default scaling is like the iso.pat of
 * BricsCAD, set `measurement` to 0 to use the imperial (US) scaled pattern,
 * which has a scaling factor of 1/25.4 = ~0.03937.
 *
 * @param measurement like the $MEASUREMENT header variable, 0 to use imperial
 *   scaled pattern, 1 to use ISO scaled pattern.
 * @param factor hatch pattern scaling factor, overrides `measurement`
 */
export function load(measurement = 1, factor) {
    if (factor === undefined) {
        factor = measurement === 1 ? 1.0 : IMPERIAL_SCALE_FACTOR;
    }
    let pattern = ISO_PATTERN;
    if (factor !== 1.0) {
        pattern = scaleAll(pattern, factor);
    }
    return pattern;
}
export function scalePattern(pattern, factor = 1, angle = 0) {
    const ndigits = 10;
    const scale = (iterable) => {
        const result = [];
        for (const i of iterable) {
            result.push(pyRound(i * factor, ndigits));
        }
        return result;
    };
    const scaleLine = (line) => {
        let angle0 = line[0];
        let basePoint = line[1];
        let offset = line[2];
        const dashLengthItems = line[3];
        if (angle) {
            basePoint = new Vec2(line[1]).rotateDeg(angle);
            offset = new Vec2(line[2]).rotateDeg(angle);
            angle0 = (angle0 + angle) % 360.0;
        }
        const bp = scale(basePoint);
        const off = scale(offset);
        return [
            pyRound(angle0, ndigits),
            [bp[0], bp[1]],
            [off[0], off[1]],
            scale(dashLengthItems),
        ];
    };
    return pattern.map(scaleLine);
}
export function scaleAll(pattern, factor = 1, angle = 0) {
    const result = {};
    for (const [name, p] of Object.entries(pattern)) {
        result[name] = scalePattern(p, factor, angle);
    }
    return result;
}
export function parse(pattern) {
    try {
        const comp = new PatternFileCompiler(pattern);
        return comp.compilePattern();
    }
    catch {
        throw new Error("Incompatible pattern definition."); // ValueError
    }
}
function tokenizePatternLine(line) {
    // Python str.split(",", maxsplit=1 if starts with "*" else -1)
    if (line.startsWith("*")) {
        const idx = line.indexOf(",");
        if (idx === -1)
            return [line];
        return [line.slice(0, idx), line.slice(idx + 1)];
    }
    return line.split(",");
}
export class PatternFileCompiler {
    _lines;
    constructor(content) {
        this._lines = content
            .split("\n")
            .map((line) => line.trim())
            .filter((line) => line.length > 0 && line[0] !== ";")
            .map((line) => tokenizePatternLine(line));
    }
    *_parsePattern() {
        let pattern = [];
        for (const line of this._lines) {
            if (line[0].startsWith("*")) {
                if (pattern.length) {
                    yield pattern;
                }
                pattern = [[line[0].slice(1), line[1]]]; // name, description
            }
            else {
                pattern.push(line.map((e) => parseFloat(e))); // list[floats]
            }
        }
        if (pattern.length) {
            yield pattern;
        }
    }
    compilePattern(ndigits = 10) {
        const pattern = {};
        for (const p of this._parsePattern()) {
            const pat = [];
            for (const rawLine of p.slice(1)) {
                const nums = rawLine;
                // offset before rounding:
                let offset = new Vec2(nums[3], nums[4]);
                // round all values:
                const line = nums.map((e) => pyRound(e, ndigits));
                const angle = line[0];
                // rotate offset:
                offset = offset.rotateDeg(angle);
                pat.push([
                    angle,
                    [line[1], line[2]],
                    [pyRound(offset.x, ndigits), pyRound(offset.y, ndigits)],
                    line.slice(5),
                ]);
            }
            pattern[p[0][0]] = pat;
        }
        return pattern;
    }
}
export const IMPERIAL_PATTERN = load(0);
export function isSolid(pattern) {
    return pattern.length === 0;
}
export function roundAngle15Deg(angle) {
    return pyRound((((angle % 180) + 180) % 180) / 15) * 15;
}
export class PatternAnalyser {
    // List of [angle, isSolidLinePattern]; angle rounded to a multiple of 15°
    // in the range [0, 180).
    _lines;
    constructor(pattern) {
        this._lines = pattern.map(([angle, , , linePattern]) => [
            roundAngle15Deg(angle),
            isSolid(linePattern),
        ]);
    }
    hasAngle(angle) {
        return this._lines.some(([a]) => a === angle);
    }
    allAngles(angle) {
        return this._lines.every(([a]) => a === angle);
    }
    hasLine(angle, solid) {
        return this._lines.some(([a, s]) => a === angle && s === solid);
    }
    allLines(angle, solid) {
        return this._lines.every(([a, s]) => a === angle && s === solid);
    }
    hasSolidLine() {
        return this._lines.some(([, solid]) => solid);
    }
    hasDashedLine() {
        return this._lines.some(([, solid]) => !solid);
    }
    allSolidLines() {
        return this._lines.every(([, solid]) => solid);
    }
    allDashedLines() {
        return this._lines.every(([, solid]) => !solid);
    }
}
