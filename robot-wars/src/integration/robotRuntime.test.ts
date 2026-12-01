import { describe, expect, it, vi } from "vitest";
import { RobotRuntime } from "./robotRuntime";
import type {
  RobotRuntimeDependencies,
  RuntimeValidationReport,
} from "./robotRuntimeContracts";

const validReport: RuntimeValidationReport = {
  valid: true,
  diagnostics: [],
};

function createDependencies() {
  return {
    mechanical: {
      prepare: vi.fn(),
      validate: vi.fn().mockResolvedValue(validReport),
    },
    electrical: {
      validate: vi.fn().mockResolvedValue(validReport),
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
      execute: vi.fn(),
      stop: vi.fn(),
      dispose: vi.fn(),
    },
  };
}

type TestDependencies = ReturnType<typeof createDependencies>;

function createRuntime(dependencies: TestDependencies = createDependencies()) {
  return new RobotRuntime("runtime-1", dependencies);
}

async function prepareValidate(
  runtime: RobotRuntime<{ scene: string }, { program: string }>
): Promise<void> {
  expect((await runtime.prepare()).ok).toBe(true);
  expect((await runtime.validate()).ok).toBe(true);
}

async function prepareValidateCompile(
  runtime: RobotRuntime<{ scene: string }, { program: string }>
): Promise<void> {
  await prepareValidate(runtime);
  expect((await runtime.compile()).ok).toBe(true);
}

