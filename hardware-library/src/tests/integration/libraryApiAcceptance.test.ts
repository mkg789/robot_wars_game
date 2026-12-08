import fs from "node:fs";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { createHardwareLibraryApp } from "../../app.js";
import type { CanonicalComponentPayload } from "../../contracts/index.js";

function makeSampleSensorPayload(
  id = "imu-bno085",
  version = "1.0.0",
  massKg = 0.008
): CanonicalComponentPayload {
  return {
    id,
    version,
    legacyIds: [`elec-${id}`],
    name: "BNO085 9-DOF IMU",
    category: "sensors",
    subcategory: "inertial",
    description: "9-axis IMU with onboard sensor fusion over I2C.",
    tags: ["imu", "i2c"],
    provenance: { method: "datasheet", verified: true },
    assumptions: [],
    mechanical: {
      dimensions: { length: 0.025, width: 0.02, height: 0.004 },
      massKg,
      geometry: { shape: "box", length: 0.025, width: 0.02, height: 0.004 },
      mountingHoles: [
        {
          holeId: "mh-1",
          label: "Corner M2.5",
          diameterM: 0.0026,
          positionM: [-0.01, -0.008],
        },
      ],
    },
    electrical: {
      nominalVoltageV: 3.3,
      minVoltageV: 2.4,
      maxVoltageV: 3.6,
      maxContinuousCurrentA: 0.02,
      connectors: [
        {
          connectorId: "qwiic-1",
          label: "Qwiic / Header",
          connectorType: "jst",
          pinCount: 4,
        },
      ],
      pins: [
        {
          pinId: "vcc",
          pinName: "3V3",
          pinNumber: 1,
          pinType: "power",
          role: "power-input",
          direction: "input",
          signalTypes: [],
          isPower: true,
          connectorId: "qwiic-1",
        },
        {
          pinId: "gnd",
          pinName: "GND",
          pinNumber: 2,
          pinType: "ground",
          role: "ground",
          direction: "bidirectional",
          signalTypes: [],
          isGround: true,
          connectorId: "qwiic-1",
        },
        {
          pinId: "sda",
          pinName: "SDA",
          pinNumber: 3,
          pinType: "signal",
          role: "signal-bidirectional",
          direction: "bidirectional",
          signalTypes: ["i2c"],
          digitalCapable: true,
          connectorId: "qwiic-1",
        },
      ],
    },
    graphics: {
      modelKind: "procedural",
      primaryColor: "#4f46e5",
      primitives: [],
      textureIds: [],
    },
    logic: { kind: "sensor-imu" },
  };
}

async function readSseChunkUntil(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  predicate: (accumulated: string) => boolean,
  timeoutMs = 3000
): Promise<string> {
  const decoder = new TextDecoder();
  let accumulated = "";
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    const remaining = Math.max(50, deadline - Date.now());
    const result = await Promise.race([
      reader.read(),
      new Promise<{ done: true; value: undefined }>((resolve) =>
        setTimeout(() => resolve({ done: true, value: undefined }), remaining)
      ),
    ]);

    if (result.value) {
      accumulated += decoder.decode(result.value, { stream: true });
      if (predicate(accumulated)) {
        return accumulated;
      }
    }
    if (result.done) {
      break;
    }
  }
  return accumulated;
}

