import type {
  MultirotorHoverTestSummary,
  SimulationWorldDiagnostics,
} from "../../simulation/simulationApi";
import type {
  SimulationMotorProtectionObservation,
  SimulationRuntimeObservation,
} from "../types/engineeringGuide.types";
import { SIMULATION_ADVISOR_THRESHOLDS } from "./simulationAdvisorRules";

export interface SimulationWorldObserverTarget {
  subscribe(listener: () => void): () => void;
  getDiagnostics(): SimulationWorldDiagnostics;
  getLastError(): string | null;
  getRobotConfig(): {
    readonly battery: { readonly nominalVoltageV: number } | null;
  };
}

export interface SimulationRuntimeMonitorOptions {
  readonly world: SimulationWorldObserverTarget;
  readonly sessionPrefix?: string;
  readonly throttleMs?: number;
  readonly isMultirotor?: boolean;
  readonly getLatestFlightTest?: () => MultirotorHoverTestSummary | null;
  readonly onObservation: (observation: SimulationRuntimeObservation) => void;
  readonly onError?: (error: unknown) => void;
}

export interface SimulationRuntimeMonitor {
  getCurrentObservation: () => SimulationRuntimeObservation | null;
  notifyStep: () => void;
  flush: () => void;
  resetSession: () => void;
  dispose: () => void;
  isDisposed: () => boolean;
}

export const DEFAULT_RUNTIME_MONITOR_THROTTLE_MS = 250;

