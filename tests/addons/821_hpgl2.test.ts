// Port of upstream/tests/test_08_addons/test_821_hpgl2.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License

import { describe, it, expect } from "vitest";
import { BoundingBox2d } from "../../src/math/index.js";
import * as api from "../../src/addons/hpgl2/api.js";
import { Backend, placementMatrix } from "../../src/addons/hpgl2/backend.js";
import { RGB, FillType, Properties } from "../../src/addons/hpgl2/properties.js";
import { Vec2 } from "../../src/addons/hpgl2/deps.js";
import { Page } from "../../src/addons/hpgl2/page.js";
import { arcAngles, sweepingAngle } from "../../src/addons/hpgl2/plotter.js";
import type { Path } from "../../src/path/index.js";
import type { Command } from "../../src/addons/hpgl2/tokenizer.js";
import { expectApprox } from "../helpers.js";

/** ASCII/latin1 string -> bytes (mirrors a Python `bytes` literal). */
function b(s: string): Uint8Array {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) {
    out[i] = s.charCodeAt(i);
  }
  return out;
}

function bytesToStr(bytes: Uint8Array): string {
  let s = "";
  for (const c of bytes) {
    s += String.fromCharCode(c);
  }
  return s;
}

function expectBytes(actual: Uint8Array, expected: string): void {
  expect(bytesToStr(actual)).toBe(expected);
}

function rgbEq(a: RGB, r: number, g: number, bl: number): boolean {
  return a.r === r && a.g === g && a.b === bl;
}

// PORT: upstream `hpgl2()` helper prepends the "Enter HPGL/2 mode" escape
// sequence b"\x1b%1B" (the leading ESC byte is required by the tokenizer and is
// present in the upstream byte literals, though invisible in a text editor).
function hpgl2(s: Uint8Array): Uint8Array {
  const prefix = b("\x1b%1B");
  const out = new Uint8Array(prefix.length + s.length);
  out.set(prefix, 0);
  out.set(s, prefix.length);
  return out;
}

describe("hpgl2 command parsing", () => {
  it("test_parse_hpgl_commands", () => {
    const s = b(
      "\x1b%-1BBP;IN;DF;LA1,4,2,6;FT1;PS38812,33987;IP0,0,38812,33987;PU;PA0,0;PUSP0PG;",
    );
    const commands = api.hpgl2Commands(s);
    expect(commands.length).toBe(12);
  });

  it("test_skip_all_pcl5_commands", () => {
    const s = b("\x1b%0Axxxxx\x1b%1Ayyyy\x1b%-1BBPIN\x1b%-1Aescape***\x1b%1BDF");
    const commands = api.hpgl2Commands(s);
    expect(commands.length).toBe(3);
    expect(commands[0]!.name).toBe("BP");
    expect(commands[1]!.name).toBe("IN");
    expect(commands[2]!.name).toBe("DF");
  });
});

// MyBackend result record: [label, data]
type ResultRecord = ["Polyline", readonly Vec2[]] | ["FilledPath" | "OutlinePath", readonly Path[]];

class MyBackend extends Backend {
  result: ResultRecord[] = [];

  override drawPolyline(_properties: Properties, points: readonly Vec2[]): void {
    this.result.push(["Polyline", points]);
  }

  override drawPaths(
    _properties: Properties,
    paths: readonly Path[],
    filled: boolean,
  ): void {
    if (filled) {
      this.result.push(["FilledPath", paths]);
    } else {
      this.result.push(["OutlinePath", paths]);
    }
  }
}

function plot(s: Uint8Array): api.Interpreter {
  const commands = api.hpgl2Commands(hpgl2(s));
  const backend = new MyBackend();
  new api.Plotter(backend);
  const plotter = new api.Plotter(backend);
  const interpreter = new api.Interpreter(plotter);
  interpreter.run(commands);
  return interpreter;
}

function getResult(plotter: api.Interpreter): ResultRecord[] {
  return (plotter.plotter.backend as MyBackend).result;
}

