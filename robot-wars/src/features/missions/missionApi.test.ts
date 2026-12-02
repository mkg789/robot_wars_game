import { describe, expect, it, vi } from "vitest";
import {
  MISSION_CATALOGUE,
  MissionSession,
  evaluateMission,
  transitionMissionLifecycle,
  type MissionDefinition,
  type MissionObservation,
} from "./missionApi";
import type {
  DifferentialDriveOdometryState,
  RobotProgramControllerState,
} from "../robotics/roboticsApi";
import type { SimulationTelemetrySnapshot } from "../simulation/simulationApi";
import { RobotRuntime } from "../../integration/robotRuntime";

function observation(
  timeSeconds = 0,
  distanceMeters = 0,
  controlOverrides: Partial<RobotProgramControllerState> = {}
): MissionObservation {
  const telemetry: SimulationTelemetrySnapshot = {
    lifecycleStatus: "running",
    timeSeconds,
    stepCount: 0,
    xMeters: 0,
    zMeters: 0,
    headingRadians: 0,
    headingDegrees: 0,
    longitudinalVelocityMps: 0,
    lateralVelocityMps: 0,
    yawRateRadPerSec: 0,
    yawRateDegPerSec: 0,
    longitudinalAccelerationMps2: 0,
    angularAccelerationRadPerSec2: 0,
    batteryTerminalVoltageV: 0,
    totalCurrentDrawA: 0,
    isBatteryCutoff: false,
    collision: {
      hasCollision: false,
      contactCount: 0,
      collidedBarrierIds: [],
      totalNormalImpulseNs: 0,
      maxPenetrationDepthM: 0,
    },
  };
  const odometry: DifferentialDriveOdometryState = {
    isValid: true,
    status: "ready",
    pose: {
      xMeters: 0,
      zMeters: 0,
      headingRadians: 0,
      headingDegrees: 0,
    },
    velocity: { linearVelocityMps: 0, angularVelocityRadPerSec: 0 },
    leftDistanceMeters: distanceMeters / 2,
    rightDistanceMeters: distanceMeters / 2,
    traveledDistanceMeters: distanceMeters,
    leftChannel: { encoderCount: 1, readyCount: 1, cumulativeRadians: 0 },
    rightChannel: { encoderCount: 1, readyCount: 1, cumulativeRadians: 0 },
    lastStep: {
      leftRadians: 0,
      rightRadians: 0,
      leftMeters: 0,
      rightMeters: 0,
      linearMeters: 0,
      angularRadians: 0,
      dtSeconds: 0,
    },
    updateCount: 1,
    timestampSeconds: timeSeconds,
    warnings: [],
  };
  const controlState: RobotProgramControllerState = {
    controlSource: "program",
    programStatus: "running",
    activeProgramId: "test",
    activeProgramName: "Test",
    leftPower: 0,
    rightPower: 0,
    binding: {
      leftMotorIds: [],
      rightMotorIds: [],
      hasLeftMotors: false,
      hasRightMotors: false,
      canDrive: false,
      electricalMode: "mechanical-only",
      warnings: [],
    },
    lastWarnings: [],
    commandLogCount: 0,
    lastError: null,
    executionTrace: null,
    ...controlOverrides,
  };
  return { telemetry, odometry, controlState };
}

function navigation(
  overrides: Partial<NonNullable<RobotProgramControllerState["navigation"]>> = {}
): NonNullable<RobotProgramControllerState["navigation"]> {
  return {
    status: "navigating",
    isActive: true,
    waypoints: [{ xMeters: 1, zMeters: 0 }],
    currentWaypointIndex: 0,
    totalWaypoints: 1,
    completedWaypoints: 0,
    currentTarget: { xMeters: 1, zMeters: 0 },
    estimatedDistanceMeters: 1,
    estimatedHeadingRadians: 0,
    desiredHeadingRadians: 0,
    headingErrorRadians: 0,
    targetLinearVelocityMps: 0,
    targetAngularVelocityRadPerSec: 0,
    acceptanceRadiusMeters: 0.1,
    elapsedSeconds: 1,
    stepCount: 1,
    warnings: [],
    ...overrides,
  };
}

