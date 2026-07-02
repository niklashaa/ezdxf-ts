// Port of upstream/tests/test_02_dxf_graphics/test_230b_image_in_layout_context.py
// Copyright (c) 2016-2023, Manfred Moitzi
// License: MIT License
//
// PORT — every case runs against a real `Drawing`. The single deviation is
// `test_exception_while_fixing_image_def_reactor`: upstream asserts the logged
// stack trace contains "AttributeError"; the ported logger is a no-op
// (CONVENTIONS: no ported test observes log output), so only the
// entity-destruction behavior is asserted here.
import { describe, it, expect, beforeAll } from "vitest";
import { new as newDoc } from "../../src/filemanagement.js";
import { ImageDef, Image } from "../../src/entities/image.js";
import type { Drawing } from "../../src/document.js";
import type { Modelspace } from "../../src/layouts/layout.js";
import { Vec3 } from "../../src/math/index.js";

const IMAGE_DEF = `  0
IMAGEDEF
  5
DEAD
330
DEAD
100
AcDbRasterImageDef
 90
        0
  1
mycat.jpg
 10
640.0
 20
360.0
 11
0.01
 21
0.01
280
     1
281
     0
`;

const IMAGE = `  0
IMAGE
  5
1DF
330
1F
100
AcDbEntity
  8
0
100
AcDbRasterImage
 90
        0
 10
0.0
 20
0.0
 30
0.0
 11
0.01
 21
0.0
 31
0.0
 12
0.0
 22
0.01
 32
0.0
 13
640.0
 23
360.0
340
DEAD
 70
     7
280
     0
281
    50
282
    50
283
     0
360
DEAD
 71
     1
 91
        2
 14
-.5
 24
-.5
 14
639.5
 24
359.5
`;

let doc: Drawing;
let imageDef: ImageDef;
let image: Image;

beforeAll(() => {
  doc = newDoc("R2000");
  imageDef = ImageDef.fromText(IMAGE_DEF, doc) as ImageDef;
  image = Image.fromText(IMAGE, doc) as Image;
});

