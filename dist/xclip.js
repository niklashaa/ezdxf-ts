// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/xclip.py — the `XClip` helper managing the clipping path of
// INSERT entities (the XCLIP command), plus `ClippingPath` and the module-level
// SPATIAL_FILTER helpers. See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `XClip.get_extension_dict()` raises Python `AttributeError` when an entity
//   has no extension dictionary; the ported `DXFEntity.getExtensionDict()`
//   throws a plain `Error`, so the `try/except AttributeError` blocks catch any
//   thrown error here and treat it as "no extension dictionary".
// * `_detect_block_extents` calls `ezdxf.bbox.extents(block, fast=True)` — the
//   root `ezdxf/bbox.py` port is `bboxRoot.ts` (imported as `bboxExtents`).
import { DXFTypeError, DXFValueError, } from "./lldxf/const.js";
import { Tags } from "./lldxf/tags.js";
import { dxftag } from "./lldxf/types.js";
import { SpatialFilter } from "./entities/spatialFilter.js";
import { Dictionary } from "./entities/dictionary.js";
import { Insert } from "./entities/insert.js";
import { XRecord } from "./entities/dxfobj.js";
import { extents as bboxExtents } from "./bboxRoot.js";
import { Vec2, Vec3, Z_AXIS, Matrix44, BoundingBox2d, makeInvertedClippingPolygon, } from "./math/index.js";
import { RoundtripXRecord } from "./entities/acadXrecRoundtrip.js";
const ACAD_FILTER = "ACAD_FILTER";
const ACAD_XREC_ROUNDTRIP = "ACAD_XREC_ROUNDTRIP";
const ACAD_INVERTEDCLIP_ROUNDTRIP = "ACAD_INVERTEDCLIP_ROUNDTRIP";
const ACAD_INVERTEDCLIP_ROUNDTRIP_COMPARE = "ACAD_INVERTEDCLIP_ROUNDTRIP_COMPARE";
const SPATIAL = "SPATIAL";
/**
 * Stores the SPATIAL_FILTER clipping paths in original form. All boundary paths
 * are simple polygons as a sequence of {@link Vec2}.
 */