describe("Hardware Library Service Acceptance Suite", () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function startTestServer() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "hw-lib-int-"));
    const ctx = createHardwareLibraryApp({
      host: "127.0.0.1",
      port: 0,
      dbPath: path.join(tmpDir, "test.sqlite"),
      assetStorageDir: path.join(tmpDir, "assets"),
      maxAssetBytes: 1024 * 1024,
      jsonBodyLimit: "1mb",
      sseHeartbeatMs: 0,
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

  it("supports full lifecycle: draft -> retrieve -> publish -> immutable versions -> asset upload/get -> SSE -> archive -> validation rejection", async () => {
    const { baseUrl } = await startTestServer();

    // Connect SSE subscriber first
    const sseAbort = new AbortController();
    const sseRes = await fetch(`${baseUrl}/events`, {
      signal: sseAbort.signal,
    });
    expect(sseRes.status).toBe(200);
    expect(sseRes.headers.get("content-type")).toContain("text/event-stream");
    const reader = sseRes.body!.getReader();
    cleanups.push(async () => {
      sseAbort.abort();
      await reader.cancel().catch(() => {});
    });

    const connectedText = await readSseChunkUntil(reader, (txt) =>
      txt.includes("event: connected")
    );
    expect(connectedText).toContain("event: connected");

    // 1. Create draft component
    const createRes = await fetch(`${baseUrl}/components`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeSampleSensorPayload("imu-bno085", "1.0.0", 0.008)),
    });
    expect(createRes.status).toBe(201);
    const created = (await createRes.json()) as {
      id: string;
      status: string;
      published: unknown;
    };
    expect(created.id).toBe("imu-bno085");
    expect(created.status).toBe("draft");
    expect(created.published).toBeNull();

    // 2. Retrieve draft component (also via legacy alias)
    const getDraftRes = await fetch(`${baseUrl}/components/elec-imu-bno085`);
    expect(getDraftRes.status).toBe(200);
    const fetchedDraft = (await getDraftRes.json()) as {
      id: string;
      status: string;
      draft: CanonicalComponentPayload;
    };
    expect(fetchedDraft.id).toBe("imu-bno085");
    expect(fetchedDraft.draft.mechanical.massKg).toBe(0.008);

    // 3. Upload a valid binary STL asset and retrieve it
    const triangleStl = Buffer.alloc(84 + 50);
    triangleStl.write("Binary STL test", 0, "ascii");
    triangleStl.writeUInt32LE(1, 80);

    const form = new FormData();
    form.set("kind", "mesh-stl");
    form.set(
      "file",
      new Blob([triangleStl], { type: "model/stl" }),
      "imu-body.stl"
    );

    const uploadRes = await fetch(`${baseUrl}/components/imu-bno085/assets`, {
      method: "POST",
      body: form,
    });
    expect(uploadRes.status).toBe(201);
    const uploadJson = (await uploadRes.json()) as {
      asset: { assetId: string; fileName: string; byteLength: number };
    };
    expect(uploadJson.asset.fileName).toBe("imu-body.stl");
    expect(uploadJson.asset.byteLength).toBe(134);

    const listAssetsRes = await fetch(`${baseUrl}/components/imu-bno085/assets`);
    expect(listAssetsRes.status).toBe(200);
    const assetsList = (await listAssetsRes.json()) as {
      assets: Array<{ assetId: string }>;
    };
    expect(assetsList.assets).toHaveLength(1);

    const assetFileRes = await fetch(
      `${baseUrl}/components/imu-bno085/assets/${uploadJson.asset.assetId}`
    );
    expect(assetFileRes.status).toBe(200);
    expect(assetFileRes.headers.get("x-content-type-options")).toBe("nosniff");
    const downloadedBuf = Buffer.from(await assetFileRes.arrayBuffer());
    expect(downloadedBuf.equals(triangleStl)).toBe(true);

    // 4. Publish version 1.0.0 and confirm SSE notification
    const pub1Res = await fetch(`${baseUrl}/components/imu-bno085/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ releaseNotes: "Initial release" }),
    });
    expect(pub1Res.status).toBe(201);
    const pub1 = (await pub1Res.json()) as {
      version: string;
      revision: number;
      assets: Array<{ assetId: string }>;
    };
    expect(pub1.version).toBe("1.0.0");
    expect(pub1.revision).toBe(1);
    expect(pub1.assets).toHaveLength(1);

    const ssePublishedText = await readSseChunkUntil(reader, (txt) =>
      txt.includes("event: component.published")
    );
    expect(ssePublishedText).toContain("event: component.published");
    expect(ssePublishedText).toContain('"componentId":"imu-bno085"');
    expect(ssePublishedText).toContain('"version":"1.0.0"');

    // Re-publishing same version 1.0.0 must be rejected (immutable versions)
    const duplicatePubRes = await fetch(
      `${baseUrl}/components/imu-bno085/publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: "1.0.0" }),
      }
    );
    expect(duplicatePubRes.status).toBe(409);

    // 5. Update draft and publish 1.1.0 without overwriting 1.0.0
    const updatedPayload = makeSampleSensorPayload("imu-bno085", "1.1.0", 0.012);
    const putRes = await fetch(`${baseUrl}/components/imu-bno085`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedPayload),
    });
    expect(putRes.status).toBe(200);

    const pub2Res = await fetch(`${baseUrl}/components/imu-bno085/publish`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ releaseNotes: "Updated enclosure mass" }),
    });
    expect(pub2Res.status).toBe(201);

    const versionsRes = await fetch(`${baseUrl}/components/imu-bno085/versions`);
    expect(versionsRes.status).toBe(200);
    const versionsJson = (await versionsRes.json()) as {
      versions: Array<{
        version: string;
        revision: number;
        component: CanonicalComponentPayload;
      }>;
    };
    expect(versionsJson.versions).toHaveLength(2);
    expect(versionsJson.versions[0].version).toBe("1.1.0");
    expect(versionsJson.versions[0].component.mechanical.massKg).toBe(0.012);
    expect(versionsJson.versions[1].version).toBe("1.0.0");
    expect(versionsJson.versions[1].component.mechanical.massKg).toBe(0.008);

    // Specific published version lookup works via ?version=1.0.0
    const getV1Res = await fetch(`${baseUrl}/components/imu-bno085?version=1.0.0`);
    expect(getV1Res.status).toBe(200);
    const v1Detail = (await getV1Res.json()) as {
      published: { version: string; component: CanonicalComponentPayload };
    };
    expect(v1Detail.published.version).toBe("1.0.0");
    expect(v1Detail.published.component.mechanical.massKg).toBe(0.008);

    // 6. Pagination and category filtering
    const listRes = await fetch(
      `${baseUrl}/components?category=sensors&status=published&page=1&limit=10`
    );
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as {
      items: Array<{ id: string }>;
      total: number;
    };
    expect(listJson.total).toBe(1);
    expect(listJson.items[0].id).toBe("imu-bno085");

    // 7. Archive and verify SSE event + edit rejection
    const archiveRes = await fetch(`${baseUrl}/components/imu-bno085/archive`, {
      method: "POST",
    });
    expect(archiveRes.status).toBe(200);
    const sseArchivedText = await readSseChunkUntil(reader, (txt) =>
      txt.includes("event: component.archived")
    );
    expect(sseArchivedText).toContain("event: component.archived");

    const postArchivePut = await fetch(`${baseUrl}/components/imu-bno085`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatedPayload),
    });
    expect(postArchivePut.status).toBe(409);

    // 8. Reject invalid component payload and invalid asset upload
    const invalidRes = await fetch(`${baseUrl}/components`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: "Invalid Space ID",
        name: "",
        category: "sensors",
      }),
    });
    expect(invalidRes.status).toBe(400);

    const invalidAssetRes = await fetch(
      `${baseUrl}/components/imu-bno085/assets`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: "payload.js",
          contentBase64: Buffer.from("alert(1)").toString("base64"),
        }),
      }
    );
    // imu-bno085 is archived -> create fresh component to assert asset validation 400
    const freshRes = await fetch(`${baseUrl}/components`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeSampleSensorPayload("lidar-test-unit", "1.0.0")),
    });
    expect(freshRes.status).toBe(201);
    expect(invalidAssetRes.status).toBe(409);

    const badExtRes = await fetch(
      `${baseUrl}/components/lidar-test-unit/assets`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: "script.js",
          contentBase64: Buffer.from("alert(1)").toString("base64"),
        }),
      }
    );
    expect(badExtRes.status).toBe(400);
  });
});
