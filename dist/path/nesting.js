/**
 * Returns a recursive polygon structure from iterable `paths`, uses 2D bounding
 * boxes as fast detection objects.
 */
export function makePolygonStructure(paths) {
    function area(item) {
        const size = item.bbox.size;
        return size.x * size.y;
    }
    function separate(exterior, candidates) {
        const holes = [];
        const outside = [];
        for (const candidate of candidates) {
            // Fast inside check:
            if (exterior.inside(candidate.bbox.center)) {
                holes.push(candidate);
            }
            else {
                outside.push(candidate);
            }
        }
        return [holes, outside];
    }
    function polygonStructure(startOutside) {
        const polygons = [];
        let outside = startOutside;
        while (outside.length) {
            const exterior = outside.pop(); // path with the largest area
            // Get holes inside of exterior and returns the remaining paths outside:
            const [holeBoxes, remaining] = separate(exterior.bbox, outside);
            outside = remaining;
            let holes = holeBoxes;
            if (holeBoxes.length) {
                // build nested hole structure: the largest hole could contain the
                // smaller holes, and so on ...
                holes = polygonStructure(holeBoxes);
            }
            polygons.push([exterior, ...holes]);
        }
        return polygons;
    }
    function asNestedPaths(polygons) {
        return polygons.map((polygon) => isBoxStruct(polygon) ? polygon.path : asNestedPaths(polygon));
    }
    const boxedPaths = [];
    for (const path of paths) {
        const bbox = path.bbox();
        if (bbox.hasData) {
            boxedPaths.push({ bbox, path });
        }
    }
    // PORT: Python's list.sort is stable ascending by area; JS sort is stable.
    boxedPaths.sort((a, b) => area(a) - area(b));
    return asNestedPaths(polygonStructure(boxedPaths));
}
function isBoxStruct(value) {
    return (typeof value === "object" &&
        value !== null &&
        "bbox" in value &&
        "path" in value);
}
/**
 * Flatten the nested polygon structure into two lists: the first contains the
 * paths which should be counter-clockwise oriented, the second the paths which
 * should be clockwise oriented. Paths are not converted to this orientation.
 */
export function windingDeconstruction(polygons) {
    const cwPaths = [];
    const ccwPaths = [];
    function deconstruct(polygons_, level) {
        for (const polygon of polygons_) {
            if (Array.isArray(polygon)) {
                deconstruct(polygon, level + 1);
            }
            else {
                // level 0 is the list of polygons
                // level 1 = ccw, 2 = cw, 3 = ccw, 4 = cw, ...
                (level % 2 ? ccwPaths : cwPaths).push(polygon);
            }
        }
    }
    deconstruct(polygons, 0);
    return [ccwPaths, cwPaths];
}
/** Yield a flat representation of the given nested polygons. */
export function* flattenPolygons(polygons) {
    for (const polygon of polygons) {
        if (Array.isArray(polygon)) {
            yield* flattenPolygons(polygon);
        }
        else {
            yield polygon;
        }
    }
}
/** Group separated paths and their inner holes as flat lists. */
export function groupPaths(paths) {
    const polygons = makePolygonStructure(paths);
    return polygons.map((polygon) => [...flattenPolygons([polygon])]);
}
