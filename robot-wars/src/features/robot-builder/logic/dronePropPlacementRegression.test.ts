import { Euler, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { getPropellerHubHeight } from "../../../hardware/shared/dronePrimitives";
import { importProjectIntoStore } from "../../../store/projectStoreAdapter";
import { useRobotStore } from "../../../store/robotStore";
import { resolveWorldConnectorAnchor } from "../../electrical/logic/connectorAnchors";
import { serializeRobotProject } from "../../persistence/logic/projectSerialization";
import { createStarterPresets } from "../../programming/logic/programPersistence";
import {
  computeQuadXMotorLayout,
  resolveMultirotorFrameConfig,
} from "./multirotorFrame";
import {
  build250mmAgileQuadPreset,
  buildDiyEsp32LearningQuadPreset,
  buildF450TrainerQuadPreset,
} from "./multirotorStarterPresets";

function computeWorldUp(rotation: readonly [number, number, number]): Vector3 {
  return new Vector3(0, 1, 0).applyEuler(
    new Euler(rotation[0], rotation[1], rotation[2], "XYZ")
  );
}

describe("Multirotor Propeller World-Space Placement & Orientation Regression", () => {
  it("keeps every prop coaxial on top of the shaft with upright (0,1,0) dome across all 3 starter presets after save/import sync", () => {
    const builders = [
      { label: "F450 3S Trainer", build: buildF450TrainerQuadPreset },
      { label: "250 mm 5-Inch Agile (2205)", build: build250mmAgileQuadPreset },
      { label: "DIY ESP32 + MPU6050", build: buildDiyEsp32LearningQuadPreset },
    ];

    for (const { label, build } of builders) {
      const preset = build();
      const serialized = serializeRobotProject({
        projectName: preset.projectName,
        stage: "completed",
        foundationId: preset.foundation.modelId,
        foundation: preset.foundation,
        parts: preset.parts,
        connections: preset.connections,
        electricalConnections: preset.electricalConnections,
        drivetrain: preset.drivetrain,
        hiddenPartIds: [],
        selectedId: null,
        selectedArenaId: "default",
        visualProgram: createStarterPresets()[0],
      });

      const loaded = importProjectIntoStore(JSON.stringify(serialized));
      expect(loaded.success, label).toBe(true);

      const state = useRobotStore.getState();
      const cfg = resolveMultirotorFrameConfig(state.foundation!);
      const slots = computeQuadXMotorLayout(cfg);

      for (const slot of slots) {
        const motor = state.parts.find((p) => p.id === `motor-${slot.id}`)!;
        const prop = state.parts.find((p) => p.id === `prop-${slot.id}`)!;
        expect(motor, `${label} ${slot.id} motor`).toBeDefined();
        expect(prop, `${label} ${slot.id} prop`).toBeDefined();

        // 1. Prop sits directly above motor bell on the bearing boss shoulder (within 1 mm)
        const expectedPropY =
          motor.position[1] +
          motor.size[0] * 0.5 +
          0.0024 +
          getPropellerHubHeight(prop.size[1]) * 0.5;
        expect(prop.position[1], `${label} ${slot.id} above bell`).toBeGreaterThan(
          motor.position[1] + 0.015
        );
        expect(
          Math.abs(prop.position[1] - expectedPropY),
          `${label} ${slot.id} flush height`
        ).toBeLessThan(0.001);

        // 2. Strictly coaxial with shaft (NOT displaced inward onto the arm!)
        const horizOffsetM = Math.hypot(
          prop.position[0] - motor.position[0],
          prop.position[2] - motor.position[2]
        );
        expect(horizOffsetM, `${label} ${slot.id} coaxial`).toBeLessThan(0.001);

        // 3. Spinner dome (+Y) points straight UP (0, 1, 0), blades lie flat in X-Z
        const up = computeWorldUp(prop.rotation);
        expect(Math.abs(up.x), `${label} ${slot.id} up.x`).toBeLessThan(1e-3);
        expect(Math.abs(up.y - 1), `${label} ${slot.id} up.y`).toBeLessThan(1e-3);
        expect(Math.abs(up.z), `${label} ${slot.id} up.z`).toBeLessThan(1e-3);

        // 4. Motor's 3-phase U/V/W exits still point straight INWARD along arm toward ESC
        const anchor = resolveWorldConnectorAnchor(
          motor,
          "bl-motor-drive-input",
          "pin-bl-phase-v"
        );
        const len = Math.hypot(slot.tipX, slot.tipZ);
        const dot =
          anchor.exitNormal[0] * (-slot.tipX / len) +
          anchor.exitNormal[2] * (-slot.tipZ / len);
        expect(dot, `${label} ${slot.id} wire inward`).toBeGreaterThan(0.99);

        // 5. Sweep ring Y matches prop world Y exactly (within 1 mm)
        const sweepRingY = prop.position[1];
        expect(Math.abs(sweepRingY - expectedPropY)).toBeLessThan(0.001);
      }
    }
  });

  it("keeps manually attached props coaxial and upright on rotated Quad-X motors via attachPart", () => {
    const preset = buildF450TrainerQuadPreset();
    const serialized = serializeRobotProject({
      projectName: preset.projectName,
      stage: "completed",
      foundationId: preset.foundation.modelId,
      foundation: preset.foundation,
      parts: preset.parts,
      connections: preset.connections,
      electricalConnections: preset.electricalConnections,
      drivetrain: preset.drivetrain,
      hiddenPartIds: [],
      selectedId: null,
      selectedArenaId: "default",
      visualProgram: createStarterPresets()[0],
    });
    expect(importProjectIntoStore(JSON.stringify(serialized)).success).toBe(true);

    const store = useRobotStore.getState();
    for (const slotId of ["m1", "m2", "m3", "m4"] as const) {
      const ok = store.attachPart(
        `prop-${slotId}`,
        `motor-${slotId}`,
        "prop-shaft",
        "prop-hub"
      );
      expect(ok, slotId).toBe(true);

      const after = useRobotStore.getState();
      const motor = after.parts.find((p) => p.id === `motor-${slotId}`)!;
      const prop = after.parts.find((p) => p.id === `prop-${slotId}`)!;
      const expectedY =
        motor.position[1] +
        motor.size[0] * 0.5 +
        0.0024 +
        getPropellerHubHeight(prop.size[1]) * 0.5;

      expect(Math.abs(prop.position[1] - expectedY)).toBeLessThan(0.001);
      expect(
        Math.hypot(
          prop.position[0] - motor.position[0],
          prop.position[2] - motor.position[2]
        )
      ).toBeLessThan(0.001);

      const up = computeWorldUp(prop.rotation);
      expect(Math.abs(up.x)).toBeLessThan(1e-3);
      expect(Math.abs(up.y - 1)).toBeLessThan(1e-3);
      expect(Math.abs(up.z)).toBeLessThan(1e-3);
    }
  });
});
