import crypto from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import {
  API_CONTRACT_VERSION,
  type CanonicalComponentPayload,
  type ComponentDetailResponse,
  type ComponentLifecycleStatus,
  type ComponentRecordSummary,
  type HardwareCategory,
  type PublishedComponentSnapshot,
  type StoredAssetDescriptor,
} from "../contracts/index.js";

interface ComponentRow {
  id: string;
  legacy_ids_json: string;
  name: string;
  category: HardwareCategory;
  subcategory: string;
  status: ComponentLifecycleStatus;
  latest_draft_version: string;
  latest_published_version: string | null;
  latest_published_revision: number;
  draft_json: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

interface VersionRow {
  version_id: string;
  component_id: string;
  version: string;
  revision: number;
  release_notes: string | null;
  snapshot_json: string;
  checksum_sha256: string;
  published_at: string;
}

interface AssetRow {
  asset_id: string;
  component_id: string;
  file_name: string;
  kind: string;
  mime_type: string;
  byte_length: number;
  sha256: string;
  storage_rel_path: string;
  created_at: string;
}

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

function rowToSummary(row: ComponentRow): ComponentRecordSummary {
  return {
    id: row.id,
    legacyIds: JSON.parse(row.legacy_ids_json) as string[],
    name: row.name,
    category: row.category,
    subcategory: row.subcategory,
    status: row.status,
    latestDraftVersion: row.latest_draft_version,
    latestPublishedVersion: row.latest_published_version,
    latestPublishedRevision: row.latest_published_revision,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
  };
}

function assetRowToDescriptor(row: AssetRow): StoredAssetRecord {
  return {
    assetId: row.asset_id,
    componentId: row.component_id,
    fileName: row.file_name,
    kind: row.kind,
    mimeType: row.mime_type,
    byteLength: row.byte_length,
    sha256: row.sha256,
    createdAt: row.created_at,
    downloadUrl: `/api/v1/components/${encodeURIComponent(row.component_id)}/assets/${encodeURIComponent(row.asset_id)}`,
    storageRelPath: row.storage_rel_path,
  };
}

function toPublicAsset(record: StoredAssetRecord): StoredAssetDescriptor {
  return {
    assetId: record.assetId,
    componentId: record.componentId,
    fileName: record.fileName,
    kind: record.kind,
    mimeType: record.mimeType,
    byteLength: record.byteLength,
    sha256: record.sha256,
    createdAt: record.createdAt,
    downloadUrl: record.downloadUrl,
  };
}

export class ComponentRepository {
  private readonly db: DatabaseSync;

  constructor(db: DatabaseSync) {
    this.db = db;
  }

  resolveComponentId(idOrAlias: string): string | null {
    const direct = this.db
      .prepare("SELECT id FROM components WHERE id = ?")
      .get(idOrAlias) as { id: string } | undefined;
    if (direct) return direct.id;

    const allRows = this.db
      .prepare("SELECT id, legacy_ids_json FROM components")
      .all() as Array<{ id: string; legacy_ids_json: string }>;

    for (const row of allRows) {
      const aliases = JSON.parse(row.legacy_ids_json) as string[];
      if (aliases.includes(idOrAlias)) {
        return row.id;
      }
    }
    return null;
  }

  listComponents(query: ListComponentsQuery): PaginatedComponentsResult {
    const clauses: string[] = [];
    const params: Array<string | number> = [];

    if (query.category) {
      clauses.push("category = ?");
      params.push(query.category);
    }
    if (query.subcategory) {
      clauses.push("subcategory = ?");
      params.push(query.subcategory);
    }
    if (query.status) {
      clauses.push("status = ?");
      params.push(query.status);
    }
    if (query.q && query.q.trim()) {
      const pattern = `%${query.q.trim().toLowerCase()}%`;
      clauses.push(
        "(LOWER(id) LIKE ? OR LOWER(name) LIKE ? OR LOWER(draft_json) LIKE ?)"
      );
      params.push(pattern, pattern, pattern);
    }

    const whereSql =
      clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";

    const totalRow = this.db
      .prepare(`SELECT COUNT(*) as total FROM components ${whereSql}`)
      .get(...params) as { total: number };
    const total = Number(totalRow.total);

    const offset = (query.page - 1) * query.limit;
    const rows = this.db
      .prepare(
        `SELECT * FROM components ${whereSql} ORDER BY updated_at DESC, id ASC LIMIT ? OFFSET ?`
      )
      .all(...params, query.limit, offset) as unknown as ComponentRow[];

    return {
      items: rows.map(rowToSummary),
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.max(1, Math.ceil(total / query.limit)),
    };
  }

