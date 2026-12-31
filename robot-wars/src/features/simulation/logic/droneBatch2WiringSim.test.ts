import { describe, expect, it } from "vitest";
import { sanitizeAssemblyGraph } from "../../robot-builder/logic/assemblyGraphSanitizer";
import { evaluateMultirotorPhysics } from "../../robot-builder/logic/dronePhysics";
import {
  build250mmAgileQuadPreset,
  buildDiyEsp32LearningQuadPreset,
  buildF450TrainerQuadPreset,
} from "../../robot-builder/logic/multirotorStarterPresets";
import { buildDroneCausalGroups } from "../../engineering-guide/domain/droneCausalGraph";
import { buildGroundedDroneSystemPrompt } from "../../engineering-actions/domain/llmConversationAdapter";
import type { EngineeringConversationRequest } from "../../engineering-actions/types/engineeringActions.types";
import {
  parseAndValidateRobotProject,
  stringifyRobotProject,
} from "../../persistence/logic/projectSerialization";
import { createStarterPresets } from "../../programming/logic/programPersistence";
import { runMultirotorHoverTest } from "./multirotorFlightDiagnosis";
import { buildMultirotorPlantConfig } from "./multirotorSim";

describe("Batch 2: Pre-Wired Starter Presets, Electrical-to-Sim Coupling & Persistence Validation", () => {
  it("loads all 3 starter presets pre-wired with zero stripped wires, zero prop-sweep violations, and single-BEC isolation on Preset 3", () => {
    const presets = [
      buildF450TrainerQuadPreset(),
      build250mmAgileQuadPreset(),
      buildDiyEsp32LearningQuadPreset(),
    ];

    for (const preset of presets) {
      expect(preset.electricalConnections.length).toBeGreaterThan(10);

      const sanitized = sanitizeAssemblyGraph({
        parts: preset.parts,
        connections: preset.connections,
        electricalConnections: preset.electricalConnections,
        foundation: preset.foundation,
        foundationId: "foundation-chassis",
        drivetrain: preset.drivetrain,
        hiddenPartIds: [],
        selectedId: null,
        selectedWheelMotorId: null,
        selectedElectricalConnectionId: null,
        selectedElectricalPinId: null,
        stage: "drivetrain",
      });
      expect(sanitized.electricalConnections.map((c) => `${c.id}:${c.sourcePartId}.${c.sourceInterfaceId}->${c.targetPartId}.${c.targetInterfaceId}`)).toEqual(
        preset.electricalConnections.map((c) => `${c.id}:${c.sourcePartId}.${c.sourceInterfaceId}->${c.targetPartId}.${c.targetInterfaceId}`)
      );

      const profile = evaluateMultirotorPhysics({
        foundation: preset.foundation,
        parts: preset.parts,
        connections: preset.connections,
        electricalConnections: preset.electricalConnections,
      });
      expect(profile).not.toBeNull();
      expect(profile!.clearance.wireInPropSweepIds).toEqual([]);
      expect(profile!.electrical.unwiredMotorPartIds).toEqual([]);
      expect(profile!.electrical.becContentionDetected).toBe(false);
      expect(profile!.parity.status).toBe("ok");

      const hover = runMultirotorHoverTest({
        foundation: preset.foundation,
        parts: preset.parts,
        connections: preset.connections,
        electricalConnections: preset.electricalConnections,
        durationS: 3,
      });
      expect(hover).not.toBeNull();
      expect(hover!.failureCodes).not.toContain("flight-motor-unwired");
      expect(hover!.failureCodes).not.toContain("flight-no-power");
      expect(hover!.failureCodes).not.toContain("flight-no-fc");
    }

    // Preset 3 specifically isolates M2-M4 BECs and retains soft-mount educational advice
    const diy = presets[2];
    const diyCutWires = diy.electricalConnections.filter((c) => c.becCut === true);
    expect(diyCutWires.length).toBe(3);
    const diyProfile = evaluateMultirotorPhysics({
      foundation: diy.foundation,
      parts: diy.parts,
      connections: diy.connections,
      electricalConnections: diy.electricalConnections,
    })!;
    expect(diyProfile.electrical.becCutCount).toBe(3);
    expect(diyProfile.electrical.becContentionDetected).toBe(false);
    expect(
      diyProfile.diagnostics.some((d) => d.code === "drone-fc-isolation")
    ).toBe(true);
  });

  it("produces 0 thrust for unwired motors and triggers flight-motor-unwired", () => {
    const f450 = buildF450TrainerQuadPreset();
    const withoutM1Wires = f450.electricalConnections.filter(
      (c) => c.sourcePartId !== "motor-m1" && c.targetPartId !== "motor-m1"
    );

    const plant = buildMultirotorPlantConfig({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: withoutM1Wires,
    })!;
    expect(plant.unwiredMotorIds).toContain("m1");
    expect(plant.motors[0].wired).toBe(false);
    expect(plant.motors[0].thrustScale).toBe(0);
    expect(plant.motors[1].wired).toBe(true);
    expect(plant.motors[1].thrustScale).toBe(1);

    const hover = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: withoutM1Wires,
      durationS: 2.5,
    })!;
    expect(hover.failureCodes).toContain("flight-motor-unwired");
    expect(hover.unwiredMotorIds).toContain("m1");
  });

  it("reverses torque and triggers instability when motorPhaseOrder is acb on M1", () => {
    const f450 = buildF450TrainerQuadPreset();
    const swappedWires = f450.electricalConnections.map((c) =>
      c.sourcePartId === "motor-m1" || c.targetPartId === "motor-m1"
        ? { ...c, motorPhaseOrder: "acb" as const }
        : c
    );

    const plant = buildMultirotorPlantConfig({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: swappedWires,
    })!;
    expect(plant.reversedPhaseMotorIds).toContain("m1");
    expect(plant.motors[0].phaseReversed).toBe(true);
    // M1 expects CCW; acb flips effective spin to CW and thrustScale negative
    expect(plant.motors[0].mountedSpin).toBe("cw");
    expect(plant.motors[0].thrustScale).toBeLessThan(0);

    const hover = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: swappedWires,
      durationS: 2.5,
    })!;
    expect(hover.outcome).not.toBe("stable-hover");
    expect(
      hover.failureCodes.some(
        (code) =>
          code === "flight-flip-on-takeoff" || code === "flight-yaw-spin"
      )
    ).toBe(true);
  });

  it("triggers flight-no-power / no-liftoff without fabricating a 3S pack when battery XT60 is disconnected", () => {
    const f450 = buildF450TrainerQuadPreset();
    const noBatWires = f450.electricalConnections.filter(
      (c) => c.sourcePartId !== "bat-main" && c.targetPartId !== "bat-main"
    );

    const plant = buildMultirotorPlantConfig({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: noBatWires,
    })!;
    expect(plant.hasBatteryPower).toBe(false);
    expect(plant.battery.nominalVoltageV).toBe(0);
    expect(plant.twr).toBe(0);

    const hover = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: noBatWires,
      durationS: 2,
    })!;
    expect(hover.outcome).toBe("no-liftoff");
    expect(hover.failureCodes).toContain("flight-no-power");
    expect(hover.maxAltitudeM).toBe(0);
  });

  it("triggers flight-no-fc when FC is missing and preserves ideal defaults when electricalConnections is omitted", () => {
    const f450 = buildF450TrainerQuadPreset();
    const noFcParts = f450.parts.filter((p) => p.type !== "Controller");

    const noFcHover = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: noFcParts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      durationS: 1.5,
    })!;
    expect(noFcHover.outcome).toBe("no-liftoff");
    expect(noFcHover.failureCodes).toContain("flight-no-fc");

    // Backwards-compatible contract: omitting electricalConnections keeps ideal defaults
    const idealPlant = buildMultirotorPlantConfig({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
    })!;
    expect(idealPlant.hasBatteryPower).toBe(true);
    expect(idealPlant.hasFlightController).toBe(true);
    expect(idealPlant.unwiredMotorIds).toEqual([]);
    expect(idealPlant.motors.every((m) => m.wired && m.thrustScale === 1)).toBe(true);
  });

  it("validates terminationType, motorPhaseOrder, and becCut on JSON import and strips malformed values", () => {
    const diy = buildDiyEsp32LearningQuadPreset();
    const json = stringifyRobotProject({
      projectName: diy.projectName,
      stage: "drivetrain",
      foundationId: "foundation-chassis",
      foundation: diy.foundation,
      parts: diy.parts,
      connections: diy.connections,
      drivetrain: diy.drivetrain,
      hiddenPartIds: [],
      selectedId: null,
      electricalConnections: diy.electricalConnections.map((c, idx) =>
        idx === 0 ? { ...c, motorPhaseOrder: "acb" as const } : c
      ),
      selectedArenaId: "open-floor",
      visualProgram: createStarterPresets()[0],
    });

    // Valid round-trip preserves archetype, multirotor config, and all 3 new fields
    const valid = parseAndValidateRobotProject(json);
    expect(valid.success).toBe(true);
    expect(valid.project?.build.foundation?.archetype).toBe("multirotor");
    expect(valid.project?.build.foundation?.multirotor?.wheelbaseM).toBe(0.45);
    expect(
      valid.project?.electrical.connections.some((c) => c.terminationType === "solder")
    ).toBe(true);
    expect(
      valid.project?.electrical.connections.some((c) => c.motorPhaseOrder === "acb")
    ).toBe(true);
    expect(
      valid.project?.electrical.connections.filter((c) => c.becCut === true).length
    ).toBe(3);

    // Malformed enum/boolean values are stripped with warnings
    const raw = JSON.parse(json);
    raw.electrical.connections[0].terminationType = "duct-tape";
    raw.electrical.connections[0].motorPhaseOrder = "xyz";
    raw.electrical.connections[0].becCut = "yes-maybe";
    const parsedBad = parseAndValidateRobotProject(raw);
    expect(parsedBad.success).toBe(true);
    const first = parsedBad.project?.electrical.connections[0];
    expect(first?.terminationType).toBeUndefined();
    expect(first?.motorPhaseOrder).toBeUndefined();
    expect(first?.becCut).toBeUndefined();
    expect(parsedBad.warnings.some((w) => w.includes("terminationType"))).toBe(true);
    expect(parsedBad.warnings.some((w) => w.includes("motorPhaseOrder"))).toBe(true);
    expect(parsedBad.warnings.some((w) => w.includes("becCut"))).toBe(true);
  });

  it("surfaces unwired motors, reversed phase order (ACB), and becCut counts in Physics, Causal Graph & LLM prompt", () => {
    const diy = buildDiyEsp32LearningQuadPreset();
    const modifiedWires = diy.electricalConnections
      .filter((c) => c.sourcePartId !== "motor-m1" && c.targetPartId !== "motor-m1")
      .map((c) =>
        c.sourcePartId === "motor-m2" || c.targetPartId === "motor-m2"
          ? { ...c, motorPhaseOrder: "acb" as const }
          : c
      );

    const profile = evaluateMultirotorPhysics({
      foundation: diy.foundation,
      parts: diy.parts,
      connections: diy.connections,
      electricalConnections: modifiedWires,
    })!;
    expect(profile.diagnostics.some((d) => d.code === "drone-motor-unwired")).toBe(true);
    expect(profile.diagnostics.some((d) => d.code === "drone-phase-reversed")).toBe(true);
    expect(profile.electrical.becCutCount).toBe(3);

    const groups = buildDroneCausalGroups({ droneProfile: profile });
    const propGroup = groups.find((g) => g.id === "prop-arm-geometry");
    expect(propGroup).toBeDefined();
    expect(propGroup!.linkedCodes).toContain("drone-motor-unwired");
    expect(propGroup!.linkedCodes).toContain("drone-phase-reversed");

    const prompt = buildGroundedDroneSystemPrompt({
      question: "What is wrong with wiring?",
      finding: null,
      context: {
        report: {
          droneProfile: profile,
          causalGroups: groups,
        },
        availableActions: [],
      },
    } as unknown as EngineeringConversationRequest);
    expect(prompt).toContain("BEC leads cut: 3");
    expect(prompt).toContain("Unwired motors (0 thrust): motor-m1");
    expect(prompt).toContain("Reversed-phase motors (ACB): motor-m2");
  });
});
