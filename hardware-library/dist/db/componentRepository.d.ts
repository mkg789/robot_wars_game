import type { DatabaseSync } from "node:sqlite";
import { type CanonicalComponentPayload, type ComponentDetailResponse, type ComponentLifecycleStatus, type ComponentRecordSummary, type HardwareCategory, type PublishedComponentSnapshot, type StoredAssetDescriptor } from "../contracts/index.js";
export interface ListComponentsQuery {
    readonly page: number;
    readonly limit: number;
    readonly category?: HardwareCategory;
    readonly subcategory?: string;
    readonly status?: ComponentLifecycleStatus;
    readonly q?: string;
}
export interface PaginatedComponentsResult {
    readonly items: readonly ComponentRecordSummary[];
    readonly total: number;
    readonly page: number;
    readonly limit: number;
    readonly totalPages: number;
}
export interface StoredAssetRecord extends StoredAssetDescriptor {
    readonly storageRelPath: string;
}
export declare class ComponentRepository {
    private readonly db;
    constructor(db: DatabaseSync);
    resolveComponentId(idOrAlias: string): string | null;
    listComponents(query: ListComponentsQuery): PaginatedComponentsResult;
    getComponentDetail(idOrAlias: string, requestedVersion?: string): ComponentDetailResponse | null;
    createDraft(payload: CanonicalComponentPayload): ComponentDetailResponse;
    updateDraft(idOrAlias: string, payload: CanonicalComponentPayload): ComponentDetailResponse | null;
    publishVersion(idOrAlias: string, options?: {
        readonly version?: string;
        readonly releaseNotes?: string;
    }): PublishedComponentSnapshot | null;
    archiveComponent(idOrAlias: string): ComponentRecordSummary | null;
    listVersions(idOrAlias: string): readonly PublishedComponentSnapshot[];
    getVersion(idOrAlias: string, version: string): PublishedComponentSnapshot | null;
    insertAsset(record: {
        readonly assetId: string;
        readonly componentId: string;
        readonly fileName: string;
        readonly kind: string;
        readonly mimeType: string;
        readonly byteLength: number;
        readonly sha256: string;
        readonly storageRelPath: string;
    }): StoredAssetDescriptor;
    listAssets(idOrAlias: string): readonly StoredAssetRecord[];
    getAsset(idOrAlias: string, assetId: string): StoredAssetRecord | null;
}
