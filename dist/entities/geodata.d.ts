import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import { VertexArray } from "../lldxf/packedtags.js";
import type { DXFTag } from "../lldxf/types.js";
import { Matrix44, type UVec } from "../math/index.js";
import { SubclassProcessor } from "./dxfentity.js";
import { DXFObject } from "./dxfobj.js";
import { type CopyStrategy } from "./copy.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { DXFNamespace } from "./dxfns.js";
export declare const acdb_geo_data: DefSubclass;
export declare const acdb_geo_data_group_codes: Map<number, string | string[]>;
export declare const EPSG_3395 = "<?xml version=\"1.0\" encoding=\"UTF-16\" standalone=\"no\" ?>\n<Dictionary version=\"1.0\" xmlns=\"http://www.osgeo.org/mapguide/coordinatesystem\">\n\n<ProjectedCoordinateSystem id=\"WORLD-MERCATOR\">\n<Name>WORLD-MERCATOR</Name>\n<AdditionalInformation>\n<ParameterItem type=\"CsMap\">\n<Key>CSQuadrantSimplified</Key>\n<IntegerValue>1</IntegerValue>\n</ParameterItem>\n</AdditionalInformation>\n<DomainOfValidity>\n<Extent>\n<GeographicElement>\n<GeographicBoundingBox>\n<WestBoundLongitude>-180.75</WestBoundLongitude>\n<EastBoundLongitude>180.75</EastBoundLongitude>\n<SouthBoundLatitude>-80.75</SouthBoundLatitude>\n<NorthBoundLatitude>84.75</NorthBoundLatitude>\n</GeographicBoundingBox>\n</GeographicElement>\n</Extent>\n</DomainOfValidity>\n<DatumId>WGS84</DatumId>\n<Axis uom=\"Meter\">\n<CoordinateSystemAxis>\n<AxisOrder>1</AxisOrder>\n<AxisName>Easting</AxisName>\n<AxisAbbreviation>E</AxisAbbreviation>\n<AxisDirection>East</AxisDirection>\n</CoordinateSystemAxis>\n<CoordinateSystemAxis>\n<AxisOrder>2</AxisOrder>\n<AxisName>Northing</AxisName>\n<AxisAbbreviation>N</AxisAbbreviation>\n<AxisDirection>North</AxisDirection>\n</CoordinateSystemAxis>\n</Axis>\n<Conversion>\n<Projection>\n<OperationMethodId>Mercator (variant B)</OperationMethodId>\n<ParameterValue><OperationParameterId>Longitude of natural origin</OperationParameterId><Value uom=\"degree\">0</Value></ParameterValue>\n<ParameterValue><OperationParameterId>Standard Parallel</OperationParameterId><Value uom=\"degree\">0</Value></ParameterValue>\n<ParameterValue><OperationParameterId>Scaling factor for coord differences</OperationParameterId><Value uom=\"unity\">1</Value></ParameterValue>\n<ParameterValue><OperationParameterId>False easting</OperationParameterId><Value uom=\"Meter\">0</Value></ParameterValue>\n<ParameterValue><OperationParameterId>False northing</OperationParameterId><Value uom=\"Meter\">0</Value></ParameterValue>\n</Projection>\n</Conversion>\n</ProjectedCoordinateSystem>\n<Alias id=\"3395\" type=\"CoordinateSystem\">\n<ObjectId>WORLD-MERCATOR</ObjectId>\n<Namespace>EPSG Code</Namespace>\n</Alias>\n\n<GeodeticDatum id=\"WGS84\">\n<Name>WGS84</Name>\n<PrimeMeridianId>Greenwich</PrimeMeridianId>\n<EllipsoidId>WGS84</EllipsoidId>\n</GeodeticDatum>\n<Alias id=\"6326\" type=\"Datum\">\n<ObjectId>WGS84</ObjectId>\n<Namespace>EPSG Code</Namespace>\n</Alias>\n\n<Ellipsoid id=\"WGS84\">\n<Name>WGS84</Name>\n<SemiMajorAxis uom=\"meter\">6.37814e+06</SemiMajorAxis>\n<SecondDefiningParameter>\n<SemiMinorAxis uom=\"meter\">6.35675e+06</SemiMinorAxis>\n</SecondDefiningParameter>\n</Ellipsoid>\n<Alias id=\"7030\" type=\"Ellipsoid\">\n<ObjectId>WGS84</ObjectId>\n<Namespace>EPSG Code</Namespace>\n</Alias>\n\n</Dictionary>\n";
/** Packed mesh vertices (2D points), group codes depend on the GEODATA version. */
export declare class MeshVertices extends VertexArray {
    static VERTEX_SIZE: number;
}
export declare function meshGroupCodes(version: number): [number, number];
/** DXF GEODATA entity */
export declare class GeoData extends DXFObject {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    static MIN_DXF_VERSION_FOR_EXPORT: string;
    static UNKNOWN: number;
    static LOCAL_GRID: number;
    static PROJECTED_GRID: number;
    static GEOGRAPHIC: number;
    static NONE: number;
    static USER_SCALE: number;
    static GRID_SCALE: number;
    static PRISMOIDEAL: number;
    sourceVertices: MeshVertices;
    targetVertices: MeshVertices;
    faces: number[][];
    coordinateSystemDefinition: string;
    constructor();
    copy(_copyStrategy?: CopyStrategy): this;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    loadCoordinateSystemDefinition(tags: Iterable<DXFTag>): IterableIterator<DXFTag>;
    loadMeshData(tags: Iterable<DXFTag>, version?: number): void;
    /** Export entity specific data as DXF tags. */
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportMeshData(tagwriter: AbstractTagWriter): void;
    exportCoordinateSystemDefinition(tagwriter: AbstractTagWriter): void;
    decodedUnits(): [string | null, string | null];
    /**
     * Returns the EPSG index and axis-ordering; axis-ordering is `true` if the
     * first axis is labeled "E" or "W" and `false` if "N" or "S".
     *
     * @throws {InvalidGeoDataException} for invalid or unknown XML data
     */
    getCrs(): [number, boolean];
    /**
     * Returns the transformation matrix and the EPSG index to transform WCS
     * coordinates into CRS coordinates. Supports only "Local Grid" transformation.
     *
     * @throws {InvalidGeoDataException} for untested geodata configurations
     */
    getCrsTransformation(opts?: {
        noChecks?: boolean;
    }): [Matrix44, number];
    /**
     * Setup local grid coordinate system similar to `EPSG:3395 World Mercator`.
     * The CRS string is not validated nor interpreted!
     */
    setupLocalGrid(opts: {
        designPoint: UVec;
        referencePoint: UVec;
        northDirection?: UVec;
        crs?: string;
    }): void;
}
