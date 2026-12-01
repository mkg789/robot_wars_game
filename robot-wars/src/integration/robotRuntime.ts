import {
  SystemBus,
  SystemEventDispatchError,
} from "./systemBus";
import {
  RobotRuntimeError,
  type RobotRuntimeDependencies,
  type RobotRuntimeErrorCode,
  type RobotRuntimeEvents,
  type RobotRuntimeExecutionOutcome,
  type RobotRuntimeResult,
  type RobotRuntimeState,
  type RobotRuntimeValidationCapabilities,
  type RuntimeOperation,
  type RuntimeValidationReport,
} from "./robotRuntimeContracts";

class RuntimeStageFailure extends Error {
  readonly code: RobotRuntimeErrorCode;
  readonly details: unknown;

  constructor(
    message: string,
    code: RobotRuntimeErrorCode,
    details?: unknown
  ) {
    super(message);
    this.name = "RuntimeStageFailure";
    this.code = code;
    this.details = details;
  }
}

export class RobotRuntime<
  SimulationCompilation,
  ProgramCompilation
> {
  readonly events = new SystemBus<RobotRuntimeEvents>();
  private currentState: RobotRuntimeState = "idle";
  private readonly eventErrors: SystemEventDispatchError[] = [];
  private compilation:
    | {
        readonly simulation: SimulationCompilation;
        readonly program: ProgramCompilation;
      }
    | undefined;
  private simulationTouched = false;
  private programmingTouched = false;
  private simulationInitialized = false;
  private programmingInitialized = false;
  private simulationStarted = false;
  private programmingStarted = false;
  private stopRequested = false;
  private executionPromise: Promise<
    RobotRuntimeResult<RobotRuntimeExecutionOutcome>
  > | undefined;
  readonly runtimeId: string;
  private readonly dependencies: RobotRuntimeDependencies<
    SimulationCompilation,
    ProgramCompilation
  >;

  constructor(
    runtimeId: string,
    dependencies: RobotRuntimeDependencies<
      SimulationCompilation,
      ProgramCompilation
    >
  ) {
    if (!runtimeId.trim()) {
      throw new Error("A runtime id is required.");
    }
    this.runtimeId = runtimeId;
    this.dependencies = dependencies;
  }

  get state(): RobotRuntimeState {
    return this.currentState;
  }

  get notificationErrors(): readonly SystemEventDispatchError[] {
    return [...this.eventErrors];
  }

  prepare(): Promise<RobotRuntimeResult<void>> {
    return this.runStage(
      "prepare",
      ["idle"],
      "preparing",
      "prepared",
      async () => {
        const capabilities = this.getValidationCapabilities();
        if (!capabilities) {
          throw new RuntimeStageFailure(
            "Robot runtime validation capabilities are unavailable.",
            "capability-unavailable",
            {
              missingCapabilities: this.getMissingValidationCapabilities(),
            }
          );
        }
        await capabilities.mechanical.prepare();
      }
    );
  }

  validate(): Promise<RobotRuntimeResult<RuntimeValidationReport>> {
    return this.runStage(
      "validate",
      ["prepared"],
      "validating",
      "validated",
      async () => {
        const capabilities = this.getValidationCapabilities();
        if (!capabilities) {
          throw new RuntimeStageFailure(
            "Robot runtime validation capabilities are unavailable.",
            "capability-unavailable",
            {
              missingCapabilities: this.getMissingValidationCapabilities(),
            }
          );
        }
        const mechanical = await capabilities.mechanical.validate();
        const electrical = await capabilities.electrical.validate();
        const report: RuntimeValidationReport = {
          valid: mechanical.valid && electrical.valid,
          diagnostics: [
            ...mechanical.diagnostics,
            ...electrical.diagnostics,
          ],
          details: {
            mechanical: mechanical.details,
            electrical: electrical.details,
          },
        };
        if (!report.valid) {
          throw new RuntimeStageFailure(
            "Robot readiness validation failed.",
            "validation-failed",
            report
          );
        }
        return report;
      }
    );
  }

  compile(): Promise<
    RobotRuntimeResult<{
      readonly simulation: SimulationCompilation;
      readonly program: ProgramCompilation;
    }>
  > {
    return this.runStage(
      "compile",
      ["validated"],
      "compiling",
      "compiled",
      async () => {
        this.simulationTouched = true;
        const simulation = await this.dependencies.simulation.compile();
        this.programmingTouched = true;
        const program = await this.dependencies.programming.compile();
        this.compilation = { simulation, program };
        return this.compilation;
      }
    );
  }

  initialize(): Promise<RobotRuntimeResult<void>> {
    return this.runStage(
      "initialize",
      ["compiled"],
      "initializing",
      "initialized",
      async () => {
        const compilation = this.compilation;
        if (!compilation) {
          throw new Error("Compiled runtime artifacts are unavailable.");
        }

        this.simulationTouched = true;
        await this.dependencies.simulation.initialize(compilation.simulation);
        this.simulationInitialized = true;

        this.programmingTouched = true;
        await this.dependencies.programming.initialize(compilation.program);
        this.programmingInitialized = true;
      }
    );
  }

  execute(): Promise<RobotRuntimeResult<RobotRuntimeExecutionOutcome>> {
    const invalidTransition = this.invalidTransition("execute", [
      "initialized",
    ]);
    if (invalidTransition) {
      return Promise.resolve({ ok: false, error: invalidTransition });
    }

    this.stopRequested = false;
    this.transition("executing");
    const execution = this.runExecution().finally(() => {
      this.executionPromise = undefined;
    });
    this.executionPromise = execution;
    return execution;
  }

  async pause(): Promise<RobotRuntimeResult<void>> {
    const invalidTransition = this.invalidTransition("pause", ["executing"]);
    if (invalidTransition) {
      return { ok: false, error: invalidTransition };
    }
    if (!this.dependencies.programming.pause) {
      return {
        ok: false,
        error: this.createError(
          "pause",
          "capability-unavailable",
          "The programming capability does not support pausing."
        ),
      };
    }

    this.transition("pausing");
    try {
      await this.dependencies.programming.pause();
      this.transition("paused");
      return { ok: true, value: undefined };
    } catch (cause) {
      return this.failExecutionControl("pause", cause);
    }
  }

  async resume(): Promise<RobotRuntimeResult<void>> {
    const invalidTransition = this.invalidTransition("resume", ["paused"]);
    if (invalidTransition) {
      return { ok: false, error: invalidTransition };
    }
    if (!this.dependencies.programming.resume) {
      return {
        ok: false,
        error: this.createError(
          "resume",
          "capability-unavailable",
          "The programming capability does not support resuming."
        ),
      };
    }

    this.transition("resuming");
    try {
      await this.dependencies.programming.resume();
      this.transition("executing");
      return { ok: true, value: undefined };
    } catch (cause) {
      return this.failExecutionControl("resume", cause);
    }
  }

  private async runExecution(): Promise<
    RobotRuntimeResult<RobotRuntimeExecutionOutcome>
  > {
    try {
      this.simulationStarted = true;
      await this.dependencies.simulation.start();
      if (this.stopRequested) {
        return { ok: true, value: { status: "stopped" } };
      }

      this.programmingStarted = true;
      await this.dependencies.programming.execute();
      if (this.stopRequested) {
        return { ok: true, value: { status: "stopped" } };
      }

      this.transition("completed");
      this.publish("runtime.completed", {
        runtimeId: this.runtimeId,
        occurredAt: Date.now(),
      });
      return { ok: true, value: { status: "completed" } };
    } catch (error) {
      if (this.stopRequested) {
        return { ok: true, value: { status: "stopped" } };
      }

      const runtimeError = this.createFailure("execute", error);
      this.transition("stopping");
      const cleanupErrors = await this.stopCapabilities();
      this.transition("failed");
      const finalError =
        cleanupErrors.length > 0
          ? this.createError(
              "execute",
              "operation-failed",
              "Robot execution failed and stopping its capabilities also failed.",
              [runtimeError, ...cleanupErrors]
            )
          : runtimeError;
      this.publishFailure("execute", finalError);
      return { ok: false, error: finalError };
    }
  }

  async stop(): Promise<RobotRuntimeResult<void>> {
    if (this.currentState === "stopped") {
      return { ok: true, value: undefined };
    }

    const invalidTransition = this.invalidTransition("stop", [
      "initialized",
      "executing",
      "paused",
      "completed",
      "failed",
    ]);
    if (invalidTransition) {
      return { ok: false, error: invalidTransition };
    }

    this.stopRequested =
      this.currentState === "executing" || this.currentState === "paused";
    this.transition("stopping");
    const errors = await this.stopCapabilities();
    if (this.executionPromise) {
      await this.executionPromise;
    }
    if (errors.length > 0) {
      const error = this.createError(
        "stop",
        "cleanup-failed",
        "One or more runtime capabilities failed to stop.",
        errors
      );
      this.transition("failed");
      this.publishFailure("stop", error);
      return { ok: false, error };
    }

    this.transition("stopped");
    return { ok: true, value: undefined };
  }

  async dispose(): Promise<RobotRuntimeResult<void>> {
    if (this.currentState === "disposed") {
      return { ok: true, value: undefined };
    }
    if (this.isTransitioning()) {
      return {
        ok: false,
        error: this.invalidTransitionError("dispose", []),
      };
    }

    const errors: unknown[] = [];
    const disposalErrors: unknown[] = [];
    if (
      this.currentState === "initialized" ||
      this.currentState === "executing" ||
      this.currentState === "paused" ||
      this.currentState === "completed" ||
      this.currentState === "failed"
    ) {
      const stopResult = await this.stop();
      if (!stopResult.ok) {
        errors.push(stopResult.error);
      }
    }

    this.transition("disposing");
    if (this.programmingTouched) {
      try {
        await this.dependencies.programming.dispose();
        this.programmingTouched = false;
        this.programmingInitialized = false;
        this.programmingStarted = false;
      } catch (error) {
        errors.push(error);
        disposalErrors.push(error);
      }
    }
    if (this.simulationTouched) {
      try {
        await this.dependencies.simulation.dispose();
        this.simulationTouched = false;
        this.simulationInitialized = false;
        this.simulationStarted = false;
      } catch (error) {
        errors.push(error);
        disposalErrors.push(error);
      }
    }

    if (disposalErrors.length > 0) {
      const error = this.createError(
        "dispose",
        "cleanup-failed",
        "One or more runtime capabilities failed to dispose.",
        errors
      );
      this.transition("failed");
      this.publishFailure("dispose", error);
      return { ok: false, error };
    }

    this.compilation = undefined;
    this.transition("disposed");
    if (errors.length > 0) {
      const error = this.createError(
        "dispose",
        "cleanup-failed",
        "Runtime disposal completed after a stop failure.",
        errors
      );
      this.publishFailure("dispose", error);
      return { ok: false, error };
    }
    return { ok: true, value: undefined };
  }

  private async runStage<Value>(
    operation: RuntimeOperation,
    allowedStates: readonly RobotRuntimeState[],
    transientState: RobotRuntimeState,
    successState: RobotRuntimeState,
    work: () => Promise<Value>
  ): Promise<RobotRuntimeResult<Value>> {
    const invalidTransition = this.invalidTransition(operation, allowedStates);
    if (invalidTransition) {
      return { ok: false, error: invalidTransition };
    }

    this.transition(transientState);
    try {
      const value = await work();
      this.transition(successState);
      return { ok: true, value };
    } catch (cause) {
      let error = this.createFailure(operation, cause);
      if (operation === "initialize") {
        this.transition("stopping");
        const cleanupErrors = await this.stopCapabilities();
        this.transition("failed");
        if (cleanupErrors.length > 0) {
          error = this.createError(
            operation,
            error.code,
            "Runtime initialization failed and stopping initialized capabilities also failed.",
            [error, ...cleanupErrors]
          );
        }
      } else {
        this.transition("failed");
      }
      this.publishFailure(operation, error);
      return { ok: false, error };
    }
  }

  private createFailure(
    operation: RuntimeOperation,
    cause: unknown
  ): RobotRuntimeError {
    if (cause instanceof RuntimeStageFailure) {
      return this.createError(
        operation,
        cause.code,
        cause.message,
        [cause],
        cause.details
      );
    }
    return this.createError(
      operation,
      "operation-failed",
      `Runtime ${operation} failed.`,
      [cause]
    );
  }

  private createError(
    operation: RuntimeOperation,
    code: RobotRuntimeErrorCode,
    message: string,
    errors: readonly unknown[] = [],
    details?: unknown
  ): RobotRuntimeError {
    return new RobotRuntimeError({
      runtimeId: this.runtimeId,
      operation,
      code,
      message,
      errors,
      details,
    });
  }

  private getValidationCapabilities():
    | RobotRuntimeValidationCapabilities
    | undefined {
    const mechanical = this.dependencies.mechanical;
    const electrical = this.dependencies.electrical;
    if (!mechanical || !electrical) return undefined;
    return { mechanical, electrical };
  }

  private getMissingValidationCapabilities(): string[] {
    const missing: string[] = [];
    if (!this.dependencies.mechanical) missing.push("mechanical");
    if (!this.dependencies.electrical) missing.push("electrical");
    return missing;
  }

  private invalidTransition(
    operation: RuntimeOperation,
    allowedStates: readonly RobotRuntimeState[]
  ): RobotRuntimeError | undefined {
    if (allowedStates.includes(this.currentState)) {
      return undefined;
    }
    return this.invalidTransitionError(operation, allowedStates);
  }

  private invalidTransitionError(
    operation: RuntimeOperation,
    allowedStates: readonly RobotRuntimeState[]
  ): RobotRuntimeError {
    return this.createError(
      operation,
      "invalid-transition",
      `Cannot ${operation} runtime "${this.runtimeId}" while it is ${this.currentState}.`,
      [],
      { currentState: this.currentState, allowedStates }
    );
  }

  private transition(state: RobotRuntimeState): void {
    const previousState = this.currentState;
    this.currentState = state;
    this.publish("runtime.stateChanged", {
      runtimeId: this.runtimeId,
      previousState,
      state,
      occurredAt: Date.now(),
    });
  }

  private publishFailure(
    operation: RuntimeOperation,
    error: RobotRuntimeError
  ): void {
    this.publish("runtime.failed", {
      runtimeId: this.runtimeId,
      operation,
      error,
      occurredAt: Date.now(),
    });
  }

  private publish<EventName extends keyof RobotRuntimeEvents>(
    eventName: EventName,
    event: RobotRuntimeEvents[EventName]
  ): void {
    try {
      this.events.publish(eventName, event);
    } catch (error) {
      if (!(error instanceof SystemEventDispatchError)) {
        throw error;
      }
      this.eventErrors.push(error);
    }
  }

  private async stopCapabilities(): Promise<unknown[]> {
    const errors: unknown[] = [];
    if (this.programmingInitialized || this.programmingStarted) {
      try {
        await this.dependencies.programming.stop();
        this.programmingStarted = false;
        this.programmingInitialized = false;
      } catch (error) {
        errors.push(error);
      }
    }
    if (this.simulationInitialized || this.simulationStarted) {
      try {
        await this.dependencies.simulation.stop();
        this.simulationStarted = false;
        this.simulationInitialized = false;
      } catch (error) {
        errors.push(error);
      }
    }
    return errors;
  }

  private isTransitioning(): boolean {
    return (
      this.currentState === "preparing" ||
      this.currentState === "validating" ||
      this.currentState === "compiling" ||
      this.currentState === "initializing" ||
      this.currentState === "pausing" ||
      this.currentState === "resuming" ||
      this.currentState === "stopping" ||
      this.currentState === "disposing"
    );
  }

  private async failExecutionControl(
    operation: "pause" | "resume",
    cause: unknown
  ): Promise<RobotRuntimeResult<void>> {
    this.stopRequested = true;
    const error = this.createFailure(operation, cause);
    this.transition("stopping");
    const cleanupErrors = await this.stopCapabilities();
    this.transition("failed");
    const finalError =
      cleanupErrors.length > 0
        ? this.createError(
            operation,
            "operation-failed",
            `Runtime ${operation} failed and stopping its capabilities also failed.`,
            [error, ...cleanupErrors]
          )
        : error;
    this.publishFailure(operation, finalError);
    return { ok: false, error: finalError };
  }
}