export class ClippingPath {
    vertices;
    invertedClip;
    invertedClipCompare;
    isInvertedClip;
    constructor(
    /** Boundary polygon for regular clipping paths (outer boundary for inverted). */
    vertices = [], 
    /** Inner boundary for inverted clipping paths - but not always! */
    invertedClip = [], 
    /** Combined inner- and outer boundaries for inverted clipping paths. */
    invertedClipCompare = [], 
    /** `true` for inverted clipping paths. */
    isInvertedClip = false) {
        this.vertices = vertices;
        this.invertedClip = invertedClip;
        this.invertedClipCompare = invertedClipCompare;
        this.isInvertedClip = isInvertedClip;
    }
    /** Returns the inner clipping polygon as sequence of Vec2. */
    innerPolygon() {
        // The exact data structure of inverted clippings polygons is still not clear,
        // so use the smallest polygon as inner clipping polygon.
        if (!this.isInvertedClip) {
            return this.vertices;
        }
        let innerPolygon = this.vertices;
        if (bboxArea(this.invertedClip) < bboxArea(innerPolygon)) {
            innerPolygon = this.invertedClip;
        }
        return innerPolygon;
    }
    /** Returns the maximum extents as BoundingBox2d. */
    outerBounds() {
        if (!this.isInvertedClip) {
            return new BoundingBox2d(this.vertices);
        }
        return new BoundingBox2d(this.invertedClipCompare);
    }
}
/** Helper class to manage the clipping path of INSERT entities. */
export class XClip {
    _insert;
    _spatialFilter;
    constructor(insert) {
        if (!(insert instanceof Insert)) {
            throw new DXFTypeError(`INSERT entity required, got ${String(insert)}`);
        }
        this._insert = insert;
        this._spatialFilter = getSpatialFilter(insert);
    }
    /**
     * Returns the underlaying SPATIAL_FILTER entity if the INSERT entity has a
     * clipping path and returns `null` otherwise.
     */
    getSpatialFilter() {
        return this._spatialFilter;
    }
    getXclipFramePolicy() {
        let policy = 2;
        if (this._insert.doc !== null) {
            policy = this._insert.doc.header.get("$XCLIPFRAME", 2);
        }
        return policy;
    }
    /** Returns if the INSERT entity has a clipping path. */
    get hasClippingPath() {
        return this._spatialFilter !== null;
    }
    /** Returns `true` if block reference clipping is enabled. */
    get isClippingEnabled() {
        if (this._spatialFilter instanceof SpatialFilter) {
            return Boolean(this._spatialFilter.dxf.is_clipping_enabled);
        }
        return false;
    }
    /** Returns `true` if clipping path is inverted. */
    get isInvertedClip() {
        const xrec = getRoundtripXrecord(this._spatialFilter);
        if (xrec === null) {
            return false;
        }
        return xrec.hasSection(ACAD_INVERTEDCLIP_ROUNDTRIP);
    }
    /** Enable block reference clipping. */
    enableClipping() {
        if (this._spatialFilter instanceof SpatialFilter) {
            this._spatialFilter.dxf.is_clipping_enabled = 1;
        }
    }
    /** Disable block reference clipping. */
    disableClipping() {
        if (this._spatialFilter instanceof SpatialFilter) {
            this._spatialFilter.dxf.is_clipping_enabled = 0;
        }
    }
    /** Returns the clipping path in block coordinates (relative to block origin). */
    getBlockClippingPath() {
        let vertices = [];
        if (!(this._spatialFilter instanceof SpatialFilter)) {
            return new ClippingPath();
        }
        const m = this._spatialFilter.inverseInsertMatrix;
        vertices = Vec2.tuple(m.transformVertices(this._spatialFilter.boundaryVertices));
        if (vertices.length === 2) {
            vertices = rectPath(vertices);
        }
        const clippingPath = new ClippingPath(vertices);
        clippingPath.isInvertedClip = false;
        const xrec = getRoundtripXrecord(this._spatialFilter);
        if (xrec instanceof RoundtripXRecord) {
            clippingPath.invertedClip = getRoundtripVertices(xrec, ACAD_INVERTEDCLIP_ROUNDTRIP, m);
            clippingPath.invertedClipCompare = getRoundtripVertices(xrec, ACAD_INVERTEDCLIP_ROUNDTRIP_COMPARE, m);
            clippingPath.isInvertedClip = true;
        }
        return clippingPath;
    }
    /**
     * Returns the clipping path in WCS coordinates (relative to the WCS origin) as
     * 2D path projected onto the xy-plane.
     */
    getWcsClippingPath() {
        let vertices = [];
        if (!(this._spatialFilter instanceof SpatialFilter)) {
            return new ClippingPath(vertices, vertices);
        }
        const blockClippingPath = this.getBlockClippingPath();
        const m = this._insert.matrix44();
        vertices = Vec2.tuple(m.transformVertices(blockClippingPath.vertices));
        if (vertices.length === 2) {
            // rectangle by diagonal corner vertices
            vertices = new BoundingBox2d(vertices).rectVertices();
        }
        const wcsClippingPath = new ClippingPath(vertices);
        wcsClippingPath.isInvertedClip = blockClippingPath.isInvertedClip;
        if (blockClippingPath.isInvertedClip) {
            let invertedClip = Vec2.tuple(m.transformVertices(blockClippingPath.invertedClip));
            if (invertedClip.length === 2) {
                // rectangle by diagonal corner vertices
                invertedClip = new BoundingBox2d(invertedClip).rectVertices();
            }
            wcsClippingPath.invertedClip = invertedClip;
            wcsClippingPath.invertedClipCompare = Vec2.tuple(m.transformVertices(blockClippingPath.invertedClipCompare));
        }
        return wcsClippingPath;
    }
    /**
     * Set clipping path in block coordinates (relative to block origin).
     *
     * @throws {DXFValueError} clipping path has less than two vertices
     */
    setBlockClippingPath(vertices) {
        if (this._spatialFilter === null) {
            this._spatialFilter = newSpatialFilter(this._insert);
        }
        const spatialFilter = this._spatialFilter;
        spatialFilter.setBoundaryVertices(vertices);
        spatialFilter.dxf.origin = new Vec3(0, 0, 0);
        spatialFilter.dxf.extrusion = Z_AXIS;
        spatialFilter.dxf.has_front_clipping_plane = 0;
        spatialFilter.dxf.front_clipping_plane_distance = 0.0;
        spatialFilter.dxf.has_back_clipping_plane = 0;
        spatialFilter.dxf.back_clipping_plane_distance = 0.0;
        // The clipping path set by ezdxf is always relative to the block origin and
        // therefore both transformation matrices are the identity matrix.
        const m = new Matrix44();
        spatialFilter.setInverseInsertMatrix(m);
        spatialFilter.setTransformMatrix(m);
        this._discardInvertedClip();
    }
    /**
     * Set clipping path in WCS coordinates (relative to WCS origin).
     *
     * @throws {DXFValueError} clipping path has less than two vertices
     * @throws Block reference transformation matrix is not invertible
     */
    setWcsClippingPath(vertices) {
        const m = this._insert.matrix44();
        try {
            m.inverse();
        }
        catch (e) {
            // PORT: Python ZeroDivisionError for a non-invertible matrix.
            throw new Error("Block reference transformation matrix is not invertible.");
        }
        let verts = Vec2.list(vertices);
        if (verts.length === 2) {
            verts = [...rectPath(verts)];
        }
        this.setBlockClippingPath(m.transformVertices(verts));
    }
    /**
     * Invert clipping path. (experimental feature)
     *
     * The outer boundary is defined by the bounding box of the given `extents`
     * vertices or auto-detected if `extents` is `null`. The `extents` are BLOCK
     * coordinates. Requires an existing clipping path that cannot be inverted.
     */
    invertClippingPath(extents = null, opts = {}) {
        const ignoreAcadCompatibility = opts.ignoreAcadCompatibility ?? false;
        if (ignoreAcadCompatibility === false) {
            return;
        }
        const currentClippingPath = this.getBlockClippingPath();
        if (currentClippingPath.vertices.length < 2) {
            throw new DXFValueError("no clipping path set");
        }
        if (currentClippingPath.isInvertedClip) {
            throw new DXFValueError("clipping path is already inverted");
        }
        if (this._insert.doc === null) {
            throw new Error("assert self._insert.doc is not None");
        }
        this._insert.doc.addAcadIncompatibilityMessage("\nAutoCAD will not load DXF files with inverted clipping paths created by ezdxf");
        let growFactor = 0.0;
        let extentVertices;
        if (extents === null) {
            extentVertices = this._detectBlockExtents();
            // grow bounding box by 10%, bbox detection is not very precise for text
            // based entities:
            growFactor = 0.1;
        }
        else {
            extentVertices = extents;
        }
        const bbox = new BoundingBox2d(extentVertices);
        bbox.extend(currentClippingPath.vertices);
        if (!bbox.hasData) {
            throw new DXFValueError("extents not detectable");
        }
        if (growFactor) {
            bbox.grow(Math.max(bbox.size.x, bbox.size.y) * growFactor);
        }
        // inverted_clip is the regular clipping path
        const invertedClip = currentClippingPath.vertices;
        // construct an inverted clipping path
        const invertedClipCompare = getInvertedClipCompareVertices(bbox, invertedClip);
        // set inverted_clip_compare as regular clipping path
        this.setBlockClippingPath(invertedClipCompare);
        this._setInvertedClippingPath(invertedClip, invertedClipCompare);
    }
    _detectBlockExtents() {
        const insert = this._insert;
        const doc = insert.doc;
        if (doc === null)
            throw new Error("valid DXF document required");
        const noVertices = [];
        const block = doc.blocks.get(insert.dxf.name);
        if (block === null)
            return noVertices;
        const box = bboxExtents(block, { fast: true });
        if (!box.hasData)
            return noVertices;
        return [new Vec2(box.extmin), new Vec2(box.extmax)];
    }
    _setInvertedClippingPath(clipVertices, compareVertices) {
        const spatialFilter = this._spatialFilter;
        if (!(spatialFilter instanceof SpatialFilter)) {
            throw new Error("assert isinstance(spatial_filter, SpatialFilter)");
        }
        let xrec = getRoundtripXrecord(spatialFilter);
        if (xrec === null) {
            xrec = newRoundtripXrecord(spatialFilter);
        }
        const clipTags = new Tags(Array.from(clipVertices, (v) => dxftag(10, new Vec3(v))));
        const compareTags = new Tags(Array.from(compareVertices, (v) => dxftag(10, new Vec3(v))));
        xrec.setSection(ACAD_INVERTEDCLIP_ROUNDTRIP, clipTags);
        xrec.setSection(ACAD_INVERTEDCLIP_ROUNDTRIP_COMPARE, compareTags);
    }
    /**
     * Delete the clipping path. The clipping path doesn't have to exist.
     *
     * This method does not discard the extension dictionary of the base entity,
     * even when it's empty.
     */
    discardClippingPath() {
        if (!(this._spatialFilter instanceof SpatialFilter)) {
            return;
        }
        const xdict = this._insert.getExtensionDict();
        xdict.discard(ACAD_FILTER);
        const entitydb = this._insert.doc.entitydb;
        entitydb.deleteEntity(this._spatialFilter);
        this._spatialFilter = null;
    }
    _discardInvertedClip() {
        if (this._spatialFilter instanceof SpatialFilter) {
            this._spatialFilter.discardExtensionDict();
        }
    }
    /** Discard the extension dictionary of the base entity when empty. */
    cleanup() {
        this._insert.discardEmptyExtensionDict();
    }
}
/**
 * Returns the path vertices for the smallest rectangular boundary around the
 * given vertices.
 */
