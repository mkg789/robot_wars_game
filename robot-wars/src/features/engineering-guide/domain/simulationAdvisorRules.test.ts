import { afterEach, describe, expect, it, vi } from "vitest";
import type { RobotProgramControllerState } from "../../programming/programmingApi";
import {
  SIMULATION_ARENA_PRESETS,
  type SimulationConfigCompilationResult,
  type SimulationTelemetrySnapshot,
  type SimulationWorldDiagnostics,
} from "../../simulation/simulationApi";
import { assembleConfiguredRobotFixture } from "../../../../tests/fixtures/robotFixtures";
import { useRobotStore } from "../../../store/robotStore";
import {
  analyzeRobotEngineering,
  createSimulationRuntimeMonitor,
  SIMULATION_ADVISOR_THRESHOLDS,
  simulationGuideAdapter,
  type EngineeringGuideInput,
  type SimulationRuntimeObservation,
  type SimulationWorldObserverTarget,
} from "../engineeringGuideApi";

function makeBaseInput(
  overrides?: Partial<EngineeringGuideInput>
): EngineeringGuideInput {
  assembleConfiguredRobotFixture({
    wireEscAndMotors: true,
    addUltrasonic: false,
  });
  const state = useRobotStore.getState();
  return {
    parts: state.parts,
    connections: state.connections,
    electricalConnections: state.electricalConnections,
    foundation: state.foundation,
    drivetrain: state.drivetrain,
    visualProgram: null,
    selectedArenaId: SIMULATION_ARENA_PRESETS[0]?.id ?? "open-sandbox",
    stage: "simulation",
    projectRevision: 1,
    simulationRuntime: null,
    ...overrides,
  };
}

function makeTelemetrySnapshot(
  overrides?: Partial<SimulationTelemetrySnapshot>
): SimulationTelemetrySnapshot {
  return {
    lifecycleStatus: "running",
    timeSeconds: 1.5,
    stepCount: 180,
    xMeters: 0.4,
    zMeters: 0.1,
    headingRadians: 0,
    headingDegrees: 0,
    longitudinalVelocityMps: 0.85,
    lateralVelocityMps: 0.02,
    yawRateRadPerSec: 0,
    yawRateDegPerSec: 0,
    longitudinalAccelerationMps2: 0.1,
    angularAccelerationRadPerSec2: 0,
    batteryTerminalVoltageV: 11.4,
    totalCurrentDrawA: 6.2,
    isBatteryCutoff: false,
    electricalState: {
      switchStates: { "sw-1": true },
      trippedFuseIds: [],
      totalMotorCurrentA: 5.8,
      totalAuxiliaryCurrentA: 0.4,
      isBatteryDischargeLimited: false,
      activeFaults: [],
      motorStates: [
        {
          motorId: "motor-left",
          operatingVoltageV: 11.1,
          demandedCurrentA: 2.9,
          currentDrawA: 2.9,
          torqueScaleFactor: 1,
          isPowered: true,
          isCurrentLimited: false,
        },
        {
          motorId: "motor-right",
          operatingVoltageV: 11.1,
          demandedCurrentA: 2.9,
          currentDrawA: 2.9,
          torqueScaleFactor: 1,
          isPowered: true,
          isCurrentLimited: false,
        },
      ],
    },
    collision: {
      hasCollision: false,
      contactCount: 0,
      collidedBarrierIds: [],
      totalNormalImpulseNs: 0,
      maxPenetrationDepthM: 0,
    },
    ...overrides,
  };
}

