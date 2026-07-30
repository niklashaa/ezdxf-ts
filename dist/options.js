/**
 * PORT: minimal port of ezdxf._options — only the flags the entity system
 * reads. Upstream is a 335-line INI-backed config singleton; the file/env
 * loading is deferred (phase 6, if ever — browser builds have no INI files).
 * Defaults match upstream `get_bool(...)` defaults.
 */
export const options = {
    /** Filter invalid XDATA group codes when loading tags. */
    filterInvalidXdataGroupCodes: true,
    /** Log unprocessed (unknown) tags while loading entities. */
    logUnprocessedTags: true,
    /** Load proxy graphics (group 92/310 in AcDbEntity). */
    loadProxyGraphics: true,
    /** Store proxy graphics on export. */
    storeProxyGraphics: true,
    /**
     * Write fixed meta data (dates and GUIDs) for deterministic test output.
     * Upstream `ezdxf.options.write_fixed_meta_data_for_testing`; default `false`.
     */
    writeFixedMetaDataForTesting: false,
};
