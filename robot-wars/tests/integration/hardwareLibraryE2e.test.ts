/// <reference types="node" />
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resolvePartElectricalSpec } from "../../src/features/electrical/logic/electricalComponentAdapters";
import { validateElectricalAssembly } from "../../src/features/electrical/logic/electricalValidation";
import {
  parseAndValidateRobotProject,
  stringifyRobotProject,
} from "../../src/features/persistence/logic/projectSerialization";
import { resolveRobotSensors } from "../../src/features/programming/logic/sensorResolver";
import {
  getMeshAssetRecord,
  getOrCreateThreeBufferGeometry,
} from "../../src/features/robot-builder/logic/meshAssetRegistry";
import {
  HardwareLibraryClient,
  HardwareLibrarySyncManager,
  getControllerCatalogue,
  getElectricalCatalogue,
  getSensorCatalogue,
  hardwareRegistry,
  type EventSourceLike,
  type RemoteCanonicalComponentPayload,
} from "../../src/hardware";
import { builtInHardwareComponents } from "../../src/hardware/registry/builtInComponents";
import { useRobotStore } from "../../src/store/robotStore";

async function findFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("Failed to allocate port"));
        return;
      }
      const { port } = addr;
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

async function waitForHealth(baseUrl: string, timeoutMs = 8000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/health`);
      if (res.ok) return;
    } catch {
      // Wait for child process startup
    }
    await new Promise((resolve) => setTimeout(resolve, 60));
  }
  throw new Error(`Hardware Library server did not become healthy at ${baseUrl}`);
}

/**
 * Real HTTP SSE adapter implementing `EventSourceLike` over Node fetch streaming
 * so `HardwareLibraryClient.subscribeToEvents` receives live SSE frames from the
 * actual Hardware Library Express server.
 */
function createHttpSseSource(url: string): EventSourceLike {
  const abortController = new AbortController();
  const listeners = new Map<string, Array<(event: MessageEvent) => void>>();
  let closed = false;

  const source: EventSourceLike = {
    readyState: 0,
    onopen: null,
    onmessage: null,
    onerror: null,
    addEventListener(type, listener) {
      const list = listeners.get(type) ?? [];
      list.push(listener);
      listeners.set(type, list);
    },
    close() {
      if (closed) return;
      closed = true;
      (source as { readyState: number }).readyState = 2;
      abortController.abort();
    },
  };

  void (async () => {
    try {
      const res = await fetch(url, {
        headers: { Accept: "text/event-stream" },
        signal: abortController.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`SSE HTTP ${res.status}`);
      }
      (source as { readyState: number }).readyState = 1;
      source.onopen?.(new Event("open"));

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";

      while (!closed) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        let splitIdx = buffer.indexOf("\n\n");
        while (splitIdx !== -1) {
          const frame = buffer.slice(0, splitIdx);
          buffer = buffer.slice(splitIdx + 2);
          splitIdx = buffer.indexOf("\n\n");

          let eventName = "message";
          const dataLines: string[] = [];
          for (const rawLine of frame.split(/\r?\n/)) {
            if (!rawLine || rawLine.startsWith(":")) continue;
            if (rawLine.startsWith("event:")) {
              eventName = rawLine.slice(6).trim();
            } else if (rawLine.startsWith("data:")) {
              dataLines.push(rawLine.slice(5).trimStart());
            }
          }
          if (dataLines.length === 0) continue;
          const dataText = dataLines.join("\n");
          const msgEvent = { data: dataText } as MessageEvent;
          if (eventName === "message") {
            source.onmessage?.(msgEvent);
          } else {
            for (const cb of listeners.get(eventName) ?? []) {
              cb(msgEvent);
            }
          }
        }
      }

      if (!closed) {
        (source as { readyState: number }).readyState = 2;
        source.onerror?.(new Event("error"));
      }
    } catch {
      if (!closed) {
        (source as { readyState: number }).readyState = 2;
        source.onerror?.(new Event("error"));
      }
    }
  })();

  return source;
}

function makeBinaryStlBuffer(): Uint8Array {
  const triangles = [
    [[0, 0, 0], [25, 0, 0], [0, 25, 0]],
    [[0, 0, 0], [0, 25, 0], [0, 0, 12]],
  ] as const;
  const buf = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buf);
  view.setUint32(80, triangles.length, true);
  let offset = 84;
  for (const [a, b, c] of triangles) {
    offset += 12;
    for (const v of [a, b, c]) {
      view.setFloat32(offset, v[0], true);
      view.setFloat32(offset + 4, v[1], true);
      view.setFloat32(offset + 8, v[2], true);
      offset += 12;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return new Uint8Array(buf);
}

function makeMegaCanonicalPayload(
  version = "1.0.0",
  massKg = 0.037
): RemoteCanonicalComponentPayload {
  return {
    id: "arduino-mega-2560",
    version,
    legacyIds: ["elec-arduino-mega-2560"],
    name: "Arduino Mega 2560 Rev3",
    category: "controllers",
    subcategory: "microcontrollers",
    description:
      "ATmega2560 5V microcontroller board (54 digital I/O, 15 PWM, 16 analog inputs, VIN 7-12V).",
    datasheetUrl:
      "https://docs.arduino.cc/resources/datasheets/A000067-datasheet.pdf",
    tags: ["avr", "5v", "microcontroller", "atmega2560", "pilot"],
    provenance: {
      method: "datasheet",
      verified: true,
      source:
        "https://docs.arduino.cc/resources/datasheets/A000067-datasheet.pdf",
    },
    assumptions: [],
    mechanical: {
      dimensions: { length: 0.10152, width: 0.0533, height: 0.015 },
      massKg,
      geometry: {
        shape: "box",
        length: 0.10152,
        width: 0.0533,
        height: 0.015,
      },
      mountingHoles: [
        {
          holeId: "mh-usb-top",
          label: "USB Top-Left M3",
          diameterM: 0.0032,
          positionM: [-0.03619, 0.02413],
        },
      ],
    },
    electrical: {
      nominalVoltageV: 5,
      minVoltageV: 4.75,
      maxVoltageV: 12,
      maxContinuousCurrentA: 0.5,
      peakCurrentA: 0.8,
      connectors: [
        {
          connectorId: "power-header",
          label: "Power Header (8-pin)",
          connectorType: "pin-header",
          pitchMm: 2.54,
          pinCount: 8,
        },
        {
          connectorId: "pwm-top",
          label: "PWM & Comm D0-D13",
          connectorType: "pin-header",
          pitchMm: 2.54,
          pinCount: 18,
        },
      ],
      pins: [
        {
          pinId: "pwr-vin",
          pinName: "VIN",
          pinNumber: 1,
          pinType: "power",
          role: "power-input",
          direction: "input",
          supportedVoltage: { nominalV: 9, minV: 7, maxV: 12 },
          currentLimits: { maxContinuousA: 0.8 },
          signalTypes: [],
          isPower: true,
          connectorId: "power-header",
        },
        {
          pinId: "pwr-3v3",
          pinName: "3V3",
          pinNumber: 2,
          pinType: "power",
          role: "power-output",
          direction: "output",
          supportedVoltage: { nominalV: 3.3 },
          currentLimits: { maxContinuousA: 0.05 },
          signalTypes: [],
          isPower: true,
          connectorId: "power-header",
        },
        {
          pinId: "pwr-5v",
          pinName: "5V",
          pinNumber: 3,
          pinType: "power",
          role: "power-output",
          direction: "output",
          supportedVoltage: { nominalV: 5 },
          currentLimits: { maxContinuousA: 0.5, peakOrStallA: 0.8 },
          signalTypes: [],
          isPower: true,
          connectorId: "power-header",
        },
        {
          pinId: "gnd-1",
          pinName: "GND1",
          pinNumber: 4,
          pinType: "ground",
          role: "ground",
          direction: "bidirectional",
          signalTypes: [],
          isGround: true,
          connectorId: "power-header",
        },
        {
          pinId: "gpio-d20",
          pinName: "D20 (SDA)",
          pinNumber: 5,
          pinType: "signal",
          role: "signal-bidirectional",
          direction: "bidirectional",
          supportedVoltage: { nominalV: 5, logicLevelV: 5 },
          signalTypes: ["digital", "i2c"],
          digitalCapable: true,
          connectorId: "pwm-top",
        },
        {
          pinId: "gpio-d9",
          pinName: "D9 (PWM)",
          pinNumber: 6,
          pinType: "signal",
          role: "signal-bidirectional",
          direction: "bidirectional",
          supportedVoltage: { nominalV: 5, logicLevelV: 5 },
          signalTypes: ["digital", "pwm"],
          digitalCapable: true,
          pwmCapable: true,
          connectorId: "pwm-top",
        },
      ],
      controllerProfile: {
        controllerType: "AVR 8-bit RISC",
        processor: "ATmega2560",
        clockMHz: 16,
        operatingVoltage: "5V",
        digitalPins: 54,
        pwmChannels: 15,
        analogInputs: 16,
        boardVariant: "arduino-mega-2560",
        workshopElectrical: {
          nominalVoltageV: 5,
          minVoltageV: 4.75,
          maxVoltageV: 12,
          continuousCurrentA: 0.5,
          peakCurrentA: 0.8,
        },
      },
    },
    graphics: {
      modelKind: "procedural",
      primaryColor: "#00878f",
      primitives: [
        {
          nodeId: "mega-pcb",
          label: "Mega 2560 PCB",
          shape: "rounded-box",
          position: [0, 0, 0],
          rotation: [0, 0, 0],
          dimensions: [0.10152, 0.015, 0.0533],
          color: "#00878f",
          metalness: 0.15,
          roughness: 0.55,
        },
      ],
      textureIds: [],
    },
    logic: { kind: "controller" },
  };
}

async function publishToServer(
  baseUrl: string,
  payload: RemoteCanonicalComponentPayload,
  options?: { readonly updateExisting?: boolean; readonly stlBytes?: Uint8Array }
): Promise<void> {
  if (!options?.updateExisting) {
    const createRes = await fetch(`${baseUrl}/api/v1/components`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!createRes.ok) {
      throw new Error(`Create failed (${createRes.status}): ${await createRes.text()}`);
    }
  } else {
    const { id: _omitted, ...updatePayload } = payload;
    void _omitted;
    const putRes = await fetch(`${baseUrl}/api/v1/components/${payload.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updatePayload),
    });
    if (!putRes.ok) {
      throw new Error(`Update failed (${putRes.status}): ${await putRes.text()}`);
    }
  }

  if (options?.stlBytes) {
    const form = new FormData();
    form.set("kind", "mesh-stl");
    form.set(
      "file",
      new Blob([Buffer.from(options.stlBytes)], { type: "model/stl" }),
      `${payload.id}.stl`
    );
    const assetRes = await fetch(
      `${baseUrl}/api/v1/components/${payload.id}/assets`,
      { method: "POST", body: form }
    );
    if (!assetRes.ok) {
      throw new Error(`Asset upload failed (${assetRes.status}): ${await assetRes.text()}`);
    }
  }

  const pubRes = await fetch(`${baseUrl}/api/v1/components/${payload.id}/publish`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ version: payload.version }),
  });
  if (!pubRes.ok) {
    throw new Error(`Publish failed (${pubRes.status}): ${await pubRes.text()}`);
  }
}

