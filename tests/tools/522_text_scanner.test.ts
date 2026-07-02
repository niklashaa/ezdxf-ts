// Ported from ezdxf/tests/test_05_tools/test_522_text_scanner.py
//
// PORT: Python ValueError -> native Error; Python IndexError -> RangeError.
import { describe, it, expect } from "vitest";
import { TextScanner } from "../../src/tools/text.js";

describe("TestTextScanner", () => {
  it("scan empty text", () => {
    const s = new TextScanner("");
    expect(s.isEmpty).toBe(true);
    expect(s.hasData).toBe(false);
    expect(s.peek()).toBe(""); // empty string signals end of text
    expect(s.get()).toBe("");
  });

  it("non empty string is not empty", () => {
    const s = new TextScanner("word");
    expect(s.isEmpty).toBe(false);
    expect(s.hasData).toBe(true);
  });

  it("peeking next letter", () => {
    const s = new TextScanner("word");
    expect(s.peek()).toBe("w");
  });

  it("peeking more letters ahead", () => {
    const s = new TextScanner("word");
    expect(s.peek(1)).toBe("o");
    expect(s.peek(2)).toBe("r");
  });

  it("peeking beyond word boundaries returns empty string", () => {
    const s = new TextScanner("word");
    expect(s.peek(4)).toBe("");
  });

  it("getting next letter forwards scan position", () => {
    const s = new TextScanner("word");
    expect(s.get()).toBe("w");
    expect(s.peek()).toBe("o");
  });

  it("consume one letter", () => {
    const s = new TextScanner("word");
    s.consume();
    expect(s.peek()).toBe("o");
  });

  it("consume two letter", () => {
    const s = new TextScanner("word");
    s.consume(2);
    expect(s.peek()).toBe("r");
  });

  it("getting all letters empties scanner", () => {
    const s = new TextScanner("w");
    s.get();
    expect(s.isEmpty).toBe(true);
    expect(s.hasData).toBe(false);
  });

  it("can not consume zero chars", () => {
    const s = new TextScanner("w");
    expect(() => s.consume(0)).toThrow();
  });

  it("can not consume negative chars", () => {
    const s = new TextScanner("w");
    expect(() => s.consume(-1)).toThrow();
  });

  it("can not peek in reverse direction", () => {
    const s = new TextScanner("w");
    expect(() => s.peek(-1)).toThrow();
  });

  it("find next char", () => {
    expect(new TextScanner(";").find(";")).toBe(0);
    expect(new TextScanner("word;").find(";")).toBe(4);
    expect(new TextScanner("word;;").find(";")).toBe(4);
  });

  it("find ignores escaped chars", () => {
    expect(new TextScanner("word\\;;").find(";", true)).toBe(6);
    expect(new TextScanner("word\\n;").find(";", true)).toBe(6);
    expect(new TextScanner("word\\;\\;;").find(";", true)).toBe(8);
  });

  it("find next backslash", () => {
    expect(new TextScanner("\\").find("\\")).toBe(0);
    expect(new TextScanner("a\\").find("\\", false)).toBe(1);
    expect(new TextScanner("a\\").find("\\", true)).toBe(1);
    expect(new TextScanner("a\\\\").find("\\", true)).toBe(-1);
    expect(new TextScanner("a\\\\\\").find("\\", true)).toBe(3);
  });

  it("not find next", () => {
    expect(new TextScanner("").find(";")).toBe(-1);
    expect(new TextScanner("word").find(";")).toBe(-1);
    expect(new TextScanner("\\;").find(";", true)).toBe(-1);
  });

  it("substr at the begin", () => {
    expect(new TextScanner("").substr(0)).toBe("");
    expect(new TextScanner("a").substr(1)).toBe("a");
    // do not return the char at the index itself
    expect(new TextScanner("ab").substr(1)).toBe("a");
    expect(new TextScanner("ab").substr(2)).toBe("ab");
    expect(new TextScanner("ab").substr(3)).toBe("ab");
  });

  it("substr from consumed string", () => {
    const s = new TextScanner("abcdef");
    s.consume(2);
    expect(s.substr(2)).toBe("");
    expect(s.substr(3)).toBe("c");
    expect(s.substr(4)).toBe("cd");
    expect(s.substr(10)).toBe("cdef");
  });

  it("substr index error", () => {
    expect(() => new TextScanner("").substr(-1)).toThrow(RangeError);
    const s = new TextScanner("abcd");
    s.consume(2);
    expect(() => s.substr(1)).toThrow(RangeError);
  });
});
