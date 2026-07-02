// Copyright (c) 2013-2026, Manfred Moitzi
// License: MIT-License
//
// Port of ezdxf/queryparser.py — the query-string parser.
//
// ============================================================================
// PORT — pyparsing → hand-rolled recursive-descent parser
// ----------------------------------------------------------------------------
// Upstream builds the grammar with pyparsing (`infix_notation`, `Word`,
// `Group`, `one_of`, ...). There is no pyparsing in TypeScript, so this module
// hand-rolls a recursive-descent parser that produces the SAME parse-tree shape
// the query engine (query.ts) consumes:
//
//   QueryString := EntityQuery ("[" InfixBoolQuery "]" "i"?)?
//
//   * EntityQuery  → `string[]` of names: either ["*", "!NAME", ...] or
//     ["NAME", "NAME", ...] (mirrors pyparsing `Group((Literal("*") +
//     ZeroOrMore(!name)) | OneOrMore(name))`).
//   * InfixBoolQuery → a nested token tree. A relation is a 3-tuple
//     `[name, op, value]` (op ∈ comparators). A boolean expression is a flat
//     list mixing sub-trees and operator strings, exactly as pyparsing's
//     `infix_notation` groups it:
//       - `!` unary, right-assoc, highest precedence: Group(OneOrMore("!") + x)
//       - `&` binary, left-assoc:  Group(x + OneOrMore("&" + x))  (flat chain)
//       - `|` binary, left-assoc, lowest precedence: same, flat chain
//     Redundant grouping collapses: a single operand at any precedence level
//     (incl. a parenthesized sub-expression) passes through WITHOUT an extra
//     wrapping list — this is what makes `(a!=1)` and `a!=1` parse identically.
//   * AttribQueryOptions → "i" or "".
//
// The grammar's whitespace handling mirrors pyparsing's default (skip ASCII
// whitespace between every token). `parseAll` requires the whole string to be
// consumed (trailing whitespace allowed), otherwise a QueryParseError is raised.
//
// PORT — errors: pyparsing raises `ParseException` on invalid input. That maps
// to the exported `QueryParseError` (also re-exported under the name
// `ParseException` for 1:1 test parity). Any grammar mismatch, an unterminated
// string, or leftover input under `parseAll` raises it.
// ============================================================================

/** Raised on invalid query-string input (pyparsing `ParseException`). */
export class QueryParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "QueryParseError";
  }
}
// PORT: alias so ported tests can import `ParseException` verbatim.
export { QueryParseError as ParseException };

/** A value in a relation: a quoted string or a float. */
export type AttribValue = string | number;
/** A token in the attribute-query tree: name/operator string, value, or subtree. */
export type AttribToken = string | number | AttribToken[];

/** Result of {@link EntityQueryParser.parseString}. */
export interface QueryResult {
  /** Entity name list (`result.EntityQuery`). */
  EntityQuery: string[];
  /** Attribute-query token tree, or `[]` when no bracket clause is present. */
  AttribQuery: AttribToken[];
  /** `"i"` if the ignore-case option is appended, else `""`. */
  AttribQueryOptions: string;
}

// Comparators, ordered so the longest match wins (pyparsing `one_of`): the
// 2-character operators are tried before the 1-character operators whose text
// they extend ("<=" before "<", ">=" before ">").
const CMP_OPERATORS: readonly string[] = [
  "==",
  "!=",
  "<=",
  ">=",
  "!?",
  "<",
  ">",
  "?",
];

const WORD_RE = /[A-Za-z0-9_]+/y;
const EXCLUDE_NAME_RE = /![A-Za-z0-9_]+/y;
// PORT: verbatim upstream regex (incl. the `(:?...)` groups — a source-level
// typo for `(?:...)`, preserved so the matched set is identical).
const NUMBER_RE = /[+-]?\d+(:?\.\d*)?(:?[eE][+-]?\d+)?/y;

class Parser {
  private i = 0;
  constructor(private readonly text: string) {}

  private get eof(): boolean {
    return this.i >= this.text.length;
  }

  private peek(): string {
    return this.text[this.i] ?? "";
  }

  ws(): void {
    while (this.i < this.text.length && /\s/.test(this.text[this.i]!)) {
      this.i++;
    }
  }

  atEnd(): boolean {
    this.ws();
    return this.eof;
  }

  private matchSticky(re: RegExp): string | null {
    re.lastIndex = this.i;
    const m = re.exec(this.text);
    if (m && m.index === this.i) {
      this.i += m[0].length;
      return m[0];
    }
    return null;
  }

  // Skip whitespace, then consume the exact literal `lit` if present.
  private tryLiteral(lit: string): boolean {
    const save = this.i;
    this.ws();
    if (this.text.startsWith(lit, this.i)) {
      this.i += lit.length;
      return true;
    }
    this.i = save;
    return false;
  }

  // --- top level -----------------------------------------------------------

  parse(parseAll: boolean): QueryResult {
    const names = this.parseEntityNames();
    let attrib: AttribToken[] = [];
    let options = "";

    const save = this.i;
    this.ws();
    if (this.peek() === "[") {
      this.i++; // LBRK (suppressed)
      attrib = this.parseInfixBool() as AttribToken[];
      this.ws();
      if (this.peek() !== "]") {
        throw new QueryParseError("expected ']' to close attribute query");
      }
      this.i++; // RBRK (suppressed)
      if (this.tryLiteral("i")) {
        options = "i";
      }
    } else {
      this.i = save;
    }

    if (parseAll && !this.atEnd()) {
      throw new QueryParseError(
        `unexpected input at position ${this.i}: ${JSON.stringify(this.text.slice(this.i))}`,
      );
    }
    return {
      EntityQuery: names,
      AttribQuery: attrib,
      AttribQueryOptions: options,
    };
  }

