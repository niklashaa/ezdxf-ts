// Port of upstream/src/ezdxf/r12strict.py
// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
import * as const_ from "./lldxf/const.js";
import { dxftag } from "./lldxf/types.js";
import { isGraphicEntity } from "./entities/index.js";
// PORT: Python `string.ascii_uppercase + string.digits`.
const ASCII_UPPERCASE = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
/** Apply all DXF R12 requirements, so Autodesk products will load the document. */
export function makeAcadCompatible(doc) {
    if (doc.dxfversion !== const_.DXF12) {
        throw new const_.DXFVersionError(`expected DXF document version R12, got: ${doc.acadRelease}`);
    }
    clean(doc);
    translateNames(doc);
}
/**
 * Translate table and block names into strict DXF R12 names.
 *
 * ACAD Releases upto 14 limit names to 31 characters in length and all names are
 * uppercase. Names can include the letters A to Z, the numerals 0 to 9, and the
 * special characters dollar sign ($), underscore (_), hyphen (-) and the
 * asterisk (*) as first character for special names like anonymous blocks.
 *
 * .. note:: This is a destructive process and modifies the internals of the DXF
 * document.
 */
export function translateNames(doc) {
    if (doc.dxfversion !== const_.DXF12) {
        throw new const_.DXFVersionError(`expected DXF document version R12, got: ${doc.acadRelease}`);
    }
    new _R12StrictRename(doc).execute();
}
/** Removes all features that are not supported for DXF R12 by Autodesk products. */
export function clean(doc) {
    if (doc.dxfversion !== const_.DXF12) {
        throw new const_.DXFVersionError(`expected DXF document version R12, got: ${doc.acadRelease}`);
    }
    _removeTableXdata(doc.appids);
    _removeTableXdata(doc.linetypes);
    _removeTableXdata(doc.layers);
    _removeTableXdata(doc.styles);
    _removeTableXdata(doc.dimstyles);
    _removeTableXdata(doc.ucs);
    _removeTableXdata(doc.views);
    _removeTableXdata(doc.viewports);
    _removeLegacyBlocks(doc);
}
/** Autodesk products do not accept XDATA in table entries for DXF R12. */
function _removeTableXdata(table) {
    for (const entry of [...table]) {
        entry.xdata = undefined;
    }
}
/**
 * Due to bad conversion some DXF files contain after loading the blocks
 * "$MODEL_SPACE" and "$PAPER_SPACE". This function removes these empty blocks,
 * because they will clash with the translated layout names of "*Model_Space" and
 * "*Paper_Space".
 */
function _removeLegacyBlocks(doc) {
    for (const name of ["$MODEL_SPACE", "$PAPER_SPACE"]) {
        try {
            doc.blocks.deleteBlock(name, { safe: false });
        }
        catch (err) {
            if (!(err instanceof const_.DXFKeyError))
                throw err;
        }
    }
}
/**
 * Translate table and block names into strict DXF R12 names.
 *
 * ACAD Releases upto 14 limit names to 31 characters in length and all names are
 * uppercase. Names can include the letters A to Z, the numerals 0 to 9, and the
 * special characters dollar sign ($), underscore (_), hyphen (-) and the
 * asterisk (*) as first character for special names like anonymous blocks.
 */
