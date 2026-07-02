// Ported from ezdxf/tests/test_05_tools/test_519_mtext_editor.py
import { describe, it, expect } from "vitest";
import { MTextEditor } from "../../src/tools/text.js";

it("append text", () => {
  const m = new MTextEditor();
  m.append("TEXT");
  expect(String(m)).toBe("TEXT");
});

it("iadd text", () => {
  // PORT: Python `m += "TEXT"` -> the `append` method (no operator overloading).
  const m = new MTextEditor();
  m.append("TEXT");
  expect(String(m)).toBe("TEXT");
});

it("stacked text limits style", () => {
  const m = new MTextEditor().stack("1", "2");
  expect(String(m)).toBe("\\S1^ 2;");
});

it("stacked text with horizontal divider line", () => {
  const m = new MTextEditor().stack("1", "2", "/");
  expect(String(m)).toBe("\\S1/2;"); // no space after "/" required
});

it("stacked text with slanted divider line", () => {
  const m = new MTextEditor().stack("1", "2", "#");
  expect(String(m)).toBe("\\S1#2;"); // no space after "#" required
});

it("invalid divider char raises value error", () => {
  const m = new MTextEditor();
  expect(() => m.stack("1", "2", "x")).toThrow();
});

it("change color name", () => {
  const m = new MTextEditor();
  m.color("red");
  expect(String(m)).toBe("\\C1;");
  m.clear();
  m.aci(0);
  expect(String(m)).toBe("\\C0;");
});

it("change aci color", () => {
  const m = new MTextEditor();
  m.aci(0).aci(256);
  expect(String(m)).toBe("\\C0;\\C256;");
});

it.each([-1, 257])("aci color raises value error (%d)", (aci) => {
  expect(() => new MTextEditor().aci(aci)).toThrow();
});

it("change to red by rgb", () => {
  const m = new MTextEditor().rgb([255, 0, 0]);
  expect(String(m)).toBe("\\c255;");
});

it("change to green by rgb", () => {
  const m = new MTextEditor().rgb([0, 255, 0]);
  expect(String(m)).toBe("\\c65280;");
});

it("change to blue by rgb", () => {
  const m = new MTextEditor().rgb([0, 0, 255]);
  expect(String(m)).toBe("\\c16711680;");
});

it("change font", () => {
  const m = new MTextEditor();
  m.font("Arial", false, false);
  expect(String(m)).toBe("\\fArial|b0|i0;");
});

it("scale height factor", () => {
  expect(String(new MTextEditor().scaleHeight(2))).toBe("\\H2x;");
  expect(String(new MTextEditor().scaleHeight(1.6666))).toBe("\\H1.667x;");
});

it("absolute text height", () => {
  expect(String(new MTextEditor().height(2))).toBe("\\H2;");
  expect(String(new MTextEditor().height(1.6666))).toBe("\\H1.667;");
});

it("change width factor", () => {
  expect(String(new MTextEditor().widthFactor(2))).toBe("\\W2;");
  expect(String(new MTextEditor().widthFactor(1.6666))).toBe("\\W1.667;");
});

it("change char tracking factor", () => {
  expect(String(new MTextEditor().charTrackingFactor(2))).toBe("\\T2;");
  expect(String(new MTextEditor().charTrackingFactor(1.6666))).toBe("\\T1.667;");
});

it("change oblique angle", () => {
  expect(String(new MTextEditor().oblique(0))).toBe("\\Q0;"); // vertical
  expect(String(new MTextEditor().oblique(15))).toBe("\\Q15;");
});

it("fluent interface", () => {
  const m = new MTextEditor("some text").color("red").stack("1", "2").append("end.");
  expect(String(m)).toBe("some text\\C1;\\S1^ 2;end.");
});

it("grouping", () => {
  const m = new MTextEditor("some text");
  const groupContent = String(new MTextEditor().font("Arial").append("Font=Arial"));
  m.group(groupContent);
  expect(String(m)).toBe("some text{\\fArial|b0|i0;Font=Arial}");
});

it("underline text", () => {
  expect(String(new MTextEditor().underline("TEXT"))).toBe("\\LTEXT\\l");
});

it("overline text", () => {
  expect(String(new MTextEditor().overline("TEXT"))).toBe("\\OTEXT\\o");
});

it("strike through text", () => {
  expect(String(new MTextEditor().strikeThrough("TEXT"))).toBe("\\KTEXT\\k");
});

it("bullet lists", () => {
  const result = new MTextEditor().bulletList(
    4, // left indentation of the list items
    ["-", "+"], // bullets - mark in front of the list item
    ["first", "second"], // list items
  );
  expect(String(result)).toBe("{\\pxi-3,l4,t4;-^Ifirst\\P+^Isecond\\P}");
});
