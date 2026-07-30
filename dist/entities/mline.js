// Copyright (c) 2018-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/mline.py — the MLINE / MLINESTYLE subsystem:
// `MLineVertex` (packed line/fill parametrization), the `MLine` graphic entity,
// the `MLineStyleElements` collection, the `MLineStyle` object and the
// `MLineStyleCollection` (OBJECTS-section collection). See CONVENTIONS.md and
// docs/NOTES_PHASE3.md.
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * `line_params` / `fill_params` are `list[Sequence[float]]` in Python (each
//   inner item is a tuple, possibly empty). Modelled as `number[][]`.
// * `count` DXFAttr uses `getter="__len__"` → a real callable `__len__()`
//   method is kept in addition to the `length` getter (like lwpolyline.ts). The
//   `start_location` callback getter maps to the camelCase `startLocation`.
// * `MLineStyleElement` is a Python `namedtuple`; modelled as an immutable class
//   with `.offset/.color/.linetype` fields (value access only — no tuple
//   unpacking; export/iteration read the fields directly).
// * `math.sin(angle) == 0` → Python raises `ZeroDivisionError`; JS division by
//   zero yields `Infinity`, so the zero divisor is guarded explicitly.
// * `register_resources` / `map_resources` target the xref system (phase 6, not
//   exercised by any ported test); typed structurally like image.ts/dimstyle.ts.
// * `MLineStyleCollection` keeps the stub's `(doc: ObjectCollectionDoc)`
//   constructor so document.ts wiring is unchanged; its `createRequiredEntries`
//   now really creates the "Standard" style with two elements.
import { DXFAttr, DXFAttributes, DefSubclass, XType, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { DXF2000, SUBCLASS_MARKER, DXFValueError, DXFKeyError, DXFStructureError, MLINE_TOP, MLINE_ZERO, MLINE_BOTTOM, MLINE_HAS_VERTICES, MLINE_CLOSED, MLINE_SUPPRESS_START_CAPS, MLINE_SUPPRESS_END_CAPS, MLINESTYLE_FILL, MLINESTYLE_MITER, MLINESTYLE_START_SQUARE, MLINESTYLE_START_INNER_ARC, MLINESTYLE_START_ROUND, MLINESTYLE_END_SQUARE, MLINESTYLE_END_INNER_ARC, MLINESTYLE_END_ROUND, } from "../lldxf/const.js";
import { isNotZero, isInIntegerRange, isNotNullVector, isValidAciColor, } from "../lldxf/validator.js";
import { Tags, groupTags } from "../lldxf/tags.js";
import { NULLVEC, X_AXIS, Y_AXIS, Z_AXIS, Vec3, UCS, OCS, } from "../math/index.js";
import { isClose } from "../python.js";
import { AuditError } from "../audit.js";
import { base_class } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { DXFGraphic, acdb_entity } from "./dxfgfx.js";
import { ObjectCollection, } from "./objectcollection.js";
import { default_copy } from "./copy.js";
import * as factory from "./factory.js";
import { virtualEntities as renderMlineVirtualEntities } from "../render/mlineRenderer.js";
import { explodeEntity } from "../explode.js";
// PORT: `logging.getLogger("ezdxf")` — no-op, matching the other ported modules.
const logger = {
    debug(_msg) { },
};
export function* filterCloseVertices(vertices, absTol = 1e-12) {
    let prev = null;
    for (const vertex of vertices) {
        if (prev === null) {
            yield vertex;
            prev = vertex;
        }
        else {
            if (!vertex.isclose(prev, 1e-9, absTol)) {
                yield vertex;
                prev = vertex;
            }
        }
    }
}
export const acdb_mline = new DefSubclass("AcDbMline", {
    style_name: new DXFAttr(2, { default: "Standard" }),
    style_handle: new DXFAttr(340),
    scale_factor: new DXFAttr(40, {
        default: 1,
        validator: isNotZero,
        fixer: RETURN_DEFAULT,
    }),
    // Justification
    // 0 = Top (Right)
    // 1 = Zero (Center)
    // 2 = Bottom (Left)
    justification: new DXFAttr(70, {
        default: 0,
        validator: isInIntegerRange(0, 3),
        fixer: RETURN_DEFAULT,
    }),
    // Flags (bit-coded values):
    // 1 = Has at least one vertex (code 72 is greater than 0)
    // 2 = Closed
    // 4 = Suppress start caps
    // 8 = Suppress end caps
    flags: new DXFAttr(71, { default: 1 }),
    // Number of MLINE vertices
    count: new DXFAttr(72, { xtype: XType.callback, getter: "__len__" }),
    // Number of elements in MLINESTYLE definition
    style_element_count: new DXFAttr(73, { default: 2 }),
    // start location in WCS!
    start_location: new DXFAttr(10, {
        xtype: XType.callback,
        getter: "startLocation",
    }),
    // Normal vector of the entity plane, but all vertices in WCS!
    extrusion: new DXFAttr(210, {
        xtype: XType.point3d,
        default: Z_AXIS,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
    // MLine data:
    // 11: vertex coordinates
    // 12: Direction vector of segment starting at this vertex
    // 13: Direction vector of miter at this vertex
    // 74: Number of parameters for this element
    // 41: Element parameters
    // 75: Number of area fill parameters for this element
    // 42: Area fill parameters
});
export const acdb_mline_group_codes = groupCodeMapping(acdb_mline);
// For information about line- and fill parametrization see comments in class
// MLineVertex().
//
// Ezdxf does not support the creation of line-break (gap) features, but will be
// preserving this data if the MLINE stays unchanged.
export class MLineVertex {
    location = NULLVEC;
    line_direction = X_AXIS;
    miter_direction = Y_AXIS;
    // Line parametrization (74/41): list of float sequences (see upstream for the
    // meaning of miter-offset / line-start-offset / dash / gap).
    line_params = [];
    // Fill parametrization (75/42): list of float sequences.
    fill_params = [];
    copy() {
        const vtx = new MLineVertex();
        vtx.location = this.location;
        vtx.line_direction = this.line_direction;
        vtx.miter_direction = this.miter_direction;
        vtx.line_params = this.line_params.map((p) => [...p]);
        vtx.fill_params = this.fill_params.map((p) => [...p]);
        return vtx;
    }
    static load(tags) {
        const vtx = new MLineVertex();
        let lineParams = [];
        let lineParamsCount = 0;
        let fillParams = [];
        let fillParamsCount = 0;
        for (const { code, value } of tags) {
            if (code === 11) {
                vtx.location = new Vec3(value);
            }
            else if (code === 12) {
                vtx.line_direction = new Vec3(value);
            }
            else if (code === 13) {
                vtx.miter_direction = new Vec3(value);
            }
            else if (code === 74) {
                lineParamsCount = value;
                if (lineParamsCount === 0) {
                    vtx.line_params.push([]);
                }
                else {
                    lineParams = [];
                }
            }
            else if (code === 41) {
                lineParams.push(value);
                lineParamsCount -= 1;
                if (lineParamsCount === 0) {
                    vtx.line_params.push(lineParams);
                    lineParams = [];
                }
            }
            else if (code === 75) {
                fillParamsCount = value;
                if (fillParamsCount === 0) {
                    vtx.fill_params.push([]);
                }
                else {
                    fillParams = [];
                }
            }
            else if (code === 42) {
                fillParams.push(value);
                fillParamsCount -= 1;
                if (fillParamsCount === 0) {
                    vtx.fill_params.push(fillParams);
                    fillParams = [];
                }
            }
        }
        return vtx;
    }
    exportDxf(tagwriter) {
        tagwriter.writeVertex(11, this.location);
        tagwriter.writeVertex(12, this.line_direction);
        tagwriter.writeVertex(13, this.miter_direction);
        const n = Math.min(this.line_params.length, this.fill_params.length);
        for (let i = 0; i < n; i++) {
            const lineParams = this.line_params[i];
            const fillParams = this.fill_params[i];
            tagwriter.writeTag2(74, lineParams.length);
            for (const param of lineParams) {
                tagwriter.writeTag2(41, param);
            }
            tagwriter.writeTag2(75, fillParams.length);
            for (const param of fillParams) {
                tagwriter.writeTag2(42, param);
            }
        }
    }
    static new(start, lineDirection, miterDirection, lineParams = null, fillParams = null) {
        const vtx = new MLineVertex();
        vtx.location = new Vec3(start);
        vtx.line_direction = new Vec3(lineDirection);
        vtx.miter_direction = new Vec3(miterDirection);
        vtx.line_params = [...(lineParams ?? [])].map((p) => [...p]);
        vtx.fill_params = [...(fillParams ?? [])].map((p) => [...p]);
        if (vtx.line_params.length !== vtx.fill_params.length) {
            throw new DXFValueError("Count mismatch of line- and fill parameters");
        }
        return vtx;
    }
    /** Transform MLineVertex by transformation matrix `m` inplace. */
    transform(m) {
        this.location = m.transform(this.location);
        this.line_direction = m.transformDirection(this.line_direction);
        this.miter_direction = m.transformDirection(this.miter_direction);
        return this;
    }
}
/** DXF MLINE entity */
export class MLine extends DXFGraphic {
    static DXFTYPE = "MLINE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_entity, acdb_mline);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
    static TOP = MLINE_TOP;
    static ZERO = MLINE_ZERO;
    static BOTTOM = MLINE_BOTTOM;
    static HAS_VERTICES = MLINE_HAS_VERTICES;
    static CLOSED = MLINE_CLOSED;
    static SUPPRESS_START_CAPS = MLINE_SUPPRESS_START_CAPS;
    static SUPPRESS_END_CAPS = MLINE_SUPPRESS_END_CAPS;
    // Instance aliases so `mline.TOP` (upstream style) works like the class attr.
    TOP = MLINE_TOP;
    ZERO = MLINE_ZERO;
    BOTTOM = MLINE_BOTTOM;
    HAS_VERTICES = MLINE_HAS_VERTICES;
    CLOSED = MLINE_CLOSED;
    SUPPRESS_START_CAPS = MLINE_SUPPRESS_START_CAPS;
    SUPPRESS_END_CAPS = MLINE_SUPPRESS_END_CAPS;
    // The MLINE geometry stored in vertices is the final geometry: scaling factor,
    // justification and MLineStyle settings are already applied. This is why the
    // geometry has to be updated every time a change is applied.
    vertices = [];
    /** PORT: `__len__` — count of MLINE vertices; also the `count` callback. */
    __len__() {
        return this.vertices.length;
    }
    /** Count of MLINE vertices. */
    get length() {
        return this.vertices.length;
    }
    copyData(entity, _copyStrategy = default_copy) {
        entity.vertices = this.vertices.map((v) => v.copy());
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            const tags = processor.fastLoadDxfattribs(dxf, acdb_mline_group_codes, 2, { log: false });
            this.loadVertices(tags);
        }
        return dxf;
    }
    loadVertices(tags) {
        for (const vtags of groupTags(tags, 11)) {
            this.vertices.push(MLineVertex.load(vtags));
        }
    }
    preprocessExport(_tagwriter) {
        // Do not export MLines without vertices
        return this.vertices.length > 1;
    }
    exportEntity(tagwriter) {
        // ezdxf does not export MLINE entities without vertices, see
        // preprocessExport().
        this.setFlagState(MLine.HAS_VERTICES, true);
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_mline.name);
        this.dxf.exportDxfAttribs(tagwriter, Object.keys(acdb_mline.attribs));
        this.exportVertices(tagwriter);
    }
    exportVertices(tagwriter) {
        for (const vertex of this.vertices) {
            vertex.exportDxf(tagwriter);
        }
    }
    /** Register required resources to the resource registry. */
    registerResources(registry) {
        super.registerResources(registry);
        registry.addHandle(this.dxf.style_handle);
    }
    /** Translate resources from self to the copied entity. */
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        let style = mapping.getReferenceOfCopy(this.dxf.style_handle);
        if (!(style instanceof MLineStyle)) {
            const doc = clone.doc;
            style = doc.mline_styles.get("Standard");
        }
        if (style instanceof MLineStyle) {
            clone.dxf.style_handle = style.dxf.handle;
            clone.dxf.style_name = style.dxf.name;
        }
        else {
            clone.dxf.style_handle = "0";
            clone.dxf.style_name = "Standard";
        }
    }
    /**
     * Returns `true` if MLINE is closed. Compatibility interface to
     * {@link Polyline}.
     */
    get isClosed() {
        return this.getFlagState(MLine.CLOSED);
    }
    /**
     * Get/set closed state of MLINE and update geometry accordingly.
     * Compatibility interface to {@link Polyline}.
     */
    close(state = true) {
        state = Boolean(state);
        if (state !== this.isClosed) {
            this.setFlagState(MLine.CLOSED, state);
            this.updateGeometry();
        }
    }
    /** Get start caps state; `true` if start caps are enabled. */
    get startCaps() {
        return !this.getFlagState(MLine.SUPPRESS_START_CAPS);
    }
    set startCaps(value) {
        this.setFlagState(MLine.SUPPRESS_START_CAPS, !Boolean(value));
    }
    /** Get end caps state; `true` if end caps are enabled. */
    get endCaps() {
        return !this.getFlagState(MLine.SUPPRESS_END_CAPS);
    }
    set endCaps(value) {
        this.setFlagState(MLine.SUPPRESS_END_CAPS, !Boolean(value));
    }
    /** Set the scale factor and update geometry accordingly. */
    setScaleFactor(value) {
        value = Number(value);
        if (!isClose(this.dxf.scale_factor, value)) {
            this.dxf.scale_factor = value;
            this.updateGeometry();
        }
    }
    /** Set MLINE justification and update geometry accordingly. */
    setJustification(value) {
        value = Math.trunc(value);
        if (this.dxf.justification !== value) {
            this.dxf.justification = value;
            this.updateGeometry();
        }
    }
    /** Get associated MLINESTYLE. */
    get style() {
        if (this.doc === null) {
            return null;
        }
        const doc = this.doc;
        let style = doc.entitydb.get(this.dxf.style_handle) ?? null;
        if (style === null) {
            style = doc.mline_styles.get(this.dxf.style_name);
        }
        return style;
    }
    /**
     * Set MLINESTYLE by name and update geometry accordingly. The MLINESTYLE
     * definition must exist.
     */
    setStyle(name) {
        if (this.doc === null) {
            logger.debug("Can't change style of unbounded MLINE entity.");
            return;
        }
        const doc = this.doc;
        let style;
        try {
            style = doc.mline_styles.at(name);
        }
        catch (e) {
            if (e instanceof DXFKeyError) {
                throw new DXFValueError(`Undefined MLINE style: ${name}`);
            }
            throw e;
        }
        // Line- and fill parametrization depends on the count of elements; a change
        // in the number of elements triggers a reset of the parametrization:
        const oldStyle = this.style;
        const newElementCount = style.elements.length;
        let reset = false;
        if (oldStyle !== null) {
            // Do not trust the stored "style_element_count" value
            reset = oldStyle.elements.length !== newElementCount;
        }
        this.dxf.style_name = name;
        this.dxf.style_handle = style.dxf.handle;
        this.dxf.style_element_count = newElementCount;
        if (reset) {
            this.updateGeometry();
        }
    }
    /**
     * Returns the start location of the reference line. Callback function for
     * `dxf.start_location`.
     */
    startLocation() {
        if (this.vertices.length) {
            return this.vertices[0].location;
        }
        return NULLVEC;
    }
    /** Returns the vertices of the reference line. */
    getLocations() {
        return this.vertices.map((v) => v.location);
    }
    /**
     * Append multiple vertices to the reference line.
     *
     * It is possible to work with 3D vertices, but all vertices have to be in the
     * same plane and the normal vector of this plane is stored as extrusion
     * vector in the MLINE entity.
     */
    extend(vertices) {
        const newVertices = Vec3.list(vertices);
        if (!newVertices.length) {
            return;
        }
        const allVertices = [];
        if (this.length) {
            allVertices.push(...this.getLocations());
        }
        allVertices.push(...newVertices);
        this.generateGeometry(allVertices);
    }
    /** Regenerate the MLINE geometry based on current settings. */
    updateGeometry() {
        this.generateGeometry(this.getLocations());
    }
    /**
     * Regenerate the MLINE geometry for new reference line defined by `vertices`.
     */
    generateGeometry(vertices) {
        vertices = [...filterCloseVertices(vertices, 1e-6)];
        if (vertices.length === 0) {
            this.clear();
            return;
        }
        else if (vertices.length === 1) {
            this.vertices = [MLineVertex.new(vertices[0], X_AXIS, Y_AXIS)];
            return;
        }
        const style = this.style;
        if (style === null) {
            throw new Error("valid MLINE style required");
        }
        if (style.elements.length === 0) {
            throw new DXFStructureError(`No line elements defined in ${style.toString()}.`);
        }
        const miter = (dir1, dir2) => dir1.add(dir2).mul(0.5).normalize().orthogonal();
        const ucs = UCS.fromZAxisAndPointInXz(vertices[0], this.dxf.extrusion, vertices[1]);
        // Transform given vertices into UCS and project them into the UCS-xy-plane
        // by setting the z-axis to 0:
        vertices = [...ucs.pointsFromWcs(vertices)].map((v) => v.replace(undefined, undefined, 0.0));
        const startAngle = style.dxf.start_angle;
        const endAngle = style.dxf.end_angle;
        const lineDirections = [];
        for (let i = 0; i < vertices.length - 1; i++) {
            lineDirections.push(vertices[i + 1].sub(vertices[i]).normalize());
        }
        let closingMiter;
        let miterDirections;
        if (this.isClosed) {
            lineDirections.push(vertices[0].sub(vertices[vertices.length - 1]).normalize());
            closingMiter = miter(lineDirections[0], lineDirections[lineDirections.length - 1]);
            miterDirections = [closingMiter];
        }
        else {
            closingMiter = null;
            lineDirections.push(lineDirections[lineDirections.length - 1]);
            miterDirections = [lineDirections[0].rotateDeg(startAngle)];
        }
        for (let i = 0; i < lineDirections.length - 1; i++) {
            miterDirections.push(miter(lineDirections[i], lineDirections[i + 1]));
        }
        if (closingMiter === null) {
            miterDirections.pop();
            miterDirections.push(lineDirections[lineDirections.length - 1].rotateDeg(endAngle));
        }
        else {
            miterDirections.push(closingMiter);
        }
        this.vertices = [];
        const n = Math.min(vertices.length, lineDirections.length, miterDirections.length);
        for (let i = 0; i < n; i++) {
            this.vertices.push(MLineVertex.new(vertices[i], lineDirections[i], miterDirections[i]));
        }
        this._updateParametrization();
        // reverse transformation into WCS
        for (const v of this.vertices) {
            v.transform(ucs.matrix);
        }
    }
    _updateParametrization() {
        const scale = this.dxf.scale_factor;
        const style = this.style;
        const justification = this.dxf.justification;
        const offsets = [...style.elements].map((e) => e.offset);
        const minOffset = Math.min(...offsets);
        const maxOffset = Math.max(...offsets);
        let shift = 0;
        if (justification === MLine.TOP) {
            shift = -maxOffset;
        }
        else if (justification === MLine.BOTTOM) {
            shift = -minOffset;
        }
        for (const vertex of this.vertices) {
            const angle = vertex.line_direction.angleBetween(vertex.miter_direction);
            const s = Math.sin(angle);
            const stretch = s === 0 ? 1.0 : scale / s;
            vertex.line_params = [...style.elements].map((element) => [
                (element.offset + shift) * stretch,
                0.0,
            ]);
            vertex.fill_params = [...style.elements].map(() => []);
        }
    }
    /** Remove all MLINE vertices. */
    clear() {
        this.vertices.length = 0;
    }
    /** Remove all dependencies from current document. (internal API) */
    removeDependencies(other = null) {
        if (!this.isAlive) {
            return;
        }
        super.removeDependencies(other);
        this.dxf.style_handle = "0";
        if (other) {
            const style = other.mline_styles.get(this.dxf.style_name);
            if (style) {
                this.dxf.style_handle = style.dxf.handle;
                return;
            }
        }
        this.dxf.style_name = "Standard";
    }
    /** Transform MLINE entity by transformation matrix `m` inplace. */
    transform(m) {
        for (const vertex of this.vertices) {
            vertex.transform(m);
        }
        this.dxf.extrusion = m.transformDirection(this.dxf.extrusion);
        const scale = this.dxf.scale_factor;
        const scaleVec = m.transformDirection(new Vec3(scale, scale, scale));
        if (isClose(scaleVec.x, scaleVec.y, 1e-9, 1e-6) &&
            isClose(scaleVec.y, scaleVec.z, 1e-9, 1e-6)) {
            this.dxf.scale_factor = (scaleVec.x + scaleVec.y + scaleVec.z) / 3; // average error
        }
        // Non-uniform scaling will not be applied to the scale_factor!
        this.updateGeometry();
        this.postTransform(m);
        return this;
    }
    /**
     * Implements the SupportsVirtualEntities protocol. This protocol is for
     * consistent internal usage and does not replace `virtualEntities()`.
     */
    *virtualEntities() {
        for (const e of renderMlineVirtualEntities(this)) {
            e.setSourceOfCopy(this);
            yield e;
        }
    }
    /**
     * Explode the MLINE entity as LINE, ARC and HATCH entities into target
     * layout. Destroys the source entity.
     */
    explode(targetLayout) {
        return explodeEntity(this, targetLayout ?? null);
    }
    /** Validity check. */
    audit(auditor) {
        super.audit(auditor);
        const doc = auditor.doc;
        if (doc == null) {
            return;
        }
        const resetMlineStyle = (name = "Standard") => {
            auditor.fixedError(AuditError.RESET_MLINE_STYLE, `Reset MLINESTYLE to "${name}" in ${this.toString()}.`, this);
            this.dxf.style_name = name;
            const s = doc.mline_styles.get(name);
            this.dxf.style_handle = s.dxf.handle;
        };
        // Audit associated MLINESTYLE name and handle:
        let style = doc.entitydb.get(this.dxf.style_handle) ?? null;
        if (!(style instanceof MLineStyle)) {
            // handle is invalid, get style by name
            style = doc.mline_styles.get(this.dxf.style_name, null);
            if (style === null) {
                resetMlineStyle();
            }
            else {
                // fix MLINESTYLE handle:
                auditor.fixedError(AuditError.INVALID_MLINESTYLE_HANDLE, `Fixed invalid style handle in ${this.toString()}.`, this);
                this.dxf.style_handle = style.dxf.handle;
            }
        }
        else {
            // update MLINESTYLE name silently
            this.dxf.style_name = style.dxf.name;
        }
        // Get current (maybe fixed) MLINESTYLE:
        const currentStyle = this.style;
        if (currentStyle === null) {
            throw new Error("valid MLINE style required");
        }
        // Update style element count silently:
        const elementCount = currentStyle.elements.length;
        this.dxf.style_element_count = elementCount;
        // Audit vertices:
        let invalid = false;
        for (const vertex of this.vertices) {
            if (NULLVEC.isclose(vertex.line_direction)) {
                invalid = true;
                break;
            }
            if (NULLVEC.isclose(vertex.miter_direction)) {
                invalid = true;
                break;
            }
            if (vertex.line_params.length !== elementCount) {
                invalid = true;
                break;
            }
            // Ignore fill parameters.
        }
        if (!invalid) {
            return;
        }
        // Invalid vertices found:
        auditor.fixedError(AuditError.INVALID_MLINE_VERTEX, `Execute geometry update for ${this.toString()}.`, this);
        this.updateGeometry();
    }
    ocs() {
        // WCS entity which supports the "extrusion" attribute in a different way!
        return new OCS();
    }
}
export const acdb_mline_style = new DefSubclass("AcDbMlineStyle", {
    name: new DXFAttr(2, { default: "Standard" }),
    // Flags (bit-coded):
    // 1 = Fill on
    // 2 = Display miters
    // 16 = Start square end (line) cap
    // 32 = Start inner arcs cap
    // 64 = Start round (outer arcs) cap
    // 256 = End square (line) cap
    // 512 = End inner arcs cap
    // 1024 = End round (outer arcs) cap
    flags: new DXFAttr(70, { default: 0 }),
    // Style description (string, 255 characters maximum):
    description: new DXFAttr(3, { default: "" }),
    // Fill color (integer, default = 256):
    fill_color: new DXFAttr(62, {
        default: 256,
        validator: isValidAciColor,
        fixer: RETURN_DEFAULT,
    }),
    // Start angle (real, default is 90 degrees):
    start_angle: new DXFAttr(51, { default: 90 }),
    // End angle (real, default is 90 degrees):
    end_angle: new DXFAttr(52, { default: 90 }),
    // 71: Number of elements
    // 49: Element offset (real, no default)
    // 62: Element color (integer, default = 0)
    // 6:  Element linetype (string, default = BYLAYER)
});
export const acdb_mline_style_group_codes = groupCodeMapping(acdb_mline_style);
/** PORT: Python `namedtuple("MLineStyleElement", "offset color linetype")`. */
export class MLineStyleElement {
    offset;
    color;
    linetype;
    constructor(offset, color, linetype) {
        this.offset = offset;
        this.color = color;
        this.linetype = linetype;
    }
}
export class MLineStyleElements {
    elements = [];
    constructor(tags) {
        if (tags) {
            for (const e of MLineStyleElements.parseTags(tags)) {
                this.elements.push(new MLineStyleElement(e.offset ?? 1.0, e.color ?? 0, e.linetype ?? "BYLAYER"));
            }
        }
    }
    copy() {
        const elements = new MLineStyleElements();
        // new list of immutable data
        elements.elements = [...this.elements];
        return elements;
    }
    /** PORT: `__len__`. */
    get length() {
        return this.elements.length;
    }
    /** PORT: `__getitem__`. */
    at(item) {
        return this.elements[item];
    }
    /** PORT: `__iter__`. */
    *[Symbol.iterator]() {
        yield* this.elements;
    }
    exportDxf(tagwriter) {
        tagwriter.writeTag2(71, this.elements.length);
        for (const { offset, color, linetype } of this.elements) {
            tagwriter.writeTag2(49, offset);
            tagwriter.writeTag2(62, color);
            tagwriter.writeTag2(6, linetype);
        }
    }
    /**
     * Append a new line element.
     *
     * @param offset normal offset from the reference line
     * @param color ACI value
     * @param linetype linetype name
     */
    append(offset, color = 0, linetype = "BYLAYER") {
        this.elements.push(new MLineStyleElement(Number(offset), Math.trunc(color), String(linetype)));
    }
    static *parseTags(tags) {
        let collector = null;
        for (const { code, value } of tags) {
            if (code === 49) {
                if (collector !== null) {
                    yield collector;
                }
                collector = { offset: value };
            }
            else if (code === 62) {
                collector.color = value;
            }
            else if (code === 6) {
                collector.linetype = value;
            }
        }
        if (collector !== null) {
            yield collector;
        }
    }
    orderedIndices() {
        const offsets = this.elements.map((e) => e.offset);
        const sorted = [...offsets].sort((a, b) => a - b);
        return sorted.map((value) => offsets.indexOf(value));
    }
}
/** DXF MLINESTYLE object */
export class MLineStyle extends DXFObject {
    static DXFTYPE = "MLINESTYLE";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_mline_style);
    static FILL = MLINESTYLE_FILL;
    static MITER = MLINESTYLE_MITER;
    static START_SQUARE = MLINESTYLE_START_SQUARE;
    static START_INNER_ARC = MLINESTYLE_START_INNER_ARC;
    static START_ROUND = MLINESTYLE_START_ROUND;
    static END_SQUARE = MLINESTYLE_END_SQUARE;
    static END_INNER_ARC = MLINESTYLE_END_INNER_ARC;
    static END_ROUND = MLINESTYLE_END_ROUND;
    // Instance aliases so `style.FILL` (upstream style) works like the class attr.
    FILL = MLINESTYLE_FILL;
    MITER = MLINESTYLE_MITER;
    START_SQUARE = MLINESTYLE_START_SQUARE;
    START_INNER_ARC = MLINESTYLE_START_INNER_ARC;
    START_ROUND = MLINESTYLE_START_ROUND;
    END_SQUARE = MLINESTYLE_END_SQUARE;
    END_INNER_ARC = MLINESTYLE_END_INNER_ARC;
    END_ROUND = MLINESTYLE_END_ROUND;
    elements = new MLineStyleElements();
    copyData(entity, _copyStrategy = default_copy) {
        entity.elements = this.elements.copy();
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            const tags = processor.subclassByIndex(1);
            if (tags === undefined) {
                throw new DXFStructureError(`missing 'AcDbMLine' subclass in MLINE(#${dxf.handle})`);
            }
            let index71;
            try {
                // Find index of the count tag:
                index71 = tags.tagIndex(71);
            }
            catch (e) {
                if (!(e instanceof DXFValueError))
                    throw e;
                // The count tag does not exist: DXF structure error?
                index71 = -1;
            }
            if (index71 >= 0) {
                this.elements = new MLineStyleElements(new Tags(tags.slice(index71 + 1)));
                // Remove processed tags:
                tags.length = index71;
            }
            processor.fastLoadDxfattribs(dxf, acdb_mline_style_group_codes, tags);
        }
        return dxf;
    }
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_mline_style.name);
        this.dxf.exportDxfAttribs(tagwriter, Object.keys(acdb_mline_style.attribs));
        this.elements.exportDxf(tagwriter);
    }
    /**
     * Update all MLINE entities using this MLINESTYLE. Required if elements were
     * added/removed or an element offset changed.
     */
    updateAll() {
        if (this.doc) {
            const handle = this.dxf.handle;
            const doc = this.doc;
            for (const e of doc.entitydb.values()) {
                if (e.dxftype() === "MLINE") {
                    const mline = e;
                    if (mline.dxf.style_handle === handle) {
                        mline.updateGeometry();
                    }
                }
            }
        }
    }
    orderedIndices() {
        return this.elements.orderedIndices();
    }
    audit(auditor) {
        super.audit(auditor);
        if (this.elements.length === 0) {
            auditor.addError(AuditError.INVALID_MLINESTYLE_ELEMENT_COUNT, `No line elements defined in ${this.toString()}.`, this);
        }
    }
    /** Register required resources to the resource registry. */
    registerResources(registry) {
        super.registerResources(registry);
        for (const element of this.elements) {
            registry.addLinetype(element.linetype);
        }
    }
    /** Translate resources from self to the copied entity. */
    mapResources(clone, mapping) {
        super.mapResources(clone, mapping);
        this.elements.elements = [...this.elements].map((element) => new MLineStyleElement(element.offset, element.color, mapping.getLinetype(element.linetype)));
    }
}
export class MLineStyleCollection extends ObjectCollection {
    constructor(doc) {
        super(doc, "ACAD_MLINESTYLE", "MLINESTYLE");
        this.createRequiredEntries();
    }
    createRequiredEntries() {
        if (!this.has("Standard")) {
            const entity = this.new("Standard");
            entity.elements.append(0.5, 256);
            entity.elements.append(-0.5, 256);
        }
    }
}
// PORT: `@register_entity` — self-register the decorated classes at module load.
factory.registerEntity(MLine);
factory.registerEntity(MLineStyle);
