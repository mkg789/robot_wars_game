import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MultirotorFlightTestPanel } from "../../../components/workshop/MultirotorFlightTestPanel";
import { computeAssemblyActionFingerprint } from "../../engineering-actions/domain/stateFingerprint";
import {
  parseAndValidateRobotProject,
  serializeRobotProject,
} from "../../persistence/logic/projectSerialization";
import { createStarterPresets } from "../../programming/logic/programPersistence";
import {
  buildDiyEsp32LearningQuadPreset,
  buildF450TrainerQuadPreset,
} from "../../robot-builder/logic/multirotorStarterPresets";
import { runMultirotorHoverTest } from "./multirotorFlightDiagnosis";
import {
  buildReplayTrailPositions,
  computeEffectiveMotorSpinSign,
  interpolateMultirotorSample,
  wrapAngleDeltaDeg,
} from "./multirotorReplay";
import type { MultirotorTelemetrySample } from "../types/simulationMultirotor.types";

function makeSample(overrides: Partial<MultirotorTelemetrySample>): MultirotorTelemetrySample {
  return {
    tS: 0,
    xM: 0,
    yM: 0,
    zM: 0,
    vyMps: 0,
    rollDeg: 0,
    pitchDeg: 0,
    yawDeg: 0,
    rollRateDegS: 0,
    pitchRateDegS: 0,
    yawRateDegS: 0,
    motorThrottlePct: [50, 50, 50, 50],
    packVoltageV: 11.4,
    totalCurrentA: 12,
    saturated: false,
    grounded: false,
    ...overrides,
  };
}