describe("TestRenderEngine", () => {
  it.each([b("PD;PA2000,8000;"), b("PU;PA2000,8000;")])(
    "test_pen_absolute",
    (cmd) => {
      const ip = plot(cmd);
      expect(ip.plotter.userLocation.isclose(new Vec2(2000, 8000))).toBe(true);
    },
  );

  it("test_select_pen", () => {
    let ip = plot(b("SP7;"));
    expect(ip.plotter.properties.penIndex).toBe(7);

    ip = plot(b("PC3,20,30,40;PW0.18,3;SP3;"));
    const properties = ip.plotter.properties;
    expect(properties.penIndex).toBe(3);
    expect(properties.penWidth).toBe(0.18);
    expect(rgbEq(properties.penColor, 20, 30, 40)).toBe(true);
  });

  it("test_set_pen_width", () => {
    const ip = plot(b("PW0.18,2;"));
    const properties = ip.plotter.properties;
    expect(properties.penWidth).toBe(Properties.DEFAULT_PEN.width);
    const pen = properties.getPen(2);
    expect(pen.width).toBe(0.18);
  });

  it("test_set_current_pen_width", () => {
    const ip = plot(b("PW0.18;"));
    expect(ip.plotter.properties.penWidth).toBe(0.18);
  });

  it("test_set_pen_color", () => {
    const ip = plot(b("PC2,20,30,40;"));
    const pen = ip.plotter.properties.getPen(2);
    expect(rgbEq(pen.color, 20, 30, 40)).toBe(true);
    expect(ip.plotter.properties.penColor).toBe(Properties.DEFAULT_PEN.color);
  });

  it("test_set_fill_type_hatching", () => {
    const ip = plot(b("FT3,80,45;"));
    const props = ip.plotter.properties;
    expect(props.fillType).toBe(FillType.HATCHING);
    expect(props.fillHatchLineSpacing).toBe(80);
    expect(props.fillHatchLineAngle).toBe(45);
  });

  it("test_set_fill_type_shading", () => {
    const ip = plot(b("FT10,37;"));
    const props = ip.plotter.properties;
    expect(props.fillType).toBe(FillType.SHADING);
    expect(props.fillShadingDensity).toBe(37);
  });

  it("test_pen_relative", () => {
    const ip = plot(b("PA1000,1000;PR500,-500;"));
    expect(ip.plotter.userLocation.isclose(new Vec2(1500, 500))).toBe(true);
  });

  it("test_polyline", () => {
    const ip = plot(b("PD2000,8000,4000,2000,5000,5000;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("Polyline");
    const points = command[1] as readonly Vec2[];
    expect(points.length).toBe(4);
    expect(points[0]!.isclose(new Vec2(0, 0))).toBe(true);
    expect(points[3]!.isclose(new Vec2(5000, 5000))).toBe(true);
    expect(ip.plotter.userLocation.isclose(new Vec2(5000, 5000))).toBe(true);
  });

  it("test_cubic_bezier_curve_pen_down", () => {
    const ip = plot(b("PD;BZ2000,8000,4000,2000,5000,5000;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("OutlinePath");
    const paths = command[1] as readonly Path[];
    const path0 = paths[0]!;
    expect(path0.start.isclose(new Vec2(0, 0))).toBe(true);
    expect(path0.end.isclose(new Vec2(5000, 5000))).toBe(true);
    expect(ip.plotter.userLocation.isclose(new Vec2(5000, 5000))).toBe(true);
  });

  it("test_cubic_bezier_curve_pen_up", () => {
    const ip = plot(b("PU;BZ2000,8000,4000,2000,5000,5000;"));
    expect(getResult(ip).length).toBe(0);
    expect(ip.plotter.userLocation.isclose(new Vec2(5000, 5000))).toBe(true);
  });

  it("test_circle", () => {
    const ip = plot(b("PU;PA2000,8000;PD;CI500;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("Polyline");
    expect((command[1] as readonly Vec2[]).length).toBe(73); // default chord_angle is 5 deg
    expect(ip.plotter.userLocation.isclose(new Vec2(2000, 8000))).toBe(true);
  });

  it("test_abs_arc", () => {
    const ip = plot(b("PU100,100;PD;AA200,100,-180;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("Polyline");
    expect((command[1] as readonly Vec2[]).length).toBe(37);
    expect(ip.plotter.userLocation.isclose([300, 100])).toBe(true);
  });

  it("test_rel_arc", () => {
    const ip = plot(b("PU100,100;PD;AR100,0,-180;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("Polyline");
    expect((command[1] as readonly Vec2[]).length).toBe(37);
    expect(ip.plotter.userLocation.isclose([300, 100])).toBe(true);
  });

  it("test_abs_arc_three_points_clockwise", () => {
    const ip = plot(b("PU100,100;PD;AT200,200,300,100;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("Polyline");
    const points = command[1] as readonly Vec2[];
    expect(points.length).toBe(37);
    expect(points[18]!.isclose([200, 200])).toBe(true);
    expect(ip.plotter.userLocation.isclose([300, 100])).toBe(true);
  });

  it("test_abs_arc_three_points_counter_clockwise", () => {
    const ip = plot(b("PU100,100;PD;AT200,0,300,100;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("Polyline");
    const points = command[1] as readonly Vec2[];
    expect(points.length).toBe(37);
    expect(points[18]!.isclose([200, 0])).toBe(true);
    expect(ip.plotter.userLocation.isclose([300, 100])).toBe(true);
  });

  it("test_rel_arc_three_points_clockwise", () => {
    const ip = plot(b("PU100,100;PD;RT100,100,200,0;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("Polyline");
    const points = command[1] as readonly Vec2[];
    expect(points.length).toBe(37);
    expect(points[18]!.isclose([200, 200])).toBe(true);
    expect(ip.plotter.userLocation.isclose([300, 100])).toBe(true);
  });

  it("test_polyline_encoded", () => {
    const ip = plot(b("PE7=U^xGIh;"));
    const command = getResult(ip)[0]!;
    expect(command[0]).toBe("Polyline");
  });
});

describe("TestTokenizer", () => {
  const parse = (s: Uint8Array): Command[] => api.hpgl2Commands(s);

  it.each([
    b("\x1b%-1BBP;"),
    b("\x1b%0BBP;"),
    b("\x1b%1BBP;"),
    b("\x1b%2BBP;"),
    b("\x1b%3BBP;"),
  ])(
    "test_escape",
    (s) => {
      const result = parse(s);
      expect(result[0]!.name).toBe("BP");
    },
  );

  it.each([
    b("IN;PU;PD;"),
    b("IN;PU;PD"),
    b("INPUPD"),
    b("IN PU PD"),
    b(" INPU PD"),
  ])("test_short_commands", (s) => {
    const result = parse(hpgl2(s));
    expect(result.length).toBe(3);
    expect(result[0]!.name).toBe("IN");
    expect(result[1]!.name).toBe("PU");
    expect(result[2]!.name).toBe("PD");
  });

  it.each([
    [b("PETEST"), 0],
    [b("PUPETEST;PD"), 1],
    [b("PUPUPETEST;PD"), 2],
  ] as const)("test_pe_command", (s, i) => {
    const result = parse(hpgl2(s));
    expect(result[i]!.name).toBe("PE");
    expectBytes(result[i]!.args[0]!, "TEST");
  });

  it("test_001", () => {
    const result = parse(hpgl2(b("PA;PA2000,8000")));
    expect(result[0]!.name).toBe("PA");
    expect(result[1]!.name).toBe("PA");
  });

  it("test_002", () => {
    const result = parse(hpgl2(b("PUSP0PG")));
    expect(result[0]!.name).toBe("PU");
    expect(result[1]!.name).toBe("SP");
    expectBytes(result[1]!.args[0]!, "0");
    expect(result[2]!.name).toBe("PG");
  });

  it("test_filter_non_printable_chars_from_pe_command", () => {
    const result = parse(hpgl2(b("PExxxxx\r\nxxxxx;")));
    expectBytes(result[0]!.args[0]!, "xxxxxxxxxx");
  });

  it("test_no_hpgl2_data", () => {
    // Escape sequence to enter HPGL2 mode is missing:  "%1B"
    expect(parse(b("ANYTEXT;IN;BP;")).length).toBe(0);
  });

  it.each([
    b("LB MY label \x03PA381,0SI0.125,0.25DI0,1;"),
    b("LBMY label \x03PA381,0SI0.125,0.25DI0,1;"),
  ])("test_label_with_terminator", (data) => {
    const commands = parse(hpgl2(data));
    expect(commands.length).toBe(4);
  });

  it.each([
    b("DT\x04LB Tue Dec 18 16:20:05 2001 \x04PA381,0SI0.125,0.25DI0,1;"),
    b("DT\x04,0LB Tue Dec 18 16:20:05 2001 \x04PA381,0SI0.125,0.25DI0,1;"),
    b("DT\x04,1;LB Tue Dec 18 16:20:05 2001 \x04PA381,0SI0.125,0.25DI0,1;"),
  ])("test_label_with_custom_terminator", (data) => {
    const commands = parse(hpgl2(data));
    expect(commands.length).toBe(4);
  });

  it.each([
    b("DT\x04LB MY label\x04DTLB My other label "),
    b("DT\x04LB MY label\x04DT;LB My other label "),
  ])("test_reset_custom_terminator", (data) => {
    const commands = parse(hpgl2(data));
    expect(commands.length).toBe(2);
  });
});

describe("TestPageCoordinates", () => {
  const makePage = (): Page => {
    const page = new Page(1000, 1000);
    page.setUcs(new Vec2(500, 500), 2, 3);
    return page;
  };

  it("test_user_to_page_coordinates", () => {
    const page = makePage();
    expect(page.pagePoint(0, 0).isclose([500, 500])).toBe(true);
    expect(page.pagePoint(10, 10).isclose([520, 530])).toBe(true);
  });

  it("test_user_vector_to_page_vector", () => {
    const page = makePage();
    expect(page.pageVector(0, 0).isclose([0, 0])).toBe(true);
    expect(page.pageVector(10, 10).isclose([20, 30])).toBe(true);
  });
});

describe("TestPageAnisotropicScaling", () => {
  it("test_isotropic_scaling", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    page.setAnisotropicScaling(-10, 10, -10, 10);
    expect(page.userScaling).toBe(true);
    expect(page.pagePoint(0, 0).isclose([150, 150])).toBe(true);
    expect(page.pagePoint(-10, -10).isclose([100, 100])).toBe(true);
    expect(page.pagePoint(10, 10).isclose([200, 200])).toBe(true);
  });

  it("test_anisotropic_scaling", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    page.setAnisotropicScaling(-10, 10, -20, 20);
    expect(page.userScaling).toBe(true);
    expect(page.pagePoint(0, 0).isclose([150, 150])).toBe(true);
    expect(page.pagePoint(-10, -20).isclose([100, 100])).toBe(true);
    expect(page.pagePoint(10, 20).isclose([200, 200])).toBe(true);
  });

  it("test_reverse_anisotropic_scaling", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    // reverse x and y axis:
    page.setAnisotropicScaling(10, -10, 20, -20);
    expect(page.userScaling).toBe(true);
    expect(page.pagePoint(0, 0).isclose([150, 150])).toBe(true);
    expect(page.pagePoint(10, 20).isclose([100, 100])).toBe(true);
    expect(page.pagePoint(-10, -20).isclose([200, 200])).toBe(true);
  });
});

describe("TestPageIsotropicScaling", () => {
  it("test_isotropic_bottom_window_50", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    page.setIsotropicScaling(0, 20, 0, 10);
    expect(page.userScaling).toBe(true);
    expect(page.pagePoint(0, 0).isclose([100, 125])).toBe(true);
    expect(page.pagePoint(10, 5).isclose([150, 150])).toBe(true);
    expect(page.pagePoint(20, 10).isclose([200, 175])).toBe(true);
  });

  it("test_isotropic_bottom_window_0", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    page.setIsotropicScaling(0, 20, 0, 10, 0, 0);
    expect(page.pagePoint(0, 0).isclose([100, 100])).toBe(true);
    expect(page.pagePoint(10, 5).isclose([150, 125])).toBe(true);
    expect(page.pagePoint(20, 10).isclose([200, 150])).toBe(true);
  });

  it("test_isotropic_bottom_window_100", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    page.setIsotropicScaling(0, 20, 0, 10, 1, 1);
    expect(page.pagePoint(0, 0).isclose([100, 150])).toBe(true);
    expect(page.pagePoint(10, 5).isclose([150, 175])).toBe(true);
    expect(page.pagePoint(20, 10).isclose([200, 200])).toBe(true);
  });

  it("test_isotropic_left_window_50", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    page.setIsotropicScaling(0, 10, 0, 20);
    expect(page.pagePoint(0, 0).isclose([125, 100])).toBe(true);
    expect(page.pagePoint(5, 10).isclose([150, 150])).toBe(true);
    expect(page.pagePoint(10, 20).isclose([175, 200])).toBe(true);
  });

  it("test_isotropic_left_window_0", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    page.setIsotropicScaling(0, 10, 0, 20, 0, 0);
    expect(page.pagePoint(0, 0).isclose([100, 100])).toBe(true);
    expect(page.pagePoint(5, 10).isclose([125, 150])).toBe(true);
    expect(page.pagePoint(10, 20).isclose([150, 200])).toBe(true);
  });

  it("test_isotropic_left_window_100", () => {
    const page = new Page(1000, 1000);
    page.setScalingPoints(new Vec2(100, 100), new Vec2(200, 200));
    page.setIsotropicScaling(0, 10, 0, 20, 1, 1);
    expect(page.pagePoint(0, 0).isclose([150, 100])).toBe(true);
    expect(page.pagePoint(5, 10).isclose([175, 150])).toBe(true);
    expect(page.pagePoint(10, 20).isclose([200, 200])).toBe(true);
  });
});

describe("arc helpers", () => {
  it("test_arc_angles", () => {
    let angles = [...arcAngles(0, 360, 5)];
    expect(angles.length).toBe(73);
    expectApprox(angles[angles.length - 1]!, 360);

    angles = [...arcAngles(0, -360, 5)];
    expect(angles.length).toBe(73);
    expectApprox(angles[angles.length - 1]!, -360);
  });

  it("test_sweeping_angle", () => {
    expect(sweepingAngle(0, 45, 90)).toBe(90);
    expect(sweepingAngle(90, 45, 0)).toBe(-90);
    expect(sweepingAngle(330, 0, 30)).toBe(60);
    expect(sweepingAngle(330, 180, 30)).toBe(-300);
    expect(sweepingAngle(30, 0, 330)).toBe(-60);
    expect(sweepingAngle(30, 180, 330)).toBe(300);
  });
});

describe("TestPlacementMatrix", () => {
  it("test_shift_to_origin_Q1", () => {
    const bbox = new BoundingBox2d([
      [10, 10],
      [20, 20],
    ]);
    const m = placementMatrix(bbox);
    expect(m.transform([10, 10]).isclose([0, 0])).toBe(true);
    expect(m.transform([20, 20]).isclose([10, 10])).toBe(true);
  });

  it("test_shift_to_origin_Q3", () => {
    const bbox = new BoundingBox2d([
      [-10, -10],
      [-20, -20],
    ]);
    const m = placementMatrix(bbox);
    expect(m.transform([-10, -10]).isclose([10, 10])).toBe(true);
    expect(m.transform([-20, -20]).isclose([0, 0])).toBe(true);
  });

  it("test_rotate", () => {
    // size = 10 x 30
    const bbox = new BoundingBox2d([
      [10, 10],
      [20, 40],
    ]);
    const m = placementMatrix(bbox, 1, 1, 90);
    expect(m.transform([10, 10]).isclose([30, 0])).toBe(true);
    expect(m.transform([20, 40]).isclose([0, 10])).toBe(true);
  });
});
