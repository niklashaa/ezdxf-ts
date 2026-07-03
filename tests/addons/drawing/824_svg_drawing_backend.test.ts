// Port of upstream/tests/test_08_addons/test_824_svg_drawing_backend.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// PORT: upstream parses the result with xml.etree.ElementTree. The ported
// SVGBackend builds an ElementTree-compatible XmlElement; the root element is
// inspected directly and the serialized string is checked by substring.
import { describe, it, expect } from "vitest";
import { Vec2 } from "../../../src/math/index.js";
import { NumpyPoints2d } from "../../../src/npshapes.js";
import { svg, layout } from "../../../src/addons/drawing/index.js";
import { XmlElement } from "../../../src/addons/drawing/svg.js";
import { BackendProperties } from "../../../src/addons/drawing/properties.js";

describe("TestStyles", () => {
  const xml = () => new XmlElement("defs");

  it("create stroke style", () => {
    const x = xml();
    const styles = new svg.Styles(x);
    let cls = styles.getClass({ stroke: "black", strokeWidth: 10 });
    expect(cls).toBe("C1");
    expect(x.length).toBe(1);

    // repeat
    cls = styles.getClass({ stroke: "black", strokeWidth: 10 });
    expect(cls).toBe("C1");
    expect(x.length).toBe(1);
  });

  it("style string", () => {
    const x = xml();
    const styles = new svg.Styles(x);
    styles.getClass({ stroke: "black", strokeWidth: 10, strokeOpacity: 0.5 });

    const string = x.children[0]!.toString();
    expect(string).toBe(
      "<style>.C1 {stroke: black; stroke-width: 10; stroke-opacity: 0.500; " +
        "fill: none; fill-opacity: 1.000;}</style>",
    );
  });
});

describe("TestStrokeWidthMapping", () => {
  it("min stroke width", () => {
    expect(svg.mapLineweightToStrokeWidth(0.0, 10, 100)).toBe(10);
  });

  it("max stroke width", () => {
    expect(svg.mapLineweightToStrokeWidth(3.0, 10, 100)).toBe(100);
  });

  it("interpolation", () => {
    expect(svg.mapLineweightToStrokeWidth(0.25, 5, 211)).toBe(25);
    expect(svg.mapLineweightToStrokeWidth(0.5, 5, 211)).toBe(50);
    expect(svg.mapLineweightToStrokeWidth(1.0, 5, 211)).toBe(100);
    expect(svg.mapLineweightToStrokeWidth(0.05, 5, 211)).toBe(5);
    expect(svg.mapLineweightToStrokeWidth(2.11, 5, 211)).toBe(211);
  });
});

describe("TestSVGBackend", () => {
  const makeBackend = (): svg.SVGBackend => {
    const backend = new svg.SVGBackend();
    const properties = new BackendProperties("#ff0000", 0.25);
    const points = new NumpyPoints2d(
      Vec2.list([
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ]),
    );
    backend.drawFilledPolygon(points, properties);
    return backend;
  };

  it("get xml root element", () => {
    const backend = makeBackend();
    const xml = backend.getXmlRootElement(new layout.Page(400, 300));
    expect(xml.tag.endsWith("svg")).toBe(true);
    expect(xml.get("width")).toBe("400mm");
    expect(xml.get("height")).toBe("300mm");
    expect(xml.get("viewBox")).toBe("0 0 1000000 750000");
  });

  it("get string", () => {
    const backend = makeBackend();
    const result = backend.getString(new layout.Page(400, 300));
    expect(typeof result).toBe("string");
    expect(result).toContain('width="400mm"');
    expect(result).toContain('height="300mm"');
    expect(result).toContain('viewBox="0 0 1000000 750000"');
    expect(result).toContain("<svg");
  });
});

it("empty page", () => {
  const backend = new svg.SVGBackend();
  backend.drawPoint(new Vec2(0, 0), new BackendProperties());
  const result = backend.getString(new layout.Page(0, 0), {
    xmlDeclaration: false,
  });
  expect(result).toBe("<svg />");
});
