import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { fromRwcompBundle } from "../../contracts/index.js";
import { ComponentRepository } from "../../db/componentRepository.js";
import { runMigrations } from "../../db/migrator.js";
import { seedDefaultComponents } from "../../db/seedData.js";
import { openSqliteDatabase } from "../../db/sqlite.js";
import { AssetValidationError, LocalAssetStorage } from "../../storage/assetStorage.js";

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hw-lib-unit-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe(".rwcomp Adapter, Asset Storage Security & Seed", () => {
  it("translates Component Builder .rwcomp bundles into canonical payloads", () => {
    const canonical = fromRwcompBundle({
      manifest: {
        schemaVersion: "1.0.0",
        packageType: "robot-wars-component",
        id: "tof-vl53l1x",
        version: "1.0.0",
        legacyIds: ["elec-tof-vl53l1x"],
        name: "VL53L1X Time-of-Flight Sensor",
        category: "sensors",
        subcategory: "distance",
        description: "Long-range laser ranging sensor up to 4m.",
        specsRef: "specs.json",
        logicRef: "logic.json",
        graphics: {
          modelKind: "procedural",
          modelRef: "model.json",
          tags: ["tof", "i2c"],
        },
        compatibility: {
          minRobotWarsContractVersion: "2.0.0",
          simulationSupported: true,
          electricalSupported: true,
        },
      },
      specs: {
        id: "tof-vl53l1x",
        name: "VL53L1X Time-of-Flight Sensor",
        description: "Long-range laser ranging sensor up to 4m.",
        category: "sensors",
        subcategory: "distance",
        dimensions: { length: 0.02, width: 0.015, height: 0.004 },
        massKg: 0.004,
        color: "#7c3aed",
        geometry: { shape: "box", length: 0.02, width: 0.015, height: 0.004 },
        electricalSummary: {
          nominalVoltageV: 3.3,
          connectors: [],
          pins: [
            {
              pinId: "vcc",
              pinName: "VCC",
              pinNumber: 1,
              pinType: "power",
              role: "power-input",
              direction: "input",
              signalTypes: [],
              isPower: true,
            },
          ],
        },
      },
      logic: {
        kind: "sensor-distance",
        sensorKind: "tof-distance",
        minRangeMeters: 0.04,
        maxRangeMeters: 4.0,
      },
    });

    expect(canonical.id).toBe("tof-vl53l1x");
    expect(canonical.legacyIds).toEqual(["elec-tof-vl53l1x"]);
    expect(canonical.mechanical.massKg).toBe(0.004);
    expect(canonical.electrical.pins).toHaveLength(1);
    expect(canonical.logic.kind).toBe("sensor-distance");
  });

  it("blocks traversal, disallowed extensions, and invalid magic headers in LocalAssetStorage", () => {
    const dir = createTempDir();
    const storage = new LocalAssetStorage(dir, 1024 * 1024);

    // Disallowed executable extension
    expect(() =>
      storage.saveAsset({
        componentId: "valid-id",
        originalFileName: "evil.js",
        buffer: Buffer.from("console.log(1)"),
      })
    ).toThrow(AssetValidationError);

    // Path traversal filename
    expect(() =>
      storage.saveAsset({
        componentId: "valid-id",
        originalFileName: "../../escape.png",
        buffer: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      })
    ).toThrow(AssetValidationError);

    // Spoofed PNG payload
    expect(() =>
      storage.saveAsset({
        componentId: "valid-id",
        originalFileName: "fake.png",
        buffer: Buffer.from("not actually a png"),
      })
    ).toThrow(AssetValidationError);

    // Path traversal on read
    expect(() => storage.readAssetBuffer("../outside.bin")).toThrow(
      AssetValidationError
    );

    // Valid binary GLB header succeeds
    const glbHeader = Buffer.alloc(16);
    glbHeader.write("glTF", 0, "ascii");
    const saved = storage.saveAsset({
      componentId: "valid-id",
      originalFileName: "model.glb",
      buffer: glbHeader,
    });
    expect(saved.mimeType).toBe("model/gltf-binary");
    expect(storage.readAssetBuffer(saved.storageRelPath).equals(glbHeader)).toBe(
      true
    );
  });

  it("runs SQLite migrations and seeds defaults idempotently", () => {
    const db = openSqliteDatabase(":memory:");
    try {
      const firstMigrations = runMigrations(db);
      expect(firstMigrations).toEqual(["001_initial_hardware_library"]);
      expect(runMigrations(db)).toEqual([]);

      const repo = new ComponentRepository(db);
      const firstSeed = seedDefaultComponents(repo);
      expect(firstSeed.seededIds).toContain("arduino-mega-2560");
      expect(seedDefaultComponents(repo).seededIds).toEqual([]);

      const mega = repo.getComponentDetail("elec-arduino-mega-2560");
      expect(mega?.id).toBe("arduino-mega-2560");
      expect(mega?.status).toBe("published");
    } finally {
      db.close();
    }
  });
});