  getComponentDetail(
    idOrAlias: string,
    requestedVersion?: string
  ): ComponentDetailResponse | null {
    const resolvedId = this.resolveComponentId(idOrAlias);
    if (!resolvedId) return null;

    const row = this.db
      .prepare("SELECT * FROM components WHERE id = ?")
      .get(resolvedId) as unknown as ComponentRow | undefined;
    if (!row) return null;

    const versionRow = requestedVersion
      ? (this.db
          .prepare(
            "SELECT * FROM component_versions WHERE component_id = ? AND version = ?"
          )
          .get(resolvedId, requestedVersion) as unknown as VersionRow | undefined)
      : (this.db
          .prepare(
            "SELECT * FROM component_versions WHERE component_id = ? ORDER BY revision DESC LIMIT 1"
          )
          .get(resolvedId) as unknown as VersionRow | undefined);

    if (requestedVersion && !versionRow) {
      return null;
    }

    const assets = this.listAssets(resolvedId).map(toPublicAsset);
    const draft = JSON.parse(row.draft_json) as CanonicalComponentPayload;
    const published = versionRow
      ? (JSON.parse(versionRow.snapshot_json) as PublishedComponentSnapshot)
      : null;

    return {
      ...rowToSummary(row),
      draft,
      published,
      assets,
    };
  }

  createDraft(payload: CanonicalComponentPayload): ComponentDetailResponse {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO components (
          id, legacy_ids_json, name, category, subcategory, status,
          latest_draft_version, latest_published_version, latest_published_revision,
          draft_json, created_at, updated_at, archived_at
        ) VALUES (?, ?, ?, ?, ?, 'draft', ?, NULL, 0, ?, ?, ?, NULL)
      `
      )
      .run(
        payload.id,
        JSON.stringify(payload.legacyIds),
        payload.name,
        payload.category,
        payload.subcategory,
        payload.version,
        JSON.stringify(payload),
        now,
        now
      );

    return this.getComponentDetail(payload.id)!;
  }

  updateDraft(
    idOrAlias: string,
    payload: CanonicalComponentPayload
  ): ComponentDetailResponse | null {
    const resolvedId = this.resolveComponentId(idOrAlias);
    if (!resolvedId) return null;

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        UPDATE components
        SET legacy_ids_json = ?,
            name = ?,
            category = ?,
            subcategory = ?,
            latest_draft_version = ?,
            draft_json = ?,
            updated_at = ?
        WHERE id = ?
      `
      )
      .run(
        JSON.stringify(payload.legacyIds),
        payload.name,
        payload.category,
        payload.subcategory,
        payload.version,
        JSON.stringify(payload),
        now,
        resolvedId
      );

    return this.getComponentDetail(resolvedId)!;
  }

  publishVersion(
    idOrAlias: string,
    options?: { readonly version?: string; readonly releaseNotes?: string }
  ): PublishedComponentSnapshot | null {
    const resolvedId = this.resolveComponentId(idOrAlias);
    if (!resolvedId) return null;

    const row = this.db
      .prepare("SELECT * FROM components WHERE id = ?")
      .get(resolvedId) as unknown as ComponentRow | undefined;
    if (!row) return null;

    const draft = JSON.parse(row.draft_json) as CanonicalComponentPayload;
    const targetVersion = options?.version ?? draft.version;
    const nextRevision = row.latest_published_revision + 1;
    const publishedAt = new Date().toISOString();
    const assets = this.listAssets(resolvedId).map(toPublicAsset);

    const versionedComponent: CanonicalComponentPayload = {
      ...draft,
      version: targetVersion,
    };

    const digestInput = JSON.stringify({
      schemaVersion: API_CONTRACT_VERSION,
      componentId: resolvedId,
      version: targetVersion,
      revision: nextRevision,
      component: versionedComponent,
      assets,
    });
    const checksumSha256 = crypto
      .createHash("sha256")
      .update(digestInput)
      .digest("hex");

    const snapshot: PublishedComponentSnapshot = {
      schemaVersion: API_CONTRACT_VERSION,
      componentId: resolvedId,
      version: targetVersion,
      revision: nextRevision,
      releaseNotes: options?.releaseNotes,
      publishedAt,
      checksumSha256,
      component: versionedComponent,
      assets,
    };

    this.db.exec("BEGIN;");
    try {
      this.db
        .prepare(
          `
          INSERT INTO component_versions (
            version_id, component_id, version, revision,
            release_notes, snapshot_json, checksum_sha256, published_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `
        )
        .run(
          crypto.randomUUID(),
          resolvedId,
          targetVersion,
          nextRevision,
          options?.releaseNotes ?? null,
          JSON.stringify(snapshot),
          checksumSha256,
          publishedAt
        );

      this.db
        .prepare(
          `
          UPDATE components
          SET status = 'published',
              latest_draft_version = ?,
              latest_published_version = ?,
              latest_published_revision = ?,
              draft_json = ?,
              updated_at = ?
          WHERE id = ?
        `
        )
        .run(
          targetVersion,
          targetVersion,
          nextRevision,
          JSON.stringify(versionedComponent),
          publishedAt,
          resolvedId
        );

      this.db.exec("COMMIT;");
    } catch (error) {
      this.db.exec("ROLLBACK;");
      throw error;
    }

    return snapshot;
  }