function obstacleAvoidance(
  overrides: Partial<NonNullable<RobotProgramControllerState["avoidance"]>> = {}
): NonNullable<RobotProgramControllerState["avoidance"]> {
  return {
    enabled: true,
    status: "clear",
    maneuverPhase: "none",
    isActive: false,
    chosenDirection: null,
    nearestObstacleDistanceMeters: null,
    forwardObstacleDistanceMeters: null,
    leftClearanceMeters: null,
    rightClearanceMeters: null,
    detectedSensorId: null,
    sensorStatus: "not-installed",
    activeSpeedScale: 1,
    commandedLinearVelocityMps: 0,
    commandedAngularVelocityRadPerSec: 0,
    maneuverTurnProgressRadians: 0,
    maneuverAdvanceProgressMeters: 0,
    attemptCount: 0,
    cooldownRemainingSeconds: 0,
    maneuverElapsedSeconds: 0,
    stepCount: 4,
    warnings: [],
    ...overrides,
  };
}

describe("mission catalogue", () => {
  it("defines the three built-in missions with requirements and explicit metric availability", () => {
    expect(MISSION_CATALOGUE.map((mission) => mission.id)).toEqual([
      "navigation-challenge",
      "obstacle-avoidance-challenge",
      "stability-test",
    ]);
    expect(
      MISSION_CATALOGUE.find((mission) => mission.id === "obstacle-avoidance-challenge")
        ?.environment?.arenaPresetId
    ).toBe("obstacle-test-arena-12x12");
    expect(
      MISSION_CATALOGUE.find((mission) => mission.id === "stability-test")
        ?.constraints.join(" ")
    ).toContain("does not expose roll or pitch");
  });
});

