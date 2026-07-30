/** Raised on invalid query-string input (pyparsing `ParseException`). */
export declare class QueryParseError extends Error {
    constructor(message: string);
}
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
/**
 * Parses a full query string (entity names + optional bracketed attribute
 * query + optional `i` option).
 *
 * PORT: pyparsing `EntityQueryParser.parse_string(query, parse_all=...)`.
 */
export declare const EntityQueryParser: {
    parseString(query: string, opts?: {
        parseAll?: boolean;
    }): QueryResult;
};
/**
 * Parses just the boolean attribute query (no brackets, no entity names).
 *
 * PORT: pyparsing `InfixBoolQuery.parse_string(query, parse_all=...)`. The
 * `AttribQuery` field is the raw token tree.
 */
export declare const InfixBoolQuery: {
    parseString(query: string, opts?: {
        parseAll?: boolean;
    }): {
        AttribQuery: AttribToken;
    };
};
