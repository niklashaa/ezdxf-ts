// Port of upstream/src/ezdxf/addons/drawing/pipeline.py
// Copyright (c) 2023-2024, Manfred Moitzi
// License: MIT License
//
// PORT: upstream masks clipped images with PIL (ImageDraw). Image masking is not
// ported (browser/node has no PIL); the image clipping path in ClippingStage2d
// passes images through unmasked. Images are not exercised by the ported tests.
import { RGB } from "../../colors.js";
import * as bbox from "../../bboxRoot.js";
import * as fonts from "../../fonts/index.js";
import { Vec2, BoundingBox2d, } from "../../math/index.js";
import { makePath } from "../../path/index.js";
import { LineTypeRenderer } from "../../render/linetypes.js";
import { replaceNonPrintableCharacters } from "../../tools/text.js";
import { ClippingPortal, findBestClippingShape, } from "../../tools/clippingPortal.js";
import { Layout } from "../../layouts/layout.js";
import { BkPath2d, BkPoints2d, } from "./backend.js";
import { LinePolicy, TextPolicy, ColorPolicy, Configuration, } from "./config.js";
import { BackendProperties, Filling, } from "./properties.js";
import { UnifiedTextRenderer } from "./unifiedTextRenderer.js";
/**
 * The drawing pipeline separates the frontend from the backend and implements
 * automatic linetype rendering, font rendering, VIEWPORT rendering and
 * foreground color mapping. Organized as concatenated render stages.
 */
