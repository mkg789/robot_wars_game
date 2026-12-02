import { describe, expect, it } from "vitest";
import {
  createEmptyVisualProgram,
  createStarterPresets,
  type VisualRobotProgram,
} from "../../programming/programmingApi";
import type {
  DrivetrainConfiguration,
  FoundationConfig,
  RobotConnection,
  RobotPart,
} from "../../robot-builder/mechanicalApi";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import { useRobotStore } from "../../../store/robotStore";
import {
  analyzeRobotEngineering,
  programmingGuideAdapter,
  type EngineeringGuideInput,
} from "../engineeringGuideApi";

function makeEncoderPart(id = "enc-left"): RobotPart {
  return {
    id,
    name: "Quadrature Wheel Encoder",
    type: "Structural Block",
    position: [0.3, 0.12, 0.3],
    rotation: [0, 0, 0],
    size: [0.05, 0.04, 0.04],
    color: "#38bdf8",
    mass: 0.05,
    massKg: 0.05,
    electricalCatalogueId: "elec-wheel-encoder",
  };
}

function makeUltrasonicPart(id = "sonar-front"): RobotPart {
  return {
    id,
    name: "Front HC-SR04 Ultrasonic",
    type: "Structural Block",
    position: [0.45, 0.14, 0],
    rotation: [0, 0, 0],
    size: [0.045, 0.02, 0.015],
    color: "#22d3ee",
    mass: 0.03,
    massKg: 0.03,
    electricalCatalogueId: "elec-hcsr04-ultrasonic",
  };
}

function makeHealthyHardwareInput(
  program: VisualRobotProgram | null,
  options?: { readonly includeSensors?: boolean }
): EngineeringGuideInput {
  assembleConfiguredRobotFixture({
    wireEscAndMotors: false,
    addUltrasonic: false,
  });
  const state = useRobotStore.getState();
  const extraSensors = options?.includeSensors
    ? [makeUltrasonicPart(), makeEncoderPart()]
    : [];

  return {
    parts: [...state.parts, ...extraSensors],
    connections: state.connections,
    electricalConnections: [],
    foundation: state.foundation,
    drivetrain: state.drivetrain,
    visualProgram: program,
  };
}