export class R12NameTranslator {
    static VALID_R12_NAME_CHARS = new Set((ASCII_UPPERCASE + DIGITS + "$_-").split(""));
    translatedNames = new Map();
    usedR12Names = new Set();
    reset() {
        this.translatedNames.clear();
        this.usedR12Names.clear();
    }
    translate(name) {
        name = name.toUpperCase();
        let r12Name = this.translatedNames.get(name);
        if (r12Name === undefined) {
            r12Name = R12NameTranslator._nameSanitizer(name, R12NameTranslator.VALID_R12_NAME_CHARS);
            r12Name = this._getUniqueR12Name(r12Name);
            this.translatedNames.set(name, r12Name);
        }
        return r12Name;
    }
    _getUniqueR12Name(name) {
        const name0 = name;
        let counter = 0;
        while (this.usedR12Names.has(name)) {
            const ext = String(counter);
            name = name0.slice(0, 31 - ext.length) + ext;
            counter += 1;
        }
        this.usedR12Names.add(name);
        return name;
    }
    static _nameSanitizer(name, validChars) {
        // `name` has to be upper case!
        if (!name) {
            return "";
        }
        const newName = Array.from(name.slice(0, 31))
            .map((char) => (validChars.has(char) ? char : "_"))
            .join("");
        // special names like anonymous blocks or the "*ACTIVE" viewport config
        if (name[0] === "*") {
            return "*" + newName.slice(1, 31);
        }
        else {
            return newName;
        }
    }
}
const COMMON_ATTRIBS = ["layer", "linetype", "style", "tag", "name", "dimstyle"];
const DIMSTYLE_ATTRIBS = ["dimblk", "dimblk1", "dimblk2"];
const LAYER_ATTRIBS = ["linetype"];
const BLOCK_ATTRIBS = ["layer"];
class _R12StrictRename {
    doc;
    translator;
    constructor(doc) {
        // assert doc.dxfversion == const.DXF12, "expected DXF version R12"
        this.doc = doc;
        this.translator = new R12NameTranslator();
    }
    execute() {
        this.processTables();
        this.processHeaderVars();
        this.processEntities();
    }
    processTables() {
        const tables = this.doc.tables;
        this.renameTableEntries(tables.appids);
        this.renameTableEntries(tables.linetypes);
        this.renameTableEntries(tables.layers);
        this.processTableEntries(tables.layers, LAYER_ATTRIBS);
        this.renameTableEntries(tables.styles);
        this.renameTableEntries(tables.dimstyles);
        this.processTableEntries(tables.dimstyles, DIMSTYLE_ATTRIBS);
        this.renameTableEntries(tables.ucs);
        this.renameTableEntries(tables.views);
        this.renameVports();
        this.renameBlockLayouts();
        this.processBlocks();
    }
    renameTableEntries(table) {
        const translate = (n) => this.translator.translate(n);
        for (const entry of [...table]) {
            const name = entry.dxf.get("name");
            entry.dxf.set("name", translate(name));
            table.replace(name, entry);
            // XDATA for table entries is not accepted by Autodesk products for R12,
            // but for consistency a translation is applied
            if (entry.xdata) {
                this.translateXdata(entry.xdata);
            }
        }
    }
    renameVports() {
        const translate = (n) => this.translator.translate(n);
        const configs = [
            ...this.doc.viewports.entries.values(),
        ];
        for (const config of configs) {
            if (!config || config.length === 0) {
                // multiple entries in a sequence
                continue;
            }
            const oldName = config[0].dxf.get("name");
            const newName = translate(oldName);
            for (const entry of config) {
                entry.dxf.set("name", newName);
            }
            this.doc.viewports.replace(oldName, config);
        }
    }
    processTableEntries(table, attributeNames) {
        for (const entry of table) {
            this.translateEntityAttributes(entry, attributeNames);
        }
    }
    renameBlockLayouts() {
        const translate = (n) => this.translator.translate(n);
        const blocks = this.doc.blocks;
        for (const name of [...blocks.blockNames()]) {
            blocks.renameBlock(name, translate(name));
        }
    }
    processBlocks() {
        for (const blockRecord of this.doc.block_records) {
            const block = blockRecord.block;
            if (block == null)
                continue;
            this.translateEntityAttributes(block, BLOCK_ATTRIBS);
            if (block.xdata) {
                this.translateXdata(block.xdata);
            }
        }
    }
    processHeaderVars() {
        const header = this.doc.header;
        const translate = (n) => this.translator.translate(n);
        for (const key of [
            "$CELTYPE",
            "$CLAYER",
            "$DIMBLK",
            "$DIMBLK1",
            "$DIMBLK2",
            "$DIMSTYLE",
            "$UCSNAME",
            "$PUCSNAME",
            "$TEXTSTYLE",
        ]) {
            const value = header.get(key);
            if (value) {
                header.set(key, translate(value));
            }
        }
    }
    processEntities() {
        for (const entity of this.doc.entitydb.values()) {
            if (!isGraphicEntity(entity)) {
                continue;
            }
            const minVersion = entity.constructor
                .MIN_DXF_VERSION_FOR_EXPORT;
            if (minVersion > const_.DXF12) {
                continue;
            }
            if (entity.xdata) {
                this.translateXdata(entity.xdata);
            }
            this.translateEntityAttributes(entity, COMMON_ATTRIBS);
        }
    }
    translateEntityAttributes(entity, attributeNames) {
        const translate = (n) => this.translator.translate(n);
        for (const attribName of attributeNames) {
            if (!entity.dxf.hasattr(attribName)) {
                continue;
            }
            const name = entity.dxf.get(attribName);
            if (name) {
                entity.dxf.set(attribName, translate(name));
            }
        }
    }
    translateXdata(xdata) {
        const translate = (n) => this.translator.translate(n);
        for (const tags of xdata.data.values()) {
            for (let index = 0; index < tags.length; index++) {
                const tag = tags[index];
                const code = tag.code;
                const value = tag.value;
                // 1001: APPID
                // 1003: layer name
                if (code === 1001 || code === 1003) {
                    tags[index] = dxftag(code, translate(value));
                }
            }
        }
        xdata.updateKeys();
    }
}
