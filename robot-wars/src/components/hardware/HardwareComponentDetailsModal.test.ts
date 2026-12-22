import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  hardwareRegistry,
  type HardwareComponentModule,
} from "../../hardware";
import { HardwareComponentDetailsModal } from "./HardwareComponentDetailsModal";
import {
  buildHardwareDetailsViewModel,
  computeHardwareViewerFraming,
  formatDimensionsDisplay,
  formatMassDisplay,
  getPresetCameraPosition,
  toSafeHttpUrl,
} from "./hardwareDetailsModel";

describe("HardwareComponentDetailsModal & Details Formatting", () => {
  it("extracts complete KPI, mechanical, electrical, interface, and U/V/W pinout data for brushless-2212-outrunner", () => {
    const motor = hardwareRegistry.get("brushless-2212-outrunner")!;
    expect(motor).toBeDefined();

    const vm = buildHardwareDetailsViewModel(motor, "cm");

    expect(vm.id).toBe("brushless-2212-outrunner");
    expect(vm.massLabel).toBe("55 g");
    expect(vm.dimensions.label).toBe("3 × 2.8 × 2.8 cm");
    expect(vm.voltageEnvelopeLabel).toBe("7.4 / 11.1 / 12.6 V");
    expect(vm.currentEnvelopeLabel).toBe("12 A cont · 18 A pk");
    expect(vm.provenanceBadge.label).toBe("Datasheet Verified");
    expect(vm.supportsAddToRobot).toBe(true);
    expect(vm.supportsAddToSchematic).toBe(true);

    // Mechanical & mounting
    const mechMap = new Map(vm.mechanicalRows.map((r) => [r.label, r.value]));
    expect(mechMap.get("Geometry Shape")).toBe("Cylinder");
    expect(mechMap.get("Symmetry Axis")).toBe("X");
    expect(mechMap.get("Mounting Pattern")).toBe("face-mount");
    expect(mechMap.get("Motor Role")).toBe("Auxiliary Actuator");
    expect(mechMap.get("No-Load Speed")).toContain("11100 RPM");
    expect(mechMap.get("Rated Torque")).toContain("N·m");
    expect(mechMap.get("Stall / Peak Torque")).toContain("N·m");

    // Electrical domain specs
    const elecMap = new Map(vm.electricalRows.map((r) => [r.label, r.value]));
    expect(elecMap.get("Phase Topology")).toBe("brushless-3phase");
    expect(elecMap.get("Reversible Polarity")).toContain("No");

    // U / V / W 3-phase pins
    expect(vm.pins.map((p) => p.pinName)).toEqual([
      "Phase U",
      "Phase V",
      "Phase W",
    ]);
    expect(vm.pins.map((p) => p.pinNumber)).toEqual(["1", "2", "3"]);
    expect(vm.interfaces).toHaveLength(1);
    expect(vm.interfaces[0].reversiblePolarity).toBe("No");
    expect(vm.assumptions.length).toBeGreaterThan(0);
  });

  it("extracts domain specs cleanly for LiPo battery, IMU sensor, ESC, wheel, and chassis", () => {
    const battery = hardwareRegistry.get("standard-lipo")!;
    const sensor = hardwareRegistry.get("imu-mpu6050")!;
    const esc = hardwareRegistry.get("elec-esc-brushless-30a")!;
    const wheel = hardwareRegistry.get("standard-rubber")!;
    const chassis = hardwareRegistry.get("compact-square")!;

    const batteryVm = buildHardwareDetailsViewModel(battery, "cm");
    expect(batteryVm.massLabel).toBe("175 g");
    expect(batteryVm.voltageEnvelopeLabel).toContain("11.1");
    expect(
      batteryVm.electricalRows.some(
        (r) => r.label === "Chemistry / Cells" && r.value.includes("3S")
      )
    ).toBe(true);

    const sensorVm = buildHardwareDetailsViewModel(sensor, "mm");
    expect(sensorVm.massLabel).toBe("2 g");
    expect(sensorVm.dimensions.label).toBe("21 × 3 × 16 mm");
    expect(
      sensorVm.electricalRows.some(
        (r) => r.label === "Interface Protocol" && r.value === "I2C"
      )
    ).toBe(true);
    expect(sensorVm.provenanceBadge.safeUrl).toMatch(/^https:\/\//);

    const escVm = buildHardwareDetailsViewModel(esc, "cm");
    expect(
      escVm.electricalRows.some(
        (r) =>
          r.label === "Output Topology" && r.value === "brushless-3phase-esc"
      )
    ).toBe(true);

    const wheelVm = buildHardwareDetailsViewModel(wheel, "mm");
    expect(wheelVm.supportsAddToSchematic).toBe(false);
    expect(
      wheelVm.mechanicalRows.some(
        (r) => r.label === "Outer Diameter" && r.value === "65 mm"
      )
    ).toBe(true);
    expect(wheelVm.compatibilityNotes.some((n) => n.includes("small-dc"))).toBe(
      true
    );

    const chassisVm = buildHardwareDetailsViewModel(chassis, "cm");
    expect(chassisVm.dimensions.label).toBe("15 × 4 × 12 cm");
    expect(chassisVm.massLabel).toBe("250 g");
    expect(chassisVm.supportsAddToSchematic).toBe(false);
  });

  it("never leaks undefined or NaN for partial components or across all registered modules", () => {
    const partialModule: HardwareComponentModule = {
      id: "partial-custom-module",
      name: "Partial Custom Bracket",
      category: "structural-components",
      subcategory: "brackets",
      description: "Minimal test module with missing optional fields.",
      specs: {
        id: "partial-custom-module",
        name: "Partial Custom Bracket",
        description: "Minimal test module with missing optional fields.",
        category: "structural-components",
        subcategory: "brackets",
        dimensions: { length: 0.04, height: Number.NaN, width: 0.02 },
        massKg: Number.NaN,
        color: "#64748b",
        geometry: { shape: "box", length: 0.04, height: 0.01, width: 0.02 },
      },
      Graphics: () => null,
      logic: {},
      assets: { modelKind: "procedural" },
    };

    const partialVm = buildHardwareDetailsViewModel(partialModule, "cm");
    expect(partialVm.massLabel).toBe("Not specified");
    expect(partialVm.voltageEnvelopeLabel).toBe("Not specified");
    expect(partialVm.currentEnvelopeLabel).toBe("Not specified");
    expect(partialVm.provenanceBadge.label).toBe("Unknowns");
    expect(JSON.stringify(partialVm)).not.toContain("NaN");
    expect(JSON.stringify(partialVm)).not.toContain("undefined");

    for (const mod of hardwareRegistry.getAll()) {
      const vm = buildHardwareDetailsViewModel(mod, "cm");
      const serialized = JSON.stringify(vm);
      expect(serialized, `Check NaN for ${mod.id}`).not.toContain("NaN");
      expect(serialized, `Check undefined string for ${mod.id}`).not.toContain(
        '"undefined"'
      );
    }
  });

  it("converts dimensions cleanly between cm, mm, and m", () => {
    const dims = { length: 0.043, height: 0.027, width: 0.043 };
    expect(formatDimensionsDisplay(dims, "cm").label).toBe(
      "4.3 × 2.7 × 4.3 cm"
    );
    expect(formatDimensionsDisplay(dims, "mm").label).toBe("43 × 27 × 43 mm");
    expect(formatDimensionsDisplay(dims, "m").label).toBe(
      "0.043 × 0.027 × 0.043 m"
    );
    expect(formatMassDisplay(0.032)).toBe("32 g");
    expect(formatMassDisplay(1.5)).toBe("1.5 kg");
    expect(toSafeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(toSafeHttpUrl("https://example.com/ds.pdf")).toBe(
      "https://example.com/ds.pdf"
    );
  });

  it("auto-frames camera proportionally for both tiny (0.020 m) and large (0.35 m) parts without clipping", () => {
    const tinyFraming = computeHardwareViewerFraming({
      length: 0.02,
      height: 0.004,
      width: 0.018,
    });
    expect(tinyFraming.near).toBe(0.001);
    expect(tinyFraming.far).toBe(20);
    expect(tinyFraming.defaultDistance).toBeGreaterThan(
      tinyFraming.boundingRadius
    );
    expect(tinyFraming.defaultDistance).toBeGreaterThan(tinyFraming.near * 10);
    expect(tinyFraming.defaultDistance).toBeLessThan(0.2);
    expect(tinyFraming.minDistance).toBeLessThan(tinyFraming.defaultDistance);
    expect(tinyFraming.maxDistance).toBeGreaterThan(
      tinyFraming.defaultDistance
    );

    const largeFraming = computeHardwareViewerFraming({
      length: 0.35,
      height: 0.08,
      width: 0.28,
    });
    expect(largeFraming.near).toBe(0.001);
    expect(largeFraming.far).toBe(20);
    expect(largeFraming.defaultDistance).toBeGreaterThan(
      largeFraming.boundingRadius
    );
    expect(largeFraming.defaultDistance).toBeGreaterThan(0.5);
    expect(largeFraming.defaultDistance).toBeLessThan(2.5);
    expect(largeFraming.gridSize).toBeGreaterThan(tinyFraming.gridSize);

    const isoPos = getPresetCameraPosition("iso", tinyFraming.defaultDistance);
    expect(Math.hypot(...isoPos)).toBeCloseTo(tinyFraming.defaultDistance, 4);
    const frontPos = getPresetCameraPosition(
      "front",
      largeFraming.defaultDistance
    );
    expect(frontPos[0]).toBeGreaterThan(0);
    expect(Math.hypot(...frontPos)).toBeCloseTo(
      largeFraming.defaultDistance,
      4
    );

    // ESCs frame their full pigtail span via viewerDimensions without altering physical specs.dimensions.length (0.045 m)
    const brushedEsc = hardwareRegistry.get("elec-esc-brushed-30a")!;
    const brushlessEsc = hardwareRegistry.get("elec-esc-brushless-30a")!;
    expect(brushedEsc.specs.dimensions.length).toBe(0.045);
    expect(brushlessEsc.specs.dimensions.length).toBe(0.045);
    expect(brushedEsc.viewerDimensions?.length).toBeGreaterThanOrEqual(0.1296);
    expect(brushlessEsc.viewerDimensions?.length).toBeGreaterThanOrEqual(0.1076);
    const brushedFraming = computeHardwareViewerFraming(brushedEsc.viewerDimensions!);
    const bodyOnlyFraming = computeHardwareViewerFraming(brushedEsc.specs.dimensions);
    expect(brushedFraming.defaultDistance).toBeGreaterThan(
      bodyOnlyFraming.defaultDistance
    );
  });

  it("renders null when closed and renders clean fallback markup when component ID is missing", () => {
    const closedHtml = renderToStaticMarkup(
      createElement(HardwareComponentDetailsModal, {
        componentId: null,
        usePortal: false,
        onClose: () => {},
      })
    );
    expect(closedHtml).toBe("");

    const missingHtml = renderToStaticMarkup(
      createElement(HardwareComponentDetailsModal, {
        componentId: "does-not-exist-999",
        usePortal: false,
        onClose: () => {},
      })
    );
    expect(missingHtml).toContain("Component Not Found");
    expect(missingHtml).toContain("does-not-exist-999");

    const openHtml = renderToStaticMarkup(
      createElement(HardwareComponentDetailsModal, {
        componentId: "brushless-2212-outrunner",
        usePortal: false,
        onClose: () => {},
        onAddToRobot: () => {},
        onAddToSchematic: () => {},
      })
    );
    expect(openHtml).toContain("2212 Brushless Outrunner (1000KV)");
    expect(openHtml).toContain("Swipe / scroll down for specifications");
    expect(openHtml).toContain("Phase U");
    expect(openHtml).toContain("Phase V");
    expect(openHtml).toContain("Phase W");
    expect(openHtml).toContain("brushless-3phase");
    expect(openHtml).toContain("+ Add to Robot");
    expect(openHtml).toContain("+ Add to Schematic");
  });
});
