// Copyright (c) 2022, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/dwginfo.py — detect the version/release of a DWG file from its
// 6-byte magic header. See CONVENTIONS.md.
import { acad_release } from "./lldxf/const.js";
/**
 * PORT: upstream `DWGInfo(NamedTuple)`. A small immutable record; the upstream
 * tuple is only ever accessed by field name in the tests, so a class with the
 * two fields suffices.
 */
export class DWGInfo {
    version;
    release;
    constructor(version = "unknown", release = "unknown") {
        this.version = version;
        this.release = release;
    }
}
/** Returns the version and release name of a DWG file. */
export function dwgInfo(data) {
    if (data.length < 6) {
        return new DWGInfo("invalid", "invalid");
    }
    // PORT: Python `data[:6].decode(errors="ignore")`. TextDecoder with
    // `fatal: false` maps undecodable bytes to U+FFFD rather than dropping them,
    // but the DWG magic ("AC10xx") is pure ASCII, so the version comparison below
    // is unaffected.
    const version = new TextDecoder("utf-8", { fatal: false }).decode(data.subarray(0, 6));
    if (version.slice(0, 4) !== "AC10") {
        return new DWGInfo("invalid", "invalid");
    }
    const release = acad_release[version] ?? "unknown";
    return new DWGInfo(version, release);
}
// PORT: `dwg_file_info(file)` reads from disk — the browser has no filesystem.
// Read the first 6 bytes yourself and pass them to `dwgInfo`.
