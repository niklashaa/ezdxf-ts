import { DXFAttributes, DefSubclass } from "../lldxf/attributes.js";
import type { Matrix44 } from "../math/index.js";
import type { Auditor } from "../audit.js";
import type { Tags } from "../lldxf/tags.js";
import type { SubclassProcessor } from "./dxfns.js";
import type { DXFNamespace } from "./dxfns.js";
import { Text } from "./text.js";
import { type CopyStrategy } from "./copy.js";
import type { AbstractTagWriter } from "../lldxf/tagwriter.js";
export declare const acdb_attdef: DefSubclass;
export declare const acdb_attrib: DefSubclass;
export declare const acdb_attdef_xrecord: DefSubclass;
interface EmbeddedMTextLike {
    text: string;
    virtualMtextEntity(): MTextLike;
    setMtext(mtext: MTextLike): void;
    copy(): EmbeddedMTextLike;
    exportDxfTags(tagwriter: AbstractTagWriter): void;
    registerResources(registry: unknown): void;
    mapResources(clone: EmbeddedMTextLike, mapping: unknown): void;
}
interface MTextLike {
    text: string;
    transform(m: Matrix44): unknown;
}
/**
 * Common super class of the ATTDEF and ATTRIB entities. Extends the TEXT
 * entity and adds the attribute flags plus the (embedded) MTEXT support.
 */
export declare class BaseAttrib extends Text {
    static readonly XRECORD_DEF: DefSubclass;
    protected _xrecord: Tags | null;
    protected _embeddedMtext: EmbeddedMTextLike | null;
    /**
     * Copy entity data, xrecord data and embedded MTEXT are not stored in the
     * entity database. (internal API)
     */
    copyData(entity: this, _copyStrategy?: CopyStrategy): void;
    loadEmbeddedMtext(processor: SubclassProcessor): void;
    exportDxfR2018Features(tagwriter: AbstractTagWriter): void;
    /** This is a constant attribute if `true`. */
    get isConst(): boolean;
    set isConst(state: boolean);
    /** Attribute is invisible if `true`. */
    get isInvisible(): boolean;
    set isInvisible(state: boolean);
    /** Verification is required on input of this attribute. */
    get isVerify(): boolean;
    set isVerify(state: boolean);
    /** No prompt during insertion. */
    get isPreset(): boolean;
    set isPreset(state: boolean);
    /** Returns `true` if the entity has an embedded MTEXT entity. */
    get hasEmbeddedMtextEntity(): boolean;
    /**
     * Returns the embedded MTEXT entity as a regular but virtual MTEXT entity
     * with the same graphical properties as the host entity.
     */
    virtualMtextEntity(): MTextLike;
    /**
     * Returns the embedded MTEXT content without formatting codes. Returns an
     * empty string if no embedded MTEXT entity exist.
     */
    plainMtext(_fast?: boolean): string;
    /** Set multi-line properties from a MTEXT entity. */
    setMtext(_mtext: MTextLike, _graphicProperties?: boolean): void;
    /**
     * Set multi-line properties from a MTEXT entity and destroy the source
     * entity afterward.
     */
    embedMtext(mtext: MTextLike, graphicProperties?: boolean): void;
    /**
     * Discard multi-line feature. The embedded MTEXT will be removed and the
     * ATTRIB/ATTDEF will be converted to a single-line attribute.
     */
    discardMtext(): void;
    /** Register required resources to the resource registry. */
    registerResources(registry: RegistryLike): void;
    /** Translate resources from self to the copied entity. */
    mapResources(clone: this, mapping: MapperLike): void;
    transform(m: Matrix44): this;
    /** Validity check. */
    audit(auditor: Auditor): void;
}
interface RegistryLike {
    addAppid(name: string): void;
    addHandle(handle: string | null | undefined): void;
    addLayer(name: string): void;
    addLinetype(name: string): void;
    addTextStyle(name: string): void;
}
interface MapperLike {
    getHandle(handle: string): string;
    getLayer(name: string): string;
    getLinetype(name: string): string;
    mapPointers(tags: unknown, newOwnerHandle: string): void;
    getTextStyle(name: string): string;
}
/** DXF ATTDEF entity */
export declare class AttDef extends BaseAttrib {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportAcdbAttdef(tagwriter: AbstractTagWriter): void;
}
/** DXF ATTRIB entity */
export declare class Attrib extends BaseAttrib {
    static DXFTYPE: string;
    static DXFATTRIBS: DXFAttributes;
    loadDxfAttribs(processor?: SubclassProcessor): DXFNamespace;
    exportEntity(tagwriter: AbstractTagWriter): void;
    exportAcdbAttribText(tagwriter: AbstractTagWriter): void;
    exportAcdbAttrib(tagwriter: AbstractTagWriter): void;
}
/**
 * Returns the content of the ATTRIB/ATTDEF entity as a new virtual TEXT or
 * MTEXT entity.
 */
export declare function copyAttribAsText(attrib: BaseAttrib): Text | MTextLike;
export declare class EmbeddedMTextNS {
    constructor();
}
export declare class EmbeddedMText {
    constructor();
}
export {};
