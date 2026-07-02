// PORT: stub — real port in phase 6 (ezdxf/proxygraphic.py).
//
// Mirrors the names entity code imports: `load_proxy_graphic` /
// `export_proxy_graphic` (dxfgfx.py) and the `ProxyGraphic` class with
// `virtual_entities()` (dxfentity.py). No decoding logic yet.

import type { Tags } from "./lldxf/tags.js";

export interface LoadProxyGraphicOptions {
  lengthCode?: number;
  dataCode?: number;
}

/** PORT: stub — always returns `undefined` until the real loader lands (phase 6). */
export function loadProxyGraphic(
  _tags: Tags,
  _options: LoadProxyGraphicOptions = {},
): undefined {
  return undefined;
}

/** PORT: stub — no-op until the real exporter lands (phase 6). */
export function exportProxyGraphic(
  _data: Uint8Array,
  _tagwriter: unknown,
  _lengthCode: number = 160,
  _dataCode: number = 310,
): void {
  // no-op
}

export class ProxyGraphic {
  constructor(
    public readonly data: Uint8Array,
    public readonly doc?: unknown,
  ) {}

  /** PORT: stub — yields nothing until the real decoder lands (phase 6). */
  *virtualEntities(): IterableIterator<unknown> {
    // no-op
  }
}