  archiveComponent(idOrAlias: string): ComponentRecordSummary | null {
    const resolvedId = this.resolveComponentId(idOrAlias);
    if (!resolvedId) return null;

    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        UPDATE components
        SET status = 'archived',
            archived_at = ?,
            updated_at = ?
        WHERE id = ?
      `
      )
      .run(now, now, resolvedId);

    const row = this.db
      .prepare("SELECT * FROM components WHERE id = ?")
      .get(resolvedId) as unknown as ComponentRow | undefined;
    return row ? rowToSummary(row) : null;
  }

  listVersions(idOrAlias: string): readonly PublishedComponentSnapshot[] {
    const resolvedId = this.resolveComponentId(idOrAlias);
    if (!resolvedId) return [];

    const rows = this.db
      .prepare(
        "SELECT * FROM component_versions WHERE component_id = ? ORDER BY revision DESC"
      )
      .all(resolvedId) as unknown as VersionRow[];

    return rows.map(
      (row) => JSON.parse(row.snapshot_json) as PublishedComponentSnapshot
    );
  }

  getVersion(
    idOrAlias: string,
    version: string
  ): PublishedComponentSnapshot | null {
    const resolvedId = this.resolveComponentId(idOrAlias);
    if (!resolvedId) return null;

    const row = this.db
      .prepare(
        "SELECT * FROM component_versions WHERE component_id = ? AND version = ?"
      )
      .get(resolvedId, version) as unknown as VersionRow | undefined;

    return row
      ? (JSON.parse(row.snapshot_json) as PublishedComponentSnapshot)
      : null;
  }

  insertAsset(record: {
    readonly assetId: string;
    readonly componentId: string;
    readonly fileName: string;
    readonly kind: string;
    readonly mimeType: string;
    readonly byteLength: number;
    readonly sha256: string;
    readonly storageRelPath: string;
  }): StoredAssetDescriptor {
    const now = new Date().toISOString();
    this.db
      .prepare(
        `
        INSERT INTO component_assets (
          asset_id, component_id, file_name, kind, mime_type,
          byte_length, sha256, storage_rel_path, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `
      )
      .run(
        record.assetId,
        record.componentId,
        record.fileName,
        record.kind,
        record.mimeType,
        record.byteLength,
        record.sha256,
        record.storageRelPath,
        now
      );

    const inserted = this.getAsset(record.componentId, record.assetId)!;
    return toPublicAsset(inserted);
  }

  listAssets(idOrAlias: string): readonly StoredAssetRecord[] {
    const resolvedId = this.resolveComponentId(idOrAlias);
    if (!resolvedId) return [];

    const rows = this.db
      .prepare(
        "SELECT * FROM component_assets WHERE component_id = ? ORDER BY created_at ASC"
      )
      .all(resolvedId) as unknown as AssetRow[];

    return rows.map(assetRowToDescriptor);
  }

  getAsset(idOrAlias: string, assetId: string): StoredAssetRecord | null {
    const resolvedId = this.resolveComponentId(idOrAlias);
    if (!resolvedId) return null;

    const row = this.db
      .prepare(
        "SELECT * FROM component_assets WHERE component_id = ? AND asset_id = ?"
      )
      .get(resolvedId, assetId) as unknown as AssetRow | undefined;

    return row ? assetRowToDescriptor(row) : null;
  }
}
