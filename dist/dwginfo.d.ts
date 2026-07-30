/**
 * PORT: upstream `DWGInfo(NamedTuple)`. A small immutable record; the upstream
 * tuple is only ever accessed by field name in the tests, so a class with the
 * two fields suffices.
 */
export declare class DWGInfo {
    readonly version: string;
    readonly release: string;
    constructor(version?: string, release?: string);
}
/** Returns the version and release name of a DWG file. */
export declare function dwgInfo(data: Uint8Array): DWGInfo;
