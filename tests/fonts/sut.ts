// Test-harness replacement for upstream conftest.build_sut_font_manager_cache.
// Upstream scans the repository ./fonts folder from disk into the FontManager
// cache. Here we walk the same folder with node:fs and REGISTER each font's
// binary data, then mark the SUT cache as loaded.

import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as fonts from "../../src/fonts/fonts.js";

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const FONT_FOLDER = path.resolve(HERE, "../../upstream/fonts");

const SUPPORTED = new Set([".ttf", ".ttc", ".otf", ".shx", ".shp", ".lff"]);

let loaded = false;

function walk(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (SUPPORTED.has(path.extname(entry.name).toLowerCase())) {
      out.push(full);
    }
  }
}

/** Registers every shipped test-font (idempotent). Returns whether the font
 *  folder exists. */
export function loadSutFontCache(): boolean {
  if (loaded) {
    return true;
  }
  if (!fs.existsSync(FONT_FOLDER)) {
    return false;
  }
  const files: string[] = [];
  walk(FONT_FOLDER, files);
  for (const file of files) {
    const data = new Uint8Array(fs.readFileSync(file));
    fonts.registerFont(path.basename(file), data);
  }
  fonts.markSutFontManagerCacheLoaded();
  loaded = true;
  return true;
}
