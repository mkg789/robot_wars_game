import type { DatabaseSync } from "node:sqlite";

export interface DatabaseMigration {
  readonly id: string;
  readonly sql: string;
}

const MIGRATIONS: readonly DatabaseMigration[] = [
  {
    id: "001_initial_hardware_library",
    sql: `
      CREATE TABLE IF NOT EXISTS components (
        id TEXT PRIMARY KEY,
        legacy_ids_json TEXT NOT NULL DEFAULT '[]',
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        subcategory TEXT NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('draft', 'published', 'archived')),
        latest_draft_version TEXT NOT NULL,
        latest_published_version TEXT,
        latest_published_revision INTEGER NOT NULL DEFAULT 0,
        draft_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        archived_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_components_category
        ON components (category);

      CREATE INDEX IF NOT EXISTS idx_components_status
        ON components (status);

      CREATE INDEX IF NOT EXISTS idx_components_updated_at
        ON components (updated_at DESC);

      CREATE TABLE IF NOT EXISTS component_versions (
        version_id TEXT PRIMARY KEY,
        component_id TEXT NOT NULL,
        version TEXT NOT NULL,
        revision INTEGER NOT NULL,
        release_notes TEXT,
        snapshot_json TEXT NOT NULL,
        checksum_sha256 TEXT NOT NULL,
        published_at TEXT NOT NULL,
        UNIQUE (component_id, version),
        UNIQUE (component_id, revision),
        FOREIGN KEY (component_id) REFERENCES components (id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_versions_component_rev
        ON component_versions (component_id, revision DESC);

      CREATE TABLE IF NOT EXISTS component_assets (
        asset_id TEXT PRIMARY KEY,
        component_id TEXT NOT NULL,
        file_name TEXT NOT NULL,
        kind TEXT NOT NULL,
        mime_type TEXT NOT NULL,
        byte_length INTEGER NOT NULL,
        sha256 TEXT NOT NULL,
        storage_rel_path TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (component_id) REFERENCES components (id) ON DELETE CASCADE
      );

      CREATE INDEX IF NOT EXISTS idx_assets_component
        ON component_assets (component_id, created_at ASC);
    `,
  },
];

export function runMigrations(db: DatabaseSync): readonly string[] {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      id TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const applied = new Set<string>(
    (
      db.prepare("SELECT id FROM schema_migrations").all() as Array<{
        id: string;
      }>
    ).map((row) => row.id)
  );

  const newlyApplied: string[] = [];
  const insertMigration = db.prepare(
    "INSERT INTO schema_migrations (id, applied_at) VALUES (?, ?)"
  );

  for (const migration of MIGRATIONS) {
    if (applied.has(migration.id)) {
      continue;
    }
    db.exec("BEGIN;");
    try {
      db.exec(migration.sql);
      insertMigration.run(migration.id, new Date().toISOString());
      db.exec("COMMIT;");
      newlyApplied.push(migration.id);
    } catch (error) {
      db.exec("ROLLBACK;");
      throw error;
    }
  }

  return newlyApplied;
}
