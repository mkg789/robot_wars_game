import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createArduinoMega2560Project } from "../../domain/pilots";
import { bumpPatchSemver } from "../../domain/serialization";
import {
  createInMemoryDraftStorage,
  restoreLastActiveDraft,
  startDraftAutosave,
} from "../../persistence";
import { useBuilderStore } from "../../state";

async function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      if (!address || typeof address === "string") {
        reject(new Error("Could not allocate local port"));
        return;
      }
      const { port } = address;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

async function waitForHealth(baseUrl: string, timeoutMs = 6000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/health`);
      if (res.ok) return;
    } catch {
      // Wait for process startup
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`Timed out waiting for Hardware Library at ${baseUrl}`);
}

describe("Phase 4 Acceptance: Component Builder <-> Hardware Library", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  it("loads Arduino Mega 2560, publishes v1.0.0, updates without duplicating to v1.0.1, survives refresh, and retrieves from Library", async () => {
    const serverEntry = path.resolve(
      process.cwd(),
      "..",
      "hardware-library",
      "dist",
      "server.js"
    );
    expect(fs.existsSync(serverEntry)).toBe(true);

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "cb-hwlib-acc-"));
    const port = await findFreePort();
    const baseUrl = `http://127.0.0.1:${port}`;

    const proc = spawn(process.execPath, [serverEntry], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: String(port),
        DB_PATH: path.join(tmpDir, "library.sqlite"),
        ASSET_STORAGE_DIR: path.join(tmpDir, "assets"),
        SSE_HEARTBEAT_MS: "0",
      },
      stdio: "ignore",
    });

    cleanups.push(async () => {
      proc.kill();
      await new Promise((r) => setTimeout(r, 120));
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    await waitForHealth(baseUrl);

    // Prepare local IndexedDB-abstracted draft storage + autosave
    const storage = createInMemoryDraftStorage();
    const autosave = startDraftAutosave(useBuilderStore, storage, {
      debounceMs: 25,
    });
    cleanups.push(async () => autosave.stop());

    useBuilderStore.getState().setLibraryBaseUrl(baseUrl);
    expect(await useBuilderStore.getState().checkLibraryConnection()).toBe(true);

    // 1. Load Arduino Mega 2560 pilot and save locally
    const mega = createArduinoMega2560Project({
      projectId: "mega-publish-acceptance",
    });
    useBuilderStore.getState().loadProjectDocument(mega);

    // 2. Publish v1.0.0 to Hardware Library
    const pubV1 = await useBuilderStore
      .getState()
      .publishCurrentComponent({ releaseNotes: "Initial Mega 2560 publish" });
    expect(pubV1).not.toBeNull();
    expect(pubV1?.componentId).toBe("arduino-mega-2560");
    expect(pubV1?.version).toBe("1.0.0");
    expect(pubV1?.revision).toBe(1);
    expect(
      useBuilderStore.getState().project.libraryBinding?.remoteComponentId
    ).toBe("arduino-mega-2560");

    // 3. Edit locally, bump patch to v1.0.1, and publish update -> updates same component, no duplicate
    useBuilderStore.getState().updateMassKg(0.039);
    useBuilderStore.getState().updateIdentity({
      version: bumpPatchSemver(useBuilderStore.getState().project.identity.version),
    });

    const pubV101 = await useBuilderStore
      .getState()
      .publishCurrentComponent({ releaseNotes: "Updated board mass" });
    expect(pubV101?.version).toBe("1.0.1");
    expect(pubV101?.revision).toBe(2);

    await autosave.flush();

    // 4. Simulate browser refresh: reset Zustand store to a blank template and clear library state
    useBuilderStore.getState().loadCategoryTemplate("sensors");
    useBuilderStore.getState().setLibraryFilter({ category: "controllers", status: "published" });

    // Restore from local storage + browse/retrieve from Hardware Library API
    const restored = await restoreLastActiveDraft(useBuilderStore, storage);
    expect(restored).toBe(true);
    expect(useBuilderStore.getState().project.identity.id).toBe(
      "arduino-mega-2560"
    );
    expect(
      useBuilderStore.getState().project.libraryBinding?.lastPublishedVersion
    ).toBe("1.0.1");

    await useBuilderStore.getState().fetchLibraryComponents({
      category: "controllers",
      status: "published",
      page: 1,
    });
    const listState = useBuilderStore.getState();
    expect(listState.libraryTotal).toBe(1);
    expect(listState.libraryItems[0].id).toBe("arduino-mega-2560");
    expect(listState.libraryItems[0].latestPublishedVersion).toBe("1.0.1");
    expect(listState.libraryItems[0].latestPublishedRevision).toBe(2);

    // Retrieve published versions via Library API and reload v1.0.0 into builder
    await useBuilderStore.getState().inspectLibraryComponent("arduino-mega-2560");
    expect(
      useBuilderStore
        .getState()
        .selectedLibraryVersions.map((v) => v.version)
    ).toEqual(["1.0.1", "1.0.0"]);

    const loaded = await useBuilderStore
      .getState()
      .openLibraryComponentInEditor("arduino-mega-2560", "1.0.0");
    expect(loaded).toBe(true);
    expect(useBuilderStore.getState().project.identity.version).toBe("1.0.0");
    expect(
      useBuilderStore.getState().project.specifications.massKg
    ).toBeCloseTo(0.037, 3);
  });
});
