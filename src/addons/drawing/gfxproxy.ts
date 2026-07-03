// Port of upstream/src/ezdxf/addons/drawing/gfxproxy.py
// Copyright (c) 2021-2023, Manfred Moitzi
// License: MIT License
import { DXFGraphic } from "../../entities/dxfgfx.js";
import type { DXFEntity } from "../../entities/dxfentity.js";
import type { DXFNamespace } from "../../entities/dxfns.js";
import type { AbstractTagWriter } from "../../lldxf/tagwriter.js";
import { CopyNotSupported, default_copy, type CopyStrategy } from "../../entities/copy.js";
import {
  supportsVirtualEntities,
  virtualEntities as queryVE,
} from "../../protocols.js";

/** DO NOT USE THIS WRAPPER AS A REAL DXF ENTITY OUTSIDE THE DRAWING ADD-ON! */
export class DXFGraphicProxy extends DXFGraphic {
  entity: DXFEntity;

  constructor(entity: DXFEntity) {
    super();
    this.entity = entity;
    this.dxf = this._setupDxfNamespace(entity);
  }

  private _setupDxfNamespace(entity: DXFEntity): DXFNamespace {
    // copy DXF namespace - modifications do not affect the wrapped entity
    const dxf = entity.dxf.copy(this as unknown as Parameters<DXFNamespace["copy"]>[0]);
    // setup mandatory DXF attributes without default values like layer:
    const defaults = (this.constructor as typeof DXFGraphic).DEFAULT_ATTRIBS;
    for (const [k, v] of Object.entries(defaults)) {
      if (!dxf.hasattr(k)) {
        dxf.set(k, v);
      }
    }
    return dxf;
  }

  override dxftype(): string {
    return this.entity.dxftype();
  }

  /** Implements the SupportsVirtualEntities protocol. */
  *virtualEntities(): IterableIterator<DXFGraphic> {
    if (supportsVirtualEntities(this.entity)) {
      yield* queryVE(this.entity);
      return;
    }
    // PORT: upstream falls back to a plain `virtual_entities` method on the
    // wrapped entity (hasattr check) when the __virtual_entities__ protocol is
    // not detected.
    const maybe = this.entity as unknown as {
      virtualEntities?: () => Iterable<DXFGraphic>;
    };
    if (typeof maybe.virtualEntities === "function") {
      yield* maybe.virtualEntities();
    }
  }

  override copy(_copyStrategy: CopyStrategy = default_copy): this {
    throw new CopyNotSupported("Copying of DXFGraphicProxy() not supported.");
  }

  override preprocessExport(_tagwriter: AbstractTagWriter): boolean {
    // prevent dxf export
    return false;
  }
}
