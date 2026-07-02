// Copyright (c) 2021-2023, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/acad_proxy_entity.py — the read-only ACAD_PROXY_ENTITY
// entity, which wraps proxy graphics for custom objects. See CONVENTIONS.md.
//
// PORT NOTES
// ----------------------------------------------------------------------------
// * Upstream defines both `__virtual_entities__` (the SupportsVirtualEntities
//   protocol dunder) and `virtual_entities` (public). Following the TS
//   convention already used by `DXFTagStorage`, both collapse onto a single
//   `virtualEntities()` generator; `explode()` consumes it directly.
// * `virtualEntities()` depends on `ProxyGraphic.virtualEntities()`, which is a
//   phase-6 stub yielding nothing — so the decoding-dependent tests are skipped
//   (see the ported test file).
// * `transform` is inherited unchanged from `DXFGraphic` and throws
//   NotImplementedError (transformation only applies to the virtual entities).

import { DXF2000, DXFStructureError, DXFValueError } from "../lldxf/const.js";
import { Tags } from "../lldxf/tags.js";
import { EntityQuery } from "../query.js";
import { base_class, SubclassProcessor, DXFEntity } from "./dxfentity.js";
import { DXFGraphic } from "./dxfgfx.js";
import * as factory from "./factory.js";
import { default_copy, CopyNotSupported, type CopyStrategy } from "./copy.js";
import { ProxyGraphic } from "../proxygraphic.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
import type { DXFNamespace } from "./dxfns.js";

// PORT: `BaseLayoutLike` is a module-private interface in dxfgfx.ts; the target
// layout is used only for `addEntity`, typed structurally here.
interface TargetLayout {
  addEntity(entity: DXFEntity): void;
}

/** READ ONLY ACAD_PROXY_ENTITY CLASS! DO NOT MODIFY! */
export class ACADProxyEntity extends DXFGraphic {
  static override DXFTYPE = "ACAD_PROXY_ENTITY";
  static override MIN_DXF_VERSION_FOR_EXPORT = DXF2000;
  // PORT: upstream declares no AcDbProxyEntity DefSubclass; ACADProxyEntity
  // inherits DXFGraphic's DXFATTRIBS (base_class + AcDbEntity) via static
  // inheritance, matching upstream.

  acdbProxyEntity: Tags | null = null;

  override copy(_copyStrategy: CopyStrategy = default_copy): this {
    throw new CopyNotSupported(`Copying of ${this.dxftype()} not supported.`);
  }

  override loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace {
    const dxf = super.loadDxfAttribs(processor);
    if (processor) {
      this.acdbProxyEntity = processor.subclassByIndex(2) ?? null;
      this.loadProxyGraphic();
    }
    return dxf;
  }

  loadProxyGraphic(): void {
    if (this.acdbProxyEntity === null) {
      return;
    }
    for (const lengthCode of [92, 160]) {
      const proxyGraphic = loadProxyData(this.acdbProxyEntity, lengthCode, 310);
      if (proxyGraphic) {
        this.proxyGraphic = proxyGraphic;
        return;
      }
    }
  }

  override exportDxf(tagwriter: AbstractTagWriter): void {
    // Proxy graphic is stored in AcDbProxyEntity and not as usual in AcDbEntity!
    const preserveProxyGraphic = this.proxyGraphic;
    this.proxyGraphic = undefined;
    super.exportDxf(tagwriter);
    this.proxyGraphic = preserveProxyGraphic;
  }

  /** Export entity specific data as DXF tags. (internal API) */
  override exportEntity(tagwriter: AbstractTagWriter): void {
    // Base class and AcDbEntity export is done by parent class
    super.exportEntity(tagwriter);
    if (this.acdbProxyEntity !== null) {
      tagwriter.writeTags(this.acdbProxyEntity);
    }
    // XDATA export is done by the parent class
  }

  /** Yields proxy graphic as "virtual" entities. */
  *virtualEntities(): IterableIterator<DXFGraphic> {
    if (this.proxyGraphic) {
      for (const e of new ProxyGraphic(this.proxyGraphic, this.doc).virtualEntities()) {
        (e as DXFGraphic).setSourceOfCopy(this);
        yield e as DXFGraphic;
      }
    }
  }

  /**
   * Explodes the proxy graphic for the ACAD_PROXY_ENTITY into the target layout,
   * if target layout is `null`, the layout of the ACAD_PROXY_ENTITY will be
   * used. This method destroys the source ACAD_PROXY_ENTITY entity.
   */
  explode(targetLayout: TargetLayout | null = null): EntityQuery {
    if (targetLayout === null) {
      targetLayout = this.getLayout() as TargetLayout | null;
      if (targetLayout === null) {
        throw new DXFStructureError(
          "ACAD_PROXY_ENTITY without layout assignment, specify target layout",
        );
      }
    }
    const entities: DXFGraphic[] = [...this.virtualEntities()];
    for (const e of entities) {
      targetLayout.addEntity(e);
    }
    this.destroy();
    return new EntityQuery(entities as unknown as Iterable<DXFEntity>);
  }
}

export function loadProxyData(
  tags: Tags,
  lengthCode: number,
  dataCode = 310,
): Uint8Array | undefined {
  let index: number;
  try {
    index = tags.tagIndex(lengthCode);
  } catch (e) {
    if (e instanceof DXFValueError) {
      return undefined;
    }
    throw e;
  }
  const binaryData: Uint8Array[] = [];
  for (let i = index + 1; i < tags.length; i++) {
    const { code, value } = tags[i]!;
    if (code === dataCode) {
      binaryData.push(value as Uint8Array);
    } else {
      break; // at first tag with group code != data_code
    }
  }
  return concatBytes(binaryData);
}

// PORT: `b"".join(binary_data)` — concatenate the binary chunks into one buffer.
function concatBytes(chunks: Uint8Array[]): Uint8Array {
  let size = 0;
  for (const c of chunks) size += c.length;
  const out = new Uint8Array(size);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

// PORT: `@factory.register_entity` — self-register at module load.
factory.registerEntity(ACADProxyEntity as unknown as typeof DXFEntity);
