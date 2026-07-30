// Copyright (c) 2020-2024, Manfred Moitzi
// License: MIT License
//
// Port of ezdxf/entities/subentity.py — `LinkedEntities` (the common super class
// of INSERT and POLYLINE, which own linked sub-entities plus a SEQEND) and the
// `entity_linker()` generator used while loading the ENTITIES / BLOCKS sections.
// See CONVENTIONS.md and docs/PLAN_DOCUMENT.md (wave W6/W7).
//
// ============================================================================
// PORT NOTES
// ----------------------------------------------------------------------------
// * INSERT and POLYLINE are not ported yet (phase 5). `entity_linker` dispatches
//   purely on `dxftype()` strings, so it works with `DXFTagStorage` fallbacks for
//   the unported main entities — but `link_entity`/`link_seqend` are only defined
//   on `LinkedEntities`, so a real load of POLYLINE/INSERT is only exercised once
//   those entities land (the casts here mirror upstream's `# type: ignore`).
// * `del self._sub_entities` / `del self.seqend` (which turn later attribute
//   access into an `AttributeError`) are modelled by assigning `undefined`; no
//   ported code accesses them after `destroy()`.
// * `xref.Registry` / `xref.ResourceMapper` are phase-6 surfaces; typed
//   structurally here exactly like `dxfgfx.ts` does for `DXFGraphic`.
import * as factory from "./factory.js";
import { DXFGraphic } from "./dxfgfx.js";
import { DXFTagStorage } from "./dxfentity.js";
import { DXFStructureError } from "../lldxf/const.js";
import { default_copy } from "./copy.js";
export { entity_linker, LinkedEntities };
// PORT: `logging.getLogger("ezdxf")` — modelled as a no-op like the other ported
// modules; no ported test observes log output.
const logger = {
    error(_msg) { },
};
/**
 * Super class for common features of the INSERT and the POLYLINE entity. Both
 * have linked entities like the VERTEX or ATTRIB entity and a SEQEND entity.
 */