describe("mission lifecycle and evaluation", () => {
  it("rejects invalid transitions without changing state", () => {
    const transition = transitionMissionLifecycle("available", "start");
    expect(transition).toMatchObject({
      ok: false,
      state: "available",
    });
  });

  it("evaluates navigation completion, simulation time, and odometry distance", () => {
    const mission = MISSION_CATALOGUE.find(
      (item) => item.id === "navigation-challenge"
    )!;
    const baseline = observation(10, 4, {
      navigation: navigation({ stepCount: 10, completedWaypoints: 0 }),
    });
    const current = observation(16, 5.5, {
      navigation: navigation({
        status: "completed",
        isActive: false,
        completedWaypoints: 1,
        stepCount: 12,
        estimatedDistanceMeters: 0.04,
      }),
    });
    const result = evaluateMission(mission, baseline, current, "completed");
    expect(result.verdict).toBe("passed");
    expect(result.objectives.find((item) => item.id === "navigation-route")?.status)
      .toBe("completed");
    expect(result.metrics).toContainEqual(
      expect.objectContaining({
        id: "elapsed-simulation-time",
        value: 6,
        available: true,
      })
    );
    expect(result.metrics).toContainEqual(
      expect.objectContaining({
        id: "distance-travelled",
        value: 1.5,
        available: true,
      })
    );
  });

  it("marks unavailable telemetry explicitly and does not invent collisions or stability", () => {
    const mission = MISSION_CATALOGUE.find(
      (item) => item.id === "stability-test"
    )!;
    const result = evaluateMission(
      mission,
      observation(),
      observation(3, 0.5),
      "completed"
    );
    expect(result.verdict).toBe("inconclusive");
    expect(result.metrics.find((item) => item.id === "stability")).toMatchObject({
      available: false,
      value: null,
    });
    expect(
      result.objectives.find((item) => item.id === "stability-telemetry")
    ).toMatchObject({ status: "unavailable" });

    const obstacleMission = MISSION_CATALOGUE.find(
      (item) => item.id === "obstacle-avoidance-challenge"
    )!;
    const obstacleResult = evaluateMission(
      obstacleMission,
      observation(),
      observation(2, 0.5),
      "completed"
    );
    expect(
      obstacleResult.metrics.find((item) => item.id === "collision-count")
    ).toMatchObject({ available: false, value: null });
  });

  it("fails an obstacle mission when no avoidance maneuver is reported", () => {
    const mission = MISSION_CATALOGUE.find(
      (item) => item.id === "obstacle-avoidance-challenge"
    )!;
    const controlOverrides: Partial<RobotProgramControllerState> = {
      avoidance: obstacleAvoidance(),
    };
    const result = evaluateMission(
      mission,
      observation(0, 0, controlOverrides),
      observation(3, 0.5, controlOverrides),
      "completed"
    );
    expect(result.verdict).toBe("failed");
  });

  it("only passes obstacle avoidance after a reported maneuver reaches a clear state", () => {
    const mission = MISSION_CATALOGUE.find(
      (item) => item.id === "obstacle-avoidance-challenge"
    )!;
    const baseline = observation(0, 0, {
      avoidance: obstacleAvoidance(),
    });
    const current = observation(3, 0.5, {
      avoidance: obstacleAvoidance({ attemptCount: 1 }),
    });
    const result = evaluateMission(mission, baseline, current, "completed");
    expect(result.verdict).toBe("passed");
    expect(
      result.objectives.find((item) => item.id === "obstacle-avoidance")?.status
    ).toBe("completed");
  });

  it("runs a mission session through select, prepare, start and completion", () => {
    const mission = MISSION_CATALOGUE.find(
      (item) => item.id === "navigation-challenge"
    ) as MissionDefinition;
    const session = new MissionSession(mission);
    expect(session.select().state).toBe("selected");
    expect(session.prepare().state).toBe("preparing");
    expect(session.start(observation()).state).toBe("running");
    expect(session.progress(observation(1))?.verdict).toBe("in-progress");
    expect(session.cancel()).toMatchObject({ verdict: "cancelled" });
    expect(session.state).toBe("cancelled");
  });

  it("records runtime failures with their reason", () => {
    const session = new MissionSession(MISSION_CATALOGUE[0]!);
    session.select();
    session.prepare();
    const result = session.fail(observation(), "Mechanical readiness failed.");
    expect(session.state).toBe("failed");
    expect(result).toMatchObject({
      verdict: "failed",
      failureReason: "Mechanical readiness failed.",
    });
  });

  it("integrates mission lifecycle with the Robot Runtime execution stages", async () => {
    const programmingExecute = vi.fn();
    const runtime = new RobotRuntime("mission-test-runtime", {
      mechanical: {
        prepare: vi.fn(),
        validate: vi.fn().mockResolvedValue({ valid: true, diagnostics: [] }),
      },
      electrical: {
        validate: vi.fn().mockResolvedValue({ valid: true, diagnostics: [] }),
      },
      simulation: {
        compile: vi.fn().mockResolvedValue({ scene: "compiled" }),
        initialize: vi.fn(),
        start: vi.fn(),
        stop: vi.fn(),
        dispose: vi.fn(),
      },
      programming: {
        compile: vi.fn().mockResolvedValue({ program: "compiled" }),
        initialize: vi.fn(),
        execute: programmingExecute,
        stop: vi.fn(),
        dispose: vi.fn(),
      },
    });
    const session = new MissionSession(
      MISSION_CATALOGUE.find((item) => item.id === "stability-test")!
    );
    session.select();
    session.prepare();
    expect((await runtime.prepare()).ok).toBe(true);
    expect((await runtime.validate()).ok).toBe(true);
    expect((await runtime.compile()).ok).toBe(true);
    expect((await runtime.initialize()).ok).toBe(true);
    expect(session.start(observation()).ok).toBe(true);

    const execution = await runtime.execute();
    expect(execution.ok).toBe(true);
    const evaluation = session.complete(observation(4, 1));
    expect(evaluation.verdict).toBe("inconclusive");
    expect(session.state).toBe("completed");
    expect(programmingExecute).toHaveBeenCalledOnce();
  });
});
