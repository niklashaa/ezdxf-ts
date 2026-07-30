import { Vec3 } from "../math/vector.js";
import type { UVec } from "../math/vector.js";
import type { UCS } from "../math/ucs.js";
import { Polyline } from "../entities/polyline.js";
import type { CreatorInterface } from "../graphicsfactory.js";
export declare class R12Spline {
    control_points: Vec3[];
    degree: number;
    closed: boolean;
    /**
     * @param controlPoints B-spline control frame vertices
     * @param degree degree of B-spline, only 2 and 3 are supported
     * @param closed `true` for a closed curve
     */
    constructor(controlPoints: Iterable<UVec>, degree?: number, closed?: boolean);
    /**
     * Approximate the B-spline by a polyline with `segments` line segments. If
     * `ucs` is given, it transforms the curve into the OCS; the control points
     * are placed in the xy-plane of the UCS.
     *
     * @returns list of OCS vertices as `Vec3`
     */
    approximate(segments?: number, ucs?: UCS | null): Vec3[];
    /**
     * Render the B-spline into `layout` as a 2D `Polyline` entity. Use a `ucs`
     * to place the 2D spline in 3D space, see {@link approximate}.
     */
    render(layout: CreatorInterface, segments?: number, ucs?: UCS | null, dxfattribs?: Record<string, unknown>): Polyline;
}
