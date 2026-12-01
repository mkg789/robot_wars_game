export type RuntimeOperation =
  | "prepare"
  | "validate"
  | "compile"
  | "initialize"
  | "execute"
  | "pause"
  | "resume"
  | "stop"
  | "dispose";

export type RobotRuntimeState =
  | "idle"
  | "preparing"
  | "prepared"
  | "validating"
  | "validated"
  | "compiling"
  | "compiled"
  | "initializing"
  | "initialized"
  | "executing"
  | "pausing"
  | "paused"
  | "resuming"
  | "completed"
  | "stopping"
  | "stopped"
  | "disposing"
  | "disposed"
  | "failed";

export interface RuntimeDiagnostic {
  readonly code: string;
  readonly message: string;
  readonly severity: "error" | "warning" | "info" | "unknown";
  readonly domain?: "mechanical" | "electrical";
  readonly details?: unknown;
}

export interface RuntimeValidationReport {
  readonly valid: boolean;
  readonly diagnostics: readonly RuntimeDiagnostic[];
  readonly details?: unknown;
}

export interface MechanicalReadinessContract {
  prepare(): void | Promise<void>;
  validate(): Promise<RuntimeValidationReport>;
}

export interface ElectricalReadinessContract {
  validate(): Promise<RuntimeValidationReport>;
}

export interface RobotRuntimeValidationCapabilities {
  readonly mechanical: MechanicalReadinessContract;
  readonly electrical: ElectricalReadinessContract;
}

export interface SimulationRuntimeContract<Compilation> {
  compile(): Promise<Compilation>;
  initialize(compilation: Compilation): void | Promise<void>;
  start(): void | Promise<void>;
  stop(): void | Promise<void>;
  dispose(): void | Promise<void>;
}

export interface ProgrammingRuntimeContract<Compilation> {
  compile(): Promise<Compilation>;
  initialize(compilation: Compilation): void | Promise<void>;
  execute(): void | Promise<void>;
  pause?(): void | Promise<void>;
  resume?(): void | Promise<void>;
  stop(): void | Promise<void>;
  dispose(): void | Promise<void>;
}

export interface RobotRuntimeDependencies<
  SimulationCompilation,
  ProgramCompilation
> {
  readonly mechanical?: MechanicalReadinessContract;
  readonly electrical?: ElectricalReadinessContract;
  readonly simulation: SimulationRuntimeContract<SimulationCompilation>;
  readonly programming: ProgrammingRuntimeContract<ProgramCompilation>;
}

export interface RobotRuntimeStateChangedEvent {
  readonly runtimeId: string;
  readonly previousState: RobotRuntimeState;
  readonly state: RobotRuntimeState;
  readonly occurredAt: number;
}

export interface RobotRuntimeFailedEvent {
  readonly runtimeId: string;
  readonly operation: RuntimeOperation;
  readonly error: RobotRuntimeError;
  readonly occurredAt: number;
}

export interface RobotRuntimeCompletedEvent {
  readonly runtimeId: string;
  readonly occurredAt: number;
}

export interface RobotRuntimeEvents {
  "runtime.stateChanged": RobotRuntimeStateChangedEvent;
  "runtime.failed": RobotRuntimeFailedEvent;
  "runtime.completed": RobotRuntimeCompletedEvent;
}

export type RobotRuntimeErrorCode =
  | "invalid-transition"
  | "capability-unavailable"
  | "validation-failed"
  | "operation-failed"
  | "cleanup-failed";

export class RobotRuntimeError extends AggregateError {
  readonly runtimeId: string;
  readonly operation: RuntimeOperation;
  readonly code: RobotRuntimeErrorCode;
  readonly details: unknown;

  constructor(options: {
    runtimeId: string;
    operation: RuntimeOperation;
    code: RobotRuntimeErrorCode;
    message: string;
    errors?: readonly unknown[];
    details?: unknown;
  }) {
    super(options.errors ?? [], options.message);
    this.name = "RobotRuntimeError";
    this.runtimeId = options.runtimeId;
    this.operation = options.operation;
    this.code = options.code;
    this.details = options.details;
  }
}

export type RobotRuntimeResult<Value> =
  | { readonly ok: true; readonly value: Value }
  | { readonly ok: false; readonly error: RobotRuntimeError };

export interface RobotRuntimeExecutionOutcome {
  readonly status: "completed" | "stopped";
}
