/// <reference types="node" />
import { execFileSync, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  formatBomAsCsv,
  formatBomAsJson,
  generateRobotBom,
} from "../../src/features/bom/bomGenerator";
import { validateElectricalAssembly } from "../../src/features/electrical/logic/electricalValidation";
import { evaluateFourWheelMvpChecklist } from "../../src/features/mvp-guide/mvpWorkflowGuide";
import {
  parseAndValidateRobotProject,
  stringifyRobotProject,
} from "../../src/features/persistence/logic/projectSerialization";
import { validateRobotAssembly } from "../../src/features/robot-builder/logic/assemblyValidation";
import {
  HardwareLibraryClient,
  HardwareLibrarySyncManager,
  getBatteryCatalogue,
  getControllerCatalogue,
  getElectricalCatalogue,
  getFoundationModels,
  getMotorCatalogue,
  getSensorCatalogue,
  getWheelCatalogue,
  hardwareRegistry,
  type EventSourceLike,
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
  throw new Error(`Timed out waiting for Hardware Library health at ${baseUrl}`);
}

class NoopEventSource implements EventSourceLike {
  readyState = 0;
  onopen: ((ev: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onerror: ((ev: Event) => void) | null = null;
  addEventListener(): void {}
  removeEventListener(): void {}
  close(): void {}
}

describe("Phase 7 — Four-Wheel Obstacle-Avoiding Robot MVP Live E2E", () => {
  let childProc: ChildProcess | null = null;
  let tempDir: string | null = null;

  afterEach(async () => {
    const builtInIds = new Set(builtInHardwareComponents.map((m) => m.id));
    for (const mod of hardwareRegistry.getAll()) {
      if (!builtInIds.has(mod.id)) {
        hardwareRegistry.unregister(mod.id);
      }
    }

    if (childProc && !childProc.killed) {
      childProc.kill("SIGTERM");
      await new Promise((resolve) => setTimeout(resolve, 150));
      childProc = null;
    }
    if (tempDir) {
      fs.rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it("discovers seeded 4WD kit dynamically, assembles 4WD obstacle-avoiding robot, wires electronics, exposes invalid wiring, exports BOM, and survives save/reload offline", async () => {
    const port = await findFreePort();
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "rw-phase7-mvp-"));
    const dbPath = path.join(tempDir, "library.sqlite");
    const storageRoot = path.join(tempDir, "storage");
    const hwLibRoot = path.resolve(process.cwd(), "..", "hardware-library");
    const seedEntry = path.join(hwLibRoot, "dist", "db", "seedCli.js");
    const serverEntry = path.join(hwLibRoot, "dist", "server.js");

    if (!fs.existsSync(serverEntry) || !fs.existsSync(seedEntry)) {
      throw new Error(`Missing built Hardware Library server/seed at ${hwLibRoot}/dist`);
    }

    execFileSync(process.execPath, [seedEntry], {
      cwd: hwLibRoot,
      env: {
        ...process.env,
        HARDWARE_LIBRARY_DB_PATH: dbPath,
        HARDWARE_LIBRARY_STORAGE_ROOT: storageRoot,
      },
      stdio: "pipe",
    });

    const baseUrl = `http://127.0.0.1:${port}`;
    childProc = spawn(process.execPath, [serverEntry], {
      cwd: hwLibRoot,
      env: {
        ...process.env,
        PORT: String(port),
        HOST: "127.0.0.1",
        HARDWARE_LIBRARY_DB_PATH: dbPath,
        HARDWARE_LIBRARY_STORAGE_ROOT: storageRoot,
      },
      stdio: ["ignore", "pipe", "pipe"],
    });

    await waitForHealth(baseUrl);

    const client = new HardwareLibraryClient({ baseUrl });
    const syncManager = new HardwareLibrarySyncManager({ client });
    await syncManager.refresh();

    // 1. Confirm all 7 seeded Hardware Library components are dynamically registered
    const snap = syncManager.getSnapshot();
    expect(snap.warnings, JSON.stringify(snap)).toEqual([]);
    expect(getFoundationModels().some((m) => m.id === "4wd-rover-chassis")).toBe(true);
    expect(getBatteryCatalogue().some((b) => b.id === "liion-2s-2200mah")).toBe(true);
    expect(getControllerCatalogue().some((c) => c.id === "arduino-mega-2560")).toBe(true);
    expect(getMotorCatalogue().some((m) => m.id === "tt-dc-gearmotor-6v")).toBe(true);
    expect(getWheelCatalogue().some((w) => w.id === "85mm-rubber-traction-wheel")).toBe(true);
    expect(getSensorCatalogue().some((s) => s.id === "hc-sr04-ultrasonic")).toBe(true);
    expect(
      getElectricalCatalogue().some((e) => e.id === "elec-l298n-motor-driver")
    ).toBe(true);

    // 2. Assemble the complete 4-wheel obstacle-avoiding robot using published components
    const store = useRobotStore.getState();
    store.startNewBuild();
    store.setProjectName("Commercial 4WD Obstacle Avoider");
    store.selectFoundationModel("4wd-rover-chassis");
    store.confirmFoundation();

    store.installBattery("liion-2s-2200mah");
    store.installController("arduino-mega-2560");
    store.installSensor("hc-sr04-ultrasonic");

    store.selectMotorCatalogueItem("tt-dc-gearmotor-6v");
    for (const zoneId of ["front-left", "front-right", "rear-left", "rear-right"]) {
      store.selectMountZone(zoneId);
      store.placeMotor();
    }

    store.selectWheelCatalogueItem("85mm-rubber-traction-wheel");
    const placedMotors = useRobotStore
      .getState()
      .parts.filter((p) => p.type === "Motor");
    expect(placedMotors).toHaveLength(4);
    for (const motor of placedMotors) {
      store.assignWheel(motor.id);
    }

    const placedWheels = useRobotStore
      .getState()
      .parts.filter((p) => p.type === "Wheel");
    expect(placedWheels).toHaveLength(4);

    expect(store.setDrivetrainType("differential-4")).toBe(true);
    expect(store.applySuggestedDrivetrainMapping()).toBe(true);

    const driverPartId = store.installElectricalCatalogueItem("elec-l298n-motor-driver");
    expect(driverPartId).toBeTruthy();

    const assembledState = useRobotStore.getState();
    const batteryPart = assembledState.parts.find((p) => p.type === "Battery")!;
    const controllerPart = assembledState.parts.find((p) => p.type === "Controller")!;
    const sensorPart = assembledState.parts.find((p) => p.type === "Sensor")!;
    const driverPart = assembledState.parts.find((p) => p.id === driverPartId)!;
    const leftMotors = assembledState.parts.filter(
      (p) =>
        p.type === "Motor" &&
        (p.mountingZoneId === "front-left" || p.mountingZoneId === "rear-left")
    );
    const rightMotors = assembledState.parts.filter(
      (p) =>
        p.type === "Motor" &&
        (p.mountingZoneId === "front-right" || p.mountingZoneId === "rear-right")
    );

    // 3. Wire valid power, ground, motor channels, and control/ultrasonic signals
    const wire = (
      conn: Omit<
        Parameters<typeof store.addElectricalConnection>[0],
        "wireGaugeAwg" | "wireColor" | "notes" | "provenance"
      >
    ) =>
      store.addElectricalConnection({
        ...conn,
        provenance: { method: "user-supplied" },
      });

    // Battery -> L298N VMS & GND
    expect(
      wire({
        sourcePartId: batteryPart.id,
        sourceInterfaceId: "liion-2s-2200mah-pwr-out",
        sourcePinId: "bat-vout",
        targetPartId: driverPart.id,
        targetInterfaceId: "l298n-motor-driver-pwr-in",
        targetPinId: "drv-vms",
        connectionType: "power",
      })
    ).toBeTruthy();
    expect(
      wire({
        sourcePartId: batteryPart.id,
        sourceInterfaceId: "liion-2s-2200mah-gnd",
        sourcePinId: "bat-gnd",
        targetPartId: driverPart.id,
        targetInterfaceId: "l298n-motor-driver-gnd",
        targetPinId: "drv-gnd",
        connectionType: "ground",
      })
    ).toBeTruthy();

    // Battery -> Arduino Mega VIN & GND
    expect(
      wire({
        sourcePartId: batteryPart.id,
        sourceInterfaceId: "liion-2s-2200mah-pwr-out",
        sourcePinId: "bat-vout",
        targetPartId: controllerPart.id,
        targetInterfaceId: "arduino-mega-2560-pwr-in",
        targetPinId: "pwr-vin",
        connectionType: "power",
      })
    ).toBeTruthy();
    expect(
      wire({
        sourcePartId: batteryPart.id,
        sourceInterfaceId: "liion-2s-2200mah-gnd",
        sourcePinId: "bat-gnd",
        targetPartId: controllerPart.id,
        targetInterfaceId: "arduino-mega-2560-gnd",
        targetPinId: "gnd-1",
        connectionType: "ground",
      })
    ).toBeTruthy();

    // Arduino 5V -> HC-SR04 VCC & GND
    expect(
      wire({
        sourcePartId: controllerPart.id,
        sourceInterfaceId: "arduino-mega-2560-pwr-out",
        sourcePinId: "pwr-5v",
        targetPartId: sensorPart.id,
        targetInterfaceId: "hc-sr04-ultrasonic-pwr-in",
        targetPinId: "us-vcc",
        connectionType: "power",
      })
    ).toBeTruthy();
    expect(
      wire({
        sourcePartId: controllerPart.id,
        sourceInterfaceId: "arduino-mega-2560-gnd",
        sourcePinId: "gnd-1",
        targetPartId: sensorPart.id,
        targetInterfaceId: "hc-sr04-ultrasonic-gnd",
        targetPinId: "us-gnd",
        connectionType: "ground",
      })
    ).toBeTruthy();

    // Signals: Mega -> L298N ENA/ENB/IN1..4 + HC-SR04 TRIG/ECHO
    expect(
      wire({
        sourcePartId: controllerPart.id,
        sourceInterfaceId: "arduino-mega-2560-signals",
        sourcePinId: "pwm-d3",
        targetPartId: driverPart.id,
        targetInterfaceId: "l298n-motor-driver-signals",
        targetPinId: "drv-ena",
        connectionType: "pwm",
        signalProtocol: "pwm",
      })
    ).toBeTruthy();
    expect(
      wire({
        sourcePartId: controllerPart.id,
        sourceInterfaceId: "arduino-mega-2560-signals",
        sourcePinId: "pwm-d5",
        targetPartId: driverPart.id,
        targetInterfaceId: "l298n-motor-driver-signals",
        targetPinId: "drv-enb",
        connectionType: "pwm",
        signalProtocol: "pwm",
      })
    ).toBeTruthy();
    expect(
      wire({
        sourcePartId: controllerPart.id,
        sourceInterfaceId: "arduino-mega-2560-signals",
        sourcePinId: "dig-d6",
        targetPartId: sensorPart.id,
        targetInterfaceId: "hc-sr04-ultrasonic-signals",
        targetPinId: "us-trig",
        connectionType: "signal",
        signalProtocol: "digital",
      })
    ).toBeTruthy();
    expect(
      wire({
        sourcePartId: controllerPart.id,
        sourceInterfaceId: "arduino-mega-2560-signals",
        sourcePinId: "dig-d7",
        targetPartId: sensorPart.id,
        targetInterfaceId: "hc-sr04-ultrasonic-signals",
        targetPinId: "us-echo",
        connectionType: "signal",
        signalProtocol: "digital",
      })
    ).toBeTruthy();

    // L298N OUT_A -> Left Motors & OUT_B -> Right Motors
    for (const m of leftMotors) {
      expect(
        wire({
          sourcePartId: driverPart.id,
          sourceInterfaceId: "l298n-motor-driver-drv-out-a",
          sourcePinId: "drv-out-a",
          targetPartId: m.id,
          targetInterfaceId: "tt-dc-gearmotor-6v-pwr-in",
          targetPinId: "motor-pwr",
          connectionType: "power",
        })
      ).toBeTruthy();
      expect(
        wire({
          sourcePartId: driverPart.id,
          sourceInterfaceId: "l298n-motor-driver-gnd",
          sourcePinId: "drv-gnd",
          targetPartId: m.id,
          targetInterfaceId: "tt-dc-gearmotor-6v-gnd",
          targetPinId: "motor-gnd",
          connectionType: "ground",
        })
      ).toBeTruthy();
    }
    for (const m of rightMotors) {
      expect(
        wire({
          sourcePartId: driverPart.id,
          sourceInterfaceId: "l298n-motor-driver-drv-out-b",
          sourcePinId: "drv-out-b",
          targetPartId: m.id,
          targetInterfaceId: "tt-dc-gearmotor-6v-pwr-in",
          targetPinId: "motor-pwr",
          connectionType: "power",
        })
      ).toBeTruthy();
      expect(
        wire({
          sourcePartId: driverPart.id,
          sourceInterfaceId: "l298n-motor-driver-gnd",
          sourcePinId: "drv-gnd",
          targetPartId: m.id,
          targetInterfaceId: "tt-dc-gearmotor-6v-gnd",
          targetPinId: "motor-gnd",
          connectionType: "ground",
        })
      ).toBeTruthy();
    }

    const finalValidState = useRobotStore.getState();
    const elecReport = validateElectricalAssembly({
      parts: finalValidState.parts,
      electricalConnections: finalValidState.electricalConnections,
    });
    expect(
      elecReport.diagnostics.filter((d) => d.severity === "error"),
      JSON.stringify(elecReport.diagnostics, null, 2)
    ).toEqual([]);
    expect(elecReport.isValid).toBe(true);
    expect(elecReport.errorCount).toBe(0);

    const assemblyReport = validateRobotAssembly({
      parts: finalValidState.parts,
      connections: finalValidState.connections,
      foundation: finalValidState.foundation,
      drivetrain: finalValidState.drivetrain,
      electricalConnections: finalValidState.electricalConnections,
      precomputedElectricalReport: elecReport,
    });
    expect(assemblyReport.errors).toHaveLength(0);

    const checklist = evaluateFourWheelMvpChecklist({
      projectName: finalValidState.projectName,
      foundation: finalValidState.foundation,
      parts: finalValidState.parts,
      connections: finalValidState.connections,
      drivetrain: finalValidState.drivetrain,
      electricalConnections: finalValidState.electricalConnections,
      validationReport: assemblyReport,
      electricalReport: elecReport,
    });
    expect(checklist.steps.filter((s) => s.status === "missing")).toEqual([]);
    expect(checklist.completedCount).toBeGreaterThanOrEqual(8);

    // 4. Verify invalid electrical connection detection (overvoltage Battery -> 5V Sensor)
    const badWireId = store.addElectricalConnection({
      sourcePartId: batteryPart.id,
      sourceInterfaceId: "liion-2s-2200mah-pwr-out",
      sourcePinId: "bat-vout",
      targetPartId: sensorPart.id,
      targetInterfaceId: "hc-sr04-ultrasonic-pwr-in",
      targetPinId: "us-vcc",
      connectionType: "power",
      provenance: { method: "user-supplied" },
    });
    expect(badWireId).toBeTruthy();
    const badElecReport = validateElectricalAssembly({
      parts: useRobotStore.getState().parts,
      electricalConnections: useRobotStore.getState().electricalConnections,
    });
    expect(badElecReport.isValid).toBe(false);
    expect(badElecReport.errorCount).toBeGreaterThan(0);
    store.removeElectricalConnection(badWireId!);

    // 5. Generate BOM with real quantities & published pricing
    const bom = generateRobotBom({
      projectName: finalValidState.projectName,
      foundation: finalValidState.foundation,
      parts: finalValidState.parts,
    });
    expect(bom.items).toHaveLength(7);
    expect(bom.totalQuantity).toBe(13);
    expect(bom.knownCostUsd).toBe(138.65);
    expect(bom.hasCompletePricing).toBe(true);
    const csv = formatBomAsCsv(bom);
    expect(csv).toContain("15.80");
    expect(csv).toContain("18.00");
    expect(csv).toContain("TT 6V DC Geared Motor");
    expect(JSON.parse(formatBomAsJson(bom)).totalQuantity).toBe(13);

    // 6. Save, simulate offline Hardware Library restart, reload project, verify identity + wiring + BOM
    const serializedJson = stringifyRobotProject({
      projectName: finalValidState.projectName,
      selectedArenaId: finalValidState.selectedArenaId,
      visualProgram: finalValidState.visualProgram,
      foundation: finalValidState.foundation,
      foundationId: finalValidState.foundationId,
      selectedId: finalValidState.selectedId,
      stage: "completed",
      drivetrain: finalValidState.drivetrain,
      parts: finalValidState.parts,
      connections: finalValidState.connections,
      electricalConnections: finalValidState.electricalConnections,
      hiddenPartIds: finalValidState.hiddenPartIds,
    });

    for (const id of [
      "arduino-mega-2560",
      "4wd-rover-chassis",
      "tt-dc-gearmotor-6v",
      "85mm-rubber-traction-wheel",
      "l298n-motor-driver",
      "hc-sr04-ultrasonic",
      "liion-2s-2200mah",
    ]) {
      hardwareRegistry.unregister(id);
    }

    const offlineSync = new HardwareLibrarySyncManager({
      client: new HardwareLibraryClient({
        baseUrl: "http://127.0.0.1:1",
        eventSourceFactory: () => new NoopEventSource(),
      }),
    });
    await offlineSync.refresh();
    expect(offlineSync.getSnapshot().status).toBe("offline");

    useRobotStore.getState().startNewBuild();
    const parsed = parseAndValidateRobotProject(serializedJson);
    expect(parsed.errors).toEqual([]);
    expect(parsed.project).not.toBeNull();
    useRobotStore.getState().loadProjectState(parsed);

    const reloaded = useRobotStore.getState();
    expect(reloaded.foundation?.modelId).toBe("4wd-rover-chassis");
    expect(reloaded.parts.filter((p) => p.type === "Motor")).toHaveLength(4);
    expect(reloaded.parts.filter((p) => p.type === "Wheel")).toHaveLength(4);
    expect(reloaded.electricalConnections).toHaveLength(
      finalValidState.electricalConnections.length
    );

    const offlineElecReport = validateElectricalAssembly({
      parts: reloaded.parts,
      electricalConnections: reloaded.electricalConnections,
    });
    expect(offlineElecReport.isValid).toBe(true);

    const offlineBom = generateRobotBom({
      projectName: reloaded.projectName,
      foundation: reloaded.foundation,
      parts: reloaded.parts,
    });
    expect(offlineBom.knownCostUsd).toBe(138.65);
    expect(offlineBom.totalQuantity).toBe(13);
  }, 20000);
});
