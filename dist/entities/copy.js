// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/copy.py — the entity copy strategy. See CONVENTIONS.md.
import { DXFError } from "../lldxf/const.js";
import { AppData } from "./appdata.js";
import { XData } from "./xdata.js";
export class CopyNotSupported extends DXFError {
}
// PORT: Python's `logging.WARNING`. Kept as a plain numeric constant so log
// levels round-trip without pulling in a logging framework.
export const LOG_WARNING = 30;
const DEFAULT_COPY_SETTINGS = {
    resetHandles: true,
    copyExtensionDict: true,
    copyXdata: true,
    copyAppdata: true,
    copyReactors: false,
    copyProxyGraphic: true,
    setSourceOfCopy: true,
    ignoreCopyErrorsInLinkedEntities: true,
};
export function makeCopySettings(overrides = {}) {
    return { ...DEFAULT_COPY_SETTINGS, ...overrides };
}
export class CopyStrategy {
    // PORT: upstream `log` is a class attribute shared across all instances.
    static log = [];
    settings;
    constructor(settings) {
        this.settings = settings;
    }
    /**
     * Entity copy for usage in the same document or as virtual entity.
     *
     * This copy is NOT stored in the entity database and does NOT reside in any
     * layout, block, table or objects section!
     */
    copy(entity) {
        const settings = this.settings;
        const clone = new entity.constructor();
        const doc = entity.doc;
        clone.doc = doc;
        clone.dxf = entity.dxf.copy(clone);
        if (settings.resetHandles) {
            clone.dxf.resetHandles();
        }
        if (settings.copyExtensionDict) {
            const xdict = entity.extensionDict;
            if (xdict !== undefined && doc != null && xdict.isAlive) {
                // Error handling of unsupported entities in the extension dictionary is
                // done by the underlying DICTIONARY entity.
                clone.extensionDict = xdict.copy(this);
            }
        }
        if (settings.copyReactors && entity.reactors !== undefined) {
            clone.reactors = entity.reactors.copy();
        }
        if (settings.copyProxyGraphic) {
            clone.proxyGraphic = entity.proxyGraphic; // immutable bytes
        }
        // if appdata contains handles, they are treated as shared resources
        if (settings.copyAppdata) {
            clone.appdata = deepCopyAppData(entity.appdata);
        }
        // if xdata contains handles, they are treated as shared resources
        if (settings.copyXdata) {
            clone.xdata = deepCopyXData(entity.xdata);
        }
        if (settings.setSourceOfCopy) {
            clone.setSourceOfCopy(entity);
        }
        entity.copyData(clone, this);
        return clone;
    }
    static addLogMessage(msg, level = LOG_WARNING, entity) {
        CopyStrategy.log.push({ message: msg, level, entity });
    }
    static clearLogMessage() {
        CopyStrategy.log.length = 0;
    }
}
/**
 * PORT: Python's `copy.deepcopy(Tags)`. `DXFTag` instances are immutable, so a
 * shallow copy of the tag list is a faithful deep copy.
 */
export function cloneTags(tags) {
    return tags.clone();
}
/** PORT: `copy.deepcopy(AppData)` — new container, cloned tag lists, shared tags. */
function deepCopyAppData(appdata) {
    if (appdata === undefined) {
        return undefined;
    }
    const clone = new AppData();
    for (const [appid, tags] of appdata.data) {
        clone.data.set(appid, cloneTags(tags));
    }
    return clone;
}
/**
 * PORT: `copy.deepcopy(XData)` — new container, cloned tag lists, shared
 * immutable tags. Mirrors {@link deepCopyAppData}; upstream copies xdata with a
 * plain `deepcopy(entity.xdata)`.
 */
function deepCopyXData(xdata) {
    if (xdata === undefined) {
        return undefined;
    }
    const clone = new XData();
    for (const [appid, tags] of xdata.data) {
        clone.data.set(appid, cloneTags(tags));
    }
    return clone;
}
// same strategy as DXFEntity.copy() of v1.1.3
export const default_copy = new CopyStrategy(makeCopySettings());