function makeControlState(
  overrides?: Partial<RobotProgramControllerState>
): RobotProgramControllerState {
  const defaultPidState = {
    isConfigValid: true,
    hasPreviousSample: false,
    previousSetpoint: 0,
    previousMeasurement: null,
    previousError: 0,
    integralTerm: 0,
    filteredDerivativeTerm: 0,
    lastOutput: 0,
    lastTerms: {
      proportional: 0,
      integral: 0,
      derivative: 0,
      rawDerivative: 0,
      unsaturatedOutput: 0,
      unclampedOutput: 0,
      clampedOutput: 0,
    },
    lastDtSeconds: 1 / 120,
    saturated: false,
    antiWindupActive: false,
    updateCount: 0,
    warnings: [],
    errors: [],
  };

  return {
    controlSource: "program",
    programStatus: "running",
    activeProgramId: "prog-1",
    activeProgramName: "Test Routine",
    leftPower: 0.4,
    rightPower: 0.4,
    binding: {
      leftMotorIds: ["motor-left"],
      rightMotorIds: ["motor-right"],
      hasLeftMotors: true,
      hasRightMotors: true,
      canDrive: true,
      electricalMode: "electrically-verified",
      warnings: [],
    },
    lastWarnings: [],
    commandLogCount: 1,
    lastError: null,
    executionTrace: {
      activeInstructionId: "instr-drive-1",
      completedInstructionIds: [],
      skippedInstructionIds: [],
      failedInstructionId: null,
      repeatProgressById: {},
      lastSensorSummary: null,
      lastSensorStatus: null,
      lastBranchOutcome: null,
      statusMessage: "Running",
      errorMessage: null,
      history: [],
    },
    localization: {
      isValid: true,
      status: "fused",
      imuStatus: "ready",
      imuUsed: true,
      imuSensorId: "imu-1",
      imuSensorName: "IMU",
      pose: { xMeters: 0.4, zMeters: 0.1, headingRadians: 0, headingDegrees: 0 },
      continuousHeadingRadians: 0,
      velocity: {
        linearVelocityMps: 0.85,
        angularVelocityRadPerSec: 0,
      },
      traveledDistanceMeters: 0.4,
      diagnostics: {
        encoderHeadingRadians: 0,
        rawImuHeadingRadians: 0,
        compensatedImuHeadingRadians: 0,
        imuMountYawOffsetRadians: 0,
        headingCorrectionRadians: 0,
        appliedImuAlpha: 0.15,
        appliedYawRateWeight: 0.5,
        imuYawRateRadPerSec: 0,
        encoderAngularVelocityRadPerSec: 0,
      },
      updateCount: 10,
      timestampSeconds: 1.5,
      warnings: [],
    },
    motion: {
      kind: "drive-distance",
      status: "running",
      isActive: true,
      elapsedSeconds: 1.5,
      stepCount: 180,
      targetLinearVelocityMps: 0.85,
      targetAngularVelocityRadPerSec: 0,
      targetDistanceMeters: 1.0,
      targetHeadingRadians: 0,
      targetDeltaHeadingRadians: 0,
      progress: {
        distanceTraveledMeters: 0.4,
        remainingDistanceMeters: 0.6,
        headingDeltaRadians: 0,
        headingErrorRadians: 0,
        linearVelocityErrorMps: 0,
        angularVelocityErrorRadPerSec: 0,
        settleCounter: 0,
      },
      commandedTwist: { linearVelocityMps: 0.85, angularVelocityRadPerSec: 0 },
      lastResolution: null,
      pidStates: {
        linearVelocity: defaultPidState,
        angularVelocity: defaultPidState,
        distance: defaultPidState,
        heading: defaultPidState,
      },
      warnings: [],
    },
    navigation: {
      status: "navigating",
      isActive: true,
      waypoints: [{ xMeters: 2, zMeters: 0 }],
      currentWaypointIndex: 0,
      totalWaypoints: 1,
      completedWaypoints: 0,
      currentTarget: { xMeters: 2, zMeters: 0 },
      estimatedDistanceMeters: 1.6,
      estimatedHeadingRadians: 0,
      desiredHeadingRadians: 0,
      headingErrorRadians: 0,
      targetLinearVelocityMps: 0.8,
      targetAngularVelocityRadPerSec: 0,
      acceptanceRadiusMeters: 0.15,
      elapsedSeconds: 1.5,
      stepCount: 180,
      warnings: [],
    },
    avoidance: {
      enabled: true,
      status: "clear",
      maneuverPhase: "none",
      isActive: false,
      chosenDirection: null,
      nearestObstacleDistanceMeters: 1.8,
      forwardObstacleDistanceMeters: 1.8,
      leftClearanceMeters: null,
      rightClearanceMeters: null,
      detectedSensorId: "sonar-front",
      sensorStatus: "ready",
      activeSpeedScale: 1,
      commandedLinearVelocityMps: 0.8,
      commandedAngularVelocityRadPerSec: 0,
      maneuverTurnProgressRadians: 0,
      maneuverAdvanceProgressMeters: 0,
      attemptCount: 0,
      cooldownRemainingSeconds: 0,
      maneuverElapsedSeconds: 0,
      stepCount: 180,
      warnings: [],
    },
    ...overrides,
  };
}