  // EntityNames := (Literal("*") ZeroOrMore(ExcludeEntityName)) | OneOrMore(EntityName)
  parseEntityNames(): string[] {
    this.ws();
    const names: string[] = [];
    if (this.peek() === "*") {
      this.i++;
      names.push("*");
      for (;;) {
        const save = this.i;
        this.ws();
        const excl = this.matchSticky(EXCLUDE_NAME_RE);
        if (excl === null) {
          this.i = save;
          break;
        }
        names.push(excl);
      }
      return names;
    }
    // OneOrMore(EntityName)
    this.ws();
    const first = this.matchSticky(WORD_RE);
    if (first === null) {
      throw new QueryParseError("expected an entity name or '*'");
    }
    names.push(first);
    for (;;) {
      const save = this.i;
      this.ws();
      const w = this.matchSticky(WORD_RE);
      if (w === null) {
        this.i = save;
        break;
      }
      names.push(w);
    }
    return names;
  }

  // --- infix boolean query -------------------------------------------------

  parseInfixBool(): AttribToken {
    return this.parseOr();
  }

  // | binary, left-assoc, lowest precedence — flat chain.
  private parseOr(): AttribToken {
    const left = this.parseAnd();
    if (this.tryLiteral("|")) {
      const group: AttribToken[] = [left, "|", this.parseAnd()];
      while (this.tryLiteral("|")) {
        group.push("|", this.parseAnd());
      }
      return group;
    }
    return left;
  }

  // & binary, left-assoc — flat chain.
  private parseAnd(): AttribToken {
    const left = this.parseNot();
    if (this.tryLiteral("&")) {
      const group: AttribToken[] = [left, "&", this.parseNot()];
      while (this.tryLiteral("&")) {
        group.push("&", this.parseNot());
      }
      return group;
    }
    return left;
  }

  // ! unary, right-assoc, highest precedence — Group(OneOrMore("!") + atom).
  private parseNot(): AttribToken {
    if (this.tryLiteral("!")) {
      const group: AttribToken[] = ["!"];
      while (this.tryLiteral("!")) {
        group.push("!");
      }
      group.push(this.parseAtom());
      return group;
    }
    return this.parseAtom();
  }

  // Atom := "(" InfixBoolQuery ")" | Relation. Parentheses collapse (return the
  // inner tree directly, no extra grouping).
  private parseAtom(): AttribToken {
    if (this.tryLiteral("(")) {
      const inner = this.parseOr();
      if (!this.tryLiteral(")")) {
        throw new QueryParseError("expected ')'");
      }
      return inner;
    }
    return this.parseRelation();
  }

  // Relation := AttribName Relation AttribValue → [name, op, value].
  private parseRelation(): AttribToken[] {
    this.ws();
    const name = this.matchSticky(WORD_RE);
    if (name === null) {
      throw new QueryParseError("expected an attribute name");
    }
    const op = this.parseComparator();
    const value = this.parseValue();
    return [name, op, value];
  }

  private parseComparator(): string {
    this.ws();
    for (const op of CMP_OPERATORS) {
      if (this.text.startsWith(op, this.i)) {
        this.i += op.length;
        return op;
      }
    }
    throw new QueryParseError("expected a comparator operator");
  }

  // AttribValue := string_ | number.
  private parseValue(): AttribValue {
    this.ws();
    const c = this.peek();
    if (c === '"' || c === "'") {
      return this.parseQuotedString(c);
    }
    const num = this.matchSticky(NUMBER_RE);
    if (num === null) {
      throw new QueryParseError("expected a quoted string or a number");
    }
    // PORT: pyparsing `float(t[0])`.
    return Number(num);
  }

  // pyparsing `quotedString`: a single- or double-quoted string; the parse
  // action strips the outer quotes only (no unescaping).
  private parseQuotedString(quote: string): string {
    const start = this.i;
    this.i++; // opening quote
    let closed = false;
    while (this.i < this.text.length) {
      const ch = this.text[this.i]!;
      if (ch === "\\") {
        this.i += 2; // escaped char
        continue;
      }
      if (ch === "\n" || ch === "\r") {
        break; // quotedString disallows line breaks
      }
      if (ch === quote) {
        if (this.text[this.i + 1] === quote) {
          this.i += 2; // doubled quote
          continue;
        }
        this.i++;
        closed = true;
        break;
      }
      this.i++;
    }
    if (!closed) {
      throw new QueryParseError("unterminated quoted string");
    }
    // strip first and last char (the quotes), like `t[0][1:-1]`
    return this.text.slice(start + 1, this.i - 1);
  }
}

/**
 * Parses a full query string (entity names + optional bracketed attribute
 * query + optional `i` option).
 *
 * PORT: pyparsing `EntityQueryParser.parse_string(query, parse_all=...)`.
 */
export const EntityQueryParser = {
  parseString(query: string, opts: { parseAll?: boolean } = {}): QueryResult {
    return new Parser(query).parse(opts.parseAll ?? false);
  },
};

/**
 * Parses just the boolean attribute query (no brackets, no entity names).
 *
 * PORT: pyparsing `InfixBoolQuery.parse_string(query, parse_all=...)`. The
 * `AttribQuery` field is the raw token tree.
 */
export const InfixBoolQuery = {
  parseString(
    query: string,
    opts: { parseAll?: boolean } = {},
  ): { AttribQuery: AttribToken } {
    const parser = new Parser(query);
    const tree = parser.parseInfixBool();
    if ((opts.parseAll ?? false) && !parser.atEnd()) {
      throw new QueryParseError("unexpected trailing input");
    }
    return { AttribQuery: tree };
  },
};
