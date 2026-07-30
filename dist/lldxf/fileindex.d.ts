export declare class IndexEntry {
    readonly code: number;
    readonly value: string;
    readonly location: number;
    readonly line: number;
    constructor(code: number, value: string, location: number, line: number);
}
/**
 * DXF file structure representation stored as file locations.
 *
 * Store all DXF structure tags and some other tags as {@link IndexEntry}:
 *
 *   - code: group code
 *   - value: tag value as string
 *   - location: file location (character offset — see module PORT note)
 *   - line: line number as int
 *
 * Indexed tags:
 *
 *   - structure tags, every tag with group code 0
 *   - section names, (2, name) tag following a (0, SECTION) tag
 *   - entity handle tags with group code 5, the DIMSTYLE handle group code 105
 *     is also stored as group code 5
 */
export declare class FileStructure {
    filename: string;
    version: string;
    encoding: string;
    index: IndexEntry[];
    constructor(filename: string);
    print(): void;
    /** Returns index of first entry matching `code` and `value`. */
    get(code: number, value: string, start?: number): number;
    /**
     * Iterate over all specified entities, e.g. `fetchall(0, "LINE")` yields all
     * LINE entities.
     */
    fetchall(code: number, value: string, start?: number): IterableIterator<IndexEntry>;
}
/**
 * Load DXF file structure from the whole-file `content` string.
 *
 * @param content full DXF document text
 * @param filename optional file system name stored on the result
 * @throws DXFStructureError invalid or incomplete DXF file.
 */
export declare function load(content: string, filename?: string): FileStructure;
