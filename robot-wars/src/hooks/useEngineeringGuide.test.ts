import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createEngineeringGuideScheduler,
  type EngineeringGuideExecutionState,
  type EngineeringGuideInput,
  type EngineeringGuideReport,
} from "../features/engineering-guide/engineeringGuideApi";

function makeInput(revision: number): EngineeringGuideInput {
  return {
    parts: [],
    connections: [],
    electricalConnections: [],
    foundation: null,
    drivetrain: null,
    visualProgram: null,
    projectRevision: revision,
  };
}

function makeReport(revision: number): EngineeringGuideReport {
  return {
    findings: [],
    counts: {
      total: 0,
      error: 0,
      warning: 0,
      suggestion: 0,
      info: 0,
      passed: 0,
      unverified: 0,
    },
    countsByDomain: {
      mechanical: 0,
      electrical: 0,
      programming: 0,
      simulation: 0,
    },
    overallStatus: "healthy",
    isIncomplete: false,
    incompleteDomains: [],
    adapterErrors: [],
    analyzedDomains: ["mechanical"],
    generatedAtIso: "2026-12-02T00:00:00.000Z",
    revision,
  };
}

describe("useEngineeringGuide scheduler (debounce, transient preview & stale-result handling)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("debounces rapid edits and executes analysis once with the latest committed input", () => {
    const analyzeSpy = vi.fn((input: EngineeringGuideInput) =>
      makeReport(input.projectRevision ?? 0)
    );
    const transitions: EngineeringGuideExecutionState[] = [];

    const scheduler = createEngineeringGuideScheduler({
      debounceMs: 200,
      analyze: analyzeSpy,
      onStateChange: (state) => transitions.push(state),
    });

    scheduler.schedule(makeInput(1));
    scheduler.schedule(makeInput(2));
    scheduler.schedule(makeInput(3));

    expect(analyzeSpy).not.toHaveBeenCalled();
    expect(scheduler.getState().isAnalyzing).toBe(true);

    vi.advanceTimersByTime(199);
    expect(analyzeSpy).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(analyzeSpy).toHaveBeenCalledTimes(1);
    expect(analyzeSpy).toHaveBeenCalledWith(
      expect.objectContaining({ projectRevision: 3 })
    );
    expect(scheduler.getState().report?.revision).toBe(3);
    expect(scheduler.getState().isAnalyzing).toBe(false);

    scheduler.dispose();
  });

  it("ignores transient transform preview frames and analyzes once settled", () => {
    const analyzeSpy = vi.fn((input: EngineeringGuideInput) =>
      makeReport(input.projectRevision ?? 0)
    );

    const scheduler = createEngineeringGuideScheduler({
      debounceMs: 150,
      analyze: analyzeSpy,
      onStateChange: () => {},
    });

    scheduler.schedule(makeInput(10), { immediate: true });
    expect(analyzeSpy).toHaveBeenCalledTimes(1);
    expect(scheduler.getState().report?.revision).toBe(10);

    // Queue a change, then start a transient preview before debounce expires.
    scheduler.schedule(makeInput(11));
    scheduler.schedule(makeInput(12), { isTransientPreview: true });
    scheduler.schedule(makeInput(13), { isTransientPreview: true });

    vi.advanceTimersByTime(500);
    // Transient previews must not trigger expensive re-analysis or apply stale timer.
    expect(analyzeSpy).toHaveBeenCalledTimes(1);
    expect(scheduler.getState().report?.revision).toBe(10);
    expect(scheduler.getState().isAnalyzing).toBe(false);

    // Settled commit resumes normal debounced analysis.
    scheduler.schedule(makeInput(14), { isTransientPreview: false });
    vi.advanceTimersByTime(150);
    expect(analyzeSpy).toHaveBeenCalledTimes(2);
    expect(scheduler.getState().report?.revision).toBe(14);

    scheduler.dispose();
  });

  it("prevents stale scheduled analysis results from overwriting newer updates and stops on dispose", () => {
    const holder: {
      scheduler?: ReturnType<typeof createEngineeringGuideScheduler>;
    } = {};
    const analyzeSpy = vi.fn((input: EngineeringGuideInput) => {
      if (input.projectRevision === 20) {
        // Simulate a newer schedule arriving synchronously before rev 20 finishes committing.
        holder.scheduler?.schedule(makeInput(21), { immediate: true });
      }
      return makeReport(input.projectRevision ?? 0);
    });

    const scheduler = createEngineeringGuideScheduler({
      debounceMs: 100,
      analyze: analyzeSpy,
      onStateChange: () => {},
    });
    holder.scheduler = scheduler;

    scheduler.schedule(makeInput(20));
    vi.advanceTimersByTime(100);

    expect(scheduler.getState().report?.revision).toBe(21);

    scheduler.schedule(makeInput(22));
    scheduler.dispose();
    vi.advanceTimersByTime(200);

    // Disposed scheduler ignores any subsequent timer or schedule calls.
    expect(scheduler.getState().report?.revision).toBe(21);
    expect(scheduler.isDisposed()).toBe(true);
  });
});
