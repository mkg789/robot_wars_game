import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";

const HARDWARE_LIBRARY_PORT = 4180;
const HARDWARE_LIBRARY_URL = `http://127.0.0.1:${HARDWARE_LIBRARY_PORT}`;

async function waitForHealth(baseUrl: string, timeoutMs = 8000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${baseUrl}/api/v1/health`);
      if (res.ok) return;
    } catch {
      // Wait for startup
    }
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error(`Timed out waiting for Hardware Library at ${baseUrl}`);
}

function makeMegaPayload(version: string, massKg: number) {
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
          currentLimits: { maxContinuousA: 0.5 },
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

test.describe("Phase 6 Browser E2E: Robot Wars <-> Hardware Library", () => {
  let serverProc: ChildProcess | null = null;
  let tmpDir: string | null = null;

  async function startServer() {
    const serverEntry = path.resolve(
      process.cwd(),
      "..",
      "hardware-library",
      "dist",
      "server.js"
    );
    if (!fs.existsSync(serverEntry)) {
      throw new Error(`Missing built Hardware Library at ${serverEntry}`);
    }
    if (!tmpDir) {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "rw-pw-hwlib-"));
    }
    serverProc = spawn(process.execPath, [serverEntry], {
      env: {
        ...process.env,
        HOST: "127.0.0.1",
        PORT: String(HARDWARE_LIBRARY_PORT),
        DB_PATH: path.join(tmpDir, "library.sqlite"),
        ASSET_STORAGE_DIR: path.join(tmpDir, "assets"),
        SSE_HEARTBEAT_MS: "0",
      },
      stdio: "ignore",
    });
    await waitForHealth(HARDWARE_LIBRARY_URL);
  }

  async function stopServer() {
    if (!serverProc) return;
    const p = serverProc;
    serverProc = null;
    p.kill();
    await new Promise((r) => setTimeout(r, 150));
  }

  test.afterEach(async () => {
    await stopServer();
    if (tmpDir) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
      tmpDir = null;
    }
  });

  test("live SSE discovery, version update, controller install, save/offline reload, recovery, and archive in Chromium", async ({
    page,
  }) => {
    await startServer();

    await page.goto("/");
    const startBtn = page.getByRole("button", { name: "Start Foundation Build" });
    const confirmBtn = page.getByRole("button", { name: "Confirm Foundation" });
    await expect(startBtn.or(confirmBtn)).toBeVisible();
    if (await startBtn.isVisible()) {
      await startBtn.click();
    }
    await confirmBtn.click();

    await page.getByRole("button", { name: /4\s*Controller/i }).click();
    const statusBadge = page.getByTestId("hardware-library-status");
    await expect(statusBadge).toHaveAttribute("data-status", "connected");

    // 1. Publish Arduino Mega 2560 v1.0.0 while browser is already open -> live SSE discovery
    const createRes = await fetch(`${HARDWARE_LIBRARY_URL}/api/v1/components`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(makeMegaPayload("1.0.0", 0.037)),
    });
    expect(createRes.status).toBe(201);
    const pub1Res = await fetch(
      `${HARDWARE_LIBRARY_URL}/api/v1/components/arduino-mega-2560/publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: "1.0.0" }),
      }
    );
    expect(pub1Res.status).toBe(201);

    const megaCard = page
      .locator(".motor-list button")
      .filter({ hasText: "Arduino Mega 2560 Rev3" });
    await expect(megaCard).toBeVisible();
    await expect(megaCard).toContainText("Library v1.0.0");

    // 2. Select and verify specifications + install controller
    await megaCard.click();
    const rightPanel = page.locator(".right-panel");
    await expect(rightPanel).toContainText("ATmega2560");
    await expect(rightPanel).toContainText("54 / 15 / 16");
    await expect(rightPanel).toContainText("4.75–12V");
    await expect(rightPanel).toContainText("Power Header");

    await page.getByRole("button", { name: "Install Controller" }).click();
    await expect(
      page.locator(".controller-install-status").first()
    ).toContainText("Arduino Mega 2560 Rev3");

    // 3. Publish v1.0.1 -> live SSE update without reload or duplicate card
    const { id: _omitted, ...updatePayload } = makeMegaPayload("1.0.1", 0.041);
    void _omitted;
    const putRes = await fetch(
      `${HARDWARE_LIBRARY_URL}/api/v1/components/arduino-mega-2560`,
      {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updatePayload),
      }
    );
    expect(putRes.status).toBe(200);
    const pub2Res = await fetch(
      `${HARDWARE_LIBRARY_URL}/api/v1/components/arduino-mega-2560/publish`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ version: "1.0.1" }),
      }
    );
    expect(pub2Res.status).toBe(201);
    await expect(megaCard).toContainText("Library v1.0.1");
    await expect(megaCard).toHaveCount(1);

    // 4. Save project JSON via UI
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Save Project" }).click();
    const download = await downloadPromise;
    const savedPath = path.join(tmpDir!, "saved-mega.robotwars.json");
    await download.saveAs(savedPath);
    const savedRaw = fs.readFileSync(savedPath, "utf8");
    expect(savedRaw).toContain("arduino-mega-2560");
    expect(savedRaw).toContain("electricalSpec");

    // 5. Stop Hardware Library -> offline fallback & project reload offline
    await stopServer();
    await page.getByRole("button", { name: "Refresh Hardware Library" }).click();
    await expect(statusBadge).toHaveAttribute("data-status", "offline");
    await expect(
      page.locator(".motor-list button").filter({ hasText: "Arduino Uno" })
    ).toBeVisible();

    // Reset build and reload saved project while offline
    await page
      .locator(".topbar-actions")
      .getByRole("button", { name: "Reset", exact: true })
      .click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Start New Build" })
      .click();

    await page.locator('input[aria-label="Import project file"]').setInputFiles(savedPath);
    await page.getByRole("button", { name: /4\s*Controller/i }).click();
    await expect(
      page.locator(".controller-install-status").first()
    ).toContainText("Arduino Mega 2560 Rev3");

    // 6. Restart Hardware Library -> manual Refresh recovers connection
    await startServer();
    await page.getByRole("button", { name: "Refresh Hardware Library" }).click();
    await expect(statusBadge).toHaveAttribute("data-status", "connected");
    await expect(megaCard).toBeVisible();

    // 7. Archive component -> live SSE removal while built-ins remain intact
    const archiveRes = await fetch(
      `${HARDWARE_LIBRARY_URL}/api/v1/components/arduino-mega-2560/archive`,
      { method: "POST" }
    );
    expect(archiveRes.status).toBe(200);
    await expect(megaCard).toHaveCount(0);
    await expect(
      page.locator(".motor-list button").filter({ hasText: "Arduino Uno" })
    ).toBeVisible();
  });
});
