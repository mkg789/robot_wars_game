import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createHardwareLibraryApp } from "../../app.js";
import {
  DEFAULT_CORS_ALLOWED_ORIGINS,
  loadConfig,
  parseCorsAllowedOrigins,
} from "../../config/env.js";

describe("Hardware Library CORS Policy", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function startCorsTestServer(corsAllowedOrigins?: readonly string[]) {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hw-lib-cors-"));
    const ctx = createHardwareLibraryApp({
      host: "127.0.0.1",
      port: 0,
      dbPath: path.join(tmpDir, "test.sqlite"),
      assetStorageDir: path.join(tmpDir, "assets"),
      maxAssetBytes: 1024 * 1024,
      jsonBodyLimit: "1mb",
      sseHeartbeatMs: 0,
      corsAllowedOrigins,
    });

    const server = await new Promise<import("node:http").Server>((resolve) => {
      const s = ctx.app.listen(0, "127.0.0.1", () => resolve(s));
    });
    const addr = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

    cleanups.push(async () => {
      await new Promise<void>((resolve) => server.close(() => resolve()));
      ctx.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    return { baseUrl };
  }

  it("allows default Component Builder origins on REST, preflight OPTIONS, and SSE", async () => {
    const { baseUrl } = await startCorsTestServer();

    for (const allowedOrigin of DEFAULT_CORS_ALLOWED_ORIGINS) {
      // Preflight OPTIONS
      const preflightRes = await fetch(`${baseUrl}/components`, {
        method: "OPTIONS",
        headers: {
          Origin: allowedOrigin,
          "Access-Control-Request-Method": "POST",
          "Access-Control-Request-Headers": "Content-Type",
        },
      });
      expect(preflightRes.status).toBe(204);
      expect(preflightRes.headers.get("access-control-allow-origin")).toBe(
        allowedOrigin
      );
      expect(preflightRes.headers.get("access-control-allow-origin")).not.toBe(
        "*"
      );
      expect(preflightRes.headers.get("access-control-allow-methods")).toContain(
        "POST"
      );
      expect(preflightRes.headers.get("access-control-allow-headers")).toContain(
        "Content-Type"
      );
      expect(preflightRes.headers.get("vary")).toContain("Origin");

      // REST GET
      const getRes = await fetch(`${baseUrl}/health`, {
        headers: { Origin: allowedOrigin },
      });
      expect(getRes.status).toBe(200);
      expect(getRes.headers.get("access-control-allow-origin")).toBe(
        allowedOrigin
      );
    }

    // SSE GET /api/v1/events
    const abort = new AbortController();
    const sseRes = await fetch(`${baseUrl}/events`, {
      headers: { Origin: "http://127.0.0.1:5174" },
      signal: abort.signal,
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    expect(sseRes.headers.get("access-control-allow-origin")).toBe(
      "http://127.0.0.1:5174"
    );
    abort.abort();
    await sseRes.body?.cancel().catch(() => {});
  });

  it("rejects disallowed origins on preflight and omits Access-Control-Allow-Origin", async () => {
    const { baseUrl } = await startCorsTestServer();
    const badOrigin = "https://untrusted.example.com";

    const preflightRes = await fetch(`${baseUrl}/components`, {
      method: "OPTIONS",
      headers: {
        Origin: badOrigin,
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(preflightRes.status).toBe(403);
    expect(preflightRes.headers.get("access-control-allow-origin")).toBeNull();

    const getRes = await fetch(`${baseUrl}/health`, {
      headers: { Origin: badOrigin },
    });
    expect(getRes.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("configures allowed origins from env and strips wildcards", async () => {
    expect(
      parseCorsAllowedOrigins("https://builder.internal, *, http://localhost:5174")
    ).toEqual(["https://builder.internal", "http://localhost:5174"]);

    const loaded = loadConfig({
      CORS_ALLOWED_ORIGINS: "https://custom.local:8443",
    });
    expect(loaded.corsAllowedOrigins).toEqual(["https://custom.local:8443"]);

    const { baseUrl } = await startCorsTestServer(loaded.corsAllowedOrigins);
    const allowed = await fetch(`${baseUrl}/health`, {
      headers: { Origin: "https://custom.local:8443" },
    });
    expect(allowed.headers.get("access-control-allow-origin")).toBe(
      "https://custom.local:8443"
    );

    const oldDefault = await fetch(`${baseUrl}/health`, {
      headers: { Origin: "http://localhost:5174" },
    });
    expect(oldDefault.headers.get("access-control-allow-origin")).toBeNull();
  });
});
