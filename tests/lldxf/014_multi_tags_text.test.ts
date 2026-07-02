// Port of upstream/tests/test_00_dxf_low_level_structs/test_014_multi_tags_text.py
// Copyright (c) 2018-2019 Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import { textToMultiTags, multiTagsToText } from "../../src/lldxf/tags.js";

// NOTE: most lines carry a trailing space before the newline (verbatim from
// upstream); the chunk-count assertions depend on the exact length.
const TEST_TEXT =
  "Lorem ipsum dolor sit amet, consetetur sadipscing elitr, \nsed diam nonumy eirmod tempor invidunt ut labore et dolore \nmagna aliquyam erat, sed diam voluptua. At vero eos et accusam \net justo duo dolores et ea rebum. Stet clita kasd \ngubergren, no sea takimata sanctus est Lorem ipsum dolor sit amet. \nLorem ipsum dolor sit amet, consetetur sadipscing \nelitr, sed diam nonumy eirmod tempor invidunt ut labore et dolore magna \naliquyam erat, sed diam voluptua. At vero \neos et accusam et justo duo dolores et ea rebum. Stet clita kasd gubergren, no sea \ntakimata sanctus est Lorem ipsum dolor sit amet.\n";

describe("multi tags text", () => {
  it("text to multi tags", () => {
    const tags = textToMultiTags(TEST_TEXT, 303, 40);
    expect(tags.length).toBe(16);
    expect(tags[0]!.code).toBe(303);
    expect((tags[0]!.value as string).length).toBe(40);

    const text = multiTagsToText(tags);
    expect(text).toBe(TEST_TEXT);
  });
});
