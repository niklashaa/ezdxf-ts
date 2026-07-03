// Port of upstream/tests/test_02_dxf_graphics/test_217_dimlines_R2000.py
// Copyright (c) 2018-2021 Manfred Moitzi
// License: MIT License
//
// End-to-end exercise of the standards `setup="all"` path plus the full
// DIMENSION virtual-entities / explode / copy pipeline on R2000 and R2007.
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import type { Drawing } from "../../src/document.js";
import { ARROWS } from "../../src/render/arrows.js";
import { Dimension } from "../../src/entities/dimension.js";
import { Vec3 } from "../../src/math/vector.js";

type Msp = ReturnType<Drawing["modelspace"]>;
type Block = {
  query(q: string): { length: number };
  [Symbol.iterator](): Iterator<GfxLike>;
};
type GfxLike = {
  dxftype(): string;
  dxf: { location: Vec3 };
};

function addLinearDimension(doc: Drawing): Dimension {
  const msp = doc.modelspace();
  const override = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0]);
  override.render();
  return override.dimension as unknown as Dimension;
}

describe("dimlines R2000", () => {
  // upstream: @pytest.fixture(scope="module")
  let dxf2000: Drawing;
  let dxf2007: Drawing;
  beforeAll(() => {
    dxf2000 = newDoc("R2000", { setup: "all" });
    dxf2007 = newDoc("R2007", { setup: "all" });
  });

  it("dimstyle standard exists", () => {
    expect(dxf2000.dimstyles.hasEntry("EZDXF")).toBe(true);
  });

  it("rotated dimline", () => {
    const msp: Msp = dxf2000.modelspace();
    const dimline = msp.newEntity("DIMENSION", {
      dimtype: Dimension.LINEAR,
    }) as unknown as Dimension;
    expect(dimline.dimtype).toBe(Dimension.LINEAR);
    expect((dimline.dxf.defpoint as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.insert as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint2 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint3 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect(dimline.dxf.angle).toBe(0.0);
    expect(dimline.dxf.oblique_angle).toBe(0.0);
  });

  it("aligned dimline", () => {
    const msp: Msp = dxf2000.modelspace();
    const dimline = msp.newEntity("DIMENSION", {
      dimtype: Dimension.ALIGNED,
    }) as unknown as Dimension;
    expect(dimline.dimtype).toBe(Dimension.ALIGNED);
    expect((dimline.dxf.defpoint as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.insert as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint2 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint3 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect(dimline.dxf.angle).toBe(0.0);
    expect(dimline.dxf.oblique_angle).toBe(0.0);
  });

  it("angular dimline", () => {
    const msp: Msp = dxf2000.modelspace();
    const dimline = msp.newEntity("DIMENSION", {
      dimtype: Dimension.ANGULAR,
    }) as unknown as Dimension;
    expect(dimline.dimtype).toBe(Dimension.ANGULAR);
    expect((dimline.dxf.defpoint as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint2 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint3 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint4 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint5 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
  });

  it("angular 3p dimline", () => {
    const msp: Msp = dxf2000.modelspace();
    const dimline = msp.newEntity("DIMENSION", {
      dimtype: Dimension.ANGULAR_3P,
    }) as unknown as Dimension;
    expect(dimline.dimtype).toBe(Dimension.ANGULAR_3P);
  });

  it("radius dimline", () => {
    const msp: Msp = dxf2000.modelspace();
    const dimline = msp.newEntity("DIMENSION", {
      dimtype: Dimension.RADIUS,
    }) as unknown as Dimension;
    expect(dimline.dimtype).toBe(Dimension.RADIUS);
    expect((dimline.dxf.defpoint as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint4 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect(dimline.isSupportedDxfAttrib("leader_length")).toBe(true);
  });

  it("diameter dimline", () => {
    const msp: Msp = dxf2000.modelspace();
    const dimline = msp.newEntity("DIMENSION", {
      dimtype: Dimension.DIAMETER,
    }) as unknown as Dimension;
    expect(dimline.dimtype).toBe(Dimension.DIAMETER);
    expect((dimline.dxf.defpoint as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint4 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect(dimline.isSupportedDxfAttrib("leader_length")).toBe(true);
  });

  it("ordinate dimline", () => {
    const msp: Msp = dxf2000.modelspace();
    const dimline = msp.newEntity("DIMENSION", {
      dimtype: Dimension.ORDINATE,
    }) as unknown as Dimension;
    expect(dimline.dimtype).toBe(Dimension.ORDINATE);
    expect((dimline.dxf.defpoint as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint2 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
    expect((dimline.dxf.defpoint3 as Vec3).isEqual(new Vec3(0, 0, 0))).toBe(true);
  });

  it("add horizontal dimline", () => {
    const dimline = addLinearDimension(dxf2000);
    expect(dimline.dxf.dimstyle).toBe("EZDXF");
    const blockName = dimline.dxf.geometry as string;
    expect(blockName.startsWith("*D")).toBe(true);

    const block = dimline.get_geometry_block() as Block;
    expect(block.query("MTEXT").length).toBe(1);
    expect(block.query("INSERT").length).toBe(2);
    expect(block.query("LINE").length).toBe(3); // dimension line + 2 extension lines
    expect(block.query("POINT").length).toBe(3); // def points
  });

  it("virtual entities and explode", () => {
    const dimline = addLinearDimension(dxf2000);

    const parts = [...dimline.virtualEntities()];
    expect(parts.length).toBe(9);
    const geometry = dimline.dxf.geometry as string;
    const exploded = dimline.explode();
    expect(exploded.query("MTEXT").length).toBe(1);
    expect(exploded.query("INSERT").length).toBe(2);
    expect(exploded.query("LINE").length).toBe(3); // dimension line + 2 extension lines
    expect(exploded.query("POINT").length).toBe(3); // def points
    expect(dimline.isAlive).toBe(false);
    // Do not destroy anonymous block, may be used by block references.
    expect(dxf2000.blocks.has(geometry)).toBe(true);
  });

  it("transformation of associated anonymous geometry block", () => {
    const dimline = addLinearDimension(dxf2000);
    const dx = 1;
    const dy = 1;
    const block = dimline.get_geometry_block() as Block;
    const originalPoints = [...block]
      .filter((e) => e.dxftype() === "POINT")
      .map((e) => e.dxf.location);
    dimline.translate(dx, dy, 0);
    const transformedPoints = [...block]
      .filter((e) => e.dxftype() === "POINT")
      .map((e) => e.dxf.location);
    for (let i = 0; i < originalPoints.length; i++) {
      expect(
        transformedPoints[i]!.isclose(originalPoints[i]!.add([dx, dy, 0])),
      ).toBe(true);
    }
  });

  it("copy dimension with geometry block", () => {
    const dimline = addLinearDimension(dxf2000);
    const vcopy = dimline.copy() as unknown as Dimension;
    expect(vcopy.virtual_block_content).not.toBeNull();
    expect(vcopy.dxf.hasattr("geometry")).toBe(false);
    const block = dimline.get_geometry_block() as Block;
    const blockEntities = [...block];
    expect([...vcopy.virtual_block_content!].length).toBe(blockEntities.length);
    const copies = [...vcopy.virtual_block_content!];
    for (let i = 0; i < copies.length; i++) {
      const copy = copies[i]! as unknown as GfxLike & { isVirtual: boolean };
      const original = blockEntities[i]! as unknown as GfxLike & {
        isVirtual: boolean;
      };
      expect(copy.isVirtual).toBe(true);
      expect(original.isVirtual).toBe(false);
      expect(copy.dxftype()).toBe(original.dxftype());
    }
  });

  it("destroy virtual dimension copy", () => {
    const dimline = addLinearDimension(dxf2000);
    dimline.destroy();
    // PORT: upstream `destroy()` deletes the `virtual_block_content` attribute
    // (`hasattr(...) is False`); the TS port clears it to `null`.
    expect(dimline.virtual_block_content).toBeNull();
  });

  it("transform virtual geometry block", () => {
    const original = addLinearDimension(dxf2000);

    const originalPoints = [...original.virtualEntities()]
      .filter((e) => e.dxftype() === "POINT")
      .map((e) => (e as unknown as GfxLike).dxf.location);
    const vcopy = original.copy() as unknown as Dimension;
    const dx = 1;
    const dy = 1;
    vcopy.translate(dx, dy, 0);
    const transformedPoints = [...vcopy.virtualEntities()]
      .filter((e) => e.dxftype() === "POINT")
      .map((e) => (e as unknown as GfxLike).dxf.location);
    expect(transformedPoints.length).toBe(originalPoints.length);
    for (let i = 0; i < originalPoints.length; i++) {
      expect(
        transformedPoints[i]!.isclose(originalPoints[i]!.add([dx, dy, 0])),
      ).toBe(true);
    }
  });

  it("add virtual dimension copy to layout", () => {
    const dimline = addLinearDimension(dxf2000);
    const vcopy = dimline.copy() as unknown as Dimension;
    const msp = dxf2000.modelspace();
    const content = [...vcopy.virtual_block_content!] as unknown as Array<{
      isVirtual: boolean;
      doc: unknown;
      dxf: { handle: string };
    }>;
    msp.addEntity(vcopy as never);
    expect(vcopy.isVirtual).toBe(false);
    expect(vcopy.virtual_block_content).toBeNull();
    // all entities should be non virtual
    expect(content.every((e) => !e.isVirtual)).toBe(true);
    const db = dxf2000.entitydb;
    // all entities should be stored in the entity database
    expect(content.every((e) => db.has(e.dxf.handle))).toBe(true);
    // all entities should be bound to the document
    expect(content.every((e) => e.doc === dxf2000)).toBe(true);
  });

  // PORT: `ezdxf.protocols.SupportsVirtualEntities` (runtime-checkable protocol)
  // is not ported (phase 6); skip until it lands.
  it.skip("supports virtual entities protocol (needs ezdxf.protocols)", () => {});

  it("dimstyle override", () => {
    const msp = dxf2000.modelspace();
    const dimstyle = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0], {
      dxfattribs: { dimstyle: "EZDXF" },
    });
    const dimline = dimstyle.dimension;
    expect(dimline.dxf.dimstyle).toBe("EZDXF");
    if (!dxf2000.styles.hasEntry("TEST")) {
      // text style must exist
      dxf2000.styles.new("TEST");
    }

    const preset = new Map<string, unknown>([
      ["dimtxsty", "TEST"],
      ["dimexe", 0.777],
    ]);
    dimstyle.update(preset);
    expect(dimstyle.getItem("dimtxsty")).toBe("TEST");
    expect(dimstyle.getItem("dimexe")).toBe(0.777);

    expect(dimstyle.getItem("invalid")).toBeNull();
    dimstyle.update(new Map<string, unknown>([["invalid", 7]]));
    // unknown attributes are ignored
    const dstyleOrig = dimstyle.get_dstyle_dict();
    expect(dstyleOrig.size).toBe(0);

    dimstyle.commit();
    const dstyle = dimstyle.get_dstyle_dict();
    expect(dstyle.get("dimexe")).toBe(0.777);
    // handle attributes not available, just stored transparent in XDATA
    expect(dstyle.has("dimtxsty_handle")).toBe(false);
    expect(dstyle.get("dimtxsty")).toBe("TEST");
  });

  it("linetype override R2000", () => {
    const msp = dxf2000.modelspace();
    const preset = {
      dimltype: "DOT",
      dimltex1: "DOT2",
      dimltex2: "DOTX2",
    };
    const dimstyle = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0], {
      dimstyle: "EZDXF",
      override: preset,
    });
    expect(dimstyle.getItem("dimltype")).toBe("DOT");
    expect(dimstyle.getItem("dimltex1")).toBe("DOT2");
    expect(dimstyle.getItem("dimltex2")).toBe("DOTX2");

    dimstyle.commit();
    const dstyle = dimstyle.get_dstyle_dict();
    // handle attributes not available, just stored transparent in XDATA
    expect(dstyle.has("dimltype_handle")).toBe(false);
    expect(dstyle.has("dimltex1_handle")).toBe(false);
    expect(dstyle.has("dimltex2_handle")).toBe(false);
    // line type not supported by DXF R2000
    expect(dstyle.has("dimltype")).toBe(false);
    expect(dstyle.has("dimltex1")).toBe(false);
    expect(dstyle.has("dimltex2")).toBe(false);
  });

  it("linetype override R2007", () => {
    const msp = dxf2007.modelspace();
    const preset = {
      dimltype: "DOT",
      dimltex1: "DOT2",
      dimltex2: "DOTX2",
    };
    const dimstyle = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0], {
      dimstyle: "EZDXF",
      override: preset,
    });
    expect(dimstyle.getItem("dimltype")).toBe("DOT");
    expect(dimstyle.getItem("dimltex1")).toBe("DOT2");
    expect(dimstyle.getItem("dimltex2")).toBe("DOTX2");

    dimstyle.commit();
    const dstyle = dimstyle.get_dstyle_dict();
    // handle attributes not available, just stored transparent in XDATA
    expect(dstyle.has("dimltype_handle")).toBe(false);
    expect(dstyle.has("dimltex1_handle")).toBe(false);
    expect(dstyle.has("dimltex2_handle")).toBe(false);
    expect(dstyle.get("dimltype")).toBe("DOT");
    expect(dstyle.get("dimltex1")).toBe("DOT2");
    expect(dstyle.get("dimltex2")).toBe("DOTX2");
  });

  it("dimstyle override arrows", () => {
    const msp = dxf2000.modelspace();
    const arrows = ARROWS;
    const blocks = dxf2000.blocks;

    arrows.createBlock(blocks as never, arrows.dot_blank);
    arrows.createBlock(blocks as never, arrows.box);
    arrows.createBlock(blocks as never, arrows.closed);
    arrows.createBlock(blocks as never, arrows.closed_filled);

    const preset = {
      dimblk: arrows.dot_blank,
      dimblk1: arrows.box,
      dimblk2: arrows.closed,
      dimldrblk: arrows.closed_filled, // virtual attribute
    };
    const dimstyle = msp.addLinearDim([3, 2, 0], [0, 0, 0], [3, 0, 0], {
      dimstyle: "EZDXF",
      override: preset,
    });
    // still as block names stored
    expect(dimstyle.getItem("dimblk")).toBe(arrows.dot_blank);
    expect(dimstyle.getItem("dimblk1")).toBe(arrows.box);
    expect(dimstyle.getItem("dimblk2")).toBe(arrows.closed);
    expect(dimstyle.getItem("dimldrblk")).toBe(arrows.closed_filled);

    const dstyleOrig = dimstyle.get_dstyle_dict();
    expect(dstyleOrig.size).toBe(0);

    dimstyle.commit();
    let dstyle = dimstyle.get_dstyle_dict();
    // handle attributes not available, just stored transparent in XDATA
    expect(dstyle.has("dimblk_handle")).toBe(false);
    expect(dstyle.has("dimblk1_handle")).toBe(false);
    expect(dstyle.has("dimblk2_handle")).toBe(false);
    expect(dstyle.has("dimldrblk_handle")).toBe(false);

    expect(dstyle.get("dimblk")).toBe(arrows.dot_blank);
    expect(dstyle.get("dimblk1")).toBe(arrows.box);
    expect(dstyle.get("dimblk2")).toBe(arrows.closed);
    expect(dstyle.get("dimldrblk")).toBe(""); // special handle for closed filled

    dimstyle.set_arrows(
      arrows.closed,
      arrows.dot_blank,
      arrows.box,
      arrows.dot_small,
    );
    expect(dimstyle.getItem("dimblk")).toBe(arrows.closed);
    expect(dimstyle.getItem("dimblk1")).toBe(arrows.dot_blank);
    expect(dimstyle.getItem("dimblk2")).toBe(arrows.box);
    expect(dimstyle.getItem("dimldrblk")).toBe(arrows.dot_small);

    dimstyle.commit();
    dstyle = dimstyle.get_dstyle_dict();
    expect(dstyle.get("dimblk")).toBe(arrows.closed);
    expect(dstyle.get("dimblk1")).toBe(arrows.dot_blank);
    expect(dstyle.get("dimblk2")).toBe(arrows.box);
    // create acad arrows on demand
    expect(dstyle.get("dimldrblk")).toBe(arrows.dot_small);
  });
});
