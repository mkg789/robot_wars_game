import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { buildAutoWireQuadXPlan } from "../../features/electrical/logic/droneWiringBench";
import { resolveWorldConnectorAnchor } from "../../features/electrical/logic/connectorAnchors";
import { evaluateMultirotorPhysics } from "../../features/robot-builder/logic/dronePhysics";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "../../features/robot-builder/logic/multirotorFrame";
import { build250mmAgileQuadPreset } from "../../features/robot-builder/logic/multirotorStarterPresets";
import type { RobotPart } from "../../features/robot-builder/types/robot.types";
import { runMultirotorHoverTest } from "../../features/simulation/logic/multirotorFlightDiagnosis";
import { builtInHardwareComponents } from "./builtInComponents";
import { hardwareRegistry } from "./hardwareRegistry";

const NEW_FPV_MODULE_IDS = [
  "brushless-2205-2300kv",
  "lipo-4s-1500mah-100c",
  "lipo-6s-1300mah-100c",
  "fpv-camera-micro",
  "vtx-58ghz-smart",
  "buzzer-piezo-5v",
  "cap-low-esr-1000uf",
] as const;

describe("Batch 4B: FPV Hardware Catalogue Expansion & Registry Polish", () => {
  it("registers all 7 FPV modules with valid specs, electrical profiles, and renderable graphics", () => {
    expect(builtInHardwareComponents).toHaveLength(79);

    for (const id of NEW_FPV_MODULE_IDS) {
      const mod = hardwareRegistry.get(id);
      expect(mod, id).toBeDefined();
      expect(mod!.specs.massKg).toBeGreaterThan(0);
      expect(mod!.specs.dimensions.length).toBeGreaterThan(0);
      expect(mod!.specs.dimensions.height).toBeGreaterThan(0);
      expect(mod!.specs.dimensions.width).toBeGreaterThan(0);
      expect(mod!.specs.electricalCatalogueProfile).toBeDefined();
      expect(
        mod!.specs.electricalCatalogueProfile!.electricalSpecTemplate.interfaces.length
      ).toBeGreaterThan(0);

      // Verify procedural 3D Graphics function renders without throwing
      const markup = renderToStaticMarkup(
        createElement(mod!.Graphics, {
          size: [
            mod!.specs.dimensions.length,
            mod!.specs.dimensions.height,
            mod!.specs.dimensions.width,
          ],
          color: mod!.specs.color,
          specs: mod!.specs,
        })
      );
      expect(markup.length).toBeGreaterThan(0);
    }
  });

  it("upgrades Preset 2 to real brushless-2205-2300kv motors with inward U/V/W exits, clean auto-wire, and stable hover", () => {
    const preset = build250mmAgileQuadPreset();
    expect(preset.preset.note).toBeUndefined();

    const cfg = resolveMultirotorFrameConfig(preset.foundation);
    const slots = computeQuadXMotorLayout(cfg);

    for (const slot of slots) {
      const motor = preset.parts.find((p) => p.id === `motor-${slot.id}`)!;
      expect(motor.motorCatalogueId).toBe("brushless-2205-2300kv");
      expect(motor.massKg).toBe(0.03);
      expect(motor.engineeringSpec).toBeUndefined(); // Uses real registry specs, no placeholder override!

      const anchor = resolveWorldConnectorAnchor(
        motor,
        "bl-motor-drive-input",
        "pin-bl-phase-v"
      );
      const len = Math.hypot(slot.tipX, slot.tipZ);
      const dot =
        anchor.exitNormal[0] * (-slot.tipX / len) +
        anchor.exitNormal[2] * (-slot.tipZ / len);
      expect(dot).toBeGreaterThan(0.99);
    }

    // Re-running auto-wire adds 0 missing wires (already cleanly pre-wired)
    const missing = buildAutoWireQuadXPlan({
      foundation: preset.foundation,
      parts: preset.parts,
      existingConnections: preset.electricalConnections,
    });
    expect(missing).toHaveLength(0);

    const phys = evaluateMultirotorPhysics(preset)!;
    expect(
      phys.diagnostics.some((d) => d.code === "drone-wire-in-prop-sweep")
    ).toBe(false);
    expect(phys.propulsion.thrustToWeightRatio).toBeGreaterThan(1.5);

    const hover = runMultirotorHoverTest({
      foundation: preset.foundation,
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
      targetAltitudeM: 1.5,
      durationS: 4,
    })!;
    expect(hover.outcome).toBe("stable-hover");
  });

  it("fires drone-missing-capacitor on 4S/6S packs without cap-low-esr-1000uf and clears when installed", () => {
    const base = build250mmAgileQuadPreset();
    const parts4s: RobotPart[] = base.parts.map((p) =>
      p.id === "bat-main"
        ? {
            ...p,
            name: "4S 1500mAh 100C LiPo",
            batteryCatalogueId: "lipo-4s-1500mah-100c",
            mass: 0.18,
            massKg: 0.18,
          }
        : p
    );

    const withoutCap = evaluateMultirotorPhysics({
      foundation: base.foundation,
      parts: parts4s,
      connections: base.connections,
      electricalConnections: base.electricalConnections,
    })!;
    expect(
      withoutCap.diagnostics.some((d) => d.code === "drone-missing-capacitor")
    ).toBe(true);

    const withCapParts: RobotPart[] = [
      ...parts4s,
      {
        id: "cap-main",
        name: "35V 1000 µF Low-ESR Capacitor",
        type: "Power Module",
        electricalCatalogueId: "cap-low-esr-1000uf",
        position: [-0.03, 0.055, 0],
        rotation: [0, 0, 0],
        size: [0.02, 0.012, 0.012],
        color: "#1e3a8a",
        mass: 0.004,
        massKg: 0.004,
        parentAttachmentId: "foundation-chassis",
      },
    ];
    const withCap = evaluateMultirotorPhysics({
      foundation: base.foundation,
      parts: withCapParts,
      connections: base.connections,
      electricalConnections: base.electricalConnections,
    })!;
    expect(
      withCap.diagnostics.some((d) => d.code === "drone-missing-capacitor")
    ).toBe(false);
  });

  it("triggers drone-voltage-kv-mismatch when 6S pack is paired with 3S-4S rated 2205 motors", () => {
    const base = build250mmAgileQuadPreset();
    const parts6s: RobotPart[] = base.parts.map((p) =>
      p.id === "bat-main"
        ? {
            ...p,
            name: "6S 1300mAh 100C LiPo (6S ONLY)",
            batteryCatalogueId: "lipo-6s-1300mah-100c",
            mass: 0.21,
            massKg: 0.21,
          }
        : p
    );

    const phys = evaluateMultirotorPhysics({
      foundation: base.foundation,
      parts: parts6s,
      connections: base.connections,
      electricalConnections: base.electricalConnections,
    })!;
    expect(
      phys.diagnostics.some(
        (d) => d.code === "drone-voltage-kv-mismatch" && d.severity === "error"
      )
    ).toBe(true);
    expect(
      phys.diagnostics.some((d) => d.code === "drone-missing-capacitor")
    ).toBe(true);
  });
});
