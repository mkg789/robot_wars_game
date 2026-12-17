import type {
  EngineeringGuideInput,
  EngineeringGuideReport,
} from "../types/engineeringGuide.types";
import { analyzeRobotEngineering } from "./guideOrchestrator";

export interface EngineeringGuideExecutionState {
  readonly report: EngineeringGuideReport | null;
  readonly isAnalyzing: boolean;
  readonly error: string | null;
}

export interface EngineeringGuideSchedulerOptions {
  readonly debounceMs?: number;
  readonly analyze?: (input: EngineeringGuideInput) => EngineeringGuideReport;
  readonly onStateChange: (state: EngineeringGuideExecutionState) => void;
}

export interface EngineeringGuideScheduleOptions {
  readonly isTransientPreview?: boolean;
  readonly immediate?: boolean;
}

export interface EngineeringGuideScheduler {
  schedule: (
    input: EngineeringGuideInput,
    options?: EngineeringGuideScheduleOptions
  ) => void;
  cancel: () => void;
  getState: () => EngineeringGuideExecutionState;
  isDisposed: () => boolean;
  dispose: () => void;
}

export const DEFAULT_ENGINEERING_GUIDE_DEBOUNCE_MS = 180;

export function createEngineeringGuideScheduler(
  options: EngineeringGuideSchedulerOptions
): EngineeringGuideScheduler {
  const debounceMs =
    options.debounceMs ?? DEFAULT_ENGINEERING_GUIDE_DEBOUNCE_MS;
  const analyzeFn = options.analyze ?? analyzeRobotEngineering;

  let timer: ReturnType<typeof setTimeout> | null = null;
  let disposed = false;
  let latestRequestSeq = 0;
  let state: EngineeringGuideExecutionState = {
    report: null,
    isAnalyzing: false,
    error: null,
  };

  const emit = (nextState: EngineeringGuideExecutionState) => {
    if (disposed) {
      return;
    }
    state = nextState;
    options.onStateChange(state);
  };

  const clearPendingTimer = () => {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  };

  const runAnalysis = (
    input: EngineeringGuideInput,
    requestSeq: number
  ) => {
    if (disposed || requestSeq !== latestRequestSeq) {
      return;
    }
    try {
      const report = analyzeFn(input);
      // Guard against stale results if another request was scheduled during analysis.
      if (disposed || requestSeq !== latestRequestSeq) {
        return;
      }
      emit({
        report,
        isAnalyzing: false,
        error: null,
      });
    } catch (error) {
      if (disposed || requestSeq !== latestRequestSeq) {
        return;
      }
      emit({
        report: state.report,
        isAnalyzing: false,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  };

  return {
    schedule(
      input: EngineeringGuideInput,
      scheduleOptions?: EngineeringGuideScheduleOptions
    ) {
      if (disposed) {
        return;
      }

      // Ignore transient transform preview updates (e.g. live 3D gizmo drag frames).
      if (scheduleOptions?.isTransientPreview) {
        clearPendingTimer();
        // Advance sequence token so any previously queued timer from before drag cannot overwrite.
        latestRequestSeq += 1;
        if (state.isAnalyzing) {
          emit({
            report: state.report,
            isAnalyzing: false,
            error: state.error,
          });
        }
        return;
      }

      clearPendingTimer();
      latestRequestSeq += 1;
      const requestSeq = latestRequestSeq;

      if (scheduleOptions?.immediate || debounceMs <= 0) {
        runAnalysis(input, requestSeq);
        return;
      }

      emit({
        report: state.report,
        isAnalyzing: true,
        error: null,
      });

      timer = setTimeout(() => {
        timer = null;
        runAnalysis(input, requestSeq);
      }, debounceMs);
    },

    cancel() {
      if (disposed) {
        return;
      }
      clearPendingTimer();
      latestRequestSeq += 1;
      if (state.isAnalyzing) {
        emit({
          report: state.report,
          isAnalyzing: false,
          error: state.error,
        });
      }
    },

    getState() {
      return state;
    },

    isDisposed() {
      return disposed;
    },

    dispose() {
      disposed = true;
      clearPendingTimer();
      latestRequestSeq += 1;
    },
  };
}
