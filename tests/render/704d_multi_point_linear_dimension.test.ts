// End-to-end coverage for the multi-point linear dimension path.
//
// PORT: upstream has no dedicated test module for
// `multi_point_linear_dimension` / `GraphicsFactory.add_multi_point_linear_dim`
// (the feature is only exercised by docs/examples). This test drives the ported
// `CreatorInterface.addMultiPointLinearDim` (the async dynamic-import workaround
// documented in graphicsfactory.ts) end-to-end and asserts the DIMENSION
// entities and their rendered geometry BLOCKs, using `ezdxf.new()` (no setup) so
// no EZDXF DIMSTYLE / ezdxf.tools.standards dependency is needed.
import { describe, it, expect } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { Vec3 } from "../../src/math/vector.js";
import type { Dimension } from "../../src/entities/dimension.js";

interface BlockEntity {
  dxftype(): string;
  dxf: { location?: Vec3 };
}

describe("addMultiPointLinearDim", () => {
  it("creates one DIMENSION per point pair and renders geometry", async () => {
    const doc = newDoc();
    const msp = doc.modelspace();

    // 3 collinear points along +x → 2 measurement segments.
    await msp.addMultiPointLinearDim(
      [0, 5],
      [
        [0, 0],
        [5, 0],
        [10, 0],
      ],
      { angle: 0 },
    );

    const dims = [...msp.query("DIMENSION")] as unknown as Dimension[];
    expect(dims.length).toBe(2);

    // measurement point pairs come out sorted by appearance on the dim-line
    // vector: (0,0)->(5,0) then (5,0)->(10,0).
    expect((dims[0]!.dxf.defpoint2 as Vec3).isclose([0, 0, 0])).toBe(true);
    expect((dims[0]!.dxf.defpoint3 as Vec3).isclose([5, 0, 0])).toBe(true);
    expect((dims[1]!.dxf.defpoint2 as Vec3).isclose([5, 0, 0])).toBe(true);
    expect((dims[1]!.dxf.defpoint3 as Vec3).isclose([10, 0, 0])).toBe(true);

    for (const dim of dims) {
      // each DIMENSION got an anonymous geometry BLOCK assigned + rendered.
      expect(typeof dim.dxf.geometry).toBe("string");
      const block = [...(dim.get_geometry_block() as Iterable<BlockEntity>)];
      const types = block.map((e) => e.dxftype());
      // dimension line + extension lines are LINE primitives; defpoints are POINTs.
      expect(types).toContain("LINE");
      expect(types).toContain("POINT");
    }
  });

  it("avoid_double_rendering suppresses the 2nd dim's first extension line", async () => {
    const doc = newDoc();
    const msp = doc.modelspace();

    await msp.addMultiPointLinearDim(
      [0, 5],
      [
        [0, 0],
        [5, 0],
        [10, 0],
      ],
      { angle: 0 },
    );

    const dims = [...msp.query("DIMENSION")] as unknown as Dimension[];
    const countLines = (dim: Dimension): number =>
      [...(dim.get_geometry_block() as Iterable<BlockEntity>)].filter(
        (e) => e.dxftype() === "LINE",
      ).length;

    // The follow-up dimension drops its first extension line (dimse1=1), so it
    // renders fewer LINE primitives than the first dimension.
    expect(countLines(dims[1]!)).toBeLessThan(countLines(dims[0]!));
  });
});
