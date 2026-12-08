import { describe, expect, it } from "vitest";
import { HARDWARE_CATEGORIES } from "../../contracts";
import { createComponentProjectFromCategory } from "../../domain/templates";
import { validateComponentDocument } from "../../domain/validation";

describe("Reusable Component Validation Rules", () => {
  it("validates all eight starter category templates with zero blocking errors", () => {
    for (const category of HARDWARE_CATEGORIES) {
      const doc = createComponentProjectFromCategory(category);
      const report = validateComponentDocument(doc, "2026-12-06T00:00:00.000Z");
      expect(report.errorCount, `Category ${category} should have 0 errors`).toBe(
        0
      );
      expect(report.valid).toBe(true);
    }
  });

  it("reports identity errors for non-kebab-case IDs and legacy collisions", () => {
    const base = createComponentProjectFromCategory("sensors");
    const doc = {
      ...base,
      identity: {
        ...base.identity,
        id: "Invalid ID With Spaces",
        legacyIds: ["Invalid ID With Spaces", "dup-id", "dup-id"],
      },
    };

    const report = validateComponentDocument(doc);
    const codes = report.issues.map((issue) => issue.code);
    expect(report.valid).toBe(false);
    expect(codes).toContain("IDENTITY_ID_FORMAT");
    expect(codes).toContain("IDENTITY_LEGACY_SELF_COLLISION");
    expect(codes).toContain("IDENTITY_LEGACY_DUPLICATE");
  });

  it("reports mechanical and electrical range/uniqueness errors and warnings", () => {
    const base = createComponentProjectFromCategory("controllers");
    const doc = {
      ...base,
      specifications: {
        ...base.specifications,
        massKg: 0,
        nominalVoltageV: 15,
        minVoltageV: 12,
        maxVoltageV: 5,
        maxContinuousCurrentA: 4,
        peakCurrentA: 2,
        mountingHoles: [
          {
            holeId: "h1",
            label: "Out of bounds hole",
            diameterM: 0.003,
            positionM: [0.5, 0] as const,
          },
          {
            holeId: "h1",
            label: "Duplicate hole",
            diameterM: -0.001,
            positionM: [0, 0] as const,
          },
        ],
        pins: [
          {
            pinId: "p1",
            pinName: "VCC",
            pinNumber: 1,
            pinType: "power" as const,
            role: "power-input" as const,
            direction: "input" as const,
            signalTypes: [],
            connectorId: "missing-connector",
          },
          {
            pinId: "p1",
            pinName: "D2",
            pinNumber: 1,
            pinType: "signal" as const,
            role: "signal-bidirectional" as const,
            direction: "bidirectional" as const,
            signalTypes: [],
          },
        ],
      },
    };

    const report = validateComponentDocument(doc);
    const codes = report.issues.map((issue) => issue.code);
    expect(report.valid).toBe(false);
    expect(codes).toContain("MECHANICAL_MASS_POSITIVE");
    expect(codes).toContain("MECHANICAL_HOLE_OUT_OF_BOUNDS");
    expect(codes).toContain("MECHANICAL_HOLE_ID_DUPLICATE");
    expect(codes).toContain("MECHANICAL_HOLE_DIAMETER_POSITIVE");
    expect(codes).toContain("ELECTRICAL_VOLTAGE_RANGE_INVERTED");
    expect(codes).toContain("ELECTRICAL_CONTINUOUS_EXCEEDS_PEAK");
    expect(codes).toContain("ELECTRICAL_PIN_ID_DUPLICATE");
    expect(codes).toContain("ELECTRICAL_PIN_NUMBER_DUPLICATE");
    expect(codes).toContain("ELECTRICAL_PIN_UNKNOWN_CONNECTOR");
    expect(codes).toContain("ELECTRICAL_GROUND_PIN_MISSING");
  });

  it("enforces category-specific profile constraints", () => {
    const sensor = createComponentProjectFromCategory("sensors");
    const brokenSensor = {
      ...sensor,
      specifications: {
        ...sensor.specifications,
        sensorProfile: {
          ...sensor.specifications.sensorProfile!,
          minRangeMeters: 5,
          maxRangeMeters: 1,
        },
      },
    };

    const report = validateComponentDocument(brokenSensor);
    expect(report.issues.map((i) => i.code)).toContain("SENSOR_RANGE_INVALID");
  });
});
