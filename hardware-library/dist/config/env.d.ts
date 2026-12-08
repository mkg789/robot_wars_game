export declare const DEFAULT_CORS_ALLOWED_ORIGINS: readonly string[];
export interface LibraryServerConfig {
    readonly host: string;
    readonly port: number;
    readonly dbPath: string;
    readonly assetStorageDir: string;
    readonly maxAssetBytes: number;
    readonly jsonBodyLimit: string;
    readonly sseHeartbeatMs: number;
    readonly corsAllowedOrigins?: readonly string[];
}
export declare function parseCorsAllowedOrigins(rawValue?: string): readonly string[];
export declare function loadConfig(env?: NodeJS.ProcessEnv, cwd?: string): LibraryServerConfig;
