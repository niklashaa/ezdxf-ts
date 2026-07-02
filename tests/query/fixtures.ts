// Minimal graphic-entity classes for the query tests.
//
// PORT: the upstream query tests import the concrete entities `Line`, `Circle`,
// `Text`, `Arc`, `MText`. Those concrete classes are not ported yet (phase 5),
// so these fixtures subclass the real `DXFGraphic` base (which supplies the
// `acdb_entity` graphic attributes: layer/color/linetype/lineweight/ltscale/
// invisible/true_color/transparency) and add just the type-specific attributes
// the query tests exercise. They use the real DXFAttr / DXFNamespace machinery,
// so the query engine is tested against genuine DXF attribute behaviour.

import { DXFGraphic, acdb_entity } from "../../src/entities/dxfgfx.js";
import { base_class } from "../../src/entities/dxfentity.js";
import {
  DXFAttributes,
  DXFAttr,
  DefSubclass,
  XType,
} from "../../src/lldxf/attributes.js";
import { Vec3 } from "../../src/math/index.js";

const acdb_line = new DefSubclass("AcDbLine", {
  start: new DXFAttr(10, { xtype: XType.point3d, default: new Vec3(0, 0, 0) }),
  end: new DXFAttr(11, { xtype: XType.point3d, default: new Vec3(0, 0, 0) }),
});

export class Line extends DXFGraphic {
  static override DXFTYPE = "LINE";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_line,
  );
}

const acdb_circle = new DefSubclass("AcDbCircle", {
  center: new DXFAttr(10, { xtype: XType.point3d, default: new Vec3(0, 0, 0) }),
  radius: new DXFAttr(40, { default: 1.0 }),
});

export class Circle extends DXFGraphic {
  static override DXFTYPE = "CIRCLE";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_circle,
  );
}

export class Arc extends DXFGraphic {
  static override DXFTYPE = "ARC";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_circle,
  );
}

const acdb_text = new DefSubclass("AcDbText", {
  insert: new DXFAttr(10, { xtype: XType.point3d, default: new Vec3(0, 0, 0) }),
  text: new DXFAttr(1, { default: "" }),
  style: new DXFAttr(7, { default: "Standard" }),
});

export class Text extends DXFGraphic {
  static override DXFTYPE = "TEXT";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_text,
  );
}

const acdb_mtext = new DefSubclass("AcDbMText", {
  // Virtual text attribute (callback), like the real MTEXT.text.
  text: new DXFAttr(1, {
    xtype: XType.callback,
    getter: "getText",
    setter: "setText",
  }),
});

export class MText extends DXFGraphic {
  static override DXFTYPE = "MTEXT";
  static override DXFATTRIBS = new DXFAttributes(
    base_class,
    acdb_entity,
    acdb_mtext,
  );

  private _mtext = "";

  getText(): string {
    return this._mtext;
  }

  setText(value: unknown): void {
    this._mtext = String(value);
  }
}
