import { XRecord } from "./entities/dxfobj.js";
import { Tags } from "./lldxf/tags.js";
import { Vec3, Vec2 } from "./math/index.js";
import type { Drawing } from "./document.js";
/**
 * A value that can be stored in a {@link UserRecord}: string, number, Vec2/Vec3,
 * a nested list of such values, or a dict of them.
 *
 * PORT: Python dicts (Mapping) become plain objects here; the test suite only
 * uses string keys, so an object with string keys is a faithful stand-in.
 */
export type UserData = string | number | Vec3 | Vec2 | UserData[] | {
    [key: string]: UserData;
};
export declare class UserRecord {
    xrecord: XRecord;
    name: string;
    data: UserData[];
    /**
     * Setup a {@link UserRecord} with the given `name`. The data is stored in the
     * given `xrecord`, or in a new {@link XRecord} if omitted. If `doc` is given
     * the new xrecord is added to the OBJECTS section of the DXF document.
     *
     * Changes to the content have to be committed at the end to be stored in the
     * underlying {@link xrecord}.
     */
    constructor({ xrecord, name, doc, }?: {
        xrecord?: XRecord;
        name?: string;
        doc?: Drawing;
    });
    /** DXF handle of the underlying {@link XRecord}. */
    get handle(): string | null;
    /** PORT: `__str__` — Python `str(self.data)` list repr. */
    toString(): string;
    /**
     * Store {@link data} in the underlying {@link XRecord}. This call is not
     * required when using the class as a context manager in Python.
     *
     * @throws DXFValueError invalid chars "\n" or "\r" in a string
     * @throws DXFTypeError invalid data type
     */
    commit(): XRecord;
}
export declare function parseXrecord(xrecord: XRecord, name: string): UserData[];
export declare function parseItems(tags: Tags): UserData[];
export declare function compileUserRecord(name: string, data: Iterable<UserData>): Tags;
export declare class BinaryRecord {
    xrecord: XRecord;
    data: Uint8Array;
    /**
     * Setup a {@link BinaryRecord}. The data is stored in the given `xrecord`, or
     * in a new {@link XRecord} if omitted. If `doc` is given the new xrecord is
     * added to the OBJECTS section of the DXF document.
     */
    constructor({ xrecord, doc }?: {
        xrecord?: XRecord;
        doc?: Drawing;
    });
    /** DXF handle of the underlying {@link XRecord}. */
    get handle(): string | null;
    /** PORT: `__str__` — hex string of the binary data. */
    toString(): string;
    /**
     * Store binary {@link data} in the underlying {@link XRecord}. This call is
     * not required when using the class as a context manager in Python.
     */
    commit(): XRecord;
}
export declare function parseBinaryData(tags: Tags): Uint8Array;
