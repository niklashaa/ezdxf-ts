// Copyright (c) 2019-2023, Manfred Moitzi
// License: MIT-License
//
// Port of ezdxf/entities/geodata.py — the GEODATA object (georeferencing data)
// and its packed `MeshVertices` array. See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `get_crs` uses Python's `xml.etree.ElementTree`. TS has no bundled XML
//   parser, so a small dependency-free element parser (`parseXml`) reproduces
//   the exact queries used (`findall` on direct children, `.//` descendant
//   search, `find(...).text`, `get(attr)`).
// * `load_coordinate_system_definition` is a Python generator whose trailing
//   assignment (setting `coordinate_system_definition`) only runs once the
//   generator is fully consumed — faithfully reproduced by the TS generator
//   which `load_mesh_data` drains for version > 1 (version 1 never drains it,
//   matching upstream).
import { isNotNullVector, isIntegerBool, isInIntegerRange, isNotZero } from "../lldxf/validator.js";
import { DXFAttr, DXFAttributes, DefSubclass, XType, RETURN_DEFAULT, groupCodeMapping, } from "../lldxf/attributes.js";
import { SUBCLASS_MARKER, DXFStructureError, DXF2010, DXFValueError, InvalidGeoDataException, } from "../lldxf/const.js";
import { VertexArray } from "../lldxf/packedtags.js";
import { NULLVEC, Z_AXIS, Y_AXIS, Vec3, Vec2, Matrix44, } from "../math/index.js";
import { splitMtextString } from "../tools/text.js";
import * as units from "../units.js";
import { base_class } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { registerEntity } from "./factory.js";
import { default_copy, CopyNotSupported } from "./copy.js";
// PORT: `logging.getLogger("ezdxf")` — no-op, no ported test observes log output.
const logger = {
    warning(_msg) { },
};
export const acdb_geo_data = new DefSubclass("AcDbGeoData", {
    // 1 = R2009, but this release has no DXF version, 2 = R2010
    version: new DXFAttr(90, { default: 2 }),
    // Handle to host block table record
    block_record_handle: new DXFAttr(330, { default: "0" }),
    // 0 = unknown, 1 = local grid, 2 = projected grid, 3 = geographic (lat/lon)
    coordinate_type: new DXFAttr(70, {
        default: 3,
        validator: isInIntegerRange(0, 4),
        fixer: RETURN_DEFAULT,
    }),
    // Design point, reference point in WCS coordinates:
    design_point: new DXFAttr(10, { xtype: XType.point3d, default: NULLVEC }),
    // Reference point in coordinate system coordinates (valid only for Local Grid):
    reference_point: new DXFAttr(11, { xtype: XType.point3d, default: NULLVEC }),
    // Horizontal unit scale, converts horizontal design coordinates to meters:
    horizontal_unit_scale: new DXFAttr(40, {
        default: 1,
        validator: isNotZero,
        fixer: RETURN_DEFAULT,
    }),
    horizontal_units: new DXFAttr(91, { default: 1 }),
    // Vertical unit scale, converts vertical design coordinates to meters:
    vertical_unit_scale: new DXFAttr(41, { default: 1 }),
    vertical_units: new DXFAttr(92, { default: 1 }),
    up_direction: new DXFAttr(210, {
        xtype: XType.point3d,
        default: Z_AXIS,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
    // North direction vector (2D). In DXF R2009 group code 12 is used for source
    // mesh points!
    north_direction: new DXFAttr(12, {
        xtype: XType.point2d,
        default: Y_AXIS,
        validator: isNotNullVector,
        fixer: RETURN_DEFAULT,
    }),
    // Scale estimation: 1 = None, 2 = User scale, 3 = Grid scale, 4 = Prismoidal
    scale_estimation_method: new DXFAttr(95, {
        default: 1,
        validator: isInIntegerRange(0, 5),
        fixer: RETURN_DEFAULT,
    }),
    user_scale_factor: new DXFAttr(141, {
        default: 1,
        validator: isNotZero,
        fixer: RETURN_DEFAULT,
    }),
    // Bool flag specifying whether to do sea level correction:
    sea_level_correction: new DXFAttr(294, {
        default: 0,
        validator: isIntegerBool,
        fixer: RETURN_DEFAULT,
    }),
    sea_level_elevation: new DXFAttr(142, { default: 0 }),
    coordinate_projection_radius: new DXFAttr(143, { default: 0 }),
    // 303, 303, ..., 301: Coordinate system definition string
    geo_rss_tag: new DXFAttr(302, { default: "", optional: true }),
    observation_from_tag: new DXFAttr(305, { default: "", optional: true }),
    observation_to_tag: new DXFAttr(306, { default: "", optional: true }),
    observation_coverage_tag: new DXFAttr(307, { default: "", optional: true }),
});
export const acdb_geo_data_group_codes = groupCodeMapping(acdb_geo_data);
export const EPSG_3395 = `<?xml version="1.0" encoding="UTF-16" standalone="no" ?>
<Dictionary version="1.0" xmlns="http://www.osgeo.org/mapguide/coordinatesystem">

<ProjectedCoordinateSystem id="WORLD-MERCATOR">
<Name>WORLD-MERCATOR</Name>
<AdditionalInformation>
<ParameterItem type="CsMap">
<Key>CSQuadrantSimplified</Key>
<IntegerValue>1</IntegerValue>
</ParameterItem>
</AdditionalInformation>
<DomainOfValidity>
<Extent>
<GeographicElement>
<GeographicBoundingBox>
<WestBoundLongitude>-180.75</WestBoundLongitude>
<EastBoundLongitude>180.75</EastBoundLongitude>
<SouthBoundLatitude>-80.75</SouthBoundLatitude>
<NorthBoundLatitude>84.75</NorthBoundLatitude>
</GeographicBoundingBox>
</GeographicElement>
</Extent>
</DomainOfValidity>
<DatumId>WGS84</DatumId>
<Axis uom="Meter">
<CoordinateSystemAxis>
<AxisOrder>1</AxisOrder>
<AxisName>Easting</AxisName>
<AxisAbbreviation>E</AxisAbbreviation>
<AxisDirection>East</AxisDirection>
</CoordinateSystemAxis>
<CoordinateSystemAxis>
<AxisOrder>2</AxisOrder>
<AxisName>Northing</AxisName>
<AxisAbbreviation>N</AxisAbbreviation>
<AxisDirection>North</AxisDirection>
</CoordinateSystemAxis>
</Axis>
<Conversion>
<Projection>
<OperationMethodId>Mercator (variant B)</OperationMethodId>
<ParameterValue><OperationParameterId>Longitude of natural origin</OperationParameterId><Value uom="degree">0</Value></ParameterValue>
<ParameterValue><OperationParameterId>Standard Parallel</OperationParameterId><Value uom="degree">0</Value></ParameterValue>
<ParameterValue><OperationParameterId>Scaling factor for coord differences</OperationParameterId><Value uom="unity">1</Value></ParameterValue>
<ParameterValue><OperationParameterId>False easting</OperationParameterId><Value uom="Meter">0</Value></ParameterValue>
<ParameterValue><OperationParameterId>False northing</OperationParameterId><Value uom="Meter">0</Value></ParameterValue>
</Projection>
</Conversion>
</ProjectedCoordinateSystem>
<Alias id="3395" type="CoordinateSystem">
<ObjectId>WORLD-MERCATOR</ObjectId>
<Namespace>EPSG Code</Namespace>
</Alias>

<GeodeticDatum id="WGS84">
<Name>WGS84</Name>
<PrimeMeridianId>Greenwich</PrimeMeridianId>
<EllipsoidId>WGS84</EllipsoidId>
</GeodeticDatum>
<Alias id="6326" type="Datum">
<ObjectId>WGS84</ObjectId>
<Namespace>EPSG Code</Namespace>
</Alias>

<Ellipsoid id="WGS84">
<Name>WGS84</Name>
<SemiMajorAxis uom="meter">6.37814e+06</SemiMajorAxis>
<SecondDefiningParameter>
<SemiMinorAxis uom="meter">6.35675e+06</SemiMinorAxis>
</SecondDefiningParameter>
</Ellipsoid>
<Alias id="7030" type="Ellipsoid">
<ObjectId>WGS84</ObjectId>
<Namespace>EPSG Code</Namespace>
</Alias>

</Dictionary>
`;
/** Packed mesh vertices (2D points), group codes depend on the GEODATA version. */
export class MeshVertices extends VertexArray {
    static VERTEX_SIZE = 2;
}
export function meshGroupCodes(version) {
    return version < 2 ? [12, 13] : [13, 14];
}
/** DXF GEODATA entity */
export class GeoData extends DXFObject {
    static DXFTYPE = "GEODATA";
    static DXFATTRIBS = new DXFAttributes(base_class, acdb_geo_data);
    static MIN_DXF_VERSION_FOR_EXPORT = DXF2010;
    // coordinate_type const
    static UNKNOWN = 0;
    static LOCAL_GRID = 1;
    static PROJECTED_GRID = 2;
    static GEOGRAPHIC = 3;
    // scale_estimation_method const
    static NONE = 1;
    static USER_SCALE = 2;
    static GRID_SCALE = 3;
    static PRISMOIDEAL = 4;
    sourceVertices;
    targetVertices;
    faces;
    coordinateSystemDefinition;
    constructor() {
        super();
        this.sourceVertices = new MeshVertices();
        this.targetVertices = new MeshVertices();
        this.faces = [];
        this.coordinateSystemDefinition = "";
    }
    copy(_copyStrategy = default_copy) {
        throw new CopyNotSupported(`Copying of ${this.constructor.DXFTYPE} not supported.`);
    }
    loadDxfAttribs(processor) {
        const dxf = super.loadDxfAttribs(processor);
        if (processor) {
            const version = processor.detectImplementationVersion(1, 90, 2);
            let tags = processor.fastLoadDxfattribs(dxf, acdb_geo_data_group_codes, 1, { log: false });
            tags = this.loadCoordinateSystemDefinition(tags);
            if (version > 1) {
                this.loadMeshData(tags, version);
            }
            else {
                // version 1 is not really supported, because the group codes are
                // totally messed up!
                logger.warning("GEODATA version 1 found, perhaps loaded data is incorrect");
                dxf.discard("north_direction"); // group code issue!!!
            }
        }
        return dxf;
    }
    *loadCoordinateSystemDefinition(tags) {
        // 303, 303, 301, Coordinate system definition string, always XML?
        const lines = [];
        for (const tag of tags) {
            if (tag.code === 301 || tag.code === 303) {
                lines.push(tag.value.replaceAll("^J", "\n"));
            }
            else {
                yield tag;
            }
        }
        if (lines.length) {
            this.coordinateSystemDefinition = lines.join("");
        }
    }
    loadMeshData(tags, version = 2) {
        // group codes of version 1 and 2 differ, see DXF reference R2009
        const [src, target] = meshGroupCodes(version);
        const faceIndices = new Set([97, 98, 99]);
        let face = [];
        for (const { code, value } of tags) {
            if (code === src) {
                this.sourceVertices.append(value);
            }
            else if (code === target) {
                this.targetVertices.append(value);
            }
            else if (faceIndices.has(code)) {
                if (code === 97 && face.length) {
                    if (face.length !== 3) {
                        throw new DXFStructureError(`GEODATA face definition error: invalid index count ${face.length}.`);
                    }
                    this.faces.push([...face]);
                    face = [];
                }
                face.push(value);
            }
        }
        if (face.length) {
            // collect last face
            this.faces.push([...face]);
        }
        if (this.sourceVertices.length !== this.targetVertices.length) {
            throw new DXFStructureError("GEODATA mesh definition error: source and target point count does not match.");
        }
    }
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter) {
        super.exportEntity(tagwriter);
        tagwriter.writeTag2(SUBCLASS_MARKER, acdb_geo_data.name);
        if (this.dxf.version < 2) {
            logger.warning("exporting unsupported GEODATA version 1, this may corrupt the DXF file!");
        }
        this.dxf.exportDxfAttribs(tagwriter, [
            "version",
            "block_record_handle",
            "coordinate_type",
            "design_point",
            "reference_point",
            "horizontal_unit_scale",
            "horizontal_units",
            "vertical_unit_scale",
            "vertical_units",
            "up_direction",
            "north_direction",
            "scale_estimation_method",
            "user_scale_factor",
            "sea_level_correction",
            "sea_level_elevation",
            "coordinate_projection_radius",
        ]);
        this.exportCoordinateSystemDefinition(tagwriter);
        this.dxf.exportDxfAttribs(tagwriter, [
            "geo_rss_tag",
            "observation_from_tag",
            "observation_to_tag",
            "observation_coverage_tag",
        ]);
        this.exportMeshData(tagwriter);
    }
    exportMeshData(tagwriter) {
        if (this.sourceVertices.length !== this.targetVertices.length) {
            throw new DXFStructureError("GEODATA mesh definition error: source and target point count does not match.");
        }
        const [src, target] = meshGroupCodes(this.dxf.version);
        tagwriter.writeTag2(93, this.sourceVertices.length);
        const sources = [...this.sourceVertices];
        const targets = [...this.targetVertices];
        for (let i = 0; i < sources.length; i++) {
            tagwriter.writeVertex(src, sources[i]);
            tagwriter.writeVertex(target, targets[i]);
        }
        tagwriter.writeTag2(96, this.faces.length);
        for (const face of this.faces) {
            if (face.length !== 3) {
                throw new DXFStructureError(`GEODATA face definition error: invalid index count ${face.length}.`);
            }
            const [f1, f2, f3] = face;
            tagwriter.writeTag2(97, f1);
            tagwriter.writeTag2(98, f2);
            tagwriter.writeTag2(99, f3);
        }
    }
    exportCoordinateSystemDefinition(tagwriter) {
        const text = this.coordinateSystemDefinition.replaceAll("\n", "^J");
        const chunks = splitMtextString(text, 255);
        if (chunks.length === 0) {
            chunks.push("");
        }
        while (chunks.length > 1) {
            tagwriter.writeTag2(303, chunks.shift());
        }
        tagwriter.writeTag2(301, chunks[0]);
    }
    decodedUnits() {
        return [
            units.decode(this.dxf.horizontal_units),
            units.decode(this.dxf.vertical_units),
        ];
    }
    /**
     * Returns the EPSG index and axis-ordering; axis-ordering is `true` if the
     * first axis is labeled "E" or "W" and `false` if "N" or "S".
     *
     * @throws {InvalidGeoDataException} for invalid or unknown XML data
     */
    getCrs() {
        let root;
        try {
            // Remove namespaces so that tags can be searched without prefixing:
            const definition = removeXmlNamespaces(this.coordinateSystemDefinition);
            root = parseXml(definition);
        }
        catch {
            throw new InvalidGeoDataException("failed to parse coordinate_system_definition as xml");
        }
        let crs = null;
        for (const alias of xmlFindAll(root, "Alias")) {
            const namespace = xmlFind(alias, "Namespace")?.text ?? "";
            if (alias.attrs["type"] === "CoordinateSystem" && namespace === "EPSG Code") {
                const idValue = alias.attrs["id"] ?? "";
                const parsed = parseIntStrict(idValue);
                if (parsed === null) {
                    throw new InvalidGeoDataException(`invalid epsg number: ${idValue}`);
                }
                crs = parsed;
                break;
            }
        }
        let xyOrdering = null;
        for (const axis of xmlFindAllDescendants(root, "CoordinateSystemAxis")) {
            const axisOrder = xmlFind(axis, "AxisOrder")?.text ?? "";
            if (axisOrder === "1") {
                const firstAxisEl = xmlFind(axis, "AxisAbbreviation");
                if (firstAxisEl === null || firstAxisEl.text === null) {
                    throw new InvalidGeoDataException("first axis not defined");
                }
                const firstAxis = firstAxisEl.text;
                if (firstAxis === "E" || firstAxis === "W") {
                    xyOrdering = true;
                }
                else if (firstAxis === "N" || firstAxis === "S") {
                    xyOrdering = false;
                }
                else {
                    throw new InvalidGeoDataException(`unknown first axis: ${firstAxis}`);
                }
                break;
            }
        }
        if (crs === null) {
            throw new InvalidGeoDataException("no EPSG code associated with CRS");
        }
        else if (xyOrdering === null) {
            throw new InvalidGeoDataException("could not determine axis ordering");
        }
        else {
            return [crs, xyOrdering];
        }
    }
    /**
     * Returns the transformation matrix and the EPSG index to transform WCS
     * coordinates into CRS coordinates. Supports only "Local Grid" transformation.
     *
     * @throws {InvalidGeoDataException} for untested geodata configurations
     */
    getCrsTransformation(opts = {}) {
        const noChecks = opts.noChecks ?? false;
        const [epsg, xyOrdering] = this.getCrs();
        if (!noChecks) {
            if (this.dxf.coordinate_type !== GeoData.LOCAL_GRID ||
                this.dxf.scale_estimation_method !== GeoData.NONE ||
                !isCloseNum(this.dxf.user_scale_factor, 1.0) ||
                this.dxf.sea_level_correction !== 0 ||
                !isCloseNum(this.dxf.sea_level_elevation, 0) ||
                this.faces.length ||
                !this.dxf.up_direction.isclose(new Vec3(0, 0, 1)) ||
                this.dxf.observation_coverage_tag !== "" ||
                this.dxf.observation_from_tag !== "" ||
                this.dxf.observation_to_tag !== "" ||
                !xyOrdering) {
                throw new InvalidGeoDataException(`Untested geodata configuration: ${JSON.stringify(this.dxf.allExistingDxfAttribs())}.\nYou can try with noChecks=true but the results may be incorrect.`);
            }
        }
        const source = this.dxf.design_point; // in CAD WCS coordinates
        const target = this.dxf.reference_point; // in the CRS of the geodata
        const north = this.dxf.north_direction;
        // -pi/2 because north is at pi/2 so if the given north is at pi/2, no
        // rotation is necessary:
        const theta = -(Math.atan2(north.y, north.x) - Math.PI / 2);
        const transformation = Matrix44.chain(Matrix44.translate(-source.x, -source.y, 0), Matrix44.scale(this.dxf.horizontal_unit_scale, this.dxf.vertical_unit_scale, 1), Matrix44.zRotate(theta), Matrix44.translate(target.x, target.y, 0));
        return [transformation, epsg];
    }
    /**
     * Setup local grid coordinate system similar to `EPSG:3395 World Mercator`.
     * The CRS string is not validated nor interpreted!
     */
    setupLocalGrid(opts) {
        const { designPoint, referencePoint, northDirection = [0, 1], crs = EPSG_3395, } = opts;
        const doc = this.doc;
        if (doc === null) {
            throw new DXFValueError("Valid DXF document required.");
        }
        // PORT: `DrawingLike` (factory.ts) does not surface `units`; read it via a
        // narrowed cast.
        const wcsUnits = doc.units;
        // PORT: upstream bug-for-bug — checks `if units == 0` (the imported module,
        // always truthy) so this branch never triggers; kept faithful.
        const meterFactor = units.METER_FACTOR[wcsUnits];
        if (meterFactor === null || meterFactor === undefined) {
            throw new DXFValueError(`Unsupported document units: ${wcsUnits}`);
        }
        const unitFactor = 1.0 / meterFactor;
        // Default settings:
        this.dxf.up_direction = Z_AXIS;
        this.dxf.observation_coverage_tag = "";
        this.dxf.observation_from_tag = "";
        this.dxf.observation_to_tag = "";
        this.dxf.scale_estimation_method = GeoData.NONE;
        this.dxf.coordinate_type = GeoData.LOCAL_GRID;
        this.dxf.sea_level_correction = 0;
        this.dxf.horizontal_units = wcsUnits;
        // Factor from WCS -> CRS (m), e.g. 0.01 for horizontal_units==5 (cm)
        this.dxf.horizontal_unit_scale = unitFactor;
        this.dxf.vertical_units = wcsUnits;
        this.dxf.vertical_unit_scale = unitFactor;
        // User settings:
        this.dxf.design_point = new Vec3(designPoint);
        this.dxf.reference_point = new Vec3(referencePoint);
        this.dxf.north_direction = new Vec2(northDirection);
        this.coordinateSystemDefinition = String(crs);
    }
}
// PORT: `math.isclose` default (rel_tol=1e-9).
function isCloseNum(a, b, relTol = 1e-9, absTol = 0) {
    if (a === b)
        return true;
    return Math.abs(a - b) <= Math.max(relTol * Math.max(Math.abs(a), Math.abs(b)), absTol);
}
// PORT: `int(str)` — strict integer parse, returns null on failure (ValueError).
function parseIntStrict(s) {
    const trimmed = s.trim();
    if (!/^[+-]?\d+$/.test(trimmed))
        return null;
    return Number.parseInt(trimmed, 10);
}
// PORT: `re.sub('xmlns="[^"]*"', "", xml_string)`.
function removeXmlNamespaces(xmlString) {
    return xmlString.replace(/xmlns="[^"]*"/g, "");
}
function parseXml(source) {
    let i = 0;
    const n = source.length;
    function skipProlog() {
        // skip <?xml ...?>, <!-- --> comments and <!DOCTYPE ...> at top level
        for (;;) {
            while (i < n && source[i] !== "<")
                i++;
            if (i >= n)
                return;
            if (source.startsWith("<?", i)) {
                const end = source.indexOf("?>", i);
                if (end === -1)
                    throw new Error("malformed processing instruction");
                i = end + 2;
            }
            else if (source.startsWith("<!--", i)) {
                const end = source.indexOf("-->", i);
                if (end === -1)
                    throw new Error("malformed comment");
                i = end + 3;
            }
            else if (source.startsWith("<!", i)) {
                const end = source.indexOf(">", i);
                if (end === -1)
                    throw new Error("malformed declaration");
                i = end + 1;
            }
            else {
                return;
            }
        }
    }
    function parseElement() {
        if (source[i] !== "<")
            throw new Error("expected '<'");
        i++; // consume '<'
        const nameStart = i;
        while (i < n && !/[\s/>]/.test(source[i]))
            i++;
        const tag = source.slice(nameStart, i);
        if (!tag)
            throw new Error("empty tag name");
        const attrs = {};
        // parse attributes
        for (;;) {
            while (i < n && /\s/.test(source[i]))
                i++;
            if (i >= n)
                throw new Error("unexpected end of input in tag");
            if (source[i] === "/") {
                // self-closing
                i++;
                if (source[i] !== ">")
                    throw new Error("malformed self-closing tag");
                i++;
                return { tag, attrs, children: [], text: null };
            }
            if (source[i] === ">") {
                i++;
                break;
            }
            // attribute name
            const attrStart = i;
            while (i < n && !/[\s=/>]/.test(source[i]))
                i++;
            const attrName = source.slice(attrStart, i);
            while (i < n && /\s/.test(source[i]))
                i++;
            if (source[i] !== "=")
                throw new Error("malformed attribute");
            i++; // consume '='
            while (i < n && /\s/.test(source[i]))
                i++;
            const quote = source[i];
            if (quote !== '"' && quote !== "'")
                throw new Error("unquoted attribute");
            i++;
            const valStart = i;
            while (i < n && source[i] !== quote)
                i++;
            attrs[attrName] = source.slice(valStart, i);
            i++; // consume closing quote
        }
        // parse content: text and child elements until matching close tag
        const children = [];
        let text = null;
        let firstText = "";
        let seenChild = false;
        for (;;) {
            const contentStart = i;
            while (i < n && source[i] !== "<")
                i++;
            const chunk = source.slice(contentStart, i);
            if (!seenChild && children.length === 0) {
                firstText += chunk;
            }
            if (i >= n)
                throw new Error("unexpected end of input");
            if (source.startsWith("</", i)) {
                i += 2;
                const closeStart = i;
                while (i < n && source[i] !== ">")
                    i++;
                const closeName = source.slice(closeStart, i).trim();
                if (closeName !== tag)
                    throw new Error(`mismatched close tag: ${closeName}`);
                i++; // consume '>'
                break;
            }
            else if (source.startsWith("<!--", i)) {
                const end = source.indexOf("-->", i);
                if (end === -1)
                    throw new Error("malformed comment");
                i = end + 3;
            }
            else {
                children.push(parseElement());
                seenChild = true;
            }
        }
        // ElementTree `.text` is the text before the first child (or all text for a
        // leaf); empty string becomes an empty-but-present value.
        text = firstText === "" ? (children.length ? null : "") : firstText.trim();
        return { tag, attrs, children, text };
    }
    skipProlog();
    if (i >= n)
        throw new Error("no root element");
    return parseElement();
}
function xmlFindAll(el, tag) {
    return el.children.filter((c) => c.tag === tag);
}
function xmlFind(el, tag) {
    for (const c of el.children) {
        if (c.tag === tag)
            return c;
    }
    return null;
}
function xmlFindAllDescendants(el, tag) {
    const result = [];
    const walk = (node) => {
        for (const c of node.children) {
            if (c.tag === tag)
                result.push(c);
            walk(c);
        }
    };
    walk(el);
    return result;
}
// PORT: `@register_entity` — self-register at module load.
registerEntity(GeoData);