describe("image in layout context", () => {
  it("set raster variables", () => {
    const d = newDoc("R2000");
    expect(d.rootdict.has("ACAD_IMAGE_VARS")).toBe(false);
    d.setRasterVariables(0, 1, "m");
    let rasterVars = d.rootdict.at("ACAD_IMAGE_VARS") as unknown as ImageDef;
    expect((rasterVars as unknown as { dxftype(): string }).dxftype()).toBe("RASTERVARIABLES");
    expect((rasterVars.dxf as unknown as { frame: number }).frame).toBe(0);
    expect((rasterVars.dxf as unknown as { quality: number }).quality).toBe(1);
    expect((rasterVars.dxf as unknown as { units: number }).units).toBe(3); // m

    expect(d.rootdict.has("ACAD_IMAGE_VARS")).toBe(true);
    d.setRasterVariables(1, 0, "km");
    rasterVars = d.rootdict.at("ACAD_IMAGE_VARS") as unknown as ImageDef;
    expect((rasterVars as unknown as { dxftype(): string }).dxftype()).toBe("RASTERVARIABLES");
    expect((rasterVars.dxf as unknown as { frame: number }).frame).toBe(1);
    expect((rasterVars.dxf as unknown as { quality: number }).quality).toBe(0);
    expect((rasterVars.dxf as unknown as { units: number }).units).toBe(4); // km
  });

  it("imagedef attribs", () => {
    expect(imageDef.dxftype()).toBe("IMAGEDEF");
    expect(imageDef.dxf.class_version).toBe(0);
    expect(imageDef.dxf.filename).toBe("mycat.jpg");
    expect((imageDef.dxf.image_size as Vec3).isclose([640.0, 360.0])).toBe(true);
    expect((imageDef.dxf.pixel_size as Vec3).isclose([0.01, 0.01])).toBe(true);
    expect(imageDef.dxf.loaded).toBe(1);
    expect(imageDef.dxf.resolution_units).toBe(0);
  });

  it("image dxf attribs", () => {
    expect(image.dxftype()).toBe("IMAGE");
    expect((image.dxf.insert as Vec3).isclose([0.0, 0.0, 0.0])).toBe(true);
    expect((image.dxf.u_pixel as Vec3).isclose([0.01, 0.0, 0.0])).toBe(true);
    expect((image.dxf.v_pixel as Vec3).isclose([0.0, 0.01, 0.0])).toBe(true);
    expect((image.dxf.image_size as Vec3).isclose([640.0, 360.0])).toBe(true);
    expect(image.dxf.flags).toBe(7);
    expect(image.dxf.clipping).toBe(0);
    expect(image.dxf.brightness).toBe(50);
    expect(image.dxf.contrast).toBe(50);
    expect(image.dxf.fade).toBe(0);
    expect(image.dxf.image_def_reactor_handle).toBe("DEAD");
    expect(image.dxf.clipping_boundary_type).toBe(1);
    expect(image.dxf.count_boundary_points).toBe(2);
    const size = image.dxf.image_size as Vec3;
    expect(image.boundaryPath[0]!.isEqual([-0.5, -0.5])).toBe(true);
    expect(image.boundaryPath[1]!.isEqual([size.x - 0.5, size.y - 0.5])).toBe(true);
  });

  it("boundary path", () => {
    expect(image.boundaryPath[0]!.isEqual([-0.5, -0.5])).toBe(true);
    expect(image.boundaryPath[1]!.isEqual([639.5, 359.5])).toBe(true);
  });

  it("reset boundary path", () => {
    image.resetBoundaryPath();
    expect(image.dxf.count_boundary_points).toBe(2);
    expect(image.getFlagState(Image.USE_CLIPPING_BOUNDARY)).toBe(false);
    expect(image.dxf.clipping).toBe(0);
    const size = image.dxf.image_size as Vec3;
    expect(image.boundaryPath[0]!.isEqual([-0.5, -0.5])).toBe(true);
    expect(image.boundaryPath[1]!.isEqual([size.x - 0.5, size.y - 0.5])).toBe(true);
  });

  it("set boundary path", () => {
    image.setBoundaryPath([
      [0, 0],
      [640, 180],
      [320, 360],
    ]); // 3 vertices triangle
    expect(image.dxf.count_boundary_points).toBe(4);
    expect(image.dxf.clipping_boundary_type).toBe(2);
    // auto close
    expect(image.boundaryPath[0]!.isEqual([0, 0])).toBe(true);
    expect(image.boundaryPath[1]!.isEqual([640, 180])).toBe(true);
    expect(image.boundaryPath[2]!.isEqual([320, 360])).toBe(true);
    expect(image.boundaryPath[3]!.isEqual([0, 0])).toBe(true);
    expect(image.dxf.clipping).toBe(1);
    expect(image.getFlagState(Image.USE_CLIPPING_BOUNDARY)).toBe(true);
  });

  it("post load hook creates image def reactor", () => {
    const imgDef = doc.addImageDef("test.jpg", [1, 1]);
    const msp = doc.modelspace();
    const img = msp.addImage(imgDef, [0, 0], [1, 1]);
    const oldReactorHandle = img.dxf.image_def_reactor_handle;

    // Hack to unlink Image from ImageDefReactor!
    img.dxf.image_def_reactor_handle = null;
    const command = img.postLoadHook(doc);

    expect(command).not.toBeNull(); // must return a fixer as callable
    command!(); // execute fix
    const handle = img.dxf.image_def_reactor_handle as string;
    const reactor = doc.entitydb.get(handle);

    expect(handle).not.toBeNull(); // must have an ImageDefReactor
    expect(handle).not.toBe(oldReactorHandle); // must have a new ImageDefReactor
    expect(imgDef.getReactors()).toContain(handle); // ImageDef linked to reactor
    expect((reactor!.dxf as unknown as { image_handle: string }).image_handle).toBe(
      img.dxf.handle,
    ); // ImageDefReactor linked to Image
  });

  it("exception while fixing image def reactor", () => {
    const imgDef = doc.addImageDef("test.jpg", [1, 1]);
    const msp = doc.modelspace();
    const img = msp.addImage(imgDef, [0, 0], [1, 1]);

    // Hack to unlink Image from ImageDefReactor!
    img.dxf.image_def_reactor_handle = null;
    const command = img.postLoadHook(doc);

    // Sabotage execution:
    img.doc = null;
    command!();

    // PORT: upstream also asserts the logged trace contains "AttributeError";
    // the ported logger is a no-op, so only the destruction is checked.
    expect(img.isAlive).toBe(false); // Exception while fixing must destroy IMAGE
  });

  it("post load hook destroys image without valid image def", () => {
    const imgDef = doc.addImageDef("test.jpg", [1, 1]);
    const msp = doc.modelspace();
    const img = msp.addImage(imgDef, [0, 0], [1, 1]);

    // Hack to unlink Image from ImageDef!
    img.dxf.image_def_handle = null;
    img.postLoadHook(doc);

    expect(img.isAlive).toBe(false); // Image with invalid ImageDef must be destroyed
  });

  it("new image def", () => {
    const newDrawing = newDoc("R2000");
    const rootdict = newDrawing.rootdict;
    expect(rootdict.has("ACAD_IMAGE_DICT")).toBe(false);
    const imagedef = newDrawing.addImageDef("mycat.jpg", [640, 360]);

    // check internals image_def_owner -> ACAD_IMAGE_DICT
    const imageDict = rootdict.at("ACAD_IMAGE_DICT") as unknown as { dxf: { handle: string } };
    expect(imagedef.dxf.owner).toBe(imageDict.dxf.handle);

    expect(imagedef.dxf.filename).toBe("mycat.jpg");
    expect((imagedef.dxf.image_size as Vec3).isclose([640.0, 360.0])).toBe(true);

    // rest are default values
    expect((imagedef.dxf.pixel_size as Vec3).isclose([0.01, 0.01])).toBe(true);
    expect(imagedef.dxf.loaded).toBe(1);
    expect(imagedef.dxf.resolution_units).toBe(0);
  });

  it("create and delete image", () => {
    const newDrawing = newDoc("R2000");
    const msp = newDrawing.modelspace();
    const imgDef = newDrawing.addImageDef("mycat.jpg", [640, 360]);
    const img = msp.addImage(imgDef, [0, 0], [3.2, 1.8]);
    expect((img.dxf.insert as Vec3).isclose([0, 0, 0])).toBe(true);
    expect((img.dxf.u_pixel as Vec3).isclose([0.005, 0, 0])).toBe(true);
    expect((img.dxf.v_pixel as Vec3).isclose([0.0, 0.005, 0])).toBe(true);
    expect((img.dxf.image_size as Vec3).isclose([640, 360])).toBe(true);
    expect(imgDef.dxf.handle).toBe(img.dxf.image_def_handle);
    expect(img.dxf.flags).toBe(3);
    expect(img.dxf.clipping).toBe(0);
    expect(img.dxf.count_boundary_points).toBe(2);
    const size = (img.dxf.image_size as Vec3).vec2;
    expect(img.boundaryPath[0]!.isEqual([-0.5, -0.5])).toBe(true);
    expect(img.boundaryPath[1]!.isEqual([size.x - 0.5, size.y - 0.5])).toBe(true);

    const imageDef2 = img.image_def!;
    expect(imageDef2).not.toBeNull();

    // does image def reactor exist
    const reactorHandle = img.dxf.image_def_reactor_handle as string;
    expect(newDrawing.objects.has(reactorHandle)).toBe(true);
    const reactor = newDrawing.entitydb.get(reactorHandle)!;
    expect(img.dxf.handle).toBe(reactor.dxf.owner); // IMAGE is owner of IMAGEDEF_REACTOR
    expect(img.dxf.handle).toBe(
      (reactor.dxf as unknown as { image_handle: string }).image_handle,
    ); // IMAGEDEF_REACTOR points to IMAGE
    expect(imageDef2.getReactors()).toContain(reactorHandle);

    // delete image
    msp.deleteEntity(img);
    newDrawing.entitydb.purge();
    expect(reactor.isAlive).toBe(false);
    expect(newDrawing.objects.has(reactorHandle)).toBe(false);
    expect(newDrawing.entitydb.has(reactorHandle)).toBe(false);
    expect(imageDef2.getReactors()).not.toContain(reactorHandle);
  });

  it("create and copy image", () => {
    const newDrawing = newDoc("R2000");
    const msp = newDrawing.modelspace();
    const entitydb = newDrawing.entitydb;
    const [imgDef, img] = createImage(newDrawing);
    const reactorHandle = img.dxf.image_def_reactor_handle as string;
    const copy = img.copy();
    msp.addEntity(copy);
    const reactorHandleOfCopy = copy.dxf.image_def_reactor_handle as string;

    // Each image has its own ImageDefReactor
    expect(entitydb.has(reactorHandle)).toBe(true);
    expect(entitydb.has(reactorHandleOfCopy)).toBe(true);
    expect(reactorHandle).not.toBe(reactorHandleOfCopy);

    // Both images are linked to the same ImageDef object.
    expect(imgDef.getReactors()).toContain(reactorHandle);
    expect(imgDef.getReactors()).toContain(reactorHandleOfCopy);
    expect(img.boundaryPath.map((v) => [v.x, v.y])).toEqual(
      copy.boundaryPath.map((v) => [v.x, v.y]),
    );
    expect(img.boundaryPath).not.toBe(copy.boundaryPath); // independent copy
  });

  it("moving to another layout", () => {
    const newDrawing = newDoc("R2000");
    const msp = newDrawing.modelspace();
    const [, img] = createImage(newDrawing);
    const oldReactorHandle = img.dxf.image_def_reactor_handle;
    const blk = newDrawing.blocks.new("TEST");
    msp.moveToLayout(img, blk as never);
    // Moving between layouts should not alter the ImageDefReactor
    expect(img.dxf.image_def_reactor_handle).toBe(oldReactorHandle);
  });

  it("copying to another layout", () => {
    const newDrawing = newDoc("R2000");
    const [, img] = createImage(newDrawing);
    const oldReactorHandle = img.dxf.image_def_reactor_handle;
    const blk = newDrawing.blocks.new("TEST");
    const copy = newDrawing.entitydb.duplicateEntity(img) as unknown as Image;

    // duplicateEntity() binds entity to document and triggers the
    // postBindHook() to create a new ImageDefReactor:
    const copyReactorHandle = copy.dxf.image_def_reactor_handle;
    expect(copyReactorHandle).not.toBe("0");
    expect(copyReactorHandle).not.toBe(oldReactorHandle);

    (blk as unknown as { addEntity(e: unknown): void }).addEntity(copy);

    // unlinking an image does not remove the ImageDefReactor
    (blk as unknown as { unlinkEntity(e: unknown): void }).unlinkEntity(copy);
    expect(copy.dxf.image_def_reactor_handle).toBe(copyReactorHandle);

    // Keep reactor if adding an image with existing ImageDefReactor
    (blk as unknown as { addEntity(e: unknown): void }).addEntity(copy);
    expect(copy.dxf.image_def_reactor_handle).toBe(copyReactorHandle);
  });
});

function createImage(d: Drawing): [ImageDef, Image] {
  const msp: Modelspace = d.modelspace();
  const imgDef = d.addImageDef("mycat.jpg", [640, 360]);
  const img = msp.addImage(imgDef, [0, 0], [3.2, 1.8]);
  img.boundaryPath = [
    [0, 0],
    [1, 1],
    [2, 2],
    [3, 3],
  ];
  return [imgDef, img];
}
