import { loadConfig } from "../config/env.js";
import { ComponentRepository } from "./componentRepository.js";
import { runMigrations } from "./migrator.js";
import { seedDefaultComponents } from "./seedData.js";
import { openSqliteDatabase } from "./sqlite.js";
const config = loadConfig();
const db = openSqliteDatabase(config.dbPath);
try {
    const migrations = runMigrations(db);
    const repo = new ComponentRepository(db);
    const { seededIds } = seedDefaultComponents(repo);
    console.log(JSON.stringify({
        dbPath: config.dbPath,
        migrationsApplied: migrations,
        seededComponents: seededIds,
    }, null, 2));
}
finally {
    db.close();
}
//# sourceMappingURL=seedCli.js.map