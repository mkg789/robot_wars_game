import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { WorkshopStageRightPanel } from "../../components/workshop/WorkshopStageRightPanel";
import { HardwareLibraryStatusBadge } from "../../components/workshop/HardwareLibraryStatusBadge";
import { resolvePartElectricalSpec } from "../../features/electrical/logic/electricalComponentAdapters";
import { validateDrivetrain } from "../../features/robot-builder/logic/drivetrain";
import { getMeshAssetRecord } from "../../features/robot-builder/logic/meshAssetRegistry";
import { compileRobotInertiaProfile } from "../../features/robot-builder/logic/robotInertia";
import { compileRobotPerformanceProfile } from "../../features/robot-builder/logic/robotKinematics";
import { compileRobotStabilityProfile } from "../../features/robot-builder/logic/robotStability";
import { classifyPartSensorKind } from "../../features/programming/logic/sensorResolver";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotPart,
} from "../../features/robot-builder/types/robot.types";
import { useRobotStore } from "../../store/robotStore";
import { builtInHardwareComponents } from "../registry/builtInComponents";
import {
  getControllerCatalogue,
  getElectricalCatalogue,
} from "../registry/catalogueProjections";
import { hardwareRegistry } from "../registry/hardwareRegistry";
import { useControllerCatalogue } from "../registry/useHardwareCatalogues";
import {
  DEFAULT_HARDWARE_LIBRARY_BASE_URL,
  validateCanonicalComponentPayload,
  validateComponentsListResponse,
  validatePublishedSnapshot,
  type RemoteCanonicalComponentPayload,
  type RemoteComponentDetail,
  type RemoteComponentsListResponse,
  type RemotePublishedComponentSnapshot,
  type RemoteStoredAssetDescriptor,
} from "./contracts";
import {
  HardwareLibraryClient,
  HardwareLibraryClientError,
  normalizeHardwareLibraryBaseUrl,
  type EventSourceLike,
} from "./hardwareLibraryClient";
import { HardwareLibrarySyncManager } from "./hardwareLibrarySync";
import { adaptPublishedComponentSnapshot } from "./remoteComponentAdapter";

