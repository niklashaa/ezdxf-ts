// Copyright (c) 2020-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/render/leader.py — builds the DXF primitives (LINE / SPLINE /
// arrow INSERT or standard arrows) a LEADER entity is made up of, as virtual
// entities. See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * `leader.override()` returns the real DimStyleOverride object (dimension
//   cluster). It is only reached when the LEADER is bound to a document; the
//   doc-less path (the only one exercised by the ported tests) never touches it.
import { ARROWS } from "./arrows.js";
import * as factory from "../entities/factory.js";
import { BYBLOCK } from "../lldxf/const.js";
import { Vec3, fitPointsToCadCv } from "../math/index.js";
function blocksContain(doc, name) {
    const blocks = doc.blocks;
    if (typeof blocks.contains === "function")
        return blocks.contains(name);
    if (typeof blocks.has === "function")
        return blocks.has(name);
    return false;
}
/**
 * Yields the DXF primitives (LINE / SPLINE / arrow entities) the LEADER entity is
 * built up as virtual entities.
 *
 * Source: https://atlight.github.io/formats/dxf-leader.html
 */
export function* virtualEntities(leader) {
    if (leader.dxftype() !== "LEADER") {
        throw new Error("LEADER entity required");
    }
    const vertices = Vec3.list(leader.vertices); // WCS
    if (vertices.length < 2) {
        // This LEADER entities should be removed by the auditor if loaded or ignored
        // at exporting, if created by an ezdxf-user (log).
        throw new Error("More than 1 vertex required.");
    }
    const dxf = leader.dxf;
    const doc = leader.doc;
    // Some default values depend on the measurement system
    // 0/1 = imperial/metric
    const measurement = doc ? doc.header.get("$MEASUREMENT", 0) : 0;
    // Set default styling attributes values:
    let dimtad = 1;
    let dimgap = measurement ? 0.625 : 0.0625;
    let dimscale = 1.0;
    let dimclrd = dxf.color;
    let dimltype = dxf.linetype;
    let dimlwd = dxf.lineweight;
    let override = null;
    if (doc) {
        // get styling attributes from associated DIMSTYLE and/or XDATA override
        override = leader.override();
        dimtad = override.get("dimtad", dimtad);
        dimgap = override.get("dimgap", dimgap);
        dimscale = override.get("dimscale", dimscale);
        if (dimscale === 0.0) {
            // special but unknown meaning
            dimscale = 1.0;
        }
        dimclrd = override.get("dimclrd", dimclrd);
        dimltype = override.get("dimltype", dimltype);
        dimlwd = override.get("dimlwd", dimlwd);
    }
    const textWidth = dxf.text_width;
    let hookLineVector = new Vec3(dxf.horizontal_direction);
    const hasTextAnnotation = dxf.annotation_type === 0;
    if (hasTextAnnotation && dxf.has_hookline) {
        if (dxf.hookline_direction === 1) {
            hookLineVector = hookLineVector.negate();
        }
        if (dimtad !== 0 && textWidth > 0) {
            const hookLine = hookLineVector.mul(dimgap * dimscale + textWidth);
            vertices.push(vertices[vertices.length - 1].add(hookLine));
        }
    }
    const dxfattribs = leader.graphicProperties();
    dxfattribs["color"] = dimclrd;
    dxfattribs["linetype"] = dimltype;
    dxfattribs["lineweight"] = dimlwd;
    if (dxfattribs["color"] === BYBLOCK) {
        dxfattribs["color"] = dxf.block_color;
    }
    if (dxf.path_type === 1) {
        // Spline
        const startTangent = vertices[1].sub(vertices[0]);
        const endTangent = vertices[vertices.length - 1].sub(vertices[vertices.length - 2]);
        const bspline = fitPointsToCadCv(vertices, [startTangent, endTangent]);
        const spline = factory.new("SPLINE", undefined, doc);
        spline.applyConstructionTool(bspline);
        yield spline;
    }
    else {
        const attribs = { ...dxfattribs };
        let prev = vertices[0];
        for (const vertex of vertices.slice(1)) {
            attribs["start"] = prev;
            attribs["end"] = vertex;
            yield factory.new("LINE", attribs, doc);
            prev = vertex;
        }
    }
    if (dxf.has_arrowhead && override) {
        const arrowName = override.get("dimldrblk", "");
        if (arrowName === null) {
            return;
        }
        const size = override.get("dimasz", measurement ? 2.5 : 0.1875) * dimscale;
        const rotation = vertices[0].sub(vertices[1]).angleDeg;
        if (doc && blocksContain(doc, arrowName)) {
            Object.assign(dxfattribs, {
                name: arrowName,
                insert: vertices[0],
                rotation,
                xscale: size,
                yscale: size,
                zscale: size,
            });
            // create a virtual block reference
            const insert = factory.new("INSERT", dxfattribs, doc);
            yield* insert.virtualEntities();
        }
        else {
            // render standard arrows
            yield* ARROWS.virtualEntities(arrowName, vertices[0], size, rotation, dxfattribs);
        }
    }
}
