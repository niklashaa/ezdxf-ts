// Copyright (c) 2019-2024 Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/image.py — the IMAGE / WIPEOUT entity cluster:
// `ImageBase` (the shared base of `Image` and `Wipeout`, holding the
// boundary/clipping path), the graphic entities `Image` and `Wipeout`, and the
// OBJECTS-section companions `ImageDef`, `ImageDefReactor`, `RasterVariables`
// and `WipeoutVariables`. See CONVENTIONS.md and docs/NOTES_PHASE3.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * There is NO separate upstream `wipeout.py`; upstream keeps `Wipeout` and
//   `WipeoutVariables` in `image.py`, so the whole cluster lives in this one
//   module (the task brief expected a `wipeout.ts`, but faithfully following the
//   upstream file layout keeps a single `__all__`-shaped module).
// * Image display flags (`SHOW_IMAGE`, `USE_CLIPPING_BOUNDARY`, …) are class
//   statics on `ImageBase`. Upstream reads them through instances
//   (`image.USE_CLIPPING_BOUNDARY`); TS statics are not instance-visible, so the
//   class code and ported tests use static access
//   (`ImageBase.USE_CLIPPING_BOUNDARY` / `Image.USE_CLIPPING_BOUNDARY`).
// * `_CLS_GROUP_CODES` / `_SUBCLASS_NAME` are per-subclass statics read through
//   `this.constructor` (Python reads the class attribute through the instance).
// * `del self._boundary_path` in `destroy()` → the private slot is set to `[]`
//   (TS has no attribute deletion); nothing reads it after destruction.
// * `register_resources` / `map_resources` are xref (phase 6) code paths with no
//   ported test; the `xref.Registry` / `ResourceMapper` surfaces are typed
//   structurally, mirroring dimstyle.ts.
// * `logger` is a no-op like the other ported modules (CONVENTIONS: no ported
//   test observes log output).
import { isIntegerBool, isInIntegerRange, fitIntoIntegerRange, isOneOf, } from "../lldxf/validator.js";
import { DXFAttr, DXFAttributes, DefSubclass, XType, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER, DXF2000, DXF2010 } from "../lldxf/const.js";
import { Vec3, Vec2, BoundingBox2d, Matrix44 } from "../math/index.js";
import { base_class } from "./dxfentity.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import { DXFObject } from "./dxfobj.js";
import * as factory from "./factory.js";
import { default_copy } from "./copy.js";
// PORT: `logging.getLogger("ezdxf")` — modelled as no-ops like the other ported
// modules; no ported test observes log output.
const logger = {
    debug(_msg) { },
    // PORT: `logger.exception` — the stack-trace logging in the fixer command.
    exception(_msg, _err) { },
};
/** DXF IMAGE base entity — shared base of {@link Image} and {@link Wipeout}. */
export class ImageBase extends DXFGraphic {
    static DXFTYPE = "IMAGEBASE";
    static _CLS_GROUP_CODES = new Map();
    static _SUBCLASS_NAME = "dummy";
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    static SHOW_IMAGE = 1;
    static SHOW_IMAGE_WHEN_NOT_ALIGNED = 2;
    static USE_CLIPPING_BOUNDARY = 4;
    static USE_TRANSPARENCY = 8;
    // Boundary/Clipping path coordinates:
    // 0/0 is in the Left/Top corner of the image!
    // x-coordinates increases in u_pixel vector direction
    // y-coordinates increases against the v_pixel vector!
    // see also WCS coordinate calculation
    _boundaryPath = [];
    get _clsGroupCodes() {
        return this.constructor._CLS_GROUP_CODES;
    }
    get _subclassName() {
        return this.constructor._SUBCLASS_NAME;
    }
    copyData(entity, _copyStrategy = default_copy) {
        entity._boundaryPath = [...this._boundaryPath];
    }
    postNewHook() {
        super.postNewHook();
        this.resetBoundaryPath();
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            const pathTags = processor.subclasses[2].popTags([14]);
            this.loadBoundaryPath(pathTags);
            processor.fastLoadDxfattribs(dxf, this._clsGroupCodes, 2, { recover: true });
            if (this.boundaryPath.length < 2) {
                // something is wrong
                this.dxf = dxf;
                this.resetBoundaryPath();
            }
        }
        return dxf;
    }
    loadBoundaryPath(tags) {
        const path = [];
        for (const { code, value } of tags) {
            if (code === 14) {
                path.push(new Vec2(value));
            }
        }
        this._boundaryPath = path;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, this._subclassName);
        this.dxf.count_boundary_points = this.boundaryPath.length;
        this.dxf.exportDxfAttribs(tagwriter, [
            "class_version",
            "insert",
            "u_pixel",
            "v_pixel",
            "image_size",
            "image_def_handle",
            "flags",
            "clipping",
            "brightness",
            "contrast",
            "fade",
            "image_def_reactor_handle",
            "clipping_boundary_type",
            "count_boundary_points",
        ]);
        this.exportBoundaryPath(tagwriter);
        if (tagwriter.dxfversion >= DXF2010) {
            this.dxf.exportDxfAttribs(tagwriter, "clip_mode");
        }
    }
    exportBoundaryPath(tagwriter) {
        for (const vertex of this.boundaryPath) {
            tagwriter.writeVertex(14, vertex);
        }
    }
    /**
     * Returns the boundary path in raw form in pixel coordinates.
     *
     * A list of vertices as pixel coordinates. Two vertices describe a rectangle,
     * lower left corner is (-0.5, -0.5) and upper right corner is
     * (ImageSizeX-0.5, ImageSizeY-0.5); more than two vertices is a polygon as
     * clipping path. (read/write)
     */
    get boundaryPath() {
        return this._boundaryPath;
    }
    set boundaryPath(vertices) {
        this.setBoundaryPath(vertices);
    }
    /**
     * Set boundary path to `vertices`. Two vertices describe a rectangle (lower
     * left and upper right corner), more than two vertices is a polygon as
     * clipping path.
     */
    setBoundaryPath(vertices) {
        const _vertices = Vec2.list(vertices);
        if (_vertices.length) {
            if (_vertices.length > 2 && !_vertices[_vertices.length - 1].isclose(_vertices[0])) {
                // Close path, otherwise AutoCAD crashes
                _vertices.push(_vertices[0]);
            }
            this._boundaryPath = _vertices;
            this.setFlagState(ImageBase.USE_CLIPPING_BOUNDARY, true);
            this.dxf.clipping = 1;
            this.dxf.clipping_boundary_type = _vertices.length < 3 ? 1 : 2;
            this.dxf.count_boundary_points = this._boundaryPath.length;
        }
        else {
            this.resetBoundaryPath();
        }
    }
    /**
     * Reset boundary path to the default rectangle
     * [(-0.5, -0.5), (ImageSizeX-0.5, ImageSizeY-0.5)].
     */
    resetBoundaryPath() {
        const lowerLeftCorner = new Vec2(-0.5, -0.5);
        const upperRightCorner = new Vec2(this.dxf.get("image_size")).add(lowerLeftCorner);
        this._boundaryPath = [lowerLeftCorner, upperRightCorner];
        this.setFlagState(ImageBase.USE_CLIPPING_BOUNDARY, false);
        this.dxf.clipping = 0;
        this.dxf.clipping_boundary_type = 1;
        this.dxf.count_boundary_points = 2;
    }
    /** Transform IMAGE entity by transformation matrix `m` inplace. */
    transform(m) {
        this.dxf.insert = m.transform(this.dxf.get("insert"));
        this.dxf.u_pixel = m.transformDirection(this.dxf.get("u_pixel"));
        this.dxf.v_pixel = m.transformDirection(this.dxf.get("v_pixel"));
        this.postTransform(m);
        return this;
    }
    getWcsTransform() {
        const m = new Matrix44();
        const uPixel = new Vec3(this.dxf.get("u_pixel"));
        const vPixel = new Vec3(this.dxf.get("v_pixel"));
        const insert = new Vec3(this.dxf.get("insert"));
        m.setRow(0, [uPixel.x, uPixel.y, uPixel.z]);
        m.setRow(1, [vPixel.x, vPixel.y, vPixel.z]);
        m.setRow(3, [insert.x, insert.y, insert.z]);
        return m;
    }
    /**
     * Returns the boundary path as closed loop in pixel coordinates. Resolves the
     * simple form of two vertices as a rectangle. The image coordinate system has
     * an inverted y-axis and the top-left corner is (0, 0).
     */
    pixelBoundaryPath() {
        let boundaryPath = this.boundaryPath;
        if (boundaryPath.length === 2) {
            // rectangle
            const [p0, p1] = boundaryPath;
            boundaryPath = [p0, new Vec2(p1.x, p0.y), p1, new Vec2(p0.x, p1.y)];
        }
        if (!boundaryPath[0].isclose(boundaryPath[boundaryPath.length - 1])) {
            boundaryPath.push(boundaryPath[0]);
        }
        return boundaryPath;
    }
    /** Returns the boundary/clipping path in WCS coordinates. */
    boundaryPathWcs() {
        const u = new Vec3(this.dxf.get("u_pixel"));
        const v = new Vec3(this.dxf.get("v_pixel"));
        let origin = new Vec3(this.dxf.get("insert"));
        origin = origin.add(u.mul(0.5).sub(v.mul(0.5)));
        const height = this.dxf.get("image_size").y;
        // Boundary/Clipping path origin 0/0 is in the Left/Top corner of the image!
        return this.pixelBoundaryPath().map((p) => origin.add(u.mul(p.x)).add(v.mul(height - p.y)));
    }
    destroy() {
        if (!this.isAlive) {
            return;
        }
        this._boundaryPath = [];
        super.destroy();
    }
}
export const acdb_image = new DefSubclass("AcDbRasterImage", {
    class_version: new DXFAttr(90, { dxfversion: DXF2000, default: 0 }),
    insert: new DXFAttr(10, { xtype: XType.point3d }),
    // U-vector of a single pixel (points along the visual bottom of the image,
    // starting at the insertion point)
    u_pixel: new DXFAttr(11, { xtype: XType.point3d }),
    // V-vector of a single pixel (points along the visual left side of the image,
    // starting at the insertion point)
    v_pixel: new DXFAttr(12, { xtype: XType.point3d }),
    // Image size in pixels
    image_size: new DXFAttr(13, { xtype: XType.point2d }),
    // Hard reference to image def object
    image_def_handle: new DXFAttr(340),
    // Image display properties:
    // 1 = Show image
    // 2 = Show image when not aligned with screen
    // 4 = Use clipping boundary
    // 8 = Transparency is on
    flags: new DXFAttr(70, { default: 3 }),
    // Clipping state: 0 = Off, 1 = On
    clipping: new DXFAttr(280, {
        default: 0,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // Brightness value (0-100; default = 50)
    brightness: new DXFAttr(281, {
        default: 50,
        validator: isInIntegerRange(0, 101),
        fixer: fitIntoIntegerRange(0, 101),
    }),
    // Contrast value (0-100; default = 50)
    contrast: new DXFAttr(282, {
        default: 50,
        validator: isInIntegerRange(0, 101),
        fixer: fitIntoIntegerRange(0, 101),
    }),
    // Fade value (0-100; default = 0)
    fade: new DXFAttr(283, {
        default: 0,
        validator: isInIntegerRange(0, 101),
        fixer: fitIntoIntegerRange(0, 101),
    }),
    // Hard reference to image def reactor object, not required by AutoCAD
    image_def_reactor_handle: new DXFAttr(360),
    // Clipping boundary type: 1 = Rectangular, 2 = Polygonal
    clipping_boundary_type: new DXFAttr(71, {
        default: 1,
        validator: isOneOf(new Set([1, 2])),
        fixer: RETURN_DEFAULT,
    }),
    // Number of clip boundary vertices that follow
    count_boundary_points: new DXFAttr(91),
    // Clip mode: 0 = outside, 1 = inside mode
    clip_mode: new DXFAttr(290, {
        dxfversion: DXF2010,
        default: 0,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // boundary path coordinates are pixel coordinates NOT drawing units
});
export const acdb_image_group_codes = groupCodeMapping(acdb_image);
/** DXF IMAGE entity */
export class Image extends ImageBase {
    static DXFTYPE = "IMAGE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_image);
    static _CLS_GROUP_CODES = acdb_image_group_codes;
    static _SUBCLASS_NAME = acdb_image.name;
    static DEFAULT_ATTRIBS = { layer: "0", flags: 3 };
    _imageDef = null;
    _imageDefReactor = null;
    static new(options = {}) {
        const opts = { ...options };
        const dxfattribs = { ...(opts.dxfattribs ?? {}) };
        // 'image_def' is not a real DXF attribute (image_def_handle)
        const imageDef = dxfattribs["image_def"];
        delete dxfattribs["image_def"];
        let imageSize = [1, 1];
        if (imageDef && imageDef.isAlive) {
            imageSize = imageDef.dxf.get("image_size");
        }
        if (!("image_size" in dxfattribs)) {
            dxfattribs["image_size"] = imageSize;
        }
        opts.dxfattribs = dxfattribs;
        const image = super.new.call(this, opts);
        image.image_def = imageDef ?? null;
        return image;
    }
    copyData(entity, copyStrategy = default_copy) {
        super.copyData(entity, copyStrategy);
        // Each IMAGE has its own ImageDefReactor object, which will be created by
        // binding the copy to the document.
        entity.dxf.discard("image_def_reactor_handle");
        entity._imageDefReactor = null;
        // shared IMAGE_DEF
        entity._imageDef = this._imageDef;
    }
    postBindHook() {
        // Document in LOAD process -> postLoadHook()
        if (this.doc.isLoading) {
            return;
        }
        if (this._imageDefReactor) {
            // ImageDefReactor already exists
            return;
        }
        // The new Image was created by ezdxf and the ImageDefReactor
        // object does not exist:
        this._createImageDefReactor();
    }
    postLoadHook(doc) {
        super.postLoadHook(doc);
        const db = doc.entitydb;
        this._imageDef = db.get(this.dxf.get("image_def_handle", null)) ?? null;
        if (this._imageDef === null) {
            // unrecoverable structure error
            this.destroy();
            return null;
        }
        this._imageDefReactor =
            db.get(this.dxf.get("image_def_reactor_handle", null)) ?? null;
        if (this._imageDefReactor === null) {
            // Image and ImageDef exist - this is recoverable by creating an
            // ImageDefReactor, but the objects section does not exist yet!
            // Return a post init command:
            return () => this._fixMissingImageDefReactor();
        }
        return null;
    }
    _fixMissingImageDefReactor() {
        try {
            this._createImageDefReactor();
        }
        catch (e) {
            logger.exception(`An exception occurred while executing fixing command for ` +
                `${String(this)}, destroying entity.`, e);
            this.destroy();
            return;
        }
        logger.debug(`Created missing ImageDefReactor for ${String(this)}`);
    }
    _createImageDefReactor() {
        // ImageDef -> ImageDefReactor -> Image
        const doc = this.doc;
        const imageDefReactor = doc.objects.addImageDefReactor(this.dxf.handle);
        const reactorHandle = imageDefReactor.dxf.handle;
        // Link Image to ImageDefReactor:
        this.dxf.image_def_reactor_handle = reactorHandle;
        this._imageDefReactor = imageDefReactor;
        // Link ImageDef to ImageDefReactor if in same document (XREF mapping!):
        if (this.doc === this._imageDef.doc) {
            this._imageDef.appendReactorHandle(reactorHandle);
        }
    }
    /** Register required resources to the resource registry. */
    registerResources(registry) {
        super.registerResources(registry);
        if (this.image_def instanceof ImageDef) {
            registry.addHandle(this.image_def.dxf.handle);
        }
    }
    /** Translate resources from self to the copied entity. */
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        const sourceImageDef = this.image_def;
        if (sourceImageDef instanceof ImageDef) {
            let name = this.getImageDefName();
            const [, cloneImageDef] = mapping.mapAcadDictEntry("ACAD_IMAGE_DICT", name, sourceImageDef);
            if (cloneImageDef instanceof ImageDef) {
                clone.image_def = cloneImageDef;
                if (clone._imageDefReactor instanceof ImageDefReactor) {
                    cloneImageDef.appendReactorHandle(clone._imageDefReactor.dxf.handle);
                }
            }
        }
        // Note:
        // The IMAGEDEF_REACTOR was created automatically at binding the copy to a
        // new document, but the handle of the IMAGEDEF_REACTOR was not added to the
        // IMAGEDEF reactor handles, because at this point the IMAGE still had a
        // reference to the IMAGEDEF of the source document.
    }
    /** Returns the name of the `image_def` entry in the ACAD_IMAGE_DICT. */
    getImageDefName() {
        if (this.doc === null) {
            return "";
        }
        const imageDict = this.doc.rootdict.getRequiredDict("ACAD_IMAGE_DICT");
        for (const [name, entry] of imageDict.items()) {
            if (entry === this._imageDef) {
                return name;
            }
        }
        return "";
    }
    /** Returns the associated IMAGEDEF entity, see {@link ImageDef}. */
    get image_def() {
        return this._imageDef;
    }
    set image_def(imageDef) {
        if (imageDef && imageDef.isAlive) {
            this.dxf.image_def_handle = imageDef.dxf.handle;
            this._imageDef = imageDef;
        }
        else {
            this.dxf.discard("image_def_handle");
            this._imageDef = null;
        }
    }
    /** Returns the associated IMAGEDEF_REACTOR entity. */
    get image_def_reactor() {
        return this._imageDefReactor;
    }
    destroy() {
        if (!this.isAlive) {
            return;
        }
        const reactor = this._imageDefReactor;
        if (reactor && reactor.isAlive) {
            const imageDef = this.image_def;
            if (imageDef && imageDef.isAlive) {
                imageDef.discardReactorHandle(reactor.dxf.handle);
            }
            reactor.destroy();
        }
        super.destroy();
    }
    audit(auditor) {
        super.audit(auditor);
    }
}
// DXF reference error: Subclass marker (AcDbRasterImage)
export const acdb_wipeout = new DefSubclass("AcDbWipeout", { ...acdb_image.attribs });
export const acdb_wipeout_group_codes = groupCodeMapping(acdb_wipeout);
/** DXF WIPEOUT entity */
export class Wipeout extends ImageBase {
    static DXFTYPE = "WIPEOUT";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_wipeout);
    static DEFAULT_ATTRIBS = {
        layer: "0",
        flags: 7,
        clipping: 1,
        brightness: 50,
        contrast: 50,
        fade: 0,
        image_size: [1, 1],
        image_def_handle: "0", // has no ImageDef()
        image_def_reactor_handle: "0", // has no ImageDefReactor()
        clip_mode: 0,
    };
    static _CLS_GROUP_CODES = acdb_wipeout_group_codes;
    static _SUBCLASS_NAME = acdb_wipeout.name;
    /** Set a new masking area, the area is placed in the layout xy-plane. */
    setMaskingArea(vertices) {
        this.updateDxfAttribs(this.constructor.DEFAULT_ATTRIBS);
        const _vertices = Vec2.list(vertices);
        const bounds = new BoundingBox2d(_vertices);
        const size = bounds.size;
        const xSize = size.x;
        const ySize = size.y;
        const dxf = this.dxf;
        dxf.insert = new Vec3(bounds.extmin);
        dxf.u_pixel = new Vec3(xSize, 0, 0);
        dxf.v_pixel = new Vec3(0, ySize, 0);
        const extmin = bounds.extmin;
        const boundaryPath = function* () {
            for (const vertex of _vertices) {
                const v = vertex.sub(extmin);
                yield new Vec2(v.x / xSize - 0.5, 0.5 - v.y / ySize);
            }
        };
        this.setBoundaryPath(boundaryPath());
    }
    _resetHandles() {
        this.dxf.image_def_reactor_handle = "0";
        this.dxf.image_def_handle = "0";
    }
    audit(auditor) {
        this._resetHandles();
        super.audit(auditor);
    }
    exportEntity(tagwriter) {
        this._resetHandles();
        super.exportEntity(tagwriter);
    }
}
// About Image File Paths:
// See notes in the upstream knowledge graph: [[IMAGE File Paths]]
// https://ezdxf.mozman.at/notes/#/page/image%20file%20paths
export const acdb_image_def = new DefSubclass("AcDbRasterImageDef", {
    class_version: new DXFAttr(90, { default: 0 }),
    // File name of image:
    filename: new DXFAttr(1),
    // Image size in pixels:
    image_size: new DXFAttr(10, { xtype: XType.point2d }),
    // Default size of one pixel in AutoCAD units:
    pixel_size: new DXFAttr(11, { xtype: XType.point2d, default: new Vec2(0.01, 0.01) }),
    loaded: new DXFAttr(280, { default: 1 }),
    // Resolution units - this enum differs from the usual drawing units; only
    // these 3 values are valid (ODA Specs 20.4.81 IMAGEDEF):
    // 0 = No units, 2 = Centimeters, 5 = Inch
    resolution_units: new DXFAttr(281, {
        default: 0,
        validator: isOneOf(new Set([0, 2, 5])),
        fixer: RETURN_DEFAULT,
    }),
});
export const acdb_image_def_group_codes = groupCodeMapping(acdb_image_def);
/** DXF IMAGEDEF entity */
export class ImageDef extends DXFObject {
    static DXFTYPE = "IMAGEDEF";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_image_def);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_image_def_group_codes, 1);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_image_def.name);
        this.dxf.exportDxfAttribs(tagwriter, [
            "class_version",
            "filename",
            "image_size",
            "pixel_size",
            "loaded",
            "resolution_units",
        ]);
    }
}
export const acdb_image_def_reactor = new DefSubclass("AcDbRasterImageDefReactor", {
    class_version: new DXFAttr(90, { default: 2 }),
    // Handle to image:
    image_handle: new DXFAttr(330),
});
export const acdb_image_def_reactor_group_codes = groupCodeMapping(acdb_image_def_reactor);
/** DXF IMAGEDEF_REACTOR entity */
export class ImageDefReactor extends DXFObject {
    static DXFTYPE = "IMAGEDEF_REACTOR";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_image_def_reactor);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_image_def_reactor_group_codes, 1);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_image_def_reactor.name);
        tagwriter.writeTag2(90, this.dxf.class_version);
        tagwriter.writeTag2(330, this.dxf.image_handle);
    }
}
export const acdb_raster_variables = new DefSubclass("AcDbRasterVariables", {
    class_version: new DXFAttr(90, { default: 0 }),
    // Frame: 0 = no frame, 1 = show frame
    frame: new DXFAttr(70, {
        default: 0,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // Quality: 0 = draft, 1 = high
    quality: new DXFAttr(71, {
        default: 1,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    // Units:
    // 0 = None, 1 = mm, 2 = cm, 3 = m, 4 = km, 5 = in, 6 = ft, 7 = yd, 8 = mi
    units: new DXFAttr(72, {
        default: 3,
        validator: isInIntegerRange(0, 9),
        fixer: RETURN_DEFAULT,
    }),
});
export const acdb_raster_variables_group_codes = groupCodeMapping(acdb_raster_variables);
/** DXF RASTERVARIABLES entity */
export class RasterVariables extends DXFObject {
    static DXFTYPE = "RASTERVARIABLES";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_raster_variables);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_raster_variables_group_codes, 1);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_raster_variables.name);
        this.dxf.exportDxfAttribs(tagwriter, ["class_version", "frame", "quality", "units"]);
    }
}
export const acdb_wipeout_variables = new DefSubclass("AcDbWipeoutVariables", {
    // Display-image-frame flag: 0 = No frame, 1 = Display frame
    frame: new DXFAttr(70, {
        default: 0,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
});
export const acdb_wipeout_variables_group_codes = groupCodeMapping(acdb_wipeout_variables);
/** DXF WIPEOUTVARIABLES entity */
export class WipeoutVariables extends DXFObject {
    static DXFTYPE = "WIPEOUTVARIABLES";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_wipeout_variables);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            processor.fastLoadDxfattribs(dxf, acdb_wipeout_variables_group_codes, 1);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_wipeout_variables.name);
        this.dxf.exportDxfAttribs(tagwriter, "frame");
    }
}
// PORT: `@register_entity` — self-register the decorated classes at module load
// (mirrors upstream image.py decorators, in declaration order).
factory.registerEntity(Image);
factory.registerEntity(Wipeout);
factory.registerEntity(ImageDef);
factory.registerEntity(ImageDefReactor);
factory.registerEntity(RasterVariables);
factory.registerEntity(WipeoutVariables);
