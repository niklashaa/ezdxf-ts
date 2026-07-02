// Not an upstream port: end-to-end smoke test feeding the real project DXF
// files (parser/data/*.dxf + the Dortmund Rahmenplan) through
// asciiTagsLoader → tagCompiler. Skips silently if the files are absent
// (e.g. when ezdxf-ts is extracted to its own repo).
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { asciiTagsLoader, tagCompiler } from "../src/lldxf/tagger.js";
import { DXFVertex } from "../src/lldxf/types.js";


const parserRoot = fileURLToPath(new URL("../..", import.meta.url));
const dataDir = join(parserRoot, "data");
const dortmund = join(
  parserRoot,
  "Dortmund_Glueckstrasse_Rahmenplan/Test/26_06_26_Dortmund_Glückstraße_Rahmenplan_NIKLAS-dxf/26_06_26_Dortmund_Glückstraße_Rahmenplan_NIKLAS.dxf",
);

const files: [string, string][] = [];
if (existsSync(dataDir)) {
  for (const name of readdirSync(dataDir)) {
    if (name.toLowerCase().endsWith(".dxf")) {
      files.push([name, join(dataDir, name)]);
    }
  }
}
if (existsSync(dortmund)) files.push(["Dortmund Rahmenplan", dortmund]);

describe.skipIf(files.length === 0)("real project DXF files", () => {
  it.each(files)("loads and compiles %s", (_name, path) => {
    const text = readFileSync(path, "utf-8");
    const structure = { sections: 0, entities: 0, vertices: 0 };
    let tags = 0;
    let lastWasEof = false;
    for (const tag of tagCompiler(asciiTagsLoader(text))) {
      tags++;
      if (tag.code === 0) {
        if (tag.value === "SECTION") structure.sections++;
        lastWasEof = tag.value === "EOF";
      }
      if (tag.code === 2 && tag.value === "ENTITIES") structure.entities++;
      if (tag instanceof DXFVertex) {
        structure.vertices++;
        const point = tag.value as readonly number[];
        expect(point.length).toBeGreaterThanOrEqual(2);
        expect(point.length).toBeLessThanOrEqual(3);
        expect(point.every((c) => Number.isFinite(c))).toBe(true);
      }
    }
    expect(tags).toBeGreaterThan(100);
    expect(structure.sections).toBeGreaterThanOrEqual(1);
    expect(structure.entities).toBe(1);
    expect(structure.vertices).toBeGreaterThan(0);
    expect(lastWasEof).toBe(true);
  });
});
