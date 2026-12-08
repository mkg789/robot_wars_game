import type { DatabaseSync } from "node:sqlite";
export interface DatabaseMigration {
    readonly id: string;
    readonly sql: string;
}
export declare function runMigrations(db: DatabaseSync): readonly string[];
