import { DXFError } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import type { DXFEntity } from "./dxfentity.js";
export declare class CopyNotSupported extends DXFError {
}
export declare const LOG_WARNING = 30;
/**
 * PORT: `CopySettings(NamedTuple)`. Immutable record of copy flags with the same
 * upstream defaults. Construct via `makeCopySettings({...})` to override fields.
 */
export interface CopySettings {
    readonly resetHandles: boolean;
    readonly copyExtensionDict: boolean;
    readonly copyXdata: boolean;
    readonly copyAppdata: boolean;
    readonly copyReactors: boolean;
    readonly copyProxyGraphic: boolean;
    readonly setSourceOfCopy: boolean;
    readonly ignoreCopyErrorsInLinkedEntities: boolean;
}
export declare function makeCopySettings(overrides?: Partial<CopySettings>): CopySettings;
export interface LogMessage {
    message: string;
    level: number;
    entity?: DXFEntity;
}
export declare class CopyStrategy {
    static log: LogMessage[];
    readonly settings: CopySettings;
    constructor(settings: CopySettings);
    /**
     * Entity copy for usage in the same document or as virtual entity.
     *
     * This copy is NOT stored in the entity database and does NOT reside in any
     * layout, block, table or objects section!
     */
    copy<T extends DXFEntity>(entity: T): T;
    static addLogMessage(msg: string, level?: number, entity?: DXFEntity): void;
    static clearLogMessage(): void;
}
/**
 * PORT: Python's `copy.deepcopy(Tags)`. `DXFTag` instances are immutable, so a
 * shallow copy of the tag list is a faithful deep copy.
 */
export declare function cloneTags(tags: Tags): Tags;
export declare const default_copy: CopyStrategy;
