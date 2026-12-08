import crypto from "node:crypto";
import { API_CONTRACT_VERSION, } from "../contracts/index.js";
function rowToSummary(row) {
    return {
        id: row.id,
        legacyIds: JSON.parse(row.legacy_ids_json),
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
function assetRowToDescriptor(row) {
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
function toPublicAsset(record) {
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
    db;
    constructor(db) {
        this.db = db;
    }
    resolveComponentId(idOrAlias) {
        const direct = this.db
            .prepare("SELECT id FROM components WHERE id = ?")
            .get(idOrAlias);
        if (direct)
            return direct.id;
        const allRows = this.db
            .prepare("SELECT id, legacy_ids_json FROM components")
            .all();
        for (const row of allRows) {
            const aliases = JSON.parse(row.legacy_ids_json);
            if (aliases.includes(idOrAlias)) {
                return row.id;
            }
        }
        return null;
    }
    listComponents(query) {
        const clauses = [];
        const params = [];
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
            clauses.push("(LOWER(id) LIKE ? OR LOWER(name) LIKE ? OR LOWER(draft_json) LIKE ?)");
            params.push(pattern, pattern, pattern);
        }
        const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
        const totalRow = this.db
            .prepare(`SELECT COUNT(*) as total FROM components ${whereSql}`)
            .get(...params);
        const total = Number(totalRow.total);
        const offset = (query.page - 1) * query.limit;
        const rows = this.db
            .prepare(`SELECT * FROM components ${whereSql} ORDER BY updated_at DESC, id ASC LIMIT ? OFFSET ?`)
            .all(...params, query.limit, offset);
        return {
            items: rows.map(rowToSummary),
            total,
            page: query.page,
            limit: query.limit,
            totalPages: Math.max(1, Math.ceil(total / query.limit)),
        };
    }
    getComponentDetail(idOrAlias, requestedVersion) {
        const resolvedId = this.resolveComponentId(idOrAlias);
        if (!resolvedId)
            return null;
        const row = this.db
            .prepare("SELECT * FROM components WHERE id = ?")
            .get(resolvedId);
        if (!row)
            return null;
        const versionRow = requestedVersion
            ? this.db
                .prepare("SELECT * FROM component_versions WHERE component_id = ? AND version = ?")
                .get(resolvedId, requestedVersion)
            : this.db
                .prepare("SELECT * FROM component_versions WHERE component_id = ? ORDER BY revision DESC LIMIT 1")
                .get(resolvedId);
        if (requestedVersion && !versionRow) {
            return null;
        }
        const assets = this.listAssets(resolvedId).map(toPublicAsset);
        const draft = JSON.parse(row.draft_json);
        const published = versionRow
            ? JSON.parse(versionRow.snapshot_json)
            : null;
        return {
            ...rowToSummary(row),
            draft,
            published,
            assets,
        };
    }
    createDraft(payload) {
        const now = new Date().toISOString();
        this.db
            .prepare(`
        INSERT INTO components (
          id, legacy_ids_json, name, category, subcategory, status,
          latest_draft_version, latest_published_version, latest_published_revision,
          draft_json, created_at, updated_at, archived_at
        ) VALUES (?, ?, ?, ?, ?, 'draft', ?, NULL, 0, ?, ?, ?, NULL)
      `)
            .run(payload.id, JSON.stringify(payload.legacyIds), payload.name, payload.category, payload.subcategory, payload.version, JSON.stringify(payload), now, now);
        return this.getComponentDetail(payload.id);
    }
    updateDraft(idOrAlias, payload) {
        const resolvedId = this.resolveComponentId(idOrAlias);
        if (!resolvedId)
            return null;
        const now = new Date().toISOString();
        this.db
            .prepare(`
        UPDATE components
        SET legacy_ids_json = ?,
            name = ?,
            category = ?,
            subcategory = ?,
            latest_draft_version = ?,
            draft_json = ?,
            updated_at = ?
        WHERE id = ?
      `)
            .run(JSON.stringify(payload.legacyIds), payload.name, payload.category, payload.subcategory, payload.version, JSON.stringify(payload), now, resolvedId);
        return this.getComponentDetail(resolvedId);
    }
    publishVersion(idOrAlias, options) {
        const resolvedId = this.resolveComponentId(idOrAlias);
        if (!resolvedId)
            return null;
        const row = this.db
            .prepare("SELECT * FROM components WHERE id = ?")
            .get(resolvedId);
        if (!row)
            return null;
        const draft = JSON.parse(row.draft_json);
        const targetVersion = options?.version ?? draft.version;
        const nextRevision = row.latest_published_revision + 1;
        const publishedAt = new Date().toISOString();
        const assets = this.listAssets(resolvedId).map(toPublicAsset);
        const versionedComponent = {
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
        const snapshot = {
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
                .prepare(`
          INSERT INTO component_versions (
            version_id, component_id, version, revision,
            release_notes, snapshot_json, checksum_sha256, published_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        `)
                .run(crypto.randomUUID(), resolvedId, targetVersion, nextRevision, options?.releaseNotes ?? null, JSON.stringify(snapshot), checksumSha256, publishedAt);
            this.db
                .prepare(`
          UPDATE components
          SET status = 'published',
              latest_draft_version = ?,
              latest_published_version = ?,
              latest_published_revision = ?,
              draft_json = ?,
              updated_at = ?
          WHERE id = ?
        `)
                .run(targetVersion, targetVersion, nextRevision, JSON.stringify(versionedComponent), publishedAt, resolvedId);
            this.db.exec("COMMIT;");
        }
        catch (error) {
            this.db.exec("ROLLBACK;");
            throw error;
        }
        return snapshot;
    }
    archiveComponent(idOrAlias) {
        const resolvedId = this.resolveComponentId(idOrAlias);
        if (!resolvedId)
            return null;
        const now = new Date().toISOString();
        this.db
            .prepare(`
        UPDATE components
        SET status = 'archived',
            archived_at = ?,
            updated_at = ?
        WHERE id = ?
      `)
            .run(now, now, resolvedId);
        const row = this.db
            .prepare("SELECT * FROM components WHERE id = ?")
            .get(resolvedId);
        return row ? rowToSummary(row) : null;
    }
    listVersions(idOrAlias) {
        const resolvedId = this.resolveComponentId(idOrAlias);
        if (!resolvedId)
            return [];
        const rows = this.db
            .prepare("SELECT * FROM component_versions WHERE component_id = ? ORDER BY revision DESC")
            .all(resolvedId);
        return rows.map((row) => JSON.parse(row.snapshot_json));
    }
    getVersion(idOrAlias, version) {
        const resolvedId = this.resolveComponentId(idOrAlias);
        if (!resolvedId)
            return null;
        const row = this.db
            .prepare("SELECT * FROM component_versions WHERE component_id = ? AND version = ?")
            .get(resolvedId, version);
        return row
            ? JSON.parse(row.snapshot_json)
            : null;
    }
    insertAsset(record) {
        const now = new Date().toISOString();
        this.db
            .prepare(`
        INSERT INTO component_assets (
          asset_id, component_id, file_name, kind, mime_type,
          byte_length, sha256, storage_rel_path, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `)
            .run(record.assetId, record.componentId, record.fileName, record.kind, record.mimeType, record.byteLength, record.sha256, record.storageRelPath, now);
        const inserted = this.getAsset(record.componentId, record.assetId);
        return toPublicAsset(inserted);
    }
    listAssets(idOrAlias) {
        const resolvedId = this.resolveComponentId(idOrAlias);
        if (!resolvedId)
            return [];
        const rows = this.db
            .prepare("SELECT * FROM component_assets WHERE component_id = ? ORDER BY created_at ASC")
            .all(resolvedId);
        return rows.map(assetRowToDescriptor);
    }
    getAsset(idOrAlias, assetId) {
        const resolvedId = this.resolveComponentId(idOrAlias);
        if (!resolvedId)
            return null;
        const row = this.db
            .prepare("SELECT * FROM component_assets WHERE component_id = ? AND asset_id = ?")
            .get(resolvedId, assetId);
        return row ? assetRowToDescriptor(row) : null;
    }
}
//# sourceMappingURL=componentRepository.js.map