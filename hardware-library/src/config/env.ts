import path from "node:path";

export const DEFAULT_CORS_ALLOWED_ORIGINS: readonly string[] = [
  "http://127.0.0.1:5174",
  "http://localhost:5174",
  "http://127.0.0.1:5173",
  "http://localhost:5173",
  "http://127.0.0.1:4173",
  "http://localhost:4173",
];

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

export function parseCorsAllowedOrigins(rawValue?: string): readonly string[] {
  if (!rawValue || !rawValue.trim()) {
    return DEFAULT_CORS_ALLOWED_ORIGINS;
  }
  return rawValue
    .split(",")
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== "*");
}

export function loadConfig(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd()
): LibraryServerConfig {
  const port = Number(env.PORT ?? 4180);
  const maxAssetBytes = Number(env.MAX_ASSET_BYTES ?? 10 * 1024 * 1024);
  const sseHeartbeatMs = Number(env.SSE_HEARTBEAT_MS ?? 25000);

  return {
    host: env.HOST?.trim() || "127.0.0.1",
    port: Number.isFinite(port) && port >= 0 ? port : 4180,
    dbPath: path.resolve(
      cwd,
      env.DB_PATH?.trim() || "./data/hardware-library.sqlite"
    ),
    assetStorageDir: path.resolve(
      cwd,
      env.ASSET_STORAGE_DIR?.trim() || "./data/assets"
    ),
    maxAssetBytes:
      Number.isFinite(maxAssetBytes) && maxAssetBytes > 0
        ? maxAssetBytes
        : 10 * 1024 * 1024,
    jsonBodyLimit: env.JSON_BODY_LIMIT?.trim() || "2mb",
    sseHeartbeatMs:
      Number.isFinite(sseHeartbeatMs) && sseHeartbeatMs >= 0
        ? sseHeartbeatMs
        : 25000,
    corsAllowedOrigins: parseCorsAllowedOrigins(env.CORS_ALLOWED_ORIGINS),
  };
}
