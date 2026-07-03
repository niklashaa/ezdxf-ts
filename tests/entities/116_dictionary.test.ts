// Port of upstream/tests/test_01_dxf_entities/test_116_dictionary.py
// Copyright (c) 2011-2022, Manfred Moitzi
// License: MIT License
import { describe, it, expect } from "vitest";
import {
  Dictionary,
  DictionaryWithDefault,
} from "../../src/entities/dictionary.js";
import { DXFEntity } from "../../src/entities/dxfentity.js";
import { DXFObject } from "../../src/entities/dxfobj.js";
import { DXFKeyError } from "../../src/lldxf/const.js";
import type { DrawingLike } from "../../src/entities/factory.js";
import { new as newDoc } from "../../src/filemanagement.js";
import { Auditor, AuditError } from "../../src/audit.js";

// PORT: upstream `MockDoc` — only the members the non-skipped tests reach
// (`dxfversion` for the loader; `objects`/`entitydb` are never hit because the
// ROOTDICT/EMPTY_DICT/DEFAULT_DICT are NOT hard owners). Cast to `DrawingLike`
// for the `from_text` doc parameter.
class MockDoc {
  entitydb = {
    getItem(item: string): string {
      return item;
    },
    get(_handle: string): DXFEntity | undefined {
      return undefined;
    },
    has(_handle: string | null): boolean {
      return false;
    },
  };
  dxfversion = "AC1015";
  isLoading = false;
  objects = {
    deleteEntity(_entity: unknown): void {},
  };
}

function mockDoc(): DrawingLike {
  return new MockDoc() as unknown as DrawingLike;
}

describe("Dictionary — non-empty (ROOTDICT)", () => {
  const dxfdict = (): Dictionary =>
    Dictionary.fromText(ROOTDICT, mockDoc()) as Dictionary;

  it("getitem", () => {
    expect(dxfdict().at("ACAD_PLOTSTYLENAME")).toBe("E");
  });

  it("len", () => {
    expect(dxfdict().length).toBe(14);
  });

  it("getitem with keyerror", () => {
    expect(() => dxfdict().at("MOZMAN")).toThrow(DXFKeyError);
  });

  it("owner", () => {
    expect(dxfdict().dxf.owner).toBe("0");
  });

  it("handle", () => {
    expect(dxfdict().dxf.handle).toBe("C");
  });

  it("get", () => {
    expect(dxfdict().get("ACAD_MOZMAN", "XXX")).toBe("XXX");
  });

  it("get entity", () => {
    // returns just the handle, because no associated drawing exists
    expect(dxfdict().get("ACAD_PLOTSTYLENAME")).toBe("E");
  });

  it("get without keyerror", () => {
    expect(dxfdict().get("ACAD_MOZMAN")).toBe(null);
  });

  it("contains", () => {
    expect(dxfdict().has("ACAD_PLOTSTYLENAME")).toBe(true);
  });

  it("not contains", () => {
    expect(dxfdict().has("MOZMAN")).toBe(false);
  });

  it("delete existing key", () => {
    const d = dxfdict();
    d.delItem("ACAD_PLOTSTYLENAME");
    expect(d.has("ACAD_PLOTSTYLENAME")).toBe(false);
    expect(d.length).toBe(13);
  });

  it("delete not existing key", () => {
    expect(() => dxfdict().delItem("MOZMAN")).toThrow(DXFKeyError);
  });

  it("remove existing key", () => {
    const d = dxfdict();
    d.remove("ACAD_PLOTSTYLENAME");
    expect(d.has("ACAD_PLOTSTYLENAME")).toBe(false);
    expect(d.length).toBe(13);
  });

  it("remove not existing key", () => {
    expect(() => dxfdict().remove("MOZMAN")).toThrow(DXFKeyError);
  });

  it("discard existing key", () => {
    const d = dxfdict();
    d.discard("ACAD_PLOTSTYLENAME");
    expect(d.has("ACAD_PLOTSTYLENAME")).toBe(false);
    expect(d.length).toBe(13);
  });

  it("discard not existing key", () => {
    const d = dxfdict();
    d.discard("MOZMAN");
    expect(d.length).toBe(14);
  });

  it("clear", () => {
    const d = dxfdict();
    expect(d.length).toBe(14);
    d.clear();
    expect(d.length).toBe(0);
  });

  it("keys", () => {
    expect([...dxfdict().keys()].length).toBe(14);
  });

  it("items", () => {
    expect([...dxfdict().items()].length).toBe(14);
  });

  it("find key", () => {
    const d = dxfdict();
    const entry = d.at("ACAD_COLOR");
    expect(d.findKey(entry as unknown as DXFEntity)).toBe("ACAD_COLOR");
  });
});

