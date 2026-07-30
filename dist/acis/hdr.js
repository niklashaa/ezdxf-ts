//  Copyright (c) 2022-2024, Manfred Moitzi
//  License: MIT License
//
// Port of ezdxf/acis/hdr.py — the ACIS file header (SAT text + SAB binary).
import * as const_ from "./const.js";
import { floatToStr } from "./const.js";
// Value import used only inside asmHeader() (call-time); the hdr <-> entities
// cycle is safe under ESM live bindings because it is never touched at eval.
import { AsmHeader } from "./entities.js";
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
function pad2(n) {
    return n < 10 ? "0" + n : String(n);
}
/**
 * PORT: `datetime.ctime()` — e.g. "Sat Jan  1 10:00:00 2022" (day-of-month is
 * space-padded to width 2). Uses UTC getters so it round-trips with
 * {@link strptime}; the ACIS header timestamp carries no timezone.
 */
export function ctime(date) {
    const wd = WEEKDAYS[date.getUTCDay()];
    const mon = MONTHS[date.getUTCMonth()];
    const day = date.getUTCDate();
    const dayStr = day < 10 ? " " + day : String(day);
    const hh = pad2(date.getUTCHours());
    const mm = pad2(date.getUTCMinutes());
    const ss = pad2(date.getUTCSeconds());
    return `${wd} ${mon} ${dayStr} ${hh}:${mm}:${ss} ${date.getUTCFullYear()}`;
}
/**
 * PORT: `datetime.strptime(s, "%a %b %d %H:%M:%S %Y")` — parses the ctime()
 * format back into a Date (interpreted as UTC). Throws on a malformed string,
 * matching Python's `ValueError`.
 */
export function strptime(s) {
    const m = s.trim().match(/^([A-Za-z]{3}) ([A-Za-z]{3}) +(\d{1,2}) (\d{2}):(\d{2}):(\d{2}) (\d{4})$/);
    if (!m) {
        throw new Error(`time data '${s}' does not match format '${const_.DATE_FMT}'`);
    }
    const month = MONTHS.indexOf(m[2]);
    if (month < 0) {
        throw new Error(`time data '${s}' does not match format '${const_.DATE_FMT}'`);
    }
    return new Date(Date.UTC(Number(m[7]), month, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6])));
}
/** PORT: `s.encode("utf8", errors="ignore")` prefixed by tag + length byte. */
export function encodeStr(s) {
    const b = new TextEncoder().encode(s);
    const out = new Uint8Array(2 + b.length);
    out[0] = const_.Tags.STR;
    out[1] = b.length;
    out.set(b, 2);
    return out;
}
/** PORT: `struct.pack("<Bd", Tags.DOUBLE, value)`. */
export function encodeDouble(value) {
    const out = new Uint8Array(9);
    out[0] = const_.Tags.DOUBLE;
    new DataView(out.buffer).setFloat64(1, value, true);
    return out;
}
function concatBytes(chunks) {
    let total = 0;
    for (const c of chunks)
        total += c.length;
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
        out.set(c, offset);
        offset += c.length;
    }
    return out;
}
/** Represents an ACIS file header. */
export class AcisHeader {
    version = const_.MIN_EXPORT_VERSION;
    nRecords = 0; // can be 0
    nEntities = 0;
    flags = 0;
    productId = const_.EZDXF_BUILDER_ID;
    acisVersion = const_.ACIS_VERSION[const_.MIN_EXPORT_VERSION];
    creationDate = new Date();
    unitsInMm = 1.0;
    asmVersion = "";
    asmEndMarker = false; // depends on DXF version: R2013, R2018
    get hasAsmHeader() {
        return this.asmVersion !== "";
    }
    /** Returns the SAT file header as list of strings. */
    dumps() {
        return [
            `${this.version} ${this.nRecords} ${this.nEntities} ${this.flags} `,
            this._headerStr(),
            `${floatToStr(this.unitsInMm)} 9.9999999999999995e-007 1e-010 `,
        ];
    }
    /** Returns the SAB file header as bytes. */
    dumpb() {
        const buffer = [];
        if (this.version > 21800) {
            buffer.push(const_.ASM_SIGNATURE);
        }
        else {
            buffer.push(const_.ACIS_SIGNATURE);
        }
        const data = new Uint8Array(16);
        const dv = new DataView(data.buffer);
        dv.setInt32(0, this.version, true);
        dv.setInt32(4, this.nRecords, true);
        dv.setInt32(8, this.nEntities, true);
        dv.setInt32(12, this.flags, true);
        buffer.push(data);
        buffer.push(encodeStr(this.productId));
        buffer.push(encodeStr(this.acisVersion));
        buffer.push(encodeStr(ctime(this.creationDate)));
        buffer.push(encodeDouble(this.unitsInMm));
        buffer.push(encodeDouble(const_.RES_TOL));
        buffer.push(encodeDouble(const_.NOR_TOL));
        return concatBytes(buffer);
    }
    _headerStr() {
        const pLen = this.productId.length;
        const aLen = this.acisVersion.length;
        const date = ctime(this.creationDate);
        if (this.version > 400) {
            return `@${pLen} ${this.productId} @${aLen} ${this.acisVersion} @${date.length} ${date} `;
        }
        else {
            return `${pLen} ${this.productId} ${aLen} ${this.acisVersion} ${date.length} ${date} `;
        }
    }
    /** Sets the ACIS version as an integer and updates the version string. */
    setVersion(version) {
        const v = const_.ACIS_VERSION[version];
        if (v === undefined) {
            throw new Error(`invalid ACIS version number ${version}`);
        }
        this.acisVersion = v;
        this.version = version;
        this.asmVersion = const_.ASM_VERSION[version] ?? "";
    }
    asmHeader() {
        return new AsmHeader(this.asmVersion);
    }
    satEndMarker() {
        if (this.asmEndMarker) {
            return const_.END_OF_ASM_DATA_SAT + " ";
        }
        return const_.END_OF_ACIS_DATA_SAT + " ";
    }
    sabEndMarker() {
        if (this.asmEndMarker) {
            return const_.END_OF_ASM_DATA_SAB;
        }
        return const_.END_OF_ACIS_DATA_SAB;
    }
}