describe("RobotRuntime", () => {
  it("runs the complete lifecycle and publishes transition and completion events", async () => {
    const dependencies = createDependencies();
    const runtime = createRuntime(dependencies);
    const transitions: string[] = [];
    const completed = vi.fn();
    runtime.events.subscribe("runtime.stateChanged", (event) => {
      transitions.push(event.state);
    });
    runtime.events.subscribe("runtime.completed", completed);

    await prepareValidateCompile(runtime);
    expect((await runtime.initialize()).ok).toBe(true);
    expect(await runtime.execute()).toEqual({
      ok: true,
      value: { status: "completed" },
    });

    expect(runtime.state).toBe("completed");
    expect(dependencies.simulation.initialize).toHaveBeenCalledWith({
      scene: "compiled",
    });
    expect(dependencies.programming.initialize).toHaveBeenCalledWith({
      program: "compiled",
    });
    expect(dependencies.programming.execute).toHaveBeenCalledOnce();
    expect(transitions).toEqual([
      "preparing",
      "prepared",
      "validating",
      "validated",
      "compiling",
      "compiled",
      "initializing",
      "initialized",
      "executing",
      "completed",
    ]);
    expect(completed).toHaveBeenCalledWith(
      expect.objectContaining({ runtimeId: "runtime-1" })
    );
  });

  it("pauses and resumes an active programming capability", async () => {
    const dependencies = createDependencies();
    const pause = vi.fn();
    const resume = vi.fn();
    let finishExecution: () => void = () => {};
    dependencies.programming.execute.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishExecution = resolve;
        })
    );
    const runtime = new RobotRuntime("runtime-1", {
      ...dependencies,
      programming: {
        ...dependencies.programming,
        pause,
        resume,
      },
    });
    await prepareValidateCompile(runtime);
    await runtime.initialize();

    const execution = runtime.execute();
    await Promise.resolve();
    expect(runtime.state).toBe("executing");

    expect((await runtime.pause()).ok).toBe(true);
    expect(runtime.state).toBe("paused");
    expect((await runtime.resume()).ok).toBe(true);
    expect(runtime.state).toBe("executing");
    finishExecution();

    expect(await execution).toEqual({
      ok: true,
      value: { status: "completed" },
    });
    expect(pause).toHaveBeenCalledOnce();
    expect(resume).toHaveBeenCalledOnce();
  });

  it("reports unavailable pause support without changing execution state", async () => {
    const dependencies = createDependencies();
    let finishExecution: () => void = () => {};
    dependencies.programming.execute.mockImplementation(
      () =>
        new Promise<void>((resolve) => {
          finishExecution = resolve;
        })
    );
    dependencies.programming.stop.mockImplementation(() => finishExecution());
    const runtime = createRuntime(dependencies);
    await prepareValidateCompile(runtime);
    await runtime.initialize();
    const execution = runtime.execute();
    await Promise.resolve();

    const result = await runtime.pause();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("capability-unavailable");
    }
    expect(runtime.state).toBe("executing");
    await runtime.stop();
    await execution;
  });

  it("rejects invalid transitions without changing runtime state", async () => {
    const runtime = createRuntime();

    const result = await runtime.compile();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("invalid-transition");
    }
    expect(runtime.state).toBe("idle");
  });

  it("stops before compilation when readiness validation fails", async () => {
    const dependencies = createDependencies();
    dependencies.mechanical.validate.mockResolvedValue({
      valid: false,
      diagnostics: [
        {
          code: "missing-chassis",
          message: "Chassis is not ready.",
          severity: "error",
          domain: "mechanical",
        },
      ],
    });
    const runtime = createRuntime(dependencies);
    await runtime.prepare();

    const result = await runtime.validate();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("validation-failed");
      expect(result.error.details).toMatchObject({ valid: false });
    }
    expect(dependencies.electrical.validate).toHaveBeenCalledOnce();
    expect(dependencies.simulation.compile).not.toHaveBeenCalled();
    expect(runtime.state).toBe("failed");
  });

  it("reports compilation failures and preserves a disposable failed state", async () => {
    const dependencies = createDependencies();
    dependencies.programming.compile.mockRejectedValue(
      new Error("compiler failed")
    );
    const runtime = createRuntime(dependencies);
    await prepareValidate(runtime);

    const result = await runtime.compile();

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.operation).toBe("compile");
      expect(result.error.code).toBe("operation-failed");
    }
    expect(runtime.state).toBe("failed");
    expect((await runtime.dispose()).ok).toBe(true);
    expect(dependencies.simulation.dispose).toHaveBeenCalledOnce();
    expect(dependencies.programming.dispose).toHaveBeenCalledOnce();
  });

  it("stops initialized capabilities after initialization or execution fails", async () => {
    const initializationDependencies = createDependencies();
    initializationDependencies.programming.initialize.mockRejectedValue(
      new Error("program initialization failed")
    );
    const initializationRuntime = createRuntime(initializationDependencies);
    await prepareValidateCompile(initializationRuntime);

    const initializationResult = await initializationRuntime.initialize();

    expect(initializationResult.ok).toBe(false);
    expect(initializationRuntime.state).toBe("failed");
    expect(initializationDependencies.simulation.stop).toHaveBeenCalledOnce();

    const executionDependencies = createDependencies();
    executionDependencies.programming.execute.mockRejectedValue(
      new Error("execution failed")
    );
    const executionRuntime = createRuntime(executionDependencies);
    await prepareValidateCompile(executionRuntime);
    await executionRuntime.initialize();

    const executionResult = await executionRuntime.execute();

    expect(executionResult.ok).toBe(false);
    expect(executionRuntime.state).toBe("failed");
    expect(executionDependencies.programming.stop).toHaveBeenCalledOnce();
    expect(executionDependencies.simulation.stop).toHaveBeenCalledOnce();
  });

  it("stops initialized capabilities and disposes them in reverse dependency order", async () => {
    const dependencies = createDependencies();
    const runtime = createRuntime(dependencies);
    await prepareValidateCompile(runtime);
    await runtime.initialize();

    expect((await runtime.stop()).ok).toBe(true);
    expect(runtime.state).toBe("stopped");
    expect((await runtime.dispose()).ok).toBe(true);
    expect(runtime.state).toBe("disposed");
    expect(dependencies.programming.stop).toHaveBeenCalledOnce();
    expect(dependencies.simulation.stop).toHaveBeenCalledOnce();
    expect(dependencies.programming.dispose).toHaveBeenCalledOnce();
    expect(dependencies.simulation.dispose).toHaveBeenCalledOnce();
  });

  it("retries failed stops without repeating cleanup that already succeeded", async () => {
    const dependencies = createDependencies();
    dependencies.programming.stop.mockRejectedValueOnce(
      new Error("temporary stop failure")
    );
    const runtime = createRuntime(dependencies);
    await prepareValidateCompile(runtime);
    await runtime.initialize();

    const firstStop = await runtime.stop();
    expect(firstStop.ok).toBe(false);
    expect(runtime.state).toBe("failed");
    expect(dependencies.simulation.stop).toHaveBeenCalledOnce();

    expect((await runtime.stop()).ok).toBe(true);
    expect(dependencies.programming.stop).toHaveBeenCalledTimes(2);
    expect(dependencies.simulation.stop).toHaveBeenCalledOnce();
    expect(runtime.state).toBe("stopped");
  });

  it("retries failed disposal and reaches a consistent disposed state", async () => {
    const dependencies = createDependencies();
    dependencies.programming.dispose.mockRejectedValueOnce(
      new Error("temporary disposal failure")
    );
    const runtime = createRuntime(dependencies);
    await prepareValidate(runtime);
    await runtime.compile();

    expect((await runtime.dispose()).ok).toBe(false);
    expect(runtime.state).toBe("failed");
    expect(dependencies.simulation.dispose).toHaveBeenCalledOnce();

    expect((await runtime.dispose()).ok).toBe(true);
    expect(dependencies.programming.dispose).toHaveBeenCalledTimes(2);
    expect(dependencies.simulation.dispose).toHaveBeenCalledOnce();
    expect(runtime.state).toBe("disposed");
  });

  it("surfaces event listener failures without corrupting lifecycle state", async () => {
    const runtime = createRuntime();
    runtime.events.subscribe("runtime.stateChanged", () => {
      throw new Error("observer failed");
    });

    const result = await runtime.prepare();

    expect(result.ok).toBe(true);
    expect(runtime.state).toBe("prepared");
    expect(runtime.notificationErrors).toHaveLength(2);
  });

  it("returns a stopped execution outcome when stop is requested during execution", async () => {
    const dependencies: RobotRuntimeDependencies<
      { scene: string },
      { program: string }
    > = createDependencies();
    let finishExecution: (() => void) | undefined;
    dependencies.programming.execute = () =>
      new Promise<void>((resolve) => {
        finishExecution = resolve;
      });
    dependencies.programming.stop = () => {
      finishExecution?.();
    };
    const runtime = createRuntime(dependencies as TestDependencies);
    await prepareValidateCompile(runtime);
    await runtime.initialize();

    const execution = runtime.execute();
    await Promise.resolve();
    const stop = await runtime.stop();
    const executionResult = await execution;

    expect(stop.ok).toBe(true);
    expect(executionResult).toEqual({
      ok: true,
      value: { status: "stopped" },
    });
    expect(runtime.state).toBe("stopped");
  });

  it("stops an active execution before disposing its capabilities", async () => {
    const dependencies: RobotRuntimeDependencies<
      { scene: string },
      { program: string }
    > = createDependencies();
    let finishExecution: (() => void) | undefined;
    dependencies.programming.execute = () =>
      new Promise<void>((resolve) => {
        finishExecution = resolve;
      });
    dependencies.programming.stop = () => {
      finishExecution?.();
    };
    const runtime = createRuntime(dependencies as TestDependencies);
    await prepareValidateCompile(runtime);
    await runtime.initialize();

    const execution = runtime.execute();
    await Promise.resolve();
    const disposeResult = await runtime.dispose();
    const executionResult = await execution;

    expect(disposeResult.ok).toBe(true);
    expect(executionResult).toEqual({
      ok: true,
      value: { status: "stopped" },
    });
    expect(runtime.state).toBe("disposed");
    expect(dependencies.programming.dispose).toHaveBeenCalledOnce();
    expect(dependencies.simulation.dispose).toHaveBeenCalledOnce();
  });
});