describe("Phase 6 E2E Integration: Live Hardware Library Server <-> Robot Wars", () => {
  const cleanups: Array<() => Promise<void>> = [];
  const initialStoreSnapshot = useRobotStore.getState();

  afterEach(async () => {
    useRobotStore.setState(initialStoreSnapshot);
    while (cleanups.length > 0) {
      const fn = cleanups.pop()!;
      await fn();
    }
  });

  async function startRealHardwareLibraryServer(existingEnv?: {
    readonly port: number;
    readonly tmpDir: string;
  }) {
    const serverEntry = path.resolve(
      process.cwd(),
      "..",
      "hardware-library",
      "dist",
      "server.js"
    );
    if (!fs.existsSync(serverEntry)) {
      throw new Error(
        `Built Hardware Library server not found at "${serverEntry}". Run hardware-library build first.`
      );
    }

    const tmpDir =
      existingEnv?.tmpDir ??
      fs.mkdtempSync(path.join(os.tmpdir(), "rw-phase6-e2e-"));
    const port = existingEnv?.port ?? (await findFreePort());
    const baseUrl = `http://127.0.0.1:${port}`;

    let proc: ChildProcess | null = spawn(process.execPath, [serverEntry], {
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

    const stopServer = async () => {
      if (!proc) return;
      const p = proc;
      proc = null;
      p.kill();
      await new Promise((r) => setTimeout(r, 150));
    };

    cleanups.push(async () => {
      await stopServer();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    await waitForHealth(baseUrl);
    return { baseUrl, port, tmpDir, stopServer };
  }

  it("validates publish -> live SSE discovery -> version update -> archive -> built-in protection -> STL/GLTF/LiDAR -> robot assembly/save/reload -> offline recovery", async () => {
    const server1 = await startRealHardwareLibraryServer();

    const client = new HardwareLibraryClient({
      baseUrl: server1.baseUrl,
      reconnectBaseDelayMs: 120,
      reconnectMaxDelayMs: 500,
      eventSourceFactory: createHttpSseSource,
    });
    const syncManager = new HardwareLibrarySyncManager({ client });
    cleanups.push(async () => {
      syncManager.stop();
      syncManager.clearRemoteComponents();
    });

    // Start Robot Wars sync BEFORE publishing anything to verify live SSE discovery without restart
    syncManager.start();
    await vi.waitFor(() => {
      expect(syncManager.getSnapshot().status).toBe("connected");
    });
    expect(syncManager.getSnapshot().remoteCount).toBe(0);

    // 1. Publish Arduino Mega 2560 v1.0.0 -> live SSE discovery in Robot Wars
    await publishToServer(server1.baseUrl, makeMegaCanonicalPayload("1.0.0", 0.037));

    await vi.waitFor(() => {
      expect(hardwareRegistry.has("arduino-mega-2560")).toBe(true);
    });
    expect(
      getControllerCatalogue().some((c) => c.id === "arduino-mega-2560")
    ).toBe(true);
    expect(
      getElectricalCatalogue().some((c) => c.id === "elec-arduino-mega-2560")
    ).toBe(true);

    // 2. Publish Arduino Mega 2560 v1.0.1 -> live SSE update without duplicates
    await publishToServer(
      server1.baseUrl,
      makeMegaCanonicalPayload("1.0.1", 0.041),
      { updateExisting: true }
    );

    await vi.waitFor(() => {
      expect(hardwareRegistry.get("arduino-mega-2560")?.specs.massKg).toBe(0.041);
    });
    expect(syncManager.getRemoteMetadata("arduino-mega-2560")?.version).toBe(
      "1.0.1"
    );
    expect(
      getControllerCatalogue().filter((c) => c.id === "arduino-mega-2560")
    ).toHaveLength(1);

    // 3. Built-in protection: publishing a component with built-in ID "arduino-uno" must NOT overwrite built-in
    const builtInUnoBefore = hardwareRegistry.get("arduino-uno");
    await publishToServer(server1.baseUrl, {
      ...makeMegaCanonicalPayload("1.0.0", 0.999),
      id: "arduino-uno",
      legacyIds: [],
      name: "Malicious Override Uno",
    });
    await new Promise((r) => setTimeout(r, 250));
    expect(hardwareRegistry.get("arduino-uno")).toBe(builtInUnoBefore);
    expect(hardwareRegistry.get("arduino-uno")?.specs.massKg).not.toBe(0.999);

    // 4. Upload STL asset + publish STL sensor -> real download, Three.js BufferGeometry & rendering
    const stlPayload: RemoteCanonicalComponentPayload = {
      id: "e2e-stl-tof-sensor",
      version: "1.0.0",
      legacyIds: [],
      name: "E2E STL ToF Sensor",
      category: "sensors",
      subcategory: "distance",
      description: "Custom STL distance sensor.",
      tags: ["tof"],
      provenance: { method: "measured", verified: true, source: "cad" },
      assumptions: [],
      mechanical: {
        dimensions: { length: 0.025, width: 0.025, height: 0.012 },
        massKg: 0.012,
        geometry: { shape: "box", length: 0.025, width: 0.025, height: 0.012 },
        mountingHoles: [],
      },
      electrical: {
        nominalVoltageV: 5,
        connectors: [
          {
            connectorId: "tof-hdr",
            label: "ToF Header",
            connectorType: "pin-header",
            pinCount: 3,
          },
        ],
        pins: [
          {
            pinId: "tof-vcc",
            pinName: "VCC",
            pinNumber: 1,
            pinType: "power",
            role: "power-input",
            direction: "input",
            supportedVoltage: { nominalV: 5, minV: 4.5, maxV: 5.5 },
            currentLimits: { maxContinuousA: 0.04 },
            signalTypes: [],
            isPower: true,
            connectorId: "tof-hdr",
          },
          {
            pinId: "tof-gnd",
            pinName: "GND",
            pinNumber: 2,
            pinType: "ground",
            role: "ground",
            direction: "bidirectional",
            signalTypes: [],
            isGround: true,
            connectorId: "tof-hdr",
          },
          {
            pinId: "tof-sda",
            pinName: "SDA",
            pinNumber: 3,
            pinType: "signal",
            role: "signal-bidirectional",
            direction: "bidirectional",
            supportedVoltage: { nominalV: 5, logicLevelV: 5 },
            signalTypes: ["i2c"],
            digitalCapable: true,
            connectorId: "tof-hdr",
          },
        ],
        sensorProfile: {
          sensorType: "Distance / Ultrasonic",
          interfaceProtocol: "I2C",
          operatingVoltage: "5V",
          rangeOrSpec: "0.05m - 2.0m",
          workshopElectrical: { nominalVoltageV: 5, continuousCurrentA: 0.04 },
          simulationKind: "tof-distance",
          minRangeMeters: 0.05,
          maxRangeMeters: 2.0,
        },
      },
      graphics: {
        modelKind: "stl",
        primaryColor: "#0284c7",
        primitives: [],
        meshUnit: "mm",
        textureIds: [],
      },
      logic: {
        kind: "sensor-distance",
        sensorKind: "tof-distance",
        minRangeMeters: 0.05,
        maxRangeMeters: 2.0,
      },
    };
    await publishToServer(server1.baseUrl, stlPayload, {
      stlBytes: makeBinaryStlBuffer(),
    });
    await vi.waitFor(() => {
      expect(hardwareRegistry.has("e2e-stl-tof-sensor")).toBe(true);
    });
    const stlMod = hardwareRegistry.get("e2e-stl-tof-sensor")!;
    expect(stlMod.assets.modelKind).toBe("stl");
    expect(stlMod.assets.meshRef).toBeDefined();
    expect(getMeshAssetRecord(stlMod.assets.meshRef)).not.toBeNull();
    expect(getOrCreateThreeBufferGeometry(stlMod.assets.meshRef!)).not.toBeNull();

    // Render STL and Procedural Graphics components cleanly
    const stlMarkup = renderToStaticMarkup(
      createElement(stlMod.Graphics, {
        size: [0.025, 0.012, 0.025],
        color: "#0284c7",
        specs: stlMod.specs,
      })
    );
    expect(stlMarkup).toContain("<mesh");
    const megaMod = hardwareRegistry.get("arduino-mega-2560")!;
    const megaMarkup = renderToStaticMarkup(
      createElement(megaMod.Graphics, {
        size: [0.10152, 0.015, 0.0533],
        color: "#00878f",
        specs: megaMod.specs,
      })
    );
    expect(megaMarkup).toContain("<mesh");

    // 5. Publish unsupported GLTF + LiDAR sensor -> explicit capability warnings
    const lidarGltfPayload: RemoteCanonicalComponentPayload = {
      id: "e2e-gltf-lidar",
      version: "1.0.0",
      legacyIds: [],
      name: "E2E GLTF LiDAR",
      category: "sensors",
      subcategory: "distance",
      description: "Unsupported GLTF + LiDAR test component.",
      tags: ["lidar"],
      provenance: { method: "user-authored", verified: false },
      assumptions: [],
      mechanical: {
        dimensions: { length: 0.05, width: 0.05, height: 0.04 },
        massKg: 0.14,
        geometry: { shape: "cylinder", radius: 0.025, length: 0.04, axis: "y" },
        mountingHoles: [],
      },
      electrical: {
        nominalVoltageV: 5,
        connectors: [],
        pins: [],
        sensorProfile: {
          sensorType: "LiDAR",
          interfaceProtocol: "UART",
          operatingVoltage: "5V",
          rangeOrSpec: "0.2m - 12m",
          workshopElectrical: { nominalVoltageV: 5 },
          simulationKind: "lidar",
          minRangeMeters: 0.2,
          maxRangeMeters: 12,
        },
      },
      graphics: {
        modelKind: "gltf",
        primaryColor: "#334155",
        primitives: [],
        textureIds: [],
      },
      logic: {
        kind: "sensor-distance",
        sensorKind: "lidar",
        minRangeMeters: 0.2,
        maxRangeMeters: 12,
      },
    };
    await publishToServer(server1.baseUrl, lidarGltfPayload);
    await vi.waitFor(() => {
      expect(hardwareRegistry.has("e2e-gltf-lidar")).toBe(true);
    });
    const lidarMeta = syncManager.getRemoteMetadata("e2e-gltf-lidar");
    expect(
      lidarMeta?.unsupportedCapabilities.some((msg) => msg.includes("GLTF"))
    ).toBe(true);
    expect(
      lidarMeta?.unsupportedCapabilities.some((msg) => msg.includes("LiDAR"))
    ).toBe(true);

    // 6. Assemble a robot using published Arduino Mega 2560 + published STL ToF sensor + built-in battery
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.confirmFoundation();
    store.installBattery("standard-lipo");
    store.installController("arduino-mega-2560");
    store.installSensor("e2e-stl-tof-sensor");

    const assembledState = useRobotStore.getState();
    const batPart = assembledState.parts.find((p) => p.type === "Battery")!;
    const megaPart = assembledState.parts.find(
      (p) => p.controllerCatalogueId === "arduino-mega-2560"
    )!;
    const sensorPart = assembledState.parts.find(
      (p) => p.sensorCatalogueId === "e2e-stl-tof-sensor"
    )!;
    expect(megaPart).toBeDefined();
    expect(sensorPart).toBeDefined();

    // Wire Mega 5V -> ToF VCC, Mega GND -> ToF GND, Mega SDA -> ToF SDA
    useRobotStore.getState().addElectricalConnection({
      sourcePartId: megaPart.id,
      sourceInterfaceId: "arduino-mega-2560-pwr-out",
      sourcePinId: "pwr-5v",
      targetPartId: sensorPart.id,
      targetInterfaceId: "e2e-stl-tof-sensor-pwr-in",
      targetPinId: "tof-vcc",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    useRobotStore.getState().addElectricalConnection({
      sourcePartId: megaPart.id,
      sourceInterfaceId: "arduino-mega-2560-gnd",
      sourcePinId: "gnd-1",
      targetPartId: sensorPart.id,
      targetInterfaceId: "e2e-stl-tof-sensor-gnd",
      targetPinId: "tof-gnd",
      connectionType: "ground",
      provenance: { method: "user-supplied" },
    });
    useRobotStore.getState().addElectricalConnection({
      sourcePartId: megaPart.id,
      sourceInterfaceId: "arduino-mega-2560-signals",
      sourcePinId: "gpio-d20",
      targetPartId: sensorPart.id,
      targetInterfaceId: "e2e-stl-tof-sensor-signals",
      targetPinId: "tof-sda",
      connectionType: "bus",
      signalProtocol: "i2c",
      provenance: { method: "user-supplied" },
    });

    // Also verify unsupported LiDAR sensor reports unavailable-unsupported when installed
    useRobotStore.getState().installSensor("e2e-gltf-lidar");
    const sensorStatuses = resolveRobotSensors({
      parts: useRobotStore.getState().parts,
      electricalConnections: useRobotStore.getState().electricalConnections,
    });
    const lidarDescriptor = sensorStatuses.find(
      (s) => s.catalogueId === "e2e-gltf-lidar"
    );
    expect(lidarDescriptor?.availability).toBe("unavailable-unsupported");
    expect(lidarDescriptor?.availabilityReason).toContain("LiDAR");

    // Remove lidar before save so wiring validation checks only Mega + ToF + Battery
    const lidarPart = useRobotStore
      .getState()
      .parts.find((p) => p.sensorCatalogueId === "e2e-gltf-lidar")!;
    useRobotStore.getState().removeSensor(lidarPart.id);

    const savedJson = stringifyRobotProject({
      projectName: "Mega Pilot Bot",
      stage: useRobotStore.getState().stage,
      foundationId: useRobotStore.getState().foundationId,
      foundation: useRobotStore.getState().foundation,
      parts: useRobotStore.getState().parts,
      connections: useRobotStore.getState().connections,
      electricalConnections: useRobotStore.getState().electricalConnections,
      drivetrain: useRobotStore.getState().drivetrain,
      hiddenPartIds: useRobotStore.getState().hiddenPartIds,
      selectedId: useRobotStore.getState().selectedId,
      selectedArenaId: useRobotStore.getState().selectedArenaId,
      visualProgram: useRobotStore.getState().visualProgram,
    });

    // 7. Archive a component -> live SSE removal without affecting built-in components
    const archiveRes = await fetch(
      `${server1.baseUrl}/api/v1/components/e2e-gltf-lidar/archive`,
      { method: "POST" }
    );
    expect(archiveRes.status).toBe(200);
    await vi.waitFor(() => {
      expect(hardwareRegistry.has("e2e-gltf-lidar")).toBe(false);
    });
    expect(hardwareRegistry.has("arduino-uno")).toBe(true);

    // 8. Simulate service unavailability + offline project reload!
    await server1.stopServer();
    await syncManager.refresh();
    expect(syncManager.getSnapshot().status).toBe("offline");

    // Clear remote catalogue entries (simulating fresh offline boot) and reset robot store
    syncManager.clearRemoteComponents();
    expect(hardwareRegistry.has("arduino-mega-2560")).toBe(false);
    expect(hardwareRegistry.getAll().length).toBe(builtInHardwareComponents.length);

    useRobotStore.getState().startNewBuild();
    const loaded = parseAndValidateRobotProject(savedJson);
    expect(loaded.success).toBe(true);
    expect(useRobotStore.getState().loadProjectState(loaded)).toBe(true);

    const reloadedState = useRobotStore.getState();
    const reloadedMega = reloadedState.parts.find(
      (p) => p.controllerCatalogueId === "arduino-mega-2560"
    );
    const reloadedTof = reloadedState.parts.find(
      (p) => p.sensorCatalogueId === "e2e-stl-tof-sensor"
    );
    expect(reloadedMega).toBeDefined();
    expect(reloadedMega?.name).toBe("Arduino Mega 2560 Rev3");
    expect(reloadedMega?.massKg).toBe(0.041);
    expect(reloadedTof).toBeDefined();
    expect(batPart.id).toBeTruthy();

    // Critical check: electrical specs, 6 Mega pins, 2 connectors, and all 3 electrical wires survived OFFLINE reload!
    expect(reloadedState.electricalConnections).toHaveLength(3);
    const reloadedMegaElec = resolvePartElectricalSpec(reloadedMega!);
    expect(reloadedMegaElec?.pins).toHaveLength(6);
    expect(reloadedMegaElec?.connectors).toHaveLength(2);
    expect(reloadedMegaElec?.controllerSpec?.digitalPinCount).toBe(54);
    expect(reloadedMegaElec?.controllerSpec?.pwmPinCount).toBe(15);

    const validationAfterOfflineReload = validateElectricalAssembly({
      parts: reloadedState.parts,
      electricalConnections: reloadedState.electricalConnections,
    });
    expect(
      validationAfterOfflineReload.connectionResults[
        reloadedState.electricalConnections[0].id
      ]
    ).toBeDefined();

    // 9. Service recovery: restart server pointing at same SQLite DB & assets -> Robot Wars recovers & re-syncs
    const server2 = await startRealHardwareLibraryServer({
      port: server1.port,
      tmpDir: server1.tmpDir,
    });
    expect(server2.baseUrl).toBe(server1.baseUrl);
    await syncManager.refresh();

    expect(syncManager.getSnapshot().status).toBe("connected");
    expect(hardwareRegistry.has("arduino-mega-2560")).toBe(true);
    expect(hardwareRegistry.has("e2e-stl-tof-sensor")).toBe(true);
    expect(hardwareRegistry.has("e2e-gltf-lidar")).toBe(false);
    expect(getSensorCatalogue().some((s) => s.id === "e2e-stl-tof-sensor")).toBe(
      true
    );

    // Confirm SSE automatically reconnected and receives live publications after server restart
    await publishToServer(
      server2.baseUrl,
      makeMegaCanonicalPayload("1.0.2", 0.045),
      { updateExisting: true }
    );
    await vi.waitFor(() => {
      expect(hardwareRegistry.get("arduino-mega-2560")?.specs.massKg).toBe(
        0.045
      );
    });
  }, 20000);
});
