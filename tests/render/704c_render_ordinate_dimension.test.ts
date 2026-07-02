// ezdxf-ts specific smoke test for the OrdinateDimension renderer
// (src/render/dimOrdinate.ts, W-F2 slice 2).
//
// PORT NOTE: the upstream test suite has NO test that renders an ordinate
// dimension — `test_217_dimlines_R2000::test_ordinate_dimline` only checks the
// DIMENSION entity attributes (dimtype/defpoints), and every test in that file
// is gated on `ezdxf.new(..., setup="all")` (needs `ezdxf.tools.standards`, not
// ported). To keep the ported `OrdinateDimension` geometry under executing
// coverage, this suite drives the renderer directly (no `setup` required),
// mirroring what `DimensionRenderer.ordinate` / `DimStyleOverride.render` do.
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { Vec3, type UVec } from "../../src/math/vector.js";
import { DIM_ORDINATE, DIM_ORDINATE_TYPE } from "../../src/lldxf/const.js";
import { DimStyleOverride } from "../../src/entities/dimstyleoverride.js";
import { OrdinateDimension } from "../../src/render/dimOrdinate.js";
import type { Dimension } from "../../src/entities/dimension.js";

type Msp = ReturnType<Drawing["modelspace"]>;

// Mirrors GraphicsFactory.add_ordinate_dim: builds a DIMENSION entity with the
// three required defpoints (origin / feature location / end of leader).
function addOrdinateDim(
  doc: Drawing,
  msp: Msp,
  opts: { origin: UVec; feature: UVec; leaderEnd: UVec; xType: boolean },
): DimStyleOverride {
  let dimtype = DIM_ORDINATE;
  if (opts.xType) {
    dimtype |= DIM_ORDINATE_TYPE;
  }
  const dimline = msp.newEntity("DIMENSION", { dimtype }) as unknown as Dimension;
  dimline.updateDxfAttribs({
    dimstyle: "Standard",
    defpoint: new Vec3(opts.origin), // group code 10 (origin)
    defpoint2: new Vec3(opts.feature), // group code 13 (feature location)
    defpoint3: new Vec3(opts.leaderEnd), // group code 14 (end of leader)
    text: "<>",
  });
  return new DimStyleOverride(dimline, null);
}

// Mirrors DimStyleOverride.render(), instantiating OrdinateDimension directly.
function renderOrdinate(doc: Drawing, style: DimStyleOverride): OrdinateDimension {
  const renderer = new OrdinateDimension(style.dimension, null, style);
  const block = doc.blocks.newAnonymousBlock("D");
  style.dimension.dxf.geometry = block.name;
  renderer.render(block as never);
  renderer.finalize();
  return renderer;
}

describe("render ordinate dimension", () => {
  it("y-type ordinate measures the y-distance to the origin", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    // origin at (0,0); feature at (5,2) -> y-type measures |y| = 2
    const style = addOrdinateDim(doc, msp, {
      origin: [0, 0],
      feature: [5, 2],
      leaderEnd: [8, 2],
      xType: false,
    });
    const renderer = renderOrdinate(doc, style);

    expect(renderer.x_type).toBe(false);
    expect(renderer.measurement.value).toBeCloseTo(2);
    expect(renderer.measurement.text).toBe("2");

    const blk = style.dimension.get_geometry_block() as Iterable<{
      dxftype(): string;
    }>;
    const types = [...blk].map((e) => e.dxftype());
    // ordinate leader = 3 line segments, one MTEXT (R2000+), 3 defpoints
    expect(types.filter((t) => t === "LINE")).toHaveLength(3);
    expect(types.filter((t) => t === "MTEXT")).toHaveLength(1);
    expect(types.filter((t) => t === "POINT")).toHaveLength(3);
  });

  it("x-type ordinate measures the x-distance to the origin", () => {
    const doc = newDoc();
    const msp = doc.modelspace();
    // feature at (4,7) -> x-type measures |x| = 4
    const style = addOrdinateDim(doc, msp, {
      origin: [0, 0],
      feature: [4, 7],
      leaderEnd: [4, 10],
      xType: true,
    });
    const renderer = renderOrdinate(doc, style);

    expect(renderer.x_type).toBe(true);
    expect(renderer.measurement.value).toBeCloseTo(4);
    expect(renderer.measurement.text).toBe("4");
  });
});