function makeRuntimeObservation(
  overrides?: Partial<SimulationRuntimeObservation>
): SimulationRuntimeObservation {
  const telemetry = overrides?.telemetry ?? makeTelemetrySnapshot();
  return {
    sessionId: "sim-session-1",
    lifecycleStatus: telemetry.lifecycleStatus,
    lastError: null,
    stepCount: telemetry.stepCount,
    timeSeconds: telemetry.timeSeconds,
    batteryNominalVoltageV: 11.1,
    telemetry,
    leftSlipRatio: 0.05,
    rightSlipRatio: 0.04,
    controlState: makeControlState(),
    collisionSampleCount: 0,
    collisionTransitionCount: 0,
    maxObservedPenetrationM: 0,
    maxObservedImpulseNs: 0,
    lastCollidedBarrierIds: [],
    highSlipSampleCount: 0,
    maxObservedSlipRatio: 0.05,
    maxObservedLateralSpeedMps: 0.02,
    batteryCutoffObserved: false,
    dischargeLimitedSampleCount: 0,
    minObservedVoltageV: 11.4,
    trippedFuseIds: [],
    activeElectricalFaults: [],
    motorProtectionFaults: [],
    ...overrides,
  };
}

function createFakeObserverWorld(nominalVoltageV = 11.1): {
  world: SimulationWorldObserverTarget;
  emitDiagnostics: (
    diag: SimulationWorldDiagnostics,
    lastError?: string | null
  ) => void;
  getListenerCount: () => number;
} {
  const listeners = new Set<() => void>();
  let currentDiag: SimulationWorldDiagnostics = {
    lifecycleStatus: "ready",
    activeControls: { forward: false, reverse: false, left: false, right: false },
    activeInput: { leftThrottle: 0, rightThrottle: 0 },
    runnerState: {
      simulationState: {
        timeSeconds: 0,
        stepCount: 0,
        xMeters: 0,
        zMeters: 0,
        headingRadians: 0,
        longitudinalVelocityMps: 0,
        lateralVelocityMps: 0,
        yawRateRadPerSec: 0,
        longitudinalAccelerationMps2: 0,
        angularAccelerationRadPerSec2: 0,
        leftWheelAngularVelocityRadPerSec: 0,
        rightWheelAngularVelocityRadPerSec: 0,
        leftWheelLinearSurfaceSpeedMps: 0,
        rightWheelLinearSurfaceSpeedMps: 0,
        leftSlipRatio: 0,
        rightSlipRatio: 0,
        batteryTerminalVoltageV: nominalVoltageV,
        totalCurrentDrawA: 0,
        isBatteryCutoff: false,
        netDriveForceN: 0,
        netYawTorqueNm: 0,
      },
      accumulatorSeconds: 0,
      isCutoff: false,
      totalSimulatedTimeSeconds: 0,
      totalPhysicsSteps: 0,
      electricalState: makeTelemetrySnapshot({ stepCount: 0, timeSeconds: 0 })
        .electricalState,
    },
    telemetry: makeTelemetrySnapshot({
      lifecycleStatus: "ready",
      stepCount: 0,
      timeSeconds: 0,
      batteryTerminalVoltageV: nominalVoltageV,
      totalCurrentDrawA: 0,
    }),
    controlState: makeControlState({ programStatus: "idle" }),
  };
  let currentError: string | null = null;

  return {
    world: {
      subscribe(listener) {
        listeners.add(listener);
        return () => {
          listeners.delete(listener);
        };
      },
      getDiagnostics() {
        return currentDiag;
      },
      getLastError() {
        return currentError;
      },
      getRobotConfig() {
        return {
          battery: { nominalVoltageV },
        };
      },
    },
    emitDiagnostics(diag, lastError = null) {
      currentDiag = diag;
      currentError = lastError;
      for (const listener of listeners) {
        listener();
      }
    },
    getListenerCount() {
      return listeners.size;
    },
  };
}