function makeArduinoMegaCanonical(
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
    tags: ["avr", "5v", "microcontroller", "atmega2560"],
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
        {
          holeId: "mh-end-bottom",
          label: "Header End Bottom M3",
          diameterM: 0.0032,
          positionM: [0.04572, -0.01143],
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
          label: "Power Header",
          connectorType: "pin-header",
          pitchMm: 2.54,
          pinCount: 8,
        },
      ],
      pins: [
        {
          pinId: "pwr-5v",
          pinName: "5V",
          pinNumber: 1,
          pinType: "power",
          role: "power-output",
          direction: "output",
          supportedVoltage: { nominalV: 5 },
          signalTypes: [],
          isPower: true,
          connectorId: "power-header",
        },
        {
          pinId: "gnd-1",
          pinName: "GND",
          pinNumber: 2,
          pinType: "ground",
          role: "ground",
          direction: "bidirectional",
          signalTypes: [],
          isGround: true,
          connectorId: "power-header",
        },
        {
          pinId: "pwm-d2",
          pinName: "D2 (PWM)",
          pinNumber: 3,
          pinType: "signal",
          role: "signal-bidirectional",
          direction: "bidirectional",
          supportedVoltage: { nominalV: 5, minV: 0, maxV: 5, logicLevelV: 5 },
          signalTypes: ["digital", "pwm"],
          digitalCapable: true,
          pwmCapable: true,
          connectorId: "power-header",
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

function makePublishedSnapshot(
  component: RemoteCanonicalComponentPayload,
  revision = 1,
  assets: readonly RemoteStoredAssetDescriptor[] = []
): RemotePublishedComponentSnapshot {
  return {
    schemaVersion: "1.0.0",
    componentId: component.id,
    version: component.version,
    revision,
    publishedAt: "2026-12-08T00:00:00.000Z",
    checksumSha256: `sha256-${component.id}-${component.version}-r${revision}`,
    component,
    assets,
  };
}

function makeBinaryStlBuffer(): ArrayBuffer {
  const buf = new ArrayBuffer(84 + 50);
  const view = new DataView(buf);
  view.setUint32(80, 1, true);
  // Triangle: (0,0,0), (10,0,0), (0,10,0)
  view.setFloat32(96, 0, true);
  view.setFloat32(100, 0, true);
  view.setFloat32(104, 0, true);
  view.setFloat32(108, 10, true);
  view.setFloat32(112, 0, true);
  view.setFloat32(116, 0, true);
  view.setFloat32(120, 0, true);
  view.setFloat32(124, 10, true);
  view.setFloat32(128, 0, true);
  return buf;
}

class FakeEventSource implements EventSourceLike {
  readyState = 0;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  closed = false;
  private readonly listeners = new Map<string, Array<(event: MessageEvent) => void>>();

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    const existing = this.listeners.get(type) ?? [];
    existing.push(listener);
    this.listeners.set(type, existing);
  }

  emitOpen(): void {
    this.readyState = 1;
    this.onopen?.(new Event("open"));
  }

  emitNamedEvent(type: string, data: unknown): void {
    const msg = { data: JSON.stringify(data) } as MessageEvent;
    for (const listener of this.listeners.get(type) ?? []) {
      listener(msg);
    }
  }

  emitRawNamedEvent(type: string, rawData: string): void {
    const msg = { data: rawData } as MessageEvent;
    for (const listener of this.listeners.get(type) ?? []) {
      listener(msg);
    }
  }

  emitClosedError(): void {
    this.readyState = 2;
    this.onerror?.(new Event("error"));
  }

  close(): void {
    this.closed = true;
    this.readyState = 2;
  }
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("Phase 5: Robot Wars <-> Hardware Library Integration", () => {
  const createdSyncManagers: HardwareLibrarySyncManager[] = [];

  afterEach(() => {
    while (createdSyncManagers.length > 0) {
      const mgr = createdSyncManagers.pop()!;
      mgr.stop();
      mgr.clearRemoteComponents();
    }
    hardwareRegistry.unregister("arduino-mega-2560");
    hardwareRegistry.unregister("remote-stl-sensor");
    hardwareRegistry.unregister("remote-lidar-sensor");
    vi.restoreAllMocks();
  });

  describe("1. API client and payload validation", () => {
    it("defaults to http://127.0.0.1:4180 and normalizes/validates base URLs", () => {
      const defaultClient = new HardwareLibraryClient();
      expect(defaultClient.baseUrl).toBe(DEFAULT_HARDWARE_LIBRARY_BASE_URL);
      expect(defaultClient.apiUrl("/components")).toBe(
        "http://127.0.0.1:4180/api/v1/components"
      );

      expect(
        normalizeHardwareLibraryBaseUrl("http://localhost:4199/api/v1/")
      ).toBe("http://localhost:4199");

      expect(() =>
        normalizeHardwareLibraryBaseUrl("ftp://127.0.0.1:4180")
      ).toThrow(HardwareLibraryClientError);
    });

    it("rejects malformed canonical component payloads and enforces invariants", () => {
      const valid = makeArduinoMegaCanonical();
      expect(validateCanonicalComponentPayload(valid).ok).toBe(true);

      const badId = { ...valid, id: "Invalid ID!" };
      expect(validateCanonicalComponentPayload(badId).ok).toBe(false);

      const badVoltageRange = {
        ...valid,
        electrical: {
          ...valid.electrical,
          minVoltageV: 12,
          maxVoltageV: 5,
        },
      };
      expect(validateCanonicalComponentPayload(badVoltageRange).ok).toBe(false);

      const dupPins = {
        ...valid,
        electrical: {
          ...valid.electrical,
          pins: [valid.electrical.pins[0], valid.electrical.pins[0]],
        },
      };
      expect(validateCanonicalComponentPayload(dupPins).ok).toBe(false);

      const badLogic = {
        ...valid,
        logic: { kind: "eval-arbitrary-js", code: "alert(1)" },
      };
      expect(validateCanonicalComponentPayload(badLogic).ok).toBe(false);

      expect(
        validateComponentsListResponse({
          contractVersion: "1.0.0",
          items: [{ id: "" }],
          total: 1,
          page: 1,
          limit: 20,
          totalPages: 1,
        }).ok
      ).toBe(false);
    });

    it("fetches published components, details, immutable versions, and same-origin assets", async () => {
      const mega = makeArduinoMegaCanonical("1.0.0");
      const snapshot = makePublishedSnapshot(mega, 1, [
        {
          assetId: "asset-stl-1",
          componentId: mega.id,
          fileName: "mega.stl",
          kind: "mesh-stl",
          mimeType: "model/stl",
          byteLength: 134,
          sha256: "abc",
          createdAt: "2026-12-08T00:00:00.000Z",
          downloadUrl: `/api/v1/components/${mega.id}/assets/asset-stl-1`,
        },
      ]);

      const detail: RemoteComponentDetail = {
        id: mega.id,
        legacyIds: mega.legacyIds,
        name: mega.name,
        category: mega.category,
        subcategory: mega.subcategory,
        status: "published",
        latestDraftVersion: "1.0.0",
        latestPublishedVersion: "1.0.0",
        latestPublishedRevision: 1,
        createdAt: "2026-12-08T00:00:00.000Z",
        updatedAt: "2026-12-08T00:00:00.000Z",
        archivedAt: null,
        contractVersion: "1.0.0",
        draft: mega,
        published: snapshot,
        assets: snapshot.assets,
      };

      const listResponse: RemoteComponentsListResponse = {
        contractVersion: "1.0.0",
        items: [
          {
            id: detail.id,
            legacyIds: detail.legacyIds,
            name: detail.name,
            category: detail.category,
            subcategory: detail.subcategory,
            status: "published",
            latestDraftVersion: "1.0.0",
            latestPublishedVersion: "1.0.0",
            latestPublishedRevision: 1,
            createdAt: detail.createdAt,
            updatedAt: detail.updatedAt,
            archivedAt: null,
          },
        ],
        total: 1,
        page: 1,
        limit: 50,
        totalPages: 1,
      };

      const stlBytes = makeBinaryStlBuffer();
      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/components?") && url.includes("status=published")) {
          return jsonResponse(listResponse);
        }
        if (url.endsWith(`/components/${mega.id}`)) {
          return jsonResponse(detail);
        }
        if (url.endsWith(`/components/${mega.id}/versions`)) {
          return jsonResponse({
            contractVersion: "1.0.0",
            componentId: mega.id,
            versions: [snapshot],
          });
        }
        if (url.endsWith(`/components/${mega.id}/versions/1.0.0`)) {
          return jsonResponse(snapshot);
        }
        if (url.endsWith(`/components/${mega.id}/assets/asset-stl-1`)) {
          return new Response(stlBytes, { status: 200 });
        }
        return jsonResponse({ error: { message: "Not found" } }, 404);
      });

      const client = new HardwareLibraryClient({
        baseUrl: "http://127.0.0.1:4180",
        fetchImpl: fetchMock as unknown as typeof fetch,
      });

      const listed = await client.listAllPublishedComponents();
      expect(listed).toHaveLength(1);
      expect(listed[0].id).toBe("arduino-mega-2560");

      const fetchedDetail = await client.getComponentDetail("arduino-mega-2560");
      expect(fetchedDetail.published?.version).toBe("1.0.0");

      const versions = await client.listComponentVersions("arduino-mega-2560");
      expect(versions.versions).toHaveLength(1);

      const immutable = await client.getComponentVersion(
        "arduino-mega-2560",
        "1.0.0"
      );
      expect(validatePublishedSnapshot(immutable).ok).toBe(true);

      const downloaded = await client.fetchAssetArrayBuffer(
        snapshot.assets[0].downloadUrl
      );
      expect(downloaded.byteLength).toBe(stlBytes.byteLength);

      await expect(
        client.fetchAssetArrayBuffer("https://evil.example.com/payload.stl")
      ).rejects.toMatchObject({ code: "INVALID_URL" });
    });
  });

  describe("2. Canonical component-to-module conversion", () => {
    it("translates Arduino Mega 2560 into Robot Wars specs, electrical pins, connectors, and safe logic", () => {
      const mega = makeArduinoMegaCanonical();
      const snapshot = makePublishedSnapshot(mega);
      const { module, metadata } = adaptPublishedComponentSnapshot(snapshot);

      expect(module.id).toBe("arduino-mega-2560");
      expect(module.legacyIds).toEqual(["elec-arduino-mega-2560"]);
      expect(module.category).toBe("controllers");
      expect(module.specs.dimensions).toEqual({
        length: 0.10152,
        width: 0.0533,
        height: 0.015,
      });
      expect(module.specs.massKg).toBe(0.037);
      expect(module.specs.controllerProfile?.processor).toBe("ATmega2560");
      expect(module.specs.controllerProfile?.boardVariant).toBe(
        "arduino-mega-2560"
      );
      expect(module.specs.engineeringSpec?.category).toBe("controller");
      if (module.specs.engineeringSpec?.category === "controller") {
        expect(module.specs.engineeringSpec.interfaces?.digitalIoPins).toBe(54);
        expect(module.specs.engineeringSpec.interfaces?.pwmOutputs).toBe(15);
        expect(module.specs.engineeringSpec.interfaces?.analogInputs).toBe(16);
      }

      expect(metadata.unsupportedCapabilities).toEqual([]);
      expect(metadata.electricalPinsCount).toBe(3);
      expect(metadata.electricalConnectorsCount).toBe(1);

      const dummyPart: RobotPart = {
        id: "ctrl-mega-1",
        name: module.name,
        type: "Controller",
        position: [0, 0.1, 0],
        rotation: [0, 0, 0],
        size: [0.10152, 0.015, 0.0533],
        color: module.specs.color,
        mass: module.specs.massKg,
        controllerCatalogueId: module.id,
      };
      const resolvedElec = module.logic.resolveElectricalSpec?.(
        dummyPart,
        module.specs
      );
      expect(resolvedElec?.pins.map((p) => p.pinName)).toEqual([
        "5V",
        "GND",
        "D2 (PWM)",
      ]);
      expect(resolvedElec?.connectors.map((c) => c.name)).toEqual([
        "Power Header",
      ]);
      expect(resolvedElec?.controllerSpec?.pwmPinCount).toBe(15);
    });

    it("explicitly identifies unsupported GLTF graphics and LiDAR/unsupported sensor capabilities", () => {
      const lidarPayload: RemoteCanonicalComponentPayload = {
        id: "remote-lidar-sensor",
        version: "1.0.0",
        legacyIds: [],
        name: "Remote 2D LiDAR",
        category: "sensors",
        subcategory: "distance",
        description: "360-degree planar LiDAR scanner.",
        tags: ["lidar"],
        provenance: { method: "user-authored", verified: false },
        assumptions: [],
        mechanical: {
          dimensions: { length: 0.055, width: 0.055, height: 0.04 },
          massKg: 0.16,
          geometry: { shape: "cylinder", radius: 0.0275, length: 0.04, axis: "y" },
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
            rangeOrSpec: "0.15m - 12m",
            workshopElectrical: { nominalVoltageV: 5 },
            simulationKind: "lidar",
            minRangeMeters: 0.15,
            maxRangeMeters: 12,
          },
        },
        graphics: {
          modelKind: "gltf",
          primaryColor: "#0f172a",
          primitives: [],
          textureIds: [],
        },
        logic: {
          kind: "sensor-distance",
          sensorKind: "lidar",
          minRangeMeters: 0.15,
          maxRangeMeters: 12,
        },
      };

      const { module, metadata } = adaptPublishedComponentSnapshot(
        makePublishedSnapshot(lidarPayload)
      );

      expect(module.assets.modelKind).toBe("procedural");
      expect(module.logic.sensorBehavior?.isSupportedInSimulation).toBe(false);
      expect(metadata.unsupportedCapabilities.length).toBeGreaterThanOrEqual(2);
      expect(
        metadata.unsupportedCapabilities.some((msg) => msg.includes("GLTF"))
      ).toBe(true);
      expect(
        metadata.unsupportedCapabilities.some((msg) => msg.includes("LiDAR"))
      ).toBe(true);

      hardwareRegistry.register(module);
      const sensorPart: RobotPart = {
        id: "sensor-lidar-test",
        name: module.name,
        type: "Sensor",
        position: [0.1, 0.1, 0],
        rotation: [0, 0, 0],
        size: [0.055, 0.04, 0.055],
        color: "#0f172a",
        mass: 0.16,
        sensorCatalogueId: module.id,
      };
      expect(classifyPartSensorKind(sensorPart)).toBe("tof-distance");
    });
  });

  describe("3. Dynamic registry sync, duplicate prevention, version updates, SSE, and offline fallback", () => {
    it("discovers Arduino Mega 2560, prevents duplicate registration, updates versions via SSE, and handles archive without affecting built-ins", async () => {
      const builtInCountBefore = hardwareRegistry.getAll().length;
      expect(builtInCountBefore).toBe(builtInHardwareComponents.length);

      let currentMega = makeArduinoMegaCanonical("1.0.0", 0.037);
      let currentSnapshot = makePublishedSnapshot(currentMega, 1);
      let currentStatus: "published" | "archived" = "published";
      const eventSources: FakeEventSource[] = [];

      const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
        const url = String(input);
        if (url.includes("/components?") && url.includes("status=published")) {
          return jsonResponse({
            contractVersion: "1.0.0",
            items:
              currentStatus === "published"
                ? [
                    {
                      id: currentMega.id,
                      legacyIds: currentMega.legacyIds,
                      name: currentMega.name,
                      category: currentMega.category,
                      subcategory: currentMega.subcategory,
                      status: "published",
                      latestDraftVersion: currentMega.version,
                      latestPublishedVersion: currentMega.version,
                      latestPublishedRevision: currentSnapshot.revision,
                      createdAt: "2026-12-08T00:00:00.000Z",
                      updatedAt: "2026-12-08T00:00:00.000Z",
                      archivedAt: null,
                    },
                  ]
                : [],
            total: currentStatus === "published" ? 1 : 0,
            page: 1,
            limit: 50,
            totalPages: 1,
          });
        }
        if (url.endsWith(`/components/${currentMega.id}`)) {
          return jsonResponse({
            id: currentMega.id,
            legacyIds: currentMega.legacyIds,
            name: currentMega.name,
            category: currentMega.category,
            subcategory: currentMega.subcategory,
            status: currentStatus,
            latestDraftVersion: currentMega.version,
            latestPublishedVersion: currentMega.version,
            latestPublishedRevision: currentSnapshot.revision,
            createdAt: "2026-12-08T00:00:00.000Z",
            updatedAt: "2026-12-08T00:00:00.000Z",
            archivedAt:
              currentStatus === "archived" ? "2026-12-08T01:00:00.000Z" : null,
            contractVersion: "1.0.0",
            draft: currentMega,
            published: currentSnapshot,
            assets: [],
          });
        }
        if (url.endsWith(`/components/${currentMega.id}/versions/1.1.0`)) {
          return jsonResponse(currentSnapshot);
        }
        return jsonResponse({ error: { message: "Not found" } }, 404);
      });

      const client = new HardwareLibraryClient({
        fetchImpl: fetchMock as unknown as typeof fetch,
        eventSourceFactory: () => {
          const es = new FakeEventSource();
          eventSources.push(es);
          return es;
        },
      });
      const syncManager = new HardwareLibrarySyncManager({ client });
      createdSyncManagers.push(syncManager);

      syncManager.start();
      await vi.waitFor(() => {
        expect(hardwareRegistry.has("arduino-mega-2560")).toBe(true);
      });

      eventSources[0].emitOpen();
      expect(syncManager.getSnapshot().status).toBe("connected");
      expect(syncManager.getSnapshot().remoteCount).toBe(1);

      // Pilot checks: discoverable in controller & electrical catalogues, installable, exposes pins
      function ControllerProbe() {
        const items = useControllerCatalogue();
        return createElement(
          "div",
          null,
          items.map((c) => c.id).join(",")
        );
      }
      expect(renderToStaticMarkup(createElement(ControllerProbe))).toContain(
        "arduino-mega-2560"
      );
      expect(
        getControllerCatalogue().some((c) => c.id === "arduino-mega-2560")
      ).toBe(true);
      expect(
        getElectricalCatalogue().some((c) => c.id === "elec-arduino-mega-2560")
      ).toBe(true);

      // Install Mega 2560 in Robot Store and inspect pins/specs
      const initialStore = useRobotStore.getState();
      try {
        useRobotStore.getState().startNewBuild();
        useRobotStore.getState().confirmFoundation();
        useRobotStore.getState().installController("arduino-mega-2560");
        const installedMega = useRobotStore
          .getState()
          .parts.find((p) => p.controllerCatalogueId === "arduino-mega-2560");
        expect(installedMega).toBeDefined();
        const elecSpec = resolvePartElectricalSpec(installedMega!);
        expect(elecSpec?.pins.map((p) => p.pinName)).toEqual([
          "5V",
          "GND",
          "D2 (PWM)",
        ]);
        expect(elecSpec?.controllerSpec?.digitalPinCount).toBe(54);
      } finally {
        useRobotStore.setState(initialStore);
      }

      // Duplicate prevention: refreshing with no version/revision change must not re-register
      const versionBeforeRefresh = hardwareRegistry.getSnapshotVersion();
      await syncManager.refresh();
      expect(hardwareRegistry.getSnapshotVersion()).toBe(versionBeforeRefresh);
      expect(
        getControllerCatalogue().filter((c) => c.id === "arduino-mega-2560")
      ).toHaveLength(1);

      // Draft events must be ignored
      eventSources[0].emitNamedEvent("component.updated", {
        eventId: "evt-draft-1",
        type: "component.updated",
        componentId: "arduino-mega-2560",
        category: "controllers",
        status: "draft",
        version: "1.1.0",
        timestamp: "2026-12-08T00:05:00.000Z",
      });
      expect(
        hardwareRegistry.get("arduino-mega-2560")?.specs.massKg
      ).toBe(0.037);

      // Version update via SSE component.published (1.1.0, revision 2)
      currentMega = makeArduinoMegaCanonical("1.1.0", 0.042);
      currentSnapshot = makePublishedSnapshot(currentMega, 2);
      eventSources[0].emitNamedEvent("component.published", {
        eventId: "evt-pub-2",
        type: "component.published",
        componentId: "arduino-mega-2560",
        category: "controllers",
        status: "published",
        version: "1.1.0",
        revision: 2,
        checksumSha256: currentSnapshot.checksumSha256,
        timestamp: "2026-12-08T00:10:00.000Z",
      });

      await vi.waitFor(() => {
        expect(
          hardwareRegistry.get("arduino-mega-2560")?.specs.massKg
        ).toBe(0.042);
      });
      expect(
        syncManager.getRemoteMetadata("arduino-mega-2560")?.version
      ).toBe("1.1.0");
      expect(
        getControllerCatalogue().filter((c) => c.id === "arduino-mega-2560")
      ).toHaveLength(1);

      // Archive event removes remote component without affecting built-in components
      currentStatus = "archived";
      eventSources[0].emitNamedEvent("component.archived", {
        eventId: "evt-arch-1",
        type: "component.archived",
        componentId: "arduino-mega-2560",
        category: "controllers",
        status: "archived",
        version: "1.1.0",
        timestamp: "2026-12-08T00:20:00.000Z",
      });

      await vi.waitFor(() => {
        expect(hardwareRegistry.has("arduino-mega-2560")).toBe(false);
      });
      expect(hardwareRegistry.getAll().length).toBe(builtInCountBefore);
      expect(hardwareRegistry.has("arduino-uno")).toBe(true);
    });

    it("loads STL 3D mesh assets when valid and handles invalid STL or offline server gracefully", async () => {
      const stlComponent: RemoteCanonicalComponentPayload = {
        id: "remote-stl-sensor",
        version: "1.0.0",
        legacyIds: [],
        name: "Remote STL Proximity Sensor",
        category: "sensors",
        subcategory: "optical",
        description: "Custom STL sensor module.",
        tags: [],
        provenance: { method: "measured", verified: true, source: "bench" },
        assumptions: [],
        mechanical: {
          dimensions: { length: 0.03, width: 0.02, height: 0.01 },
          massKg: 0.015,
          geometry: { shape: "box", length: 0.03, width: 0.02, height: 0.01 },
          mountingHoles: [],
        },
        electrical: {
          nominalVoltageV: 5,
          connectors: [],
          pins: [],
          sensorProfile: {
            sensorType: "IR",
            interfaceProtocol: "GPIO",
            operatingVoltage: "5V",
            rangeOrSpec: "0.2m",
            workshopElectrical: { nominalVoltageV: 5 },
            simulationKind: "ir-proximity",
            thresholdMeters: 0.2,
          },
        },
        graphics: {
          modelKind: "stl",
          primaryColor: "#0284c7",
          primitives: [],
          meshUnit: "mm",
          textureIds: [],
        },
        logic: { kind: "sensor-ir", thresholdMeters: 0.2 },
      };

      const stlAsset: RemoteStoredAssetDescriptor = {
        assetId: "stl-asset-99",
        componentId: stlComponent.id,
        fileName: "sensor.stl",
        kind: "mesh-stl",
        mimeType: "model/stl",
        byteLength: 134,
        sha256: "deadbeef",
        createdAt: "2026-12-08T00:00:00.000Z",
        downloadUrl: `/api/v1/components/${stlComponent.id}/assets/stl-asset-99`,
      };
      const snapshot = makePublishedSnapshot(stlComponent, 1, [stlAsset]);

      const client = new HardwareLibraryClient({
        fetchImpl: (async (input: RequestInfo | URL) => {
          const url = String(input);
          if (url.includes("/components?")) {
            return jsonResponse({
              contractVersion: "1.0.0",
              items: [
                {
                  id: stlComponent.id,
                  legacyIds: [],
                  name: stlComponent.name,
                  category: stlComponent.category,
                  subcategory: stlComponent.subcategory,
                  status: "published",
                  latestDraftVersion: "1.0.0",
                  latestPublishedVersion: "1.0.0",
                  latestPublishedRevision: 1,
                  createdAt: "2026-12-08T00:00:00.000Z",
                  updatedAt: "2026-12-08T00:00:00.000Z",
                  archivedAt: null,
                },
              ],
              total: 1,
              page: 1,
              limit: 50,
              totalPages: 1,
            });
          }
          if (url.endsWith(`/components/${stlComponent.id}`)) {
            return jsonResponse({
              id: stlComponent.id,
              legacyIds: [],
              name: stlComponent.name,
              category: stlComponent.category,
              subcategory: stlComponent.subcategory,
              status: "published",
              latestDraftVersion: "1.0.0",
              latestPublishedVersion: "1.0.0",
              latestPublishedRevision: 1,
              createdAt: "2026-12-08T00:00:00.000Z",
              updatedAt: "2026-12-08T00:00:00.000Z",
              archivedAt: null,
              contractVersion: "1.0.0",
              draft: stlComponent,
              published: snapshot,
              assets: [stlAsset],
            });
          }
          return new Response(makeBinaryStlBuffer(), { status: 200 });
        }) as unknown as typeof fetch,
      });

      const syncManager = new HardwareLibrarySyncManager({ client });
      createdSyncManagers.push(syncManager);

      await syncManager.refresh();
      const registered = hardwareRegistry.get("remote-stl-sensor");
      expect(registered?.assets.modelKind).toBe("stl");
      expect(registered?.assets.meshRef).toBeDefined();
      expect(getMeshAssetRecord(registered?.assets.meshRef)).not.toBeNull();

      // Offline fallback preserves built-ins cleanly
      const offlineClient = new HardwareLibraryClient({
        fetchImpl: (async () => {
          throw new TypeError("ECONNREFUSED");
        }) as unknown as typeof fetch,
      });
      const offlineSync = new HardwareLibrarySyncManager({
        client: offlineClient,
      });
      createdSyncManagers.push(offlineSync);

      await offlineSync.refresh();
      expect(offlineSync.getSnapshot().status).toBe("offline");
      expect(offlineSync.getSnapshot().lastError).toBeTruthy();
      expect(getControllerCatalogue()).toHaveLength(4);
      expect(hardwareRegistry.has("arduino-uno")).toBe(true);
    });

    it("handles SSE connection errors and schedules reconnection without overwriting built-ins", async () => {
      vi.useFakeTimers();
      try {
        const createdSources: FakeEventSource[] = [];
        const client = new HardwareLibraryClient({
          reconnectBaseDelayMs: 100,
          reconnectMaxDelayMs: 400,
          fetchImpl: (async () =>
            jsonResponse({
              contractVersion: "1.0.0",
              items: [],
              total: 0,
              page: 1,
              limit: 50,
              totalPages: 1,
            })) as unknown as typeof fetch,
          eventSourceFactory: () => {
            const es = new FakeEventSource();
            createdSources.push(es);
            return es;
          },
        });

        const states: string[] = [];
        const unsub = client.subscribeToEvents({
          onEvent: () => {},
          onConnectionStateChange: (s) => states.push(s),
        });

        expect(createdSources).toHaveLength(1);
        createdSources[0].emitRawNamedEvent("component.published", "{bad-json");
        createdSources[0].emitClosedError();
        expect(states).toContain("reconnecting");

        await vi.advanceTimersByTimeAsync(150);
        expect(createdSources).toHaveLength(2);

        unsub();
        expect(createdSources[1].closed).toBe(true);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe("4. UI catalogue badge & pilot controller spec rendering", () => {
    it("renders HardwareLibraryStatusBadge and Arduino Mega 2560 specifications in WorkshopStageRightPanel", () => {
      const badgeHtml = renderToStaticMarkup(
        createElement(HardwareLibraryStatusBadge)
      );
      expect(badgeHtml).toContain("Library:");
      expect(badgeHtml).toContain("Refresh");

      const megaSnapshot = makePublishedSnapshot(makeArduinoMegaCanonical());
      const { module } = adaptPublishedComponentSnapshot(megaSnapshot);
      hardwareRegistry.register(module);

      const megaDef = getControllerCatalogue().find(
        (c) => c.id === "arduino-mega-2560"
      )!;
      expect(megaDef).toBeDefined();

      const foundation: FoundationConfig = {
        modelId: "compact-square",
        length: 0.3,
        width: 0.3,
        height: 0.08,
        includeTopPlate: true,
        includeFrontCover: false,
        confirmed: true,
      };
      const drivetrain: DrivetrainConfiguration = {
        type: "differential-2",
        left: [],
        right: [],
        mappingCustomized: false,
      };
      const stabilityProfile = compileRobotStabilityProfile(
        [],
        [],
        drivetrain,
        foundation
      );
      const performanceProfile = compileRobotPerformanceProfile(
        [],
        [],
        drivetrain,
        stabilityProfile
      );
      const inertiaProfile = compileRobotInertiaProfile(
        [],
        drivetrain,
        stabilityProfile.centerOfMass
      );
      const drivetrainValidation = validateDrivetrain(
        drivetrain,
        [],
        [],
        foundation
      );

      const panelHtml = renderToStaticMarkup(
        createElement(WorkshopStageRightPanel, {
          stage: "controller",
          foundation,
          parts: [],
          selectedPart: null,
          drivetrain,
          drivetrainSlotCount: 1,
          drivetrainValidation,
          poweredWheelAssemblies: [],
          mountedMotors: [],
          mountedWheels: [],
          wheelByMotorId: new Map(),
          motorMountZones: [],
          occupiedZoneIds: new Set<string | undefined>(),
          structuralMotorCarriers: [],
          selectedMotorDefinition: undefined,
          selectedMountZoneId: null,
          selectedWheelDefinition: undefined,
          selectedWheelMotor: undefined,
          selectedWheelMotorId: null,
          selectedWheelMotorDefinition: undefined,
          selectedMotorWheel: undefined,
          selectedWheelDiameterCm: 10,
          selectedWheelWidthCm: 4,
          selectedBatteryCatalogueId: null,
          selectedBatteryDefinition: undefined,
          installedBattery: undefined,
          installedBatteryDefinition: undefined,
          selectedControllerCatalogueId: "arduino-mega-2560",
          selectedControllerDefinition: megaDef,
          installedController: undefined,
          installedControllerDefinition: undefined,
          selectedSensorCatalogueId: null,
          selectedSensorDefinition: undefined,
          installedSensors: [],
          performanceProfile,
          stabilityProfile,
          inertiaProfile,
          getMotorLocationLabel: () => "",
          onSetStage: () => {},
          onInspectFoundationChassis: () => {},
          onOpenPartInspector: () => {},
          onUpdateFoundationDimensions: () => {},
          onConfigureProceduralFoundation: () => {},
          onSetFoundationOptions: () => {},
          onConfirmFoundation: () => {},
          onInstallBattery: () => {},
          onRemoveBattery: () => {},
          onInstallController: () => {},
          onRemoveController: () => {},
          onInstallSensor: () => {},
          onRemoveSensor: () => {},
          onSelectMountZone: () => {},
          onPlaceMotor: () => {},
          onMountMotorToParent: () => null,
          onReplaceMotor: () => {},
          onRemoveMotor: () => {},
          onRotateMotor: () => {},
          onUpdateSelectedWheelDimensions: () => {},
          onSelectWheelMotor: () => {},
          onAssignWheel: () => {},
          onRemoveWheel: () => {},
          onSetDrivetrainType: () => false,
          onSetDrivetrainAssignment: () => {},
          onApplySuggestedDrivetrainMapping: () => false,
          onFinishBuild: () => {},
        })
      );

      expect(panelHtml).toContain("Arduino Mega 2560 Rev3");
      expect(panelHtml).toContain("ATmega2560");
      expect(panelHtml).toContain("16 MHz");
      expect(panelHtml).toContain("4.75–12V");
      expect(panelHtml).toContain("54 / 15 / 16");
      expect(panelHtml).toContain("Power Header");
      expect(panelHtml).toContain("5V, GND, D2 (PWM)");
    });

    it("validates driver/communication/structural profiles, snapshot consistency, and built-in 56-module regression", () => {
      expect(builtInHardwareComponents).toHaveLength(56);
      for (const builtIn of builtInHardwareComponents) {
        expect(hardwareRegistry.has(builtIn.id)).toBe(true);
      }

      const base = makeArduinoMegaCanonical();
      const badDriver = {
        ...base,
        category: "motor-drivers" as const,
        electrical: {
          ...base.electrical,
          motorDriverProfile: {
            channelCount: 0,
            driverTopology: "",
            continuousCurrentPerChannelA: -1,
            peakCurrentPerChannelA: 2,
            maxSupplyVoltageV: 24,
            workshopElectrical: { nominalVoltageV: 12 },
          },
        },
      };
      expect(validateCanonicalComponentPayload(badDriver).ok).toBe(false);

      const badComm = {
        ...base,
        category: "communication-modules" as const,
        electrical: {
          ...base.electrical,
          communicationProfile: {
            protocol: "",
            logicVoltageV: 0,
            workshopElectrical: { nominalVoltageV: 3.3 },
          },
        },
      };
      expect(validateCanonicalComponentPayload(badComm).ok).toBe(false);

      const badStructural = {
        ...base,
        category: "structural-components" as const,
        electrical: {
          ...base.electrical,
          structuralProfile: {
            structuralCategory: "chassis",
            material: "",
            visualShape: "box",
            minDimensions: { length: -1, width: 0.1, height: 0.05 },
            maxDimensions: { length: 0.5, width: 0.3, height: 0.1 },
          },
        },
      };
      expect(validateCanonicalComponentPayload(badStructural).ok).toBe(false);

      const mismatchedSnapshot = {
        ...makePublishedSnapshot(base),
        componentId: "different-component-id",
      };
      expect(validatePublishedSnapshot(mismatchedSnapshot).ok).toBe(false);

      const validCommPayload: RemoteCanonicalComponentPayload = {
        ...base,
        id: "remote-uart-radio",
        category: "communication-modules",
        subcategory: "transceivers",
        name: "Remote UART Telemetry Radio",
        electrical: {
          nominalVoltageV: 5,
          connectors: [],
          pins: [],
          communicationProfile: {
            protocol: "UART",
            dataRateKbps: 115.2,
            frequencyBand: "915 MHz",
            logicVoltageV: 3.3,
            workshopElectrical: { nominalVoltageV: 5 },
          },
        },
        logic: { kind: "electrical-module" },
      };
      const commAdapted = adaptPublishedComponentSnapshot(
        makePublishedSnapshot(validCommPayload)
      );
      expect(
        commAdapted.module.specs.assumptions?.some((a) =>
          a.includes("UART") && a.includes("915 MHz")
        )
      ).toBe(true);
      expect(commAdapted.module.specs.connectivityProfile?.protocol).toBe("UART");

      const validDriverPayload: RemoteCanonicalComponentPayload = {
        ...base,
        id: "remote-drv8833-driver",
        category: "motor-drivers",
        subcategory: "h-bridge",
        name: "Remote DRV8833 Dual Motor Driver",
        electrical: {
          nominalVoltageV: 5,
          connectors: [],
          pins: [],
          motorDriverProfile: {
            channelCount: 2,
            driverTopology: "dual-h-bridge",
            continuousCurrentPerChannelA: 1.5,
            peakCurrentPerChannelA: 2.0,
            maxSupplyVoltageV: 10.8,
            workshopElectrical: { nominalVoltageV: 5 },
          },
        },
        logic: { kind: "electrical-module" },
      };
      const driverAdapted = adaptPublishedComponentSnapshot(
        makePublishedSnapshot(validDriverPayload)
      );
      expect(driverAdapted.module.specs.motorDriverProfile?.channelCount).toBe(2);
      expect(driverAdapted.module.specs.motorDriverProfile?.driverTopology).toBe(
        "dual-h-bridge"
      );

      const validRegulatorPayload: RemoteCanonicalComponentPayload = {
        ...base,
        id: "remote-buck-3v3",
        category: "batteries",
        subcategory: "regulators",
        name: "Remote 3.3V Buck Regulator",
        electrical: {
          nominalVoltageV: 3.3,
          connectors: [],
          pins: [],
        },
        logic: { kind: "electrical-module" },
      };
      const regulatorAdapted = adaptPublishedComponentSnapshot(
        makePublishedSnapshot(validRegulatorPayload)
      );
      expect(regulatorAdapted.module.specs.powerModuleProfile?.powerRole).toBe(
        "buck"
      );
    });

    it("renders Graphics for procedural, cylinder fallback, and STL meshTransform safely", () => {
      const megaAdapted = adaptPublishedComponentSnapshot(
        makePublishedSnapshot(makeArduinoMegaCanonical())
      );
      const procHtml = renderToStaticMarkup(
        createElement(megaAdapted.module.Graphics, {
          size: [0.10152, 0.015, 0.0533],
          color: "#00878f",
          specs: megaAdapted.module.specs,
        })
      );
      expect(procHtml).toContain("#00878f");

      const wheelPayload: RemoteCanonicalComponentPayload = {
        id: "remote-wheel-fallback",
        version: "1.0.0",
        legacyIds: [],
        name: "Remote Fallback Wheel",
        category: "wheels",
        subcategory: "traction",
        description: "Wheel without procedural primitives.",
        tags: [],
        provenance: { method: "measured", verified: true, source: "caliper" },
        assumptions: [],
        mechanical: {
          dimensions: { length: 0.032, width: 0.085, height: 0.085 },
          massKg: 0.05,
          geometry: {
            shape: "cylinder",
            radius: 0.0425,
            length: 0.032,
            axis: "x",
          },
          mountingHoles: [],
        },
        electrical: {
          connectors: [],
          pins: [],
          wheelProfile: {
            diameter: 0.085,
            width: 0.032,
            wheelCategory: "rubber",
            compatibleMotorIds: ["standard-dc"],
          },
        },
        graphics: {
          modelKind: "procedural",
          primaryColor: "#334155",
          primitives: [],
          textureIds: [],
        },
        logic: { kind: "wheel" },
      };
      const wheelAdapted = adaptPublishedComponentSnapshot(
        makePublishedSnapshot(wheelPayload)
      );
      const wheelHtml = renderToStaticMarkup(
        createElement(wheelAdapted.module.Graphics, {
          size: [0.032, 0.085, 0.085],
          color: "#334155",
          specs: wheelAdapted.module.specs,
        })
      );
      expect(wheelHtml).toContain("cylinderGeometry");
    });
  });
});