export function createSimulationRuntimeMonitor(
  options: SimulationRuntimeMonitorOptions
): SimulationRuntimeMonitor {
  const throttleMs =
    options.throttleMs ?? DEFAULT_RUNTIME_MONITOR_THROTTLE_MS;
  const sessionPrefix = options.sessionPrefix ?? "sim-session";

  let disposed = false;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let epoch = 1;
  let prevStepCount = -1;
  let prevHasCollision = false;

  let collisionSampleCount = 0;
  let collisionTransitionCount = 0;
  let maxObservedPenetrationM = 0;
  let maxObservedImpulseNs = 0;
  let lastCollidedBarrierIds: readonly string[] = [];
  let highSlipSampleCount = 0;
  let maxObservedSlipRatio = 0;
  let maxObservedLateralSpeedMps = 0;
  let batteryCutoffObserved = false;
  let dischargeLimitedSampleCount = 0;
  let minObservedVoltageV = Number.POSITIVE_INFINITY;
  const trippedFuseSet = new Set<string>();
  const activeFaultSet = new Set<string>();
  const motorFaultMap = new Map<string, SimulationMotorProtectionObservation>();

  let prevCriticalSignature = "";
  let latestObservation: SimulationRuntimeObservation | null = null;

  const clearCounters = () => {
    prevHasCollision = false;
    collisionSampleCount = 0;
    collisionTransitionCount = 0;
    maxObservedPenetrationM = 0;
    maxObservedImpulseNs = 0;
    lastCollidedBarrierIds = [];
    highSlipSampleCount = 0;
    maxObservedSlipRatio = 0;
    maxObservedLateralSpeedMps = 0;
    batteryCutoffObserved = false;
    dischargeLimitedSampleCount = 0;
    minObservedVoltageV = Number.POSITIVE_INFINITY;
    trippedFuseSet.clear();
    activeFaultSet.clear();
    motorFaultMap.clear();
    prevCriticalSignature = "";
  };

  const clearPendingTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const emitLatest = () => {
    if (disposed || !latestObservation) {
      return;
    }
    try {
      options.onObservation(latestObservation);
    } catch (error) {
      options.onError?.(error);
    }
  };

  const sampleWorld = (allowThrottle: boolean) => {
    if (disposed) {
      return;
    }

    try {
      const diag = options.world.getDiagnostics();
      const lastError = options.world.getLastError();
      const batteryNominalVoltageV =
        options.world.getRobotConfig().battery?.nominalVoltageV;
      const telemetry = diag.telemetry;
      const simState = diag.runnerState.simulationState;

      // Detect world reset / session restart cleanly
      if (
        prevStepCount >= 0 &&
        (telemetry.stepCount < prevStepCount ||
          (telemetry.stepCount === 0 && prevStepCount > 0))
      ) {
        epoch += 1;
        clearCounters();
      }
      prevStepCount = telemetry.stepCount;

      if (telemetry.collision.hasCollision) {
        collisionSampleCount += 1;
        if (!prevHasCollision) {
          collisionTransitionCount += 1;
        }
        maxObservedPenetrationM = Math.max(
          maxObservedPenetrationM,
          telemetry.collision.maxPenetrationDepthM
        );
        maxObservedImpulseNs = Math.max(
          maxObservedImpulseNs,
          telemetry.collision.totalNormalImpulseNs
        );
        if (telemetry.collision.collidedBarrierIds.length > 0) {
          lastCollidedBarrierIds = [...telemetry.collision.collidedBarrierIds];
        }
      }
      prevHasCollision = telemetry.collision.hasCollision;

      const slipMag = Math.max(
        Math.abs(simState.leftSlipRatio),
        Math.abs(simState.rightSlipRatio)
      );
      maxObservedSlipRatio = Math.max(maxObservedSlipRatio, slipMag);
      if (slipMag >= SIMULATION_ADVISOR_THRESHOLDS.excessiveSlipRatio) {
        highSlipSampleCount += 1;
      }

      maxObservedLateralSpeedMps = Math.max(
        maxObservedLateralSpeedMps,
        Math.abs(telemetry.lateralVelocityMps)
      );

      if (telemetry.stepCount > 0) {
        minObservedVoltageV = Math.min(
          minObservedVoltageV,
          telemetry.batteryTerminalVoltageV
        );
      }

      if (telemetry.isBatteryCutoff || diag.runnerState.isCutoff) {
        batteryCutoffObserved = true;
      }

      const elec = telemetry.electricalState;
      if (elec) {
        if (elec.isBatteryDischargeLimited) {
          dischargeLimitedSampleCount += 1;
        }
        for (const fuseId of elec.trippedFuseIds) {
          trippedFuseSet.add(fuseId);
        }
        for (const fault of elec.activeFaults) {
          activeFaultSet.add(fault);
        }
        for (const mState of elec.motorStates) {
          if (!mState.isPowered || mState.faultReason || mState.isCurrentLimited) {
            motorFaultMap.set(mState.motorId, {
              motorId: mState.motorId,
              isCurrentLimited: mState.isCurrentLimited,
              faultReason: mState.faultReason,
            });
          }
        }
      }

      const observation: SimulationRuntimeObservation = {
        sessionId: `${sessionPrefix}-${epoch}`,
        lifecycleStatus: diag.lifecycleStatus,
        lastError,
        stepCount: telemetry.stepCount,
        timeSeconds: telemetry.timeSeconds,
        batteryNominalVoltageV,
        telemetry,
        leftSlipRatio: simState.leftSlipRatio,
        rightSlipRatio: simState.rightSlipRatio,
        controlState: diag.controlState,
        collisionSampleCount,
        collisionTransitionCount,
        maxObservedPenetrationM,
        maxObservedImpulseNs,
        lastCollidedBarrierIds,
        highSlipSampleCount,
        maxObservedSlipRatio,
        maxObservedLateralSpeedMps,
        batteryCutoffObserved,
        dischargeLimitedSampleCount,
        minObservedVoltageV: Number.isFinite(minObservedVoltageV)
          ? minObservedVoltageV
          : undefined,
        trippedFuseIds: Array.from(trippedFuseSet),
        activeElectricalFaults: Array.from(activeFaultSet),
        motorProtectionFaults: Array.from(motorFaultMap.values()),
        ...(options.isMultirotor && options.getLatestFlightTest
          ? { multirotorFlightTest: options.getLatestFlightTest() }
          : {}),
      };
      latestObservation = observation;

      const criticalSignature = [
        diag.lifecycleStatus,
        batteryCutoffObserved ? "1" : "0",
        trippedFuseSet.size,
        activeFaultSet.size,
        diag.controlState.programStatus,
        diag.controlState.navigation?.status ?? "",
        diag.controlState.avoidance?.status ?? "",
        telemetry.stepCount === 0 ? "zero" : "active",
      ].join("|");

      const shouldFlushImmediately =
        !allowThrottle ||
        throttleMs <= 0 ||
        criticalSignature !== prevCriticalSignature;
      prevCriticalSignature = criticalSignature;

      if (shouldFlushImmediately) {
        clearPendingTimer();
        emitLatest();
        return;
      }

      if (timer === null) {
        timer = setTimeout(() => {
          timer = null;
          emitLatest();
        }, throttleMs);
      }
    } catch (error) {
      options.onError?.(error);
    }
  };

  // Sample initial world snapshot right away without triggering tick loops
  sampleWorld(false);

  const unsubscribe = options.world.subscribe(() => {
    sampleWorld(true);
  });

  return {
    getCurrentObservation() {
      return latestObservation;
    },

    notifyStep() {
      sampleWorld(true);
    },

    flush() {
      clearPendingTimer();
      sampleWorld(false);
    },

    resetSession() {
      if (disposed) return;
      clearPendingTimer();
      epoch += 1;
      prevStepCount = -1;
      clearCounters();
      sampleWorld(false);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      clearPendingTimer();
      unsubscribe();
      latestObservation = null;
    },

    isDisposed() {
      return disposed;
    },
  };
}
