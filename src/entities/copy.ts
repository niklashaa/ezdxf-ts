// Copyright (c) 2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/copy.py — the entity copy strategy. See CONVENTIONS.md.

import { DXFError } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import { AppData } from "./appdata.js";
import type { Reactors } from "./appdata.js";

export class CopyNotSupported extends DXFError {}

// PORT: Python's `logging.WARNING`. Kept as a plain numeric constant so log
// levels round-trip without pulling in a logging framework.
export const LOG_WARNING = 30;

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
  // The processing of copy errors of linked entities has to be done in the
  // copyData() method by the entity itself!
  readonly ignoreCopyErrorsInLinkedEntities: boolean;
}

const DEFAULT_COPY_SETTINGS: CopySettings = {
  resetHandles: true,
  copyExtensionDict: true,
  copyXdata: true,
  copyAppdata: true,
  copyReactors: false,
  copyProxyGraphic: true,
  setSourceOfCopy: true,
  ignoreCopyErrorsInLinkedEntities: true,
};

export function makeCopySettings(overrides: Partial<CopySettings> = {}): CopySettings {
  return { ...DEFAULT_COPY_SETTINGS, ...overrides };
}

export interface LogMessage {
  message: string;
  level: number;
  entity?: CopyableEntity;
}

// PORT: provisional structural type for `DXFEntity`. The real class lands with
// dxfentity.ts (phase 3); replace this with a direct import when available. Only
// the members touched by `CopyStrategy.copy()` are typed here.
export interface CopyableEntity {
  doc: unknown;
  dxf: CopyableNamespace;
  extensionDict?: CopyableExtensionDict;
  reactors?: Reactors;
  proxyGraphic?: Uint8Array;
  appdata?: AppData;
  xdata?: CopyableXData;
  setSourceOfCopy(source: CopyableEntity): void;
  copyData(clone: CopyableEntity, copyStrategy: CopyStrategy): void;
}

interface CopyableNamespace {
  copy(target: CopyableEntity): CopyableNamespace;
  resetHandles(): void;
}

interface CopyableExtensionDict {
  isAlive: boolean;
  copy(strategy: CopyStrategy): CopyableExtensionDict;
}

// PORT: provisional — the real XData container lands with xdata.ts (phase 3).
interface CopyableXData {
  clone(): CopyableXData;
}

export class CopyStrategy {
  // PORT: upstream `log` is a class attribute shared across all instances.
  static log: LogMessage[] = [];

  readonly settings: CopySettings;

  constructor(settings: CopySettings) {
    this.settings = settings;
  }

  /**
   * Entity copy for usage in the same document or as virtual entity.
   *
   * This copy is NOT stored in the entity database and does NOT reside in any
   * layout, block, table or objects section!
   */
  copy<T extends CopyableEntity>(entity: T): T {
    const settings = this.settings;
    const clone = new (entity.constructor as new () => T)();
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
      clone.xdata = entity.xdata?.clone();
    }

    if (settings.setSourceOfCopy) {
      clone.setSourceOfCopy(entity);
    }

    entity.copyData(clone, this);
    return clone;
  }

  static addLogMessage(
    msg: string,
    level: number = LOG_WARNING,
    entity?: CopyableEntity,
  ): void {
    CopyStrategy.log.push({ message: msg, level, entity });
  }

  static clearLogMessage(): void {
    CopyStrategy.log.length = 0;
  }
}

/**
 * PORT: Python's `copy.deepcopy(Tags)`. `DXFTag` instances are immutable, so a
 * shallow copy of the tag list is a faithful deep copy.
 */
export function cloneTags(tags: Tags): Tags {
  return tags.clone();
}

/** PORT: `copy.deepcopy(AppData)` — new container, cloned tag lists, shared tags. */
function deepCopyAppData(appdata: AppData | undefined): AppData | undefined {
  if (appdata === undefined) {
    return undefined;
  }
  const clone = new AppData();
  for (const [appid, tags] of appdata.data) {
    clone.data.set(appid, cloneTags(tags));
  }
  return clone;
}

// same strategy as DXFEntity.copy() of v1.1.3
export const default_copy = new CopyStrategy(makeCopySettings());