describe("Dictionary — empty", () => {
  const dxfdict = (): Dictionary =>
    Dictionary.fromText(EMPTY_DICT, mockDoc()) as Dictionary;

  it("len", () => {
    expect(dxfdict().length).toBe(0);
  });

  it("add first item", () => {
    const d = dxfdict();
    d.setItem("TEST", "ABBA");
    expect(d.length).toBe(1);
    expect(d.at("TEST")).toBe("ABBA");
  });

  it("add first item 2", () => {
    const d = dxfdict();
    d.add("TEST", "ABBA");
    expect(d.length).toBe(1);
    expect(d.at("TEST")).toBe("ABBA");
  });

  it("add and replace first item", () => {
    const d = dxfdict();
    d.setItem("TEST", "ABBA");
    expect(d.length).toBe(1);
    expect(d.at("TEST")).toBe("ABBA");
    d.setItem("TEST", "FEFE");
    expect(d.length).toBe(1);
    expect(d.at("TEST")).toBe("FEFE");
  });

  it("clear", () => {
    const d = dxfdict();
    expect(d.length).toBe(0);
    d.clear();
    expect(d.length).toBe(0);
  });
});

describe("Dictionary — loading quirks", () => {
  it("do not recover owner tag at loading stage", () => {
    // this is the task of the audit process and breaks otherwise the recover
    // mode for test file: "ProE_AC1018.dxf"
    const d = Dictionary.fromText(WITHOUT_OWNER_TAG) as Dictionary;
    expect(d.dxf.hasattr("owner")).toBe(false);
  });

  it("dictionary loads owner tag", () => {
    const d = Dictionary.fromText(WITH_OWNER_TAG) as Dictionary;
    expect(d.dxf.owner).toBe("FEFE");
  });
});

// The following tests require a full `Drawing` (ezdxf.new()) — the OBJECTS
// section, root dictionary and object collections — which land in phase 4 W5/W6.
describe("Dictionary — document-bound (phase 4)", () => {
  it.skip("get entity invalid handle — needs Drawing, phase 4 W6", () => {});
  it.skip("add sub dict — needs Drawing, phase 4 W6", () => {});
  it.skip("add dict var — needs Drawing, phase 4 W6", () => {});
  it.skip("value property — needs Drawing, phase 4 W6", () => {});
  it.skip("add xrecord — needs Drawing, phase 4 W6", () => {});
  it.skip("cannot add graphical entities to dict — needs Drawing, phase 4 W6", () => {});
  it("audit fix invalid root dict owner", () => {
    const doc = newDoc();
    const rootdict = doc.rootdict;
    const auditor = new Auditor(doc);

    rootdict.dxf.owner = "FF"; // set invalid owner
    auditor.run();
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_OWNER_HANDLE);
    expect(rootdict.dxf.owner).toBe("0");
  });

  it("audit ok", () => {
    const doc = newDoc();
    const auditor = new Auditor(doc);

    const rootdict = doc.rootdict;
    expect(rootdict.has("TEST_VAR_1")).toBe(false);
    const newVar = rootdict.addDictVar("TEST_VAR_1", "Hallo");
    expect(newVar.dxftype()).toBe("DICTIONARYVAR");

    rootdict.audit(auditor);
    expect(auditor.errors.length).toBe(0);
  });

  it("audit invalid pointer", () => {
    const doc = newDoc();
    const auditor = new Auditor(doc);

    const d = doc.rootdict.addNewDict("TEST_AUDIT_2");
    const entry = d.addDictVar("TEST_VAR_2", "Hallo");
    entry.dxf.handle = "ABBA";
    d.audit(auditor);
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_DICTIONARY_ENTRY);
  });

  it("audit fix invalid pointer", () => {
    const doc = newDoc();
    const auditor = new Auditor(doc);

    const d = doc.rootdict.addNewDict("TEST_AUDIT_3");
    const entry = d.addDictVar("TEST_VAR_3", "Hallo");
    entry.dxf.handle = "ABBA";
    d.audit(auditor);
    expect(auditor.errors.length).toBe(0); // should return count of unfixed errors
    expect(auditor.fixes.length).toBe(1);
    expect(auditor.fixes[0]!.code).toBe(AuditError.INVALID_DICTIONARY_ENTRY);

    // test if invalid entry was removed
    expect(d.length).toBe(0);
    expect(d.has("TEST_VAR_3")).toBe(false);
  });
});

