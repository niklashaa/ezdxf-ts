// Port of upstream/tests/test_00_dxf_low_level_structs/test_058_json_tags.py
// Copyright (c) 2024, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { jsonTagLoader } from "../../src/lldxf/tagger.js";

// PORT: the `doc` fixture (`ezdxf.new()`) plus `export_json_tags` /
// `load_json_tags` from `ezdxf.document` are out of scope (the Drawing/document
// layer is not ported yet). Only `test_load_compact_json_tags`, which exercises
// `jsonTagLoader` directly with literal data, is portable here. The remaining
// document-round-trip tests are kept as skipped stubs so the coverage ledger is
// preserved.

it.skip("export json tags — needs ezdxf.document.export_json_tags + ezdxf.new()", () => {});

it.skip("export compact json tags — needs ezdxf.document.export_json_tags + ezdxf.new()", () => {});

it.skip("load json tags — needs ezdxf.document.export_json_tags + ezdxf.new()", () => {});

it("load compact json tags", () => {
  const data: ReadonlyArray<readonly [unknown, unknown]> = [[10, [1, 3, 5]]];
  const tags = [...jsonTagLoader(data)];

  expect(tags.length).toBe(3);
  expect(tags[0]!.isEqual([10, 1])).toBe(true);
  expect(tags[1]!.isEqual([20, 3])).toBe(true);
  expect(tags[2]!.isEqual([30, 5])).toBe(true);
});

it.skip("load dxf document from json tags — needs ezdxf.document.load_json_tags + ezdxf.new()", () => {});

it.skip("load dxf document from compact json tags — needs ezdxf.document.load_json_tags + ezdxf.new()", () => {});