describe("EG-5: Simulation Engineering Advisor", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  describe("1. Simulation configuration diagnostics", () => {
    it("marks a valid wired assembly as compiled without false errors or warnings", () => {
      const input = makeBaseInput();
      const findings = simulationGuideAdapter.analyze(input);

      expect(
        findings.some(
          (f) =>
            f.code === "simulation-config-compiled" &&
            f.kind === "passed" &&
            f.origin === "configuration"
        )
      ).toBe(true);
      expect(
        findings.filter(
          (f) =>
            f.origin === "configuration" &&
            (f.kind === "error" || f.kind === "warning")
        )
      ).toEqual([]);
    });

    it("surfaces blocking compilation errors and config invalid state on broken robots", () => {
      const input = makeBaseInput({
        parts: [],
        connections: [],
        foundation: null,
        drivetrain: null,
      });
      const findings = simulationGuideAdapter.analyze(input);

      expect(
        findings.some(
          (f) =>
            f.code === "simulation-compile-error" &&
            f.kind === "error" &&
            f.origin === "configuration"
        )
      ).toBe(true);
    });

    it("warns when selectedArenaId does not match a registered preset", () => {
      const input = makeBaseInput({
        selectedArenaId: "non-existent-arena-preset",
      });
      const findings = simulationGuideAdapter.analyze(input);

      const arenaFinding = findings.find(
        (f) => f.code === "simulation-arena-unavailable"
      );
      expect(arenaFinding).toBeDefined();
      expect(arenaFinding?.kind).toBe("warning");
      expect(arenaFinding?.origin).toBe("configuration");
      expect(arenaFinding?.explanation).toContain("non-existent-arena-preset");
    });

    it("flags unmodeled electrical capabilities and no-battery fallback assumptions", async () => {
      const base = makeBaseInput();
      const unwiredFindings = simulationGuideAdapter.analyze({
        ...base,
        electricalConnections: [],
      });
      expect(
        unwiredFindings.some(
          (f) =>
            f.code === "simulation-electrical-unmodeled" &&
            f.verificationStatus === "unverified"
        )
      ).toBe(true);
      expect(
        unwiredFindings.some(
          (f) =>
            f.code === "simulation-unverified-assumptions" &&
            f.verificationStatus === "unverified"
        )
      ).toBe(true);

      const missingBatteryFindings = simulationGuideAdapter.analyze({
        ...base,
        parts: base.parts.filter((p) => p.type !== "Battery"),
        electricalConnections: [],
      });
      expect(
        missingBatteryFindings.some(
          (f) =>
            f.code === "simulation-compile-error" &&
            f.explanation.includes("No battery installed")
        )
      ).toBe(true);

      const { evaluateSimulationConfigurationAdvice } = await import(
        "./simulationAdvisorRules"
      );
      const noBatteryConfigFindings = evaluateSimulationConfigurationAdvice({
        result: {
          success: true,
          errors: [],
          warnings: [],
          assumptions: [],
          config: {
            validity: "valid",
            totalMassKg: 4.5,
            centerOfMass: { x: 0, y: 0.1, z: 0 },
            yawInertiaKgM2: 0.15,
            drivetrainType: "differential",
            wheelRadiusM: 0.05,
            trackWidthM: 0.28,
            wheelbaseM: 0.2,
            motors: [],
            wheels: [],
            warnings: [],
            battery: null,
            electrical: null,
          },
        } as unknown as SimulationConfigCompilationResult,
      });
      expect(
        noBatteryConfigFindings.some(
          (f) =>
            f.code === "simulation-no-battery-fallback" &&
            f.verificationStatus === "unverified"
        )
      ).toBe(true);
    });

    it("suggests widening track width on narrow differential geometry", async () => {
      const { evaluateSimulationConfigurationAdvice } = await import(
        "./simulationAdvisorRules"
      );
      const mockCompile = {
        success: true,
        errors: [],
        warnings: [],
        assumptions: [],
        config: {
          validity: "valid",
          totalMassKg: 4.5,
          centerOfMass: { x: 0, y: 0.1, z: 0 },
          yawInertiaKgM2: 0.15,
          drivetrainType: "differential",
          wheelRadiusM: 0.05,
          trackWidthM: 0.06,
          wheelbaseM: 0.2,
          motors: [],
          wheels: [],
          warnings: [],
          battery: {
            nominalVoltageV: 11.1,
            internalResistanceOhm: 0.05,
            capacityMah: 2200,
            maxDischargeCurrentA: 40,
            cutoffVoltageV: 9.0,
          },
          electrical: {
            mode: "electrical-connected",
          },
        },
        footprint: null,
        validationReport: null,
      } as unknown as SimulationConfigCompilationResult;

      const findings = evaluateSimulationConfigurationAdvice({
        result: mockCompile,
      });
      expect(
        findings.some(
          (f) =>
            f.code === "simulation-narrow-track-sensitivity" &&
            f.kind === "suggestion" &&
            f.origin === "configuration"
        )
      ).toBe(true);
    });
  });

  describe("2. Runtime fault observation & missing-telemetry rules", () => {
    it("marks idle session before physics execution as unverified pending rather than false faults", () => {
      const input = makeBaseInput({
        simulationRuntime: makeRuntimeObservation({
          lifecycleStatus: "ready",
          stepCount: 0,
          timeSeconds: 0,
          telemetry: makeTelemetrySnapshot({
            lifecycleStatus: "ready",
            stepCount: 0,
            timeSeconds: 0,
            batteryTerminalVoltageV: 11.1,
          }),
        }),
      });
      const findings = simulationGuideAdapter.analyze(input);
      const runtimeFindings = findings.filter((f) => f.origin === "runtime");

      expect(runtimeFindings.map((f) => f.code)).toEqual([
        "simulation-runtime-pending",
      ]);
      expect(runtimeFindings[0]?.verificationStatus).toBe("unverified");
      expect(runtimeFindings[0]?.kind).toBe("info");
    });

    it("produces zero runtime fault findings during healthy simulation execution", () => {
      const input = makeBaseInput({
        simulationRuntime: makeRuntimeObservation(),
      });
      const findings = simulationGuideAdapter.analyze(input);
      const runtimeFindings = findings.filter((f) => f.origin === "runtime");

      expect(runtimeFindings).toEqual([]);
    });

    it("detects runtime errors, repeated collisions, and severe barrier impacts", () => {
      const repeatedInput = makeBaseInput({
        simulationRuntime: makeRuntimeObservation({
          lifecycleStatus: "error",
          lastError: "Simulation step diverged numerically",
          collisionSampleCount: 12,
          collisionTransitionCount:
            SIMULATION_ADVISOR_THRESHOLDS.repeatedCollisionTransitionCount + 1,
          maxObservedPenetrationM: 0.045,
          maxObservedImpulseNs: 42,
          lastCollidedBarrierIds: ["wall-north"],
          telemetry: makeTelemetrySnapshot({
            lifecycleStatus: "error",
            collision: {
              hasCollision: true,
              contactCount: 2,
              collidedBarrierIds: ["wall-north"],
              totalNormalImpulseNs: 42,
              maxPenetrationDepthM: 0.045,
            },
          }),
        }),
      });
      const findings = simulationGuideAdapter.analyze(repeatedInput);

      expect(
        findings.some(
          (f) => f.code === "simulation-runtime-error" && f.kind === "error"
        )
      ).toBe(true);
      expect(
        findings.some(
          (f) => f.code === "runtime-repeated-collisions" && f.kind === "warning"
        )
      ).toBe(true);

      const severeSingleInput = makeBaseInput({
        simulationRuntime: makeRuntimeObservation({
          collisionSampleCount: 1,
          collisionTransitionCount: 1,
          maxObservedPenetrationM: 0.045,
          maxObservedImpulseNs: 42,
          lastCollidedBarrierIds: ["wall-north"],
        }),
      });
      expect(
        simulationGuideAdapter
          .analyze(severeSingleInput)
          .some(
            (f) =>
              f.code === "runtime-severe-collision" && f.kind === "warning"
          )
      ).toBe(true);
    });

    it("surfaces isolated non-severe collision as informational runtime observation", () => {
      const input = makeBaseInput({
        simulationRuntime: makeRuntimeObservation({
          collisionSampleCount: 1,
          collisionTransitionCount: 1,
          maxObservedPenetrationM: 0.005,
          maxObservedImpulseNs: 6,
          lastCollidedBarrierIds: ["barrier-a"],
          telemetry: makeTelemetrySnapshot({
            collision: {
              hasCollision: true,
              contactCount: 1,
              collidedBarrierIds: ["barrier-a"],
              totalNormalImpulseNs: 6,
              maxPenetrationDepthM: 0.005,
            },
          }),
        }),
      });
      const findings = simulationGuideAdapter.analyze(input);
      const contact = findings.find((f) => f.code === "runtime-collision-contact");

      expect(contact).toBeDefined();
      expect(contact?.kind).toBe("info");
      expect(contact?.origin).toBe("runtime");
      expect(contact?.explanation).toContain("barrier-a");
    });

    it("detects excessive wheel slip and lateral skidding", () => {
      const input = makeBaseInput({
        simulationRuntime: makeRuntimeObservation({
          highSlipSampleCount: SIMULATION_ADVISOR_THRESHOLDS.highSlipMinSamples,
          maxObservedSlipRatio: 0.62,
          maxObservedLateralSpeedMps: 0.72,
        }),
      });
      const findings = simulationGuideAdapter.analyze(input);

      const slipFinding = findings.find(
        (f) => f.code === "runtime-excessive-wheel-slip"
      );
      expect(slipFinding).toBeDefined();
      expect(slipFinding?.kind).toBe("warning");
      expect(slipFinding?.explanation).toContain("62%");

      expect(
        findings.some(
          (f) => f.code === "runtime-lateral-skid" && f.kind === "warning"
        )
      ).toBe(true);
    });

    it("detects battery cutoff, voltage sag, discharge limiting, fuse trips, electrical faults, and motor protection", () => {
      const cutoffInput = makeBaseInput({
        simulationRuntime: makeRuntimeObservation({
          batteryNominalVoltageV: 11.1,
          minObservedVoltageV: 7.4,
          batteryCutoffObserved: true,
          dischargeLimitedSampleCount: 4,
          trippedFuseIds: ["fuse-main"],
          motorProtectionFaults: [
            {
              motorId: "motor-left",
              isCurrentLimited: true,
              faultReason: "Stall overcurrent protection triggered",
            },
          ],
          telemetry: makeTelemetrySnapshot({
            batteryTerminalVoltageV: 7.4,
            isBatteryCutoff: true,
          }),
        }),
      });
      const cutoffFindings = simulationGuideAdapter.analyze(cutoffInput);

      expect(
        cutoffFindings.some(
          (f) => f.code === "runtime-battery-cutoff" && f.kind === "error"
        )
      ).toBe(true);
      expect(
        cutoffFindings.some(
          (f) =>
            f.code === "runtime-battery-discharge-limited" &&
            f.kind === "warning"
        )
      ).toBe(true);
      expect(
        cutoffFindings.some(
          (f) => f.code === "runtime-fuse-tripped" && f.kind === "error"
        )
      ).toBe(true);

      const motorProtection = cutoffFindings.find(
        (f) => f.code === "runtime-motor-protection-event"
      );
      expect(motorProtection).toBeDefined();
      expect(motorProtection?.target?.partId).toBe("motor-left");

      const sagAndFaultFindings = simulationGuideAdapter.analyze(
        makeBaseInput({
          simulationRuntime: makeRuntimeObservation({
            batteryNominalVoltageV: 11.1,
            minObservedVoltageV: 8.4,
            batteryCutoffObserved: false,
            activeElectricalFaults: ["ESC under-voltage brownout"],
            telemetry: makeTelemetrySnapshot({
              batteryTerminalVoltageV: 8.6,
              isBatteryCutoff: false,
            }),
          }),
        })
      );
      expect(
        sagAndFaultFindings.some(
          (f) => f.code === "runtime-voltage-sag" && f.kind === "warning"
        )
      ).toBe(true);
      expect(
        sagAndFaultFindings.some(
          (f) => f.code === "runtime-electrical-fault" && f.kind === "error"
        )
      ).toBe(true);
    });

    it("reports unverified telemetry notice when electricalState is missing during active run", () => {
      const input = makeBaseInput({
        simulationRuntime: makeRuntimeObservation({
          telemetry: makeTelemetrySnapshot({
            electricalState: undefined,
          }),
        }),
      });
      const findings = simulationGuideAdapter.analyze(input);

      const missingElec = findings.find(
        (f) => f.code === "runtime-electrical-telemetry-unavailable"
      );
      expect(missingElec).toBeDefined();
      expect(missingElec?.verificationStatus).toBe("unverified");
      expect(missingElec?.kind).toBe("info");
    });

    it("detects runtime program faults, navigation failures, avoidance blocks, motion failures, and degraded localization", () => {
      const baseCtrl = makeControlState();
      const input = makeBaseInput({
        simulationRuntime: makeRuntimeObservation({
          controlState: makeControlState({
            programStatus: "fault",
            lastError: "Ultrasonic sensor timed out",
            executionTrace: {
              ...baseCtrl.executionTrace!,
              failedInstructionId: "instr-nav-1",
              statusMessage: "Fault",
            },
            navigation: {
              ...baseCtrl.navigation!,
              status: "failed",
              failureReason: "Waypoint stalled against barrier",
            },
            avoidance: {
              ...baseCtrl.avoidance!,
              status: "blocked",
              failureReason: "Clearance below minimum turn radius",
            },
            motion: {
              ...baseCtrl.motion!,
              status: "failed",
              failureReason: "Heading error exceeded recovery threshold",
            },
            localization: {
              ...baseCtrl.localization!,
              isValid: false,
              status: "invalid-readings",
              error: "Sustained wheel slip corrupted odometry",
            },
          }),
        }),
      });
      const findings = simulationGuideAdapter.analyze(input);

      const programFault = findings.find(
        (f) => f.code === "runtime-program-fault"
      );
      expect(programFault).toBeDefined();
      expect(programFault?.kind).toBe("error");
      expect(programFault?.target?.instructionId).toBe("instr-nav-1");

      expect(
        findings.some((f) => f.code === "runtime-navigation-failed")
      ).toBe(true);
      expect(
        findings.some((f) => f.code === "runtime-avoidance-blocked")
      ).toBe(true);
      expect(findings.some((f) => f.code === "runtime-motion-failed")).toBe(
        true
      );
      expect(
        findings.some((f) => f.code === "runtime-localization-degraded")
      ).toBe(true);
    });
  });

  describe("3. Throttled runtime monitor, session resets, and cleanup", () => {
    it("throttles rapid physics notifications instead of analyzing on every tick", () => {
      vi.useFakeTimers();
      const fake = createFakeObserverWorld();
      const observations: SimulationRuntimeObservation[] = [];

      const monitor = createSimulationRuntimeMonitor({
        world: fake.world,
        throttleMs: 250,
        onObservation: (obs) => observations.push(obs),
      });

      expect(observations).toHaveLength(1);
      expect(fake.getListenerCount()).toBe(1);

      const baseDiag = fake.world.getDiagnostics();
      for (let step = 1; step <= 25; step += 1) {
        fake.emitDiagnostics({
          ...baseDiag,
          lifecycleStatus: "running",
          telemetry: makeTelemetrySnapshot({
            stepCount: step,
            timeSeconds: step / 120,
          }),
        });
      }

      const countBeforeTimer = observations.length;
      expect(countBeforeTimer).toBeLessThanOrEqual(2);

      vi.advanceTimersByTime(260);
      expect(observations).toHaveLength(countBeforeTimer + 1);
      expect(observations[observations.length - 1]?.stepCount).toBe(25);

      monitor.dispose();
      expect(fake.getListenerCount()).toBe(0);
    });

    it("clears accumulated session faults cleanly when the world resets or restarts", () => {
      vi.useFakeTimers();
      const fake = createFakeObserverWorld();
      const observations: SimulationRuntimeObservation[] = [];

      const monitor = createSimulationRuntimeMonitor({
        world: fake.world,
        throttleMs: 100,
        onObservation: (obs) => observations.push(obs),
      });

      const baseDiag = fake.world.getDiagnostics();
      for (let i = 1; i <= 3; i += 1) {
        fake.emitDiagnostics({
          ...baseDiag,
          lifecycleStatus: "running",
          telemetry: makeTelemetrySnapshot({
            stepCount: i * 10,
            timeSeconds: i * 0.1,
            collision: {
              hasCollision: true,
              contactCount: 1,
              collidedBarrierIds: ["wall-a"],
              totalNormalImpulseNs: 15,
              maxPenetrationDepthM: 0.01,
            },
          }),
        });
        fake.emitDiagnostics({
          ...baseDiag,
          lifecycleStatus: "running",
          telemetry: makeTelemetrySnapshot({
            stepCount: i * 10 + 1,
            timeSeconds: i * 0.1 + 0.01,
            collision: {
              hasCollision: false,
              contactCount: 0,
              collidedBarrierIds: [],
              totalNormalImpulseNs: 0,
              maxPenetrationDepthM: 0,
            },
          }),
        });
      }
      vi.advanceTimersByTime(120);

      const session1Obs = observations[observations.length - 1]!;
      expect(session1Obs.sessionId).toBe("sim-session-1");
      expect(session1Obs.collisionTransitionCount).toBe(3);

      const session1Report = analyzeRobotEngineering(
        makeBaseInput({ simulationRuntime: session1Obs })
      );
      expect(
        session1Report.findings.some(
          (f) => f.code === "runtime-repeated-collisions"
        )
      ).toBe(true);

      // Reset world back to stepCount 0
      fake.emitDiagnostics({
        ...baseDiag,
        lifecycleStatus: "ready",
        telemetry: makeTelemetrySnapshot({
          lifecycleStatus: "ready",
          stepCount: 0,
          timeSeconds: 0,
        }),
      });
      vi.advanceTimersByTime(120);

      const session2Obs = observations[observations.length - 1]!;
      expect(session2Obs.sessionId).toBe("sim-session-2");
      expect(session2Obs.collisionTransitionCount).toBe(0);

      const session2Report = analyzeRobotEngineering(
        makeBaseInput({ simulationRuntime: session2Obs })
      );
      expect(
        session2Report.findings.some(
          (f) => f.code === "runtime-repeated-collisions"
        )
      ).toBe(false);

      monitor.dispose();
    });

    it("unsubscribes and cancels pending timers cleanly on dispose()", () => {
      vi.useFakeTimers();
      const fake = createFakeObserverWorld();
      const observations: SimulationRuntimeObservation[] = [];

      const monitor = createSimulationRuntimeMonitor({
        world: fake.world,
        throttleMs: 250,
        onObservation: (obs) => observations.push(obs),
      });

      const baseDiag = fake.world.getDiagnostics();
      fake.emitDiagnostics({
        ...baseDiag,
        lifecycleStatus: "running",
        telemetry: makeTelemetrySnapshot({ stepCount: 15, timeSeconds: 0.125 }),
      });

      const countAtDispose = observations.length;
      monitor.dispose();
      expect(monitor.isDisposed()).toBe(true);
      expect(fake.getListenerCount()).toBe(0);

      vi.advanceTimersByTime(500);
      fake.emitDiagnostics({
        ...baseDiag,
        lifecycleStatus: "running",
        telemetry: makeTelemetrySnapshot({ stepCount: 60, timeSeconds: 0.5 }),
      });
      expect(observations).toHaveLength(countAtDispose);
    });
  });

  describe("4. Full cross-domain orchestrator integration", () => {
    it("preserves both configuration and runtime simulation findings side-by-side", () => {
      const report = analyzeRobotEngineering(
        makeBaseInput({
          simulationRuntime: makeRuntimeObservation({
            batteryCutoffObserved: true,
            telemetry: makeTelemetrySnapshot({
              isBatteryCutoff: true,
              batteryTerminalVoltageV: 7.5,
            }),
          }),
        })
      );

      expect(
        report.findings.some(
          (f) =>
            f.domain === "simulation" &&
            f.code === "simulation-config-compiled" &&
            f.origin === "configuration"
        )
      ).toBe(true);
      expect(
        report.findings.some(
          (f) =>
            f.domain === "simulation" &&
            f.code === "runtime-battery-cutoff" &&
            f.origin === "runtime"
        )
      ).toBe(true);
      expect(report.isIncomplete).toBe(false);
    });
  });
});
