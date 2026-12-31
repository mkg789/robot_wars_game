import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DroneWiringBenchSection } from "../../../components/workshop/DroneWiringBenchSection";
import { evaluateMultirotorPhysics } from "../../robot-builder/logic/dronePhysics";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "../../robot-builder/logic/multirotorFrame";
import {
  buildDiyEsp32LearningQuadPreset,
  buildF450TrainerQuadPreset,
} from "../../robot-builder/logic/multirotorStarterPresets";
import type { FoundationConfig, RobotPart } from "../../robot-builder/types/robot.types";
import type { ElectricalConnection } from "../types/electrical.types";
import {
  MODULE_CONNECTOR_ANCHORS,
  resolveWorldConnectorAnchor,
} from "./connectorAnchors";
import {
  buildAutoWireQuadXPlan,
  buildEscSignalConnections,
  buildPhaseConnections,
  evaluateDroneWiringSummary,
  inferDefaultTermination,
} from "./droneWiringBench";
import { buildWireControlPoints, resolveWireRadiusM } from "./wireRouting";

function materialize(conns: Array<Omit<ElectricalConnection, "id">>): ElectricalConnection[] {
  return conns.map((c, idx) => ({ ...c, id: `auto-wire-${idx}` }));
}

describe("Drone Pigtail Geometry, Solder Terminations & Wiring Bench", () => {
  it("orients brushless-2212-outrunner 3-phase exits inward along M1-M4 arm vectors toward ESCs", () => {
    const preset = buildDiyEsp32LearningQuadPreset();
    const cfg = resolveMultirotorFrameConfig(preset.foundation);
    const slots = computeQuadXMotorLayout(cfg);

    for (const slot of slots) {
      const motor = preset.parts.find((p) => p.id === `motor-${slot.id}`)!;
      expect(motor).toBeDefined();
      const anchor = resolveWorldConnectorAnchor(
        motor,
        "bl-motor-drive-input",
        "pin-bl-phase-v"
      );
      const len = Math.hypot(slot.tipX, slot.tipZ);
      const inwardX = -slot.tipX / len;
      const inwardZ = -slot.tipZ / len;
      const dot =
        anchor.exitNormal[0] * inwardX + anchor.exitNormal[2] * inwardZ;
      // Must point straight inward back along the diagonal arm (dot ~= 1.0)
      expect(dot).toBeGreaterThan(0.99);
      expect(Math.abs(anchor.exitNormal[1])).toBeLessThan(0.01);
    }
  });

  it("exposes 3 motor phase anchors (U/V/W) on +X motor end and power + 3-pin signal/BEC on -X center end of elec-esc-brushless-30a", () => {
    const escAnchors = MODULE_CONNECTOR_ANCHORS["elec-esc-brushless-30a"];
    expect(escAnchors).toBeDefined();

    // Motor end (+X)
    expect(escAnchors["bl-esc-motor-out"].exitNormal).toEqual([1, 0, 0]);
    expect(escAnchors["bl-esc-motor-out"].pinCount).toBe(3);
    expect(escAnchors["bl-esc-motor-out"].plugKind).toBe("bullet-35");

    // Center/FC end (-X)
    expect(escAnchors["bl-esc-bat-in"].exitNormal).toEqual([-1, 0, 0]);
    expect(escAnchors["bl-esc-gnd"].exitNormal).toEqual([-1, 0, 0]);
    expect(escAnchors["bl-esc-pwm-in"].exitNormal).toEqual([-1, 0, 0]);
    expect(escAnchors["bl-esc-bec-out"].exitNormal).toEqual([-1, 0, 0]);

    // Verify all 3 distinct U/V/W pin anchor positions differ along local Z
    const mockEsc: RobotPart = {
      id: "esc-test",
      name: "30A ESC",
      type: "Motor Driver",
      motorDriverCatalogueId: "elec-esc-brushless-30a",
      position: [0, 0, 0],
      rotation: [0, 0, 0],
      size: [0.045, 0.01, 0.024],
      color: "#0284c7",
    };
    const u = resolveWorldConnectorAnchor(mockEsc, "bl-esc-motor-out", "bl-esc-out-u");
    const v = resolveWorldConnectorAnchor(mockEsc, "bl-esc-motor-out", "bl-esc-out-v");
    const w = resolveWorldConnectorAnchor(mockEsc, "bl-esc-motor-out", "bl-esc-out-w");
    expect(u.position[2]).not.toBeCloseTo(v.position[2], 4);
    expect(v.position[2]).not.toBeCloseTo(w.position[2], 4);
  });

  it("supports solder/bullet-35 phase leads below prop sweep and reverses spin parity when motorPhaseOrder is acb", () => {
    const preset = buildDiyEsp32LearningQuadPreset();
    const escM1 = preset.parts.find((p) => p.id === "esc-m1")!;
    const motorM1 = preset.parts.find((p) => p.id === "motor-m1")!;
    const propM1 = preset.parts.find((p) => p.id === "prop-m1")!;

    const bulletPhases = materialize(
      buildPhaseConnections({
        escPart: escM1,
        motorPart: motorM1,
        slotId: "m1",
        terminationType: "bullet-35",
        motorPhaseOrder: "abc",
      })
    );
    expect(bulletPhases).toHaveLength(3);
    expect(bulletPhases.every((c) => c.terminationType === "bullet-35")).toBe(true);

    // Verify routed arm-channel wire stays strictly below the prop blade plane
    const cfg = resolveMultirotorFrameConfig(preset.foundation);
    const slots = computeQuadXMotorLayout(cfg);
    const armTopWorldY = cfg.landingSkidHeightM + 0.003 + cfg.armThicknessM;
    const startA = resolveWorldConnectorAnchor(escM1, "bl-esc-motor-out", "bl-esc-out-v", motorM1);
    const endA = resolveWorldConnectorAnchor(motorM1, "bl-motor-drive-input", "pin-bl-phase-v", escM1);
    const pts = buildWireControlPoints({
      start: startA.position,
      startNormal: startA.exitNormal,
      end: endA.position,
      endNormal: endA.exitNormal,
      radiusM: resolveWireRadiusM(bulletPhases[1]),
      bundleIndex: 1,
      bundleCount: 3,
      deckBounds: {
        deckWorldY: armTopWorldY,
        halfSpanU: 0.06,
        halfSpanV: 0.06,
        centerX: 0,
        centerZ: 0,
        includeTopPlate: false,
        multirotorArmRouting: {
          armTopWorldY,
          propSweepFloorY: propM1.position[1] - 0.008,
          armTips: slots.map((s) => ({ tipX: s.tipX, tipZ: s.tipZ })),
        },
      },
    });
    const maxWireY = Math.max(...pts.map((p) => p[1]));
    expect(maxWireY).toBeLessThan(propM1.position[1] - 0.005);

    // Normal ABC phase order -> parity OK
    const normalProfile = evaluateMultirotorPhysics({
      foundation: preset.foundation,
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: [...preset.electricalConnections, ...bulletPhases],
    });
    expect(normalProfile?.parity.status).toBe("ok");

    // Swapped ACB phase order on M1 -> reverses effective spin -> parity mismatch!
    const swappedPhases = materialize(
      buildPhaseConnections({
        escPart: escM1,
        motorPart: motorM1,
        slotId: "m1",
        terminationType: "solder",
        motorPhaseOrder: "acb",
      })
    );
    const swappedProfile = evaluateMultirotorPhysics({
      foundation: preset.foundation,
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: [...preset.electricalConnections, ...swappedPhases],
    });
    expect(swappedProfile?.parity.status).toBe("mismatch");
    expect(
      swappedProfile?.diagnostics.some(
        (d) =>
          d.code === "drone-prop-parity-mismatch" &&
          d.message.includes("swapped U/V/W phases")
      )
    ).toBe(true);
  });

  it("clears drone-multi-bec-contention when becCut is true on 3 of 4 arm ESCs", () => {
    const preset = buildDiyEsp32LearningQuadPreset();
    const fc = preset.parts.find((p) => p.id === "ctrl-esp32")!;
    const escIds = ["esc-m1", "esc-m2", "esc-m3", "esc-m4"] as const;

    // All 4 ESC BECs un-cut -> triggers drone-multi-bec-contention
    const uncutConnections: ElectricalConnection[] = materialize(
      escIds.flatMap((id) =>
        buildEscSignalConnections({
          escPart: preset.parts.find((p) => p.id === id)!,
          fcPart: fc,
          becCut: false,
          includeBecWire: true,
        })
      )
    );
    const contentionProfile = evaluateMultirotorPhysics({
      foundation: preset.foundation,
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: uncutConnections,
    });
    expect(contentionProfile?.electrical.becContentionDetected).toBe(true);

    // Cut 5V BEC on M2-M4 -> only M1 supplies 5V -> contention cleared!
    const isolatedConnections: ElectricalConnection[] = materialize(
      escIds.flatMap((id) =>
        buildEscSignalConnections({
          escPart: preset.parts.find((p) => p.id === id)!,
          fcPart: fc,
          becCut: id !== "esc-m1",
          includeBecWire: true,
        })
      )
    );
    const isolatedProfile = evaluateMultirotorPhysics({
      foundation: preset.foundation,
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: isolatedConnections,
    });
    expect(isolatedProfile?.electrical.becContentionDetected).toBe(false);
    expect(
      isolatedProfile?.diagnostics.some((d) => d.code === "drone-multi-bec-contention")
    ).toBe(false);
  });

  it("Auto-Wire & Solder All (Quad-X) wires F450 and DIY ESP32 builds with zero prop-sweep violations", () => {
    for (const preset of [
      buildF450TrainerQuadPreset(),
      buildDiyEsp32LearningQuadPreset(),
    ]) {
      const plan = buildAutoWireQuadXPlan({
        foundation: preset.foundation,
        parts: preset.parts,
        existingConnections: [],
        phaseTermination: "solder",
      });
      const wired = materialize(plan);
      expect(wired.length).toBeGreaterThan(10);
      expect(wired.some((c) => c.terminationType === "xt60")).toBe(true);
      expect(wired.some((c) => c.terminationType === "solder")).toBe(true);

      const profile = evaluateMultirotorPhysics({
        foundation: preset.foundation,
        parts: preset.parts,
        connections: preset.connections,
        electricalConnections: wired,
      });
      expect(profile?.clearance.wireInPropSweepIds).toEqual([]);
      expect(profile?.electrical.becContentionDetected).toBe(false);
      expect(profile?.parity.status).toBe("ok");

      // Bench renders status chips & auto-wire button cleanly
      const html = renderToStaticMarkup(
        createElement(DroneWiringBenchSection, {
          foundation: preset.foundation,
          parts: preset.parts,
          electricalConnections: wired,
        })
      );
      expect(html).toContain("DRONE WIRING &amp; SOLDER BENCH");
      expect(html).toContain("Soldered");
      expect(html).toContain("Auto-Wire &amp; Solder All (Quad-X)");
    }
  });

  it("keeps rover builds untouched (optional fields default cleanly and bench stays hidden)", () => {
    const roverFoundation: FoundationConfig = {
      modelId: "standard-rectangular",
      length: 0.3,
      width: 0.2,
      height: 0.06,
      includeTopPlate: false,
      includeFrontCover: false,
      confirmed: true,
    };
    expect(
      evaluateDroneWiringSummary({
        foundation: roverFoundation,
        parts: [],
        electricalConnections: [],
      })
    ).toBeNull();

    const html = renderToStaticMarkup(
      createElement(DroneWiringBenchSection, {
        foundation: roverFoundation,
        parts: [],
        electricalConnections: [],
      })
    );
    expect(html).toBe("");

    // Default termination helper handles standard rover interfaces cleanly
    expect(
      inferDefaultTermination({
        sourcePart: null,
        sourceInterfaceId: "bat-power-out",
        targetPart: null,
        targetInterfaceId: "pdb-pwr-in",
      })
    ).toBe("direct");
  });
});