describe("Dictionary — link_dxf_object", () => {
  it("link dxf object to dictionary", () => {
    const dictionary = Dictionary.new({ handle: "ABBA" }) as Dictionary;
    const obj = DXFObject.new({ handle: "FEFE" }) as DXFObject;
    dictionary.linkDxfObject("MyEntry", obj);
    expect(dictionary.has("MyEntry")).toBe(true);
    expect(obj.dxf.owner).toBe("ABBA");
  });
});

describe("DictionaryWithDefault", () => {
  const dxfdict = (): DictionaryWithDefault => {
    const d = DictionaryWithDefault.fromText(
      DEFAULT_DICT,
      mockDoc(),
    ) as DictionaryWithDefault;
    const def = new DXFEntity();
    def.dxf.handle = "FEFE";
    d._default = def as unknown as DXFObject;
    return d;
  };

  it("get existing value", () => {
    expect(dxfdict().at("Normal")).toBe("F");
  });

  it("get not existing value", () => {
    expect((dxfdict().at("Mozman") as unknown as DXFEntity).dxf.handle).toBe("FEFE");
  });

  it("get default value", () => {
    expect(dxfdict().dxf.default).toBe("F");
  });

  it("set default value", () => {
    const d = dxfdict();
    const e = new DXFEntity();
    e.dxf.handle = "ABBA";
    d.setDefault(e as unknown as DXFObject);
    expect((d.at("Mozman") as unknown as DXFEntity).dxf.handle).toBe("ABBA");
  });

  it.skip("create place holder for invalid default value — needs Drawing, phase 4 W6", () => {});
});

// TestCopyHardOwnerDictionary / TestCopyNotHardOwnerDictionary all require a full
// Drawing (ezdxf.new(), entitydb.duplicate_entity, factory.bind, doc.objects).
describe("Dictionary — copy semantics (phase 4)", () => {
  it.skip("hard-owner: keys are copied — needs Drawing, phase 4 W6", () => {});
  it.skip("hard-owner: objects exist — needs Drawing, phase 4 W6", () => {});
  it.skip("hard-owner: objects are copied — needs Drawing, phase 4 W6", () => {});
  it.skip("hard-owner: copied objects not bound to document — needs Drawing, phase 4 W6", () => {});
  it.skip("hard-owner: fully manual dictionary copy — needs Drawing, phase 4 W6", () => {});
  it.skip("hard-owner: copied data is bound — needs Drawing, phase 4 W6", () => {});
  it.skip("hard-owner: copied xrecord — needs Drawing, phase 4 W6", () => {});
  it.skip("hard-owner: copied objects owned by copy — needs Drawing, phase 4 W6", () => {});
  it.skip("hard-owner: copy sub dictionary — needs Drawing, phase 4 W6", () => {});
  it.skip("not-hard-owner: is not hard owner — needs Drawing, phase 4 W6", () => {});
  it.skip("not-hard-owner: keys are copied — needs Drawing, phase 4 W6", () => {});
  it.skip("not-hard-owner: objects exist — needs Drawing, phase 4 W6", () => {});
  it.skip("not-hard-owner: objects are not copied — needs Drawing, phase 4 W6", () => {});
  it.skip("not-hard-owner: objects not owned by copy — needs Drawing, phase 4 W6", () => {});
  it.skip("not-hard-owner: copied dictionary is bound — needs Drawing, phase 4 W6", () => {});
});

const ROOTDICT = `0
DICTIONARY
5
C
330
0
100
AcDbDictionary
281
1
3
ACAD_COLOR
350
73
3
ACAD_GROUP
350
D
3
ACAD_LAYOUT
350
1A
3
ACAD_MATERIAL
350
72
3
ACAD_MLEADERSTYLE
350
D7
3
ACAD_MLINESTYLE
350
17
3
ACAD_PLOTSETTINGS
350
19
3
ACAD_PLOTSTYLENAME
350
E
3
ACAD_SCALELIST
350
B6
3
ACAD_TABLESTYLE
350
86
3
ACAD_VISUALSTYLE
350
99
3
ACDB_RECOMPOSE_DATA
350
40F
3
AcDbVariableDictionary
350
66
3
DWGPROPS
350
410
`;

const EMPTY_DICT = `  0
DICTIONARY
  5
C
330
0
100
AcDbDictionary
281
     1
`;

const DEFAULT_DICT = `  0
ACDBDICTIONARYWDFLT
  5
E
102
{ACAD_REACTORS
330
C
102
}
330
C
100
AcDbDictionary
281
     1
  3
Normal
350
F
100
AcDbDictionaryWithDefault
340
F
`;

const WITHOUT_OWNER_TAG = `0
DICTIONARY
5
C
100
AcDbDictionary
281
1
`;

const WITH_OWNER_TAG = `0
DICTIONARY
5
C
330
FEFE
100
AcDbDictionary
281
1
`;
