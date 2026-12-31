import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  analyzeRobotEngineering,
  createEngineeringGuideScheduler,
  DEFAULT_ENGINEERING_GUIDE_DEBOUNCE_MS,
  type EngineeringGuideExecutionState,
  type EngineeringGuideInput,
  type EngineeringGuideReport,
  type EngineeringGuideScheduler,
  type SimulationRuntimeObservation,
} from "../features/engineering-guide/engineeringGuideApi";
import type { MultirotorHoverTestSummary } from "../features/simulation/simulationApi";
import { useRobotStore } from "../store/robotStore";

export interface UseEngineeringGuideOptions {
  readonly debounceMs?: number;
  readonly enabled?: boolean;
  readonly simulationRuntime?: SimulationRuntimeObservation | null;
  readonly latestFlightTest?: MultirotorHoverTestSummary | null;
}

export interface UseEngineeringGuideResult {
  readonly report: EngineeringGuideReport | null;
  readonly isAnalyzing: boolean;
  readonly error: string | null;
  readonly refresh: () => void;
}

/**
 * Connects the Engineering Guide orchestrator to committed robot assembly,
 * electrical, programming, and simulation configuration state without duplicating
 * the robot model or running on telemetry ticks.
 */
export function useEngineeringGuide(
  options?: UseEngineeringGuideOptions
): UseEngineeringGuideResult {
  const debounceMs =
    options?.debounceMs ?? DEFAULT_ENGINEERING_GUIDE_DEBOUNCE_MS;
  const enabled = options?.enabled ?? true;
  const simulationRuntime = options?.simulationRuntime ?? null;
  const latestFlightTest = options?.latestFlightTest ?? null;

  const parts = useRobotStore((s) => s.parts);
  const connections = useRobotStore((s) => s.connections);
  const electricalConnections = useRobotStore((s) => s.electricalConnections);
  const foundation = useRobotStore((s) => s.foundation);
  const drivetrain = useRobotStore((s) => s.drivetrain);
  const visualProgram = useRobotStore((s) => s.visualProgram);
  const selectedArenaId = useRobotStore((s) => s.selectedArenaId);
  const stage = useRobotStore((s) => s.stage);
  const projectRevision = useRobotStore((s) => s.projectRevision);
  const activeTransformPreview = useRobotStore(
    (s) => s.activeTransformPreview
  );

  const input: EngineeringGuideInput = useMemo(
    () => ({
      parts,
      connections,
      electricalConnections,
      foundation,
      drivetrain,
      visualProgram,
      selectedArenaId,
      stage,
      projectRevision,
      simulationRuntime,
      latestFlightTest,
    }),
    [
      parts,
      connections,
      electricalConnections,
      foundation,
      drivetrain,
      visualProgram,
      selectedArenaId,
      stage,
      projectRevision,
      simulationRuntime,
      latestFlightTest,
    ]
  );

  const [state, setState] = useState<EngineeringGuideExecutionState>(() => {
    if (!enabled) {
      return {
        report: null,
        isAnalyzing: false,
        error: null,
      };
    }
    try {
      return {
        report: analyzeRobotEngineering(input),
        isAnalyzing: false,
        error: null,
      };
    } catch (error) {
      return {
        report: null,
        isAnalyzing: false,
        error: error instanceof Error ? error.message : String(error),
      };
    }
  });

  const schedulerRef = useRef<EngineeringGuideScheduler | null>(null);
  const isFirstEffectRef = useRef(true);

  useEffect(() => {
    const scheduler = createEngineeringGuideScheduler({
      debounceMs,
      onStateChange: (nextState) => {
        setState(nextState);
      },
    });
    schedulerRef.current = scheduler;

    return () => {
      scheduler.dispose();
      if (schedulerRef.current === scheduler) {
        schedulerRef.current = null;
      }
    };
  }, [debounceMs]);

  useEffect(() => {
    const scheduler = schedulerRef.current;
    if (!scheduler) {
      return;
    }
    if (!enabled) {
      scheduler.cancel();
      return;
    }

    const isTransientPreview = activeTransformPreview !== null;
    if (isFirstEffectRef.current) {
      isFirstEffectRef.current = false;
      scheduler.schedule(input, {
        immediate: !isTransientPreview,
        isTransientPreview,
      });
      return;
    }

    scheduler.schedule(input, {
      isTransientPreview,
    });
  }, [activeTransformPreview, enabled, input]);

  const refresh = useCallback(() => {
    const scheduler = schedulerRef.current;
    if (!scheduler || !enabled) {
      return;
    }
    scheduler.schedule(input, {
      immediate: true,
      isTransientPreview: false,
    });
  }, [enabled, input]);

  return {
    report: state.report,
    isAnalyzing: state.isAnalyzing,
    error: state.error,
    refresh,
  };
}