function rectPath(vertices) {
    return new BoundingBox2d(vertices).rectVertices();
}
function getInvertedClipCompareVertices(bbox, hole) {
    // AutoCAD does not accept these paths; the geometry of the inverted clipping
    // path is the problem, not the DXF structure.
    if (bbox.extmax === undefined || bbox.extmin === undefined) {
        throw new Error("assert bbox has data");
    }
    return makeInvertedClippingPolygon([...hole], bbox);
}
/**
 * Returns the underlaying SPATIAL_FILTER entity if the given `entity` has a
 * clipping path and returns `null` otherwise.
 */
export function getSpatialFilter(entity) {
    let xdict;
    try {
        xdict = entity.getExtensionDict();
    }
    catch {
        return null;
    }
    const acadFilter = xdict.get(ACAD_FILTER);
    if (!(acadFilter instanceof Dictionary)) {
        return null;
    }
    const acadSpatialFilter = acadFilter.get(SPATIAL);
    if (acadSpatialFilter instanceof SpatialFilter) {
        return acadSpatialFilter;
    }
    return null;
}
/**
 * Creates the extension dict, the sub-dictionary ACAD_FILTER and the
 * SPATIAL_FILTER entity if not exist.
 */
export function newSpatialFilter(entity) {
    const doc = entity.doc;
    if (doc === null) {
        throw new DXFTypeError("Cannot add new clipping path to virtual entity.");
    }
    let xdict;
    try {
        xdict = entity.getExtensionDict();
    }
    catch {
        xdict = entity.newExtensionDict();
    }
    const acadFilterDict = xdict.dictionary.getRequiredDict(ACAD_FILTER, true);
    let spatialFilter = acadFilterDict.get(SPATIAL);
    if (!(spatialFilter instanceof SpatialFilter)) {
        spatialFilter = doc.objects.addDxfObjectWithReactor("SPATIAL_FILTER", { owner: acadFilterDict.dxf.handle });
        acadFilterDict.add(SPATIAL, spatialFilter);
    }
    if (!(spatialFilter instanceof SpatialFilter)) {
        throw new Error("assert isinstance(spatial_filter, SpatialFilter)");
    }
    return spatialFilter;
}
export function newRoundtripXrecord(spatialFilter) {
    let xdict;
    try {
        xdict = spatialFilter.getExtensionDict();
    }
    catch {
        xdict = spatialFilter.newExtensionDict();
    }
    let xrec = xdict.get(ACAD_XREC_ROUNDTRIP);
    if (xrec === null || xrec === undefined) {
        xrec = xdict.addXrecord(ACAD_XREC_ROUNDTRIP);
        xrec.setReactors([xdict.handle]);
    }
    if (!(xrec instanceof XRecord)) {
        throw new Error("assert isinstance(xrec, XRecord)");
    }
    return new RoundtripXRecord(xrec);
}
export function getRoundtripXrecord(spatialFilter) {
    if (spatialFilter === null) {
        return null;
    }
    let xdict;
    try {
        xdict = spatialFilter.getExtensionDict();
    }
    catch {
        return null;
    }
    const xrecord = xdict.get(ACAD_XREC_ROUNDTRIP);
    if (xrecord instanceof XRecord) {
        return new RoundtripXRecord(xrecord);
    }
    return null;
}
export function getRoundtripVertices(xrec, sectionName, m) {
    const tags = xrec.getSection(sectionName);
    const vertices = m.transformVertices((function* () {
        for (const t of tags)
            yield new Vec3(t.value);
    })());
    return Vec2.tuple(vertices);
}
export function bboxArea(vertices) {
    const bbox = new BoundingBox2d(vertices);
    if (bbox.hasData) {
        const size = bbox.size;
        return size.x * size.y;
    }
    return 0.0;
}