class LinkedEntities extends DXFGraphic {
    _sub_entities = [];
    seqend = null;
    /** Copy all sub-entities and SEQEND. (internal API) */
    copyData(entity, copyStrategy = default_copy) {
        // assert isinstance(entity, LinkedEntities)
        entity._sub_entities = this._sub_entities.map((e) => copyStrategy.copy(e));
        if (this.seqend) {
            entity.seqend = copyStrategy.copy(this.seqend);
        }
    }
    /** Link VERTEX to ATTRIB entities. */
    linkEntity(entity) {
        // assert isinstance(entity, DXFGraphic)
        entity.setOwner(this.dxf.handle, this.dxf.get("paperspace"));
        this._sub_entities.push(entity);
    }
    /** Link SEQEND entity. (internal API) */
    linkSeqend(seqend) {
        seqend.dxf.owner = this.dxf.owner;
        if (this.seqend !== null) {
            // destroy existing seqend
            this.seqend.destroy();
        }
        this.seqend = seqend;
    }
    /** Create always a SEQEND entity. */
    postBindHook() {
        if (this.seqend === null) {
            this.newSeqend();
        }
    }
    /** Yields all sub-entities and SEQEND. (internal API) */
    *allSubEntities() {
        yield* this._sub_entities;
        if (this.seqend) {
            yield this.seqend;
        }
    }
    /** Call `func` for all sub-entities and SEQEND. (internal API) */
    processSubEntities(func) {
        for (const entity of this.allSubEntities()) {
            if (entity.isAlive) {
                func(entity);
            }
        }
    }
    /**
     * Add sub-entities (VERTEX, ATTRIB, SEQEND) to entity database `db`, called
     * from EntityDB. (internal API)
     */
    addSubEntitiesToEntitydb(db) {
        const add = (entity) => {
            entity.doc = this.doc; // grant same document
            db.add(entity);
        };
        if (!this.seqend || !this.seqend.isAlive) {
            this.newSeqend();
        }
        this.processSubEntities(add);
    }
    /** Create and bind new SEQEND. (internal API) */
    newSeqend() {
        // PORT: upstream `self.dxf.layer` is attribute access, which yields the DXF
        // default ("0") for an unset layer; `dxf.get("layer")` would return `null`
        // for a bare virtual POLYLINE/INSERT and fail SEQEND layer validation.
        const attribs = { layer: this.dxf.layer };
        let seqend;
        if (this.doc) {
            seqend = factory.createDbEntry("SEQEND", attribs, this.doc);
        }
        else {
            seqend = factory.new("SEQEND", attribs);
        }
        this.linkSeqend(seqend);
    }
    /** Set owner of all sub-entities and SEQEND. (internal API) */
    setOwner(owner, paperspace = 0) {
        // Loading from file: POLYLINE/INSERT will be added to layout before
        // vertices/attrib entities are linked, so set_owner() of POLYLINE does
        // not set owner of vertices at loading time.
        super.setOwner(owner, paperspace);
        this.takeOwnership();
    }
    /** Take ownership of all sub-entities and SEQEND. (internal API) */
    takeOwnership() {
        const handle = this.dxf.handle;
        const paperspace = this.dxf.get("paperspace");
        for (const entity of this.allSubEntities()) {
            if (entity.isAlive) {
                entity.dxf.owner = handle;
                entity.dxf.paperspace = paperspace;
            }
        }
    }
    /**
     * Remove all dependencies from current document to bind entity to `other`
     * document. (internal API)
     */
    removeDependencies(other = null) {
        this.processSubEntities((e) => e.removeDependencies(other));
        super.removeDependencies(other);
    }
    /** Destroy all data and references. */
    destroy() {
        if (!this.isAlive) {
            return;
        }
        this.processSubEntities((e) => e.destroy());
        // PORT: `del self._sub_entities` / `del self.seqend`.
        this._sub_entities = undefined;
        this.seqend = undefined;
        super.destroy();
    }
    /** Register required resources to the resource registry. */
    registerResources(registry) {
        super.registerResources(registry);
        this.processSubEntities((e) => e.registerResources(registry));
    }
    /** Translate resources from self to the copied entity. */
    mapResources(clone, mapping) {
        // assert isinstance(clone, LinkedEntities)
        super.mapResources(clone, mapping);
        const sources = [...this.allSubEntities()];
        const clones = [...clone.allSubEntities()];
        const n = Math.min(sources.length, clones.length);
        for (let i = 0; i < n; i++) {
            sources[i].mapResources(clones[i], mapping);
        }
    }
}
const LINKED_ENTITIES = {
    INSERT: "ATTRIB",
    POLYLINE: "VERTEX",
};
/** Create a DXF entities linker. */
function entity_linker() {
    let main_entity = null;
    let expected_dxftype = "";
    /**
     * Collect and link entities which are linked to a parent entity:
     *   - VERTEX -> POLYLINE
     *   - ATTRIB -> INSERT
     *
     * @param entity examined DXF entity
     * @returns `true` if `entity` is linked to a parent entity
     */
    function entity_linker_(entity) {
        const dxftype = entity.dxftype();
        // INSERT & POLYLINE are not linked entities, they are stored in the
        // entity space.
        let are_linked_entities = false;
        if (main_entity !== null) {
            // VERTEX, ATTRIB & SEQEND are linked tags, they are NOT stored in the
            // entity space.
            are_linked_entities = true;
            if (dxftype === "SEQEND") {
                main_entity.linkSeqend(entity);
                // Marks also the end of the main entity
                main_entity = null;
            }
            // Check for valid DXF structure:
            //   VERTEX follows POLYLINE
            //   ATTRIB follows INSERT
            else if (dxftype === expected_dxftype) {
                main_entity.linkEntity(entity);
            }
            else {
                throw new DXFStructureError(`Expected DXF entity ${dxftype} or SEQEND`);
            }
        }
        else if (dxftype in LINKED_ENTITIES) {
            // PORT: interim — INSERT loads as DXFTagStorage until phase 5; its
            // namespace has no attribs_follow definition, so read raw code 66
            // from the stored tags instead (same flag upstream reads via DXFAttr).
            // Only evaluate attribs_follow for INSERT — this mirrors Python's
            // short-circuit `dxftype == "INSERT" and not entity.dxf.get(...)`; a real
            // POLYLINE (now a ported entity) has no `attribs_follow` attribute, so
            // eagerly reading it would raise DXFAttributeError.
            const attribsFollow = () => entity instanceof DXFTagStorage
                ? Number(entity.getFirstTagValue(66, 0) ?? 0)
                : entity.dxf.get("attribs_follow", 0);
            // Only INSERT and POLYLINE have a linked entities structure:
            if (dxftype === "INSERT" && !attribsFollow()) {
                // INSERT must not have following ATTRIBS:
                //
                //   INSERT with no ATTRIBS, attribs_follow == 0
                //   ATTRIB as a stand alone entity, which is a DXF structure
                //   error, but this error should be handled in the audit process.
                //   ....
                //   INSERT with ATTRIBS, attribs_follow == 1
                //   ATTRIB as connected entity
                //   SEQEND
                //
                // Therefore a ATTRIB following an INSERT doesn't mean that these
                // entities are linked.
                // pass
            }
            else {
                main_entity = entity;
                expected_dxftype = LINKED_ENTITIES[dxftype];
            }
        }
        // Attached MTEXT entity - this feature most likely does not exist!
        else if (dxftype === "MTEXT" && entity.dxf.handle === null) {
            logger.error("Found attached MTEXT entity. Please open an issue at github: " +
                "https://github.com/mozman/ezdxf/issues and provide a DXF example file.");
        }
        return are_linked_entities;
    }
    return entity_linker_;
}