export class AbstractPipeline {
    textEngine = new UnifiedTextRenderer();
    defaultFontFace = new fonts.FontFace();
    draw_entities;
}
class RenderStage2d {
    next_stage;
    setConfig(_config) { }
}
/** Render pipeline for 2D backends. */
export class RenderPipeline2d extends AbstractPipeline {
    backend;
    config = new Configuration();
    clippingPortal;
    currentVpScale = 1.0;
    _currentEntityHandle = "";
    _colorMapping = new Map();
    _pipeline;
    constructor(backend) {
        super();
        this.backend = backend;
        try {
            this.defaultFontFace = fonts.fontManager.getFontFace("");
        }
        catch (e) {
            if (!(e instanceof fonts.FontNotFoundError))
                throw e;
            // last resort MonospaceFont which renders only "tofu"
        }
        this.clippingPortal = new ClippingPortal();
        this._pipeline = this.buildRenderPipeline();
    }
    buildRenderPipeline() {
        const backendStage = new BackendStage2d(this.backend, (p) => this.getBackendProperties(p));
        const linetypeStage = new LinetypeStage2d(this.config, () => this.getVpLtypeScale(), backendStage);
        const clippingStage = new ClippingStage2d(this.config, this.clippingPortal, linetypeStage);
        return clippingStage;
    }
    getVpLtypeScale() {
        return 1.0 / Math.max(this.currentVpScale, 0.0001); // max out at 1:10000
    }
    getBackendProperties(properties) {
        let color = this._colorMapping.get(properties.color);
        if (color === undefined) {
            color = applyColorPolicy(properties.color, this.config.colorPolicy, this.config.customFgColor);
            this._colorMapping.set(properties.color, color);
        }
        return new BackendProperties(color, properties.lineweight, properties.layer, properties.pen, this._currentEntityHandle);
    }
    setDrawEntitiesCallback(callback) {
        this.draw_entities = callback;
    }
    setConfig(config) {
        this.backend.configure(config);
        this.config = config;
        let stage = this._pipeline;
        for (;;) {
            stage.setConfig(config);
            if (!(stage instanceof BackendStage2d) && stage.next_stage) {
                stage = stage.next_stage;
            }
            else {
                return;
            }
        }
    }
    setCurrentEntityHandle(handle) {
        this._currentEntityHandle = handle;
    }
    pushClippingShape(shape, transform) {
        this.clippingPortal.push(shape, transform);
    }
    popClippingShape() {
        this.clippingPortal.pop();
    }
    drawViewport(vp, layoutCtx, bboxCache = null) {
        if (vp.doc === null) {
            return;
        }
        let mspLimits;
        try {
            mspLimits = vp.getModelspaceLimits();
        }
        catch {
            return; // modelspace limits not detectable
        }
        if (this.enterViewport(vp)) {
            this.draw_entities(layoutCtx.fromViewport(vp), filterVpEntities(vp.doc.modelspace(), mspLimits, bboxCache));
            this.exitViewport();
        }
    }
    /** Set current viewport, returns `true` for valid viewports. */
    enterViewport(vp) {
        this.currentVpScale = vp.getScale();
        const m = vp.getTransformationMatrix();
        const clippingPath = makePath(vp);
        if (clippingPath.length) {
            let vertices = clippingPath.controlVertices();
            if (clippingPath.hasCurves) {
                const layout = vp.getLayout();
                if (layout instanceof Layout) {
                    const units = layout.dxf.get("plot_paper_units", 1) ?? 1;
                    const maxSagitta = units === 0 ? 1.0 / 254.0 : 0.1;
                    vertices = [...clippingPath.flattening(maxSagitta)];
                }
            }
            const clippingShape = findBestClippingShape(vertices);
            this.clippingPortal.push(clippingShape, m);
            return true;
        }
        return false;
    }
    exitViewport() {
        this.clippingPortal.pop();
        this.currentVpScale = 1.0;
    }
    /** Render text as filled paths. */
    drawText(text, transform, properties, capHeight, dxftype = "TEXT") {
        const textPolicy = this.config.textPolicy;
        const pipeline = this._pipeline;
        if (!text.trim() || textPolicy === TextPolicy.IGNORE) {
            return; // no point rendering empty strings
        }
        text = prepareStringForRendering(text, dxftype);
        let fontFace = properties.font;
        if (fontFace === null) {
            fontFace = this.defaultFontFace;
        }
        let glyphPaths;
        try {
            glyphPaths = this.textEngine.getTextGlyphPaths(text, fontFace, capHeight);
        }
        catch {
            return;
        }
        for (const p of glyphPaths) {
            p.transformInplace(transform);
        }
        const transformedPaths = glyphPaths;
        if (textPolicy === TextPolicy.REPLACE_RECT) {
            const points = [];
            for (const p of transformedPaths) {
                points.push(...p.extents());
            }
            if (points.length < 2) {
                return;
            }
            const rect = BkPath2d.fromVertices(new BoundingBox2d(points).rectVertices());
            pipeline.drawPath(rect, properties);
            return;
        }
        if (textPolicy === TextPolicy.REPLACE_FILL) {
            const points = [];
            for (const p of transformedPaths) {
                points.push(...p.extents());
            }
            if (points.length < 2) {
                return;
            }
            const polygon = new BkPoints2d(new BoundingBox2d(points).rectVertices());
            if (properties.filling === null) {
                properties.filling = new Filling();
            }
            pipeline.drawFilledPolygon(polygon, properties);
            return;
        }
        if (this.textEngine.isStrokeFont(fontFace) ||
            textPolicy === TextPolicy.OUTLINE) {
            for (const textPath of transformedPaths) {
                pipeline.drawPath(textPath, properties);
            }
            return;
        }
        if (properties.filling === null) {
            properties.filling = new Filling();
        }
        pipeline.drawFilledPaths(transformedPaths, properties);
    }
    finalize() {
        this.backend.finalize();
    }
    setBackground(color) {
        this.backend.setBackground(color);
    }
    enterEntity(entity, properties) {
        this.backend.enterEntity(entity, properties);
    }
    exitEntity(entity) {
        this.backend.exitEntity(entity);
    }
    // Enter render pipeline:
    drawPoint(pos, properties) {
        this._pipeline.drawPoint(new Vec2(pos), properties);
    }
    drawLine(start, end, properties) {
        this._pipeline.drawLine(new Vec2(start), new Vec2(end), properties);
    }
    drawSolidLines(lines, properties) {
        this._pipeline.drawSolidLines([...lines].map(([s, e]) => [new Vec2(s), new Vec2(e)]), properties);
    }
    drawPath(path, properties) {
        this._pipeline.drawPath(new BkPath2d(path), properties);
    }
    drawFilledPaths(paths, properties) {
        this._pipeline.drawFilledPaths([...paths].map((p) => new BkPath2d(p)), properties);
    }
    drawFilledPolygon(points, properties) {
        this._pipeline.drawFilledPolygon(new BkPoints2d(points), properties);
    }
    drawImage(imageData, properties) {
        this._pipeline.drawImage(imageData, properties);
    }
}
class ClippingStage2d extends RenderStage2d {
    config;
    clippingPortal;
    next_stage;
    constructor(config, clippingPortal, next_stage) {
        super();
        this.config = config;
        this.clippingPortal = clippingPortal;
        this.next_stage = next_stage;
    }
    setConfig(config) {
        this.config = config;
    }
    drawPoint(pos, properties) {
        if (this.clippingPortal.isActive) {
            const clipped = this.clippingPortal.clipPoint(pos);
            if (clipped === null) {
                return;
            }
            pos = clipped;
        }
        this.next_stage.drawPoint(pos, properties);
    }
    drawLine(start, end, properties) {
        const nextStage = this.next_stage;
        const clippingPortal = this.clippingPortal;
        if (clippingPortal.isActive) {
            for (const segment of clippingPortal.clipLine(start, end)) {
                nextStage.drawLine(segment[0], segment[1], properties);
            }
            return;
        }
        nextStage.drawLine(start, end, properties);
    }
    drawSolidLines(lines, properties) {
        const clippingPortal = this.clippingPortal;
        if (clippingPortal.isActive) {
            const cropped = [];
            for (const [start, end] of lines) {
                cropped.push(...clippingPortal.clipLine(start, end));
            }
            lines = cropped;
        }
        this.next_stage.drawSolidLines(lines, properties);
    }
    drawPath(path, properties) {
        const clippingPortal = this.clippingPortal;
        const nextStage = this.next_stage;
        const maxSagitta = this.config.maxFlatteningDistance;
        if (clippingPortal.isActive) {
            for (const clippedPath of clippingPortal.clipPaths([path], maxSagitta)) {
                nextStage.drawPath(clippedPath, properties);
            }
            return;
        }
        nextStage.drawPath(path, properties);
    }
    drawFilledPaths(paths, properties) {
        const clippingPortal = this.clippingPortal;
        const maxSagitta = this.config.maxFlatteningDistance;
        if (clippingPortal.isActive) {
            paths = clippingPortal.clipFilledPaths(paths, maxSagitta);
        }
        if (paths.length === 0) {
            return;
        }
        this.next_stage.drawFilledPaths(paths, properties);
    }
    drawFilledPolygon(points, properties) {
        const clippingPortal = this.clippingPortal;
        const nextStage = this.next_stage;
        if (clippingPortal.isActive) {
            for (const clipped of clippingPortal.clipPolygon(points)) {
                if (clipped.length > 0) {
                    nextStage.drawFilledPolygon(clipped, properties);
                }
            }
            return;
        }
        if (points.length > 0) {
            nextStage.drawFilledPolygon(points, properties);
        }
    }
    drawImage(imageData, properties) {
        // PORT: image clipping via PIL is not ported; pass through unmasked.
        this.next_stage.drawImage(imageData, properties);
    }
}
class LinetypeStage2d extends RenderStage2d {
    config;
    getLtypeScale;
    next_stage;
    solidLinesOnly = false;
    patternCache = new Map();
    constructor(config, getLtypeScale, next_stage) {
        super();
        this.config = config;
        this.getLtypeScale = getLtypeScale;
        this.next_stage = next_stage;
        this.setConfig(config);
    }
    setConfig(config) {
        this.config = config;
        this.solidLinesOnly = config.linePolicy === LinePolicy.SOLID;
    }
    /** Returns simplified linetype on-off sequence. */
    pattern(properties) {
        const scale = this.solidLinesOnly
            ? 0.0
            : properties.linetypeScale * this.getLtypeScale();
        const key = `${properties.linetypeName} ${scale}`;
        let patternValue = this.patternCache.get(key);
        if (patternValue === undefined) {
            patternValue = this._createPattern(properties, scale);
            this.patternCache.set(key, patternValue);
        }
        return patternValue;
    }
    _createPattern(properties, scale) {
        if (properties.linetypePattern.length < 2) {
            return [];
        }
        const minDashLength = this.config.minDashLength * this.getLtypeScale();
        const pattern = properties.linetypePattern.map((e) => Math.max(e * scale, minDashLength));
        if (pattern.length % 2) {
            pattern.pop();
        }
        return pattern;
    }
    drawPoint(pos, properties) {
        this.next_stage.drawPoint(pos, properties);
    }
    drawLine(start, end, properties) {
        const s = new Vec2(start);
        const e = new Vec2(end);
        const nextStage = this.next_stage;
        if (this.solidLinesOnly || properties.linetypePattern.length < 2) {
            nextStage.drawLine(s, e, properties);
            return;
        }
        const renderer = new LineTypeRenderer(this.pattern(properties));
        nextStage.drawSolidLines([...renderer.lineSegment(s, e)].map(([a, b]) => [new Vec2(a.x, a.y), new Vec2(b.x, b.y)]), properties);
    }
    drawSolidLines(lines, properties) {
        this.next_stage.drawSolidLines(lines, properties);
    }
    drawPath(path, properties) {
        const nextStage = this.next_stage;
        if (this.solidLinesOnly || properties.linetypePattern.length < 2) {
            nextStage.drawPath(path, properties);
            return;
        }
        const renderer = new LineTypeRenderer(this.pattern(properties));
        const vertices = path.flattening(this.config.maxFlatteningDistance, 16);
        nextStage.drawSolidLines([...renderer.lineSegments(vertices)].map(([s, e]) => [new Vec2(s), new Vec2(e)]), properties);
    }
    drawFilledPaths(paths, properties) {
        this.next_stage.drawFilledPaths(paths, properties);
    }
    drawFilledPolygon(points, properties) {
        this.next_stage.drawFilledPolygon(points, properties);
    }
    drawImage(imageData, properties) {
        this.next_stage.drawImage(imageData, properties);
    }
}
/** Send data to the output backend. */
class BackendStage2d extends RenderStage2d {
    backend;
    converter;
    constructor(backend, converter) {
        super();
        this.backend = backend;
        this.converter = converter;
    }
    drawPoint(pos, properties) {
        this.backend.drawPoint(pos, this.converter(properties));
    }
    drawLine(start, end, properties) {
        this.backend.drawLine(start, end, this.converter(properties));
    }
    drawSolidLines(lines, properties) {
        this.backend.drawSolidLines(lines, this.converter(properties));
    }
    drawPath(path, properties) {
        this.backend.drawPath(path, this.converter(properties));
    }
    drawFilledPaths(paths, properties) {
        this.backend.drawFilledPaths(paths, this.converter(properties));
    }
    drawFilledPolygon(points, properties) {
        this.backend.drawFilledPolygon(points, this.converter(properties));
    }
    drawImage(imageData, properties) {
        this.backend.drawImage(imageData, this.converter(properties));
    }
}
export function invertColor(color) {
    const { r, g, b } = RGB.fromHex(color);
    return new RGB(255 - r, 255 - g, 255 - b).toHex();
}
export function swapBw(color) {
    color = color.toLowerCase();
    if (color === "#000000")
        return "#ffffff";
    if (color === "#ffffff")
        return "#000000";
    return color;
}
export function colorToMonochrome(color, scale = 1.0, offset = 0.0) {
    let lum = RGB.fromHex(color).luminance * scale + offset;
    if (lum < 0.0)
        lum = 0.0;
    else if (lum > 1.0)
        lum = 1.0;
    const gray = Math.round(lum * 255);
    return new RGB(gray, gray, gray).toHex();
}
export function applyColorPolicy(color, policy, customColor) {
    let alpha = color.slice(7, 9);
    color = color.slice(0, 7);
    if (policy === ColorPolicy.COLOR_SWAP_BW) {
        color = swapBw(color);
    }
    else if (policy === ColorPolicy.COLOR_NEGATIVE) {
        color = invertColor(color);
    }
    else if (policy === ColorPolicy.MONOCHROME_DARK_BG) {
        color = colorToMonochrome(color, 0.7, 0.3);
    }
    else if (policy === ColorPolicy.MONOCHROME_LIGHT_BG) {
        color = colorToMonochrome(color, 0.7, 0.0);
    }
    else if (policy === ColorPolicy.MONOCHROME) {
        color = colorToMonochrome(color);
    }
    else if (policy === ColorPolicy.BLACK) {
        color = "#000000";
    }
    else if (policy === ColorPolicy.WHITE) {
        color = "#ffffff";
    }
    else if (policy === ColorPolicy.CUSTOM) {
        color = customColor.slice(0, 7);
        alpha = customColor.slice(7, 9);
    }
    return color + alpha;
}
/** Yields all DXF entities that need to be processed by the viewport limits. */
export function* filterVpEntities(msp, limits, bboxCache = null) {
    // WARNING: works only with top-view viewports
    if (bboxCache === null) {
        yield* msp;
        return;
    }
    const [minX, minY, maxX, maxY] = limits;
    const isVisible = (e) => {
        let entityBbox = bboxCache.get(e);
        if (entityBbox === null) {
            entityBbox = bbox.extents([e], { fast: true, cache: bboxCache });
        }
        if (!entityBbox.hasData) {
            return true;
        }
        if (minX >= entityBbox.extmax.x)
            return false;
        if (maxX <= entityBbox.extmin.x)
            return false;
        if (minY >= entityBbox.extmax.y)
            return false;
        if (maxY <= entityBbox.extmin.y)
            return false;
        return true;
    };
    if (!bboxCache.hasData) {
        bbox.extents(msp, { fast: true, cache: bboxCache });
    }
    for (const entity of msp) {
        if (isVisible(entity)) {
            yield entity;
        }
    }
}
export function prepareStringForRendering(text, dxftype) {
    if (text.includes("\n")) {
        throw new Error("not a single line of text");
    }
    if (dxftype === "TEXT" || dxftype === "ATTRIB" || dxftype === "ATTDEF") {
        text = replaceNonPrintableCharacters(text, "?");
        text = text.replace(/\t/g, "?");
    }
    else if (dxftype === "MTEXT") {
        text = replaceNonPrintableCharacters(text, "▯");
        text = text.replace(/\t/g, "        ");
    }
    else {
        throw new TypeError(dxftype);
    }
    return text;
}
