# Phase 3 notes — entities foundation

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