describe("EG-4 Programming Engineering Advisor", () => {
  it("evaluates valid starter presets and complex valid conditional programs without false warnings", () => {
    const presets = createStarterPresets();
    for (const preset of presets) {
      const input = makeHealthyHardwareInput(preset, { includeSensors: true });
      const findings = programmingGuideAdapter.analyze(input);
      expect(
        findings.filter(
          (f) =>
            f.kind === "error" ||
            f.kind === "warning" ||
            f.kind === "suggestion"
        )
      ).toEqual([]);
      expect(
        findings.some(
          (f) => f.code === "visual-program-valid" && f.kind === "passed"
        )
      ).toBe(true);
    }

    // Complex valid closed-loop conditional flow must NOT trigger false warnings
    const complexValid: VisualRobotProgram = {
      version: 1,
      id: "complex-valid",
      name: "Complex Valid Flow",
      updatedAtIso: "2026-12-02T00:00:00.000Z",
      instructions: [
        {
          id: "av-1",
          kind: "configure-obstacle-avoidance",
          enabled: true,
          safetyDistanceMeters: 0.4,
          slowdownDistanceMeters: 0.9,
          detectionDistanceMeters: 1.5,
          maxAvoidanceAttempts: 3,
        },
        {
          id: "nav-1",
          kind: "navigate-waypoint",
          xMeters: 1.5,
          zMeters: 0.5,
          acceptanceRadiusMeters: 0.15,
          timeoutSeconds: 15,
          continueOnFailure: true,
        },
        {
          id: "cond-nav",
          kind: "if-robotics-condition",
          condition: "navigation-failed",
          thenInstructions: [{ id: "stop-fail", kind: "cancel-motion" }],
          elseInstructions: [
            {
              id: "rep-ok",
              kind: "repeat",
              count: 2,
              bodyInstructions: [
                {
                  id: "sm-1",
                  kind: "set-motors",
                  leftPower: 0.5,
                  rightPower: 0.5,
                },
                { id: "w-1", kind: "wait", durationSeconds: 0.5 },
              ],
            },
            { id: "stop-done", kind: "stop", target: "robot" },
          ],
        },
      ],
    };

    const complexFindings = programmingGuideAdapter.analyze(
      makeHealthyHardwareInput(complexValid, { includeSensors: true })
    );
    expect(
      complexFindings.filter(
        (f) =>
          f.kind === "error" || f.kind === "warning" || f.kind === "suggestion"
      )
    ).toEqual([]);
    expect(
      complexFindings.some(
        (f) => f.code === "visual-program-valid" && f.kind === "passed"
      )
    ).toBe(true);
  });

  it("handles missing or empty programs honestly as unverified without passing", () => {
    const emptyFindings = programmingGuideAdapter.analyze(
      makeHealthyHardwareInput(createEmptyVisualProgram("Empty"), {
        includeSensors: false,
      })
    );
    expect(
      emptyFindings.some(
        (f) =>
          f.code === "visual-program-empty" &&
          f.verificationStatus === "unverified"
      )
    ).toBe(true);
    expect(
      emptyFindings.some((f) => f.code === "visual-program-valid")
    ).toBe(false);
  });

  it("reuses validation issues for invalid parameters and missing sensors without duplicates, and catches targeted sensor mismatches", () => {
    const sonarReady = makeUltrasonicPart("sonar-ready");
    const sonarUnpowered = makeUltrasonicPart("sonar-unpowered");
    const encoder = makeEncoderPart("enc-1");
    const buck5v: RobotPart = {
      id: "buck-5v",
      name: "5V Buck Regulator",
      type: "Structural Block",
      position: [0, 0.14, 0],
      rotation: [0, 0, 0],
      size: [0.05, 0.02, 0.04],
      color: "#0284c7",
      mass: 0.04,
      massKg: 0.04,
      electricalCatalogueId: "elec-buck-5v",
    };
    const baseInput = makeHealthyHardwareInput(null, { includeSensors: false });
    const bat = baseInput.parts.find((p) => p.type === "Battery")!;
    const program: VisualRobotProgram = {
      version: 1,
      id: "sensor-and-param-check",
      name: "Sensor & Param Check",
      updatedAtIso: "2026-12-02T00:00:00.000Z",
      instructions: [
        {
          id: "drv-bad-dur",
          kind: "drive",
          direction: "forward",
          power: 0.5,
          durationSeconds: 0,
        },
        {
          id: "us-missing-id",
          kind: "read-ultrasonic",
          sensorId: "nonexistent-sonar",
        },
        {
          id: "us-wrong-kind",
          kind: "if-ultrasonic",
          operator: "below",
          thresholdMeters: 0.8,
          sensorId: encoder.id,
          thenInstructions: [{ id: "stp-1", kind: "stop", target: "robot" }],
          elseInstructions: [],
        },
        {
          id: "us-unpowered-target",
          kind: "read-ultrasonic",
          sensorId: sonarUnpowered.id,
        },
      ],
    };

    const report = analyzeRobotEngineering(
      {
        ...baseInput,
        parts: [...baseInput.parts, buck5v, sonarReady, sonarUnpowered, encoder],
        electricalConnections: [
          {
            id: "pwr-bat-buck",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-power-out",
            targetPartId: buck5v.id,
            targetInterfaceId: "elec-buck-5v-pwr-in",
            connectionType: "power",
            provenance: { method: "user-supplied" },
          },
          {
            id: "gnd-bat-buck",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            targetPartId: buck5v.id,
            targetInterfaceId: "elec-buck-5v-gnd",
            connectionType: "ground",
            provenance: { method: "user-supplied" },
          },
          {
            id: "pwr-sonar-ready",
            sourcePartId: buck5v.id,
            sourceInterfaceId: "elec-buck-5v-pwr-out",
            targetPartId: sonarReady.id,
            targetInterfaceId: "elec-hcsr04-ultrasonic-pwr-in",
            connectionType: "power",
            provenance: { method: "user-supplied" },
          },
          {
            id: "gnd-sonar-ready",
            sourcePartId: bat.id,
            sourceInterfaceId: "bat-gnd",
            targetPartId: sonarReady.id,
            targetInterfaceId: "elec-hcsr04-ultrasonic-gnd",
            connectionType: "ground",
            provenance: { method: "user-supplied" },
          },
        ],
        visualProgram: program,
      },
      { adapters: [programmingGuideAdapter] }
    );

    expect(
      report.findings.some(
        (f) =>
          f.kind === "error" &&
          f.target?.instructionId === "drv-bad-dur" &&
          f.explanation.includes("duration")
      )
    ).toBe(true);
    expect(
      report.findings.some(
        (f) =>
          f.code === "program-sensor-id-not-found" &&
          f.kind === "error" &&
          f.target?.instructionId === "us-missing-id" &&
          f.target?.sensorId === "nonexistent-sonar"
      )
    ).toBe(true);
    expect(
      report.findings.some(
        (f) =>
          f.code === "program-sensor-kind-mismatch" &&
          f.kind === "error" &&
          f.target?.instructionId === "us-wrong-kind" &&
          f.target?.partId === encoder.id
      )
    ).toBe(true);
    expect(
      report.findings.some(
        (f) =>
          f.code === "program-targeted-sensor-unavailable" &&
          f.kind === "warning" &&
          f.target?.instructionId === "us-unpowered-target" &&
          f.target?.partId === sonarUnpowered.id
      )
    ).toBe(true);
    // Notice no duplicate passed check
    expect(
      report.findings.some((f) => f.code === "visual-program-valid")
    ).toBe(false);
  });

  it("identifies unavailable drivetrain, missing stop side channel, and unpowered programmed motors", () => {
    const driveProgram: VisualRobotProgram = {
      version: 1,
      id: "motion-prog",
      name: "Motion Program",
      updatedAtIso: "2026-12-02T00:00:00.000Z",
      instructions: [
        {
          id: "drv-1",
          kind: "drive",
          direction: "forward",
          power: 0.7,
          durationSeconds: 1.5,
        },
        { id: "stp-left", kind: "stop", target: "left" },
      ],
    };

    // 1. Missing / null drivetrain
    const baseInput = makeHealthyHardwareInput(driveProgram);
    const noDrivetrainFindings = programmingGuideAdapter.analyze({
      ...baseInput,
      drivetrain: null,
    });
    const dtWarn = noDrivetrainFindings.find(
      (f) => f.code === "program-drivetrain-unavailable"
    );
    expect(dtWarn?.kind).toBe("warning");
    expect(dtWarn?.category).toBe("Actuator & Drivetrain");
    expect(dtWarn?.target?.instructionId).toBe("drv-1");

    // 2. Electrical wiring exists but drive motors lack power path -> program-actuators-unpowered
    const bat = baseInput.parts.find((p) => p.type === "Battery")!;
    const ctrl = baseInput.parts.find((p) => p.type === "Controller")!;
    const unpoweredMotorFindings = programmingGuideAdapter.analyze({
      ...baseInput,
      electricalConnections: [
        {
          id: "gnd-only-ctrl",
          sourcePartId: bat.id,
          sourceInterfaceId: "bat-gnd",
          targetPartId: ctrl.id,
          targetInterfaceId: "ctrl-gnd",
          connectionType: "ground",
          provenance: { method: "user-supplied" },
        },
      ],
    });
    const unpoweredActuator = unpoweredMotorFindings.find(
      (f) => f.code === "program-actuators-unpowered"
    );
    expect(unpoweredActuator?.kind).toBe("warning");
    expect(unpoweredActuator?.target?.instructionId).toBe("drv-1");
    expect(unpoweredActuator?.target?.partId).toBeDefined();

    // 3. Stop("left") targeting empty side array (bypassing invalid drivetrain check)
    const partialDrivetrain: DrivetrainConfiguration = {
      type: "differential-2",
      left: [],
      right: baseInput.drivetrain!.right,
      mappingCustomized: true,
    };
    const parts: readonly RobotPart[] = baseInput.parts;
    const connections: readonly RobotConnection[] = baseInput.connections;
    const foundation: FoundationConfig | null = baseInput.foundation;
    const missingLeftFindings = programmingGuideAdapter.analyze({
      parts,
      connections,
      electricalConnections: [],
      foundation,
      drivetrain: partialDrivetrain,
      visualProgram: driveProgram,
    });
    expect(
      missingLeftFindings.some(
        (f) => f.code === "program-drivetrain-unavailable"
      )
    ).toBe(true);
  });

  it("identifies provably unreachable branches/loops, instantaneous zero-duration motor commands, and navigation/avoidance flaws", () => {
    const trickyProgram: VisualRobotProgram = {
      version: 1,
      id: "control-flow-issues",
      name: "Control Flow & Nav Audit",
      updatedAtIso: "2026-12-02T00:00:00.000Z",
      instructions: [
        {
          id: "rep-inf",
          kind: "repeat",
          count: Number.POSITIVE_INFINITY,
          bodyInstructions: [{ id: "w-inf", kind: "wait", durationSeconds: 0.2 }],
        },
        {
          id: "rep-zero",
          kind: "repeat",
          count: 0,
          bodyInstructions: [{ id: "dead-drv", kind: "drive", direction: "forward", power: 0.5, durationSeconds: 1 }],
        },
        {
          id: "cond-unreachable-nav",
          kind: "if-robotics-condition",
          condition: "navigation-completed",
          thenInstructions: [
            { id: "dead-nav-branch", kind: "stop", target: "robot" },
          ],
          elseInstructions: [],
        },
        {
          id: "cond-unreachable-blocked",
          kind: "if-robotics-condition",
          condition: "obstacle-blocked",
          thenInstructions: [
            { id: "dead-blocked-branch", kind: "cancel-motion" },
          ],
          elseInstructions: [],
        },
        {
          id: "sm-overwritten",
          kind: "set-motors",
          leftPower: 0.8,
          rightPower: 0.8,
        },
        { id: "stp-after-sm", kind: "stop", target: "robot" },
        {
          id: "dd-zero",
          kind: "drive-distance",
          distanceMeters: 0,
        },
        {
          id: "nav-tight-dup",
          kind: "navigate-waypoints",
          waypoints: [
            { xMeters: 1.0, zMeters: 0.5 },
            { xMeters: 1.002, zMeters: 0.5 },
          ],
          acceptanceRadiusMeters: 0.005,
        },
        {
          id: "av-trailing",
          kind: "configure-obstacle-avoidance",
          enabled: true,
          safetyDistanceMeters: 0.8,
          slowdownDistanceMeters: 0.5,
          detectionDistanceMeters: 1.2,
          maxAvoidanceAttempts: 0,
        },
        {
          id: "sm-trailing",
          kind: "set-twist-velocity",
          linearVelocityMps: 0.6,
          angularVelocityRadPerSec: 0,
        },
      ],
    };

    const findings = programmingGuideAdapter.analyze(
      makeHealthyHardwareInput(trickyProgram, { includeSensors: true })
    );

    expect(
      findings.some(
        (f) =>
          f.code === "unbounded-loop" &&
          f.kind === "error" &&
          f.target?.instructionId === "rep-inf"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "unreachable-loop-body" &&
          f.kind === "warning" &&
          f.target?.instructionId === "rep-zero"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "unreachable-robotics-branch" &&
          f.target?.instructionId === "dead-nav-branch"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "unreachable-robotics-branch" &&
          f.target?.instructionId === "dead-blocked-branch"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "instant-command-zero-duration" &&
          f.target?.instructionId === "sm-overwritten"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "instant-command-zero-duration" &&
          f.target?.instructionId === "sm-trailing"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "zero-displacement-motion" &&
          f.target?.instructionId === "dd-zero"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "tight-waypoint-acceptance-radius" &&
          f.target?.instructionId === "nav-tight-dup"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "duplicate-consecutive-waypoint" &&
          f.target?.instructionId === "nav-tight-dup"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "invalid-avoidance-attempts" &&
          f.kind === "error" &&
          f.target?.instructionId === "av-trailing"
      )
    ).toBe(true);
    expect(
      findings.some(
        (f) =>
          f.code === "program-avoidance-invalid-distances" &&
          f.kind === "error" &&
          f.target?.instructionId === "av-trailing"
      )
    ).toBe(true);
  });
});
