# ezdxf-ts Porting Conventions

Faithful TypeScript port of [ezdxf](https://github.com/mozman/ezdxf) (Python, MIT).
Upstream source of truth: `./upstream/` — pinned at commit `5ffc690746f1a993ff0c10f4dcd408b4ecedde59`
(shallow copy, gitignored; re-clone with `git clone --depth 1 https://github.com/mozman/ezdxf upstream`).

## Prime directive

Port behavior **exactly**, including quirks and edge cases. Do not "improve" APIs,
do not skip functionality, do not sample tests. The upstream test suite is our
correctness oracle: every module is ported **together with its upstream tests**,
and `pnpm test` + `pnpm typecheck` must be green after every module lands.

If a test cannot be ported (relies on CPython internals like `__hash__`,
`pickle`, `copy.deepcopy` semantics), port it as `it.skip` with a one-line
reason — never silently drop it.

## File mapping

| upstream | here |
|---|---|
| `src/ezdxf/math/_vector.py` | `src/math/vector.ts` (drop `_` prefix of pure-Python impl modules) |
| `src/ezdxf/lldxf/types.py` | `src/lldxf/types.ts` |
| `tests/test_06_math/test_602_vec3.py` | `tests/math/602_vec3.test.ts` (keep upstream numbering — it is our coverage ledger) |
| `tests/test_00_dxf_low_level_structs/test_040_tags.py` | `tests/lldxf/040_tags.test.ts` |

One upstream module → one TS module. Keep upstream's `__all__` as the module's
named exports; module-private helpers (`_foo`) stay unexported.

## Naming

- Class names unchanged: `Vec3`, `Matrix44`, `DXFTag`, `Tags`.
- `snake_case` functions/methods/properties → `camelCase`: `is_null` → `isNull`.
- Constants stay `SCREAMING_SNAKE_CASE`.
- Python `@property` → TS getter.

## Python protocol → TS mapping

| Python | TypeScript |
|---|---|
| `__init__(*args)` overloading | constructor with union/rest params, or static factories — mirror all documented call shapes |
| `__add__` / `__radd__` | `add(other)` (returns new instance; immutability preserved) |
| `__sub__` / `__rsub__` | `sub(other)` / `rsub(other)` (rsub only where reversed form differs) |
| `__mul__` / `__truediv__` | `mul(factor)` / `div(factor)` |
| `__neg__` | `negate()` |
| `__eq__` | `isEqual(other)` — replicate upstream's exact comparison (incl. rounding!) |
| `__lt__` | `lt(other)` |
| `__abs__` | whatever upstream aliases it to (e.g. `magnitude`) |
| `__bool__` | explicit predicate; call sites/tests use it explicitly |
| `__iter__` | `[Symbol.iterator]()` yielding the same items |
| `__getitem__(i)` | `at(i)` (throw `DXFIndexError`-equivalent like Python `IndexError` semantics require) |
| `__len__` | `length` getter (or native array length where the class extends Array) |
| `__str__`/`__repr__` | `toString()` (repr form; note deviations in JSDoc) |
| `__hash__` | omit (document if upstream relies on dict-key identity) |
| generator functions | `function*` |
| `classmethod` factories | `static` methods |

## Python built-ins & stdlib

Helpers live in `src/python.ts` — always use these instead of ad-hoc replacements:

- `round()` → `pyRound(x, ndigits?)` — Python uses **banker's rounding**; `Math.round` does not.
- `math.isclose(a, b, ...)` → `isClose(a, b, relTol=1e-9, absTol=0)`.
- `//` floor division → `Math.floor(a / b)`; `%` on negatives differs — use `pyMod` if sign matters.
- `bytes` → `Uint8Array`; `str.encode('utf-8')` → `TextEncoder`. Legacy codepages (cp1252…): defer, throw `NotImplementedError`-style `Error` with TODO.
- Python `int` and `float` are both `number`; where int-ness matters (group codes, handles as hex strings) say so in the type alias.
- `tuple` → `readonly [..]` tuple types; `Sequence[float]` → `readonly number[]`.

## Enums

Python `IntEnum`/`IntFlag`/`Enum` → TS numeric `enum` (decided with src/enums.ts,
the first enum port). Rationale: named members + integer values + reverse name
lookup + natural bitwise ops for IntFlag. Members whose value comes from
const.py reference the ported const.ts binding (computed member) so there is a
single source of truth. Python alias members (`BLACK = WHITE = 7`) reverse-map
to the last declared name, matching Python's canonical-member behavior.

## Errors

`src/lldxf/const.ts` mirrors `ezdxf/lldxf/const.py`: a `DXFError extends Error`
hierarchy (`DXFStructureError`, `DXFValueError`, `DXFTypeError`, `DXFKeyError`,
`DXFIndexError`, …) plus all constants (`acad_release`, version maps, flags).
Python `ValueError`/`TypeError`/`IndexError` raised outside DXF context → native
`Error`/`TypeError`/`RangeError`.

## Common types

- `UVec` (universal vector input) → `type UVec = Vec2 | Vec3 | readonly number[]`
  in `src/math/vector.ts`. Anything accepting vectors accepts `UVec` and
  normalizes via the same decompose logic as upstream.

## Tests (pytest → vitest)

- `class TestFoo:` / module-level functions → `describe` / `it`. Keep upstream
  test names, translated to sentence strings.
- `pytest.approx(x)` → helpers in `tests/helpers.ts`:
  `expectApprox(actual, expected)` (rel 1e-6 like pytest) and
  `expectVecApprox(actual, expected)`.
- `pytest.raises(XError)` → `expect(() => …).toThrow(XError)`.
- `@pytest.mark.parametrize` → `it.each([...])`.
- `@pytest.fixture` → plain builder function or `beforeEach`.

## Workflow

1. Read the upstream module AND its tests fully before writing TS.
2. Port module, then port its tests, then run `pnpm test` and `pnpm typecheck`
   from `ezdxf-ts/` until green.
3. Note any deliberate deviation in a `// PORT:` comment at the deviation site.