describe("Batch 4A: 3D Flight Replay, Wind/Gusts, Maneuvers, SoC & Sensor Effects", () => {
  it("interpolates telemetry samples exactly at nodes and smoothly mid-frame with shortest-path yaw wrap", () => {
    const samples: MultirotorTelemetrySample[] = [
      makeSample({
        tS: 0,
        xM: 0,
        yM: 0.2,
        zM: 0,
        yawDeg: 170,
        rollDeg: 0,
        motorThrottlePct: [40, 50, 60, 70],
        packVoltageV: 12.0,
      }),
      makeSample({
        tS: 1,
        xM: 2,
        yM: 1.4,
        zM: -1,
        yawDeg: -170,
        rollDeg: 20,
        motorThrottlePct: [80, 60, 40, 50],
        packVoltageV: 11.2,
      }),
    ];

    const exactStart = interpolateMultirotorSample(samples, 0)!;
    expect(exactStart.positionM).toEqual([0, 0.2, 0]);
    expect(exactStart.yawDeg).toBe(170);

    const exactEnd = interpolateMultirotorSample(samples, 1)!;
    expect(exactEnd.positionM).toEqual([2, 1.4, -1]);
    expect(exactEnd.yawDeg).toBe(-170);

    const mid = interpolateMultirotorSample(samples, 0.5)!;
    expect(mid.positionM[0]).toBeCloseTo(1, 5);
    expect(mid.positionM[1]).toBeCloseTo(0.8, 5);
    expect(mid.positionM[2]).toBeCloseTo(-0.5, 5);
    expect(mid.rollDeg).toBeCloseTo(10, 5);
    // Shortest path from +170 to -170 passes through +180 / -180, never 0!
    expect(Math.abs(mid.yawDeg)).toBeCloseTo(180, 4);
    expect(mid.motorThrottlePct).toEqual([60, 55, 50, 60]);
    expect(mid.packVoltageV).toBeCloseTo(11.6, 5);

    expect(wrapAngleDeltaDeg(170, -170)).toBeCloseTo(20, 5);
    expect(wrapAngleDeltaDeg(-170, 170)).toBeCloseTo(-20, 5);

    // Effective motor spin sign flips on reversed phase order (ACB)
    expect(computeEffectiveMotorSpinSign("ccw", false)).toBe(1);
    expect(computeEffectiveMotorSpinSign("ccw", true)).toBe(-1);
    expect(computeEffectiveMotorSpinSign("cw", false)).toBe(-1);
    expect(computeEffectiveMotorSpinSign("cw", true)).toBe(1);

    const trail = buildReplayTrailPositions(samples, 0.5);
    expect(trail.length).toBe(6); // t=0 + interpolated t=0.5
    expect(trail[3]).toBeCloseTo(1, 5);
    expect(trail[4]).toBeCloseTo(0.8, 5);
  });

  it("drifts deterministically in the wind direction with seeded gusts", () => {
    const f450 = buildF450TrainerQuadPreset();
    const run1 = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      windVectorMps: [0, 4], // +Z right crosswind
      gustStrengthMps: 1.5,
      seed: 42,
      durationS: 3,
    })!;
    const run2 = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      windVectorMps: [0, 4],
      gustStrengthMps: 1.5,
      seed: 42,
      durationS: 3,
    })!;

    expect(run1.samples).toEqual(run2.samples);
    const finalZ = run1.samples[run1.samples.length - 1].zM;
    expect(finalZ).toBeGreaterThan(0.5);
  });

  it("increases voltage sag and triggers earlier brownout warning at low initialSoCPct", () => {
    const f450 = buildF450TrainerQuadPreset();
    const full = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      durationS: 3,
    })!;
    const low = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      initialSocPct: 25,
      durationS: 3,
    })!;

    expect(low.minPackVoltageV).toBeLessThan(full.minPackVoltageV - 0.5);
    expect(low.initialSocPct).toBe(25);
    expect(low.failureCodes).toContain("flight-voltage-sag-brownout");
    expect(full.failureCodes).not.toContain("flight-voltage-sag-brownout");
  });

  it("tracks step maneuvers in pilot-perspective directions (+X forward, +Z right, +yaw CCW)", () => {
    const f450 = buildF450TrainerQuadPreset();
    const fwd = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      maneuver: "step-pitch-fwd",
      durationS: 3,
    })!;
    const maxX = Math.max(...fwd.samples.map((s) => s.xM));
    expect(maxX).toBeGreaterThan(0.4);
    expect(fwd.maneuver).toBe("step-pitch-fwd");

    const right = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      maneuver: "step-roll-right",
      durationS: 3,
    })!;
    const maxZ = Math.max(...right.samples.map((s) => s.zM));
    expect(maxZ).toBeGreaterThan(0.4);

    const yaw90 = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      maneuver: "yaw-90",
      durationS: 3.5,
    })!;
    const finalYaw = yaw90.samples[yaw90.samples.length - 1].yawDeg;
    expect(finalYaw).toBeGreaterThan(55);
  });

  it("reports sensor fidelity notes for baro/ultrasonic/MPU6050 and missing GPS under wind", () => {
    const esp32 = buildDiyEsp32LearningQuadPreset();
    const res = runMultirotorHoverTest({
      foundation: esp32.foundation,
      parts: esp32.parts,
      connections: esp32.connections,
      electricalConnections: esp32.electricalConnections,
      windVectorMps: [3, 0],
      durationS: 2.5,
    })!;
    expect(res.sensorNotes?.some((n) => n.toLowerCase().includes("ultrasonic"))).toBe(true);
    expect(res.sensorNotes?.some((n) => n.toLowerCase().includes("mpu-6050"))).toBe(true);
    expect(res.sensorNotes?.some((n) => n.toLowerCase().includes("gps"))).toBe(true);
  });

  it("flags persisted latestFlightTest outdated when a part or wire changes", () => {
    const f450 = buildF450TrainerQuadPreset();
    const fpBefore = computeAssemblyActionFingerprint({
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      foundation: f450.foundation,
      drivetrain: null,
      visualProgram: null,
    });
    const baseTest = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      durationS: 2,
    })!;
    const stampedTest = { ...baseTest, buildFingerprint: fpBefore };

    // Persistence preserves buildFingerprint
    const serialized = serializeRobotProject({
      projectName: f450.projectName,
      stage: "completed",
      foundationId: f450.foundation.modelId,
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      drivetrain: f450.drivetrain,
      hiddenPartIds: [],
      selectedId: null,
      selectedArenaId: "default",
      latestFlightTest: stampedTest,
      visualProgram: createStarterPresets()[0],
    });
    const reloaded = parseAndValidateRobotProject(JSON.stringify(serialized));
    expect(reloaded.project?.simulation.latestFlightTest?.buildFingerprint).toBe(fpBefore);

    // Matching assembly does NOT render stale badge
    const freshHtml = renderToStaticMarkup(
      createElement(MultirotorFlightTestPanel, {
        foundation: f450.foundation,
        parts: f450.parts,
        connections: f450.connections,
        electricalConnections: f450.electricalConnections,
        latestFlightTest: stampedTest,
        onFlightTestComplete: () => {},
      })
    );
    expect(freshHtml).not.toContain("Outdated");

    // Modified wire triggers stale badge
    const mutatedConns = f450.electricalConnections.slice(0, -1);
    const staleHtml = renderToStaticMarkup(
      createElement(MultirotorFlightTestPanel, {
        foundation: f450.foundation,
        parts: f450.parts,
        connections: f450.connections,
        electricalConnections: mutatedConns,
        latestFlightTest: stampedTest,
        onFlightTestComplete: () => {},
      })
    );
    expect(staleHtml).toContain("flight-test-stale-badge");
    expect(staleHtml).toContain("Outdated");
  });

  it("keeps default hover config deterministic and stable-hover baseline unchanged", () => {
    const f450 = buildF450TrainerQuadPreset();
    const a = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      durationS: 4,
    })!;
    const b = runMultirotorHoverTest({
      foundation: f450.foundation,
      parts: f450.parts,
      connections: f450.connections,
      electricalConnections: f450.electricalConnections,
      durationS: 4,
    })!;
    expect(a.outcome).toBe("stable-hover");
    expect(a.samples).toEqual(b.samples);
    expect(a.windVectorMps).toBeUndefined();
    expect(a.maneuver).toBeUndefined();
    expect(a.initialSocPct).toBeUndefined();
  });
});
