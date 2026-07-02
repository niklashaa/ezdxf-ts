# Phase 3 notes — entities foundation

## DECIDED: DXFNamespace = JS Proxy (team lead, 2026-07-02)

`entity.dxf` is a Proxy wrapping a plain namespace instance so that
`entity.dxf.color` / `attribs.layer = "x"` / `delete attribs.layer` work
verbatim like upstream. Design:
- Target's OWN properties are only `_entity` + the set DXF attribute values;
  methods live on the prototype.
- `get` trap: prototype method / `_entity` → pass through; own key → stored
  value; else replicate Python `__getattr__`: callback attr → getCallbackValue,
  else DXFAttr default, unsupported → DXFAttributeError.
- `set` trap: replicate `__setattr__`: callback → setCallbackValue; else
  castValue → isValidValue → fixer-or-throw DXFValueError; unsupported →
  DXFAttributeError; after set, SETTER_EVENTS (layer/linetype/style/dimstyle)
  dispatch entity.on*Change hooks. `rewire`/`resetHandles` bypass validation
  via direct writes on the raw target (keep a private reference).
- `deleteProperty` trap = Python `__delattr__`/discard semantics per upstream.
- INVARIANT: no DXFAttr name may collide with a namespace method name —
  document in dxfns.ts, assert in DXFAttributes construction (dev-time check).
- Method naming: CONVENTIONS camelCase applies (isSupported, getDefault,
  allExistingDxfAttribs, ...); `hasattr` and `get`/`set`/`discard`/`update`/
  `copy` stay as-is (single words). Ported tests translate accordingly.

## DECIDED: entity registration = explicit registerEntity() calls

No import-time decorator side effects. Each entity module exports its class;
src/entities/index.ts calls factory.registerEntity(...) for every class in
upstream __init__.py order. factory.setDefaultClass(DXFTagStorage) at the end.
DXFTYPE / DXFATTRIBS are static class members read by factory + namespace.

## DECIDED: destroy()/is_alive

Python marks destroyed entities by `del self.dxf`. TS: `destroy()` sets the
private dxf slot to undefined; `isAlive` getter checks it. Virtual/bound checks
mirror upstream (doc/handle presence).

## DXFAttr / DXFAttributes (ported in src/lldxf/attributes.ts)

Upstream DXFAttr is a Python data descriptor (`entity.dxf.color` get/set via
`__get__`/`__set__`). The TS port makes DXFAttr a plain metadata object; the
descriptor get/set-through-instance semantics MUST be implemented by
DXFNamespace in phase 3 (attribute lookup → DXFAttr metadata → validator/fixer
pipeline → callback dispatch via getCallbackValue/setCallbackValue).

API available for phase 3:
- `new DXFAttr(code, { xtype?, default?, optional?, dxfversion?, getter?, setter?, alias?, validator?, fixer? })`
  - fixer: FixerFn or the RETURN_DEFAULT unique symbol (returns attr default).
  - methods: isValidValue(v), getCallbackValue(entity), setCallbackValue(entity, v), clone(), toString().
- `new DXFAttributes(...subclasses: DefSubclass[])` — name→DXFAttr registry;
  registers alias clones with name/alias swapped. has(name), get(name),
  *buildGroupCodeItems(filter) → [code, name] for code > 0.
- `XType` enum { point2d, point3d, any_point, callback }, VIRTUAL_TAG = -666.
- groupCodeMapping(subclass, { ignore }) → Map<number, string | string[]>;
  mergeGroupCodeMappings(...).
- Python None → undefined throughout (get returns undefined, not null).

## lldxf/loader.ts

load_dxf_structure is fully ported; the entity-loading half (load_dxf_entities
/ load_and_bind_dxf_content) throws "PORT: pending entities/factory (phase 3)" —
wire it to entities/factory when it exists.

## Known deferred test blocks (grep for `it.skip` + "phase 3")
- descriptor-through-instance assertions (none existed upstream at this pin,
  but future entity tests will exercise DXFNamespace).
- tests/lldxf/004_dxf_value.test.ts → sections/header (HeaderVar), phase 4.
