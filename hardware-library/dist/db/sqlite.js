import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
export function openSqliteDatabase(dbPath) {
    if (dbPath !== ":memory:") {
        fs.mkdirSync(path.dirname(dbPath), { recursive: true });
    }
    const db = new DatabaseSync(dbPath);
    if (dbPath !== ":memory:") {
        db.exec("PRAGMA journal_mode = WAL;");
    }
    db.exec("PRAGMA foreign_keys = ON;");
    return db;
}
//# sourceMappingURL=sqlite.js.map