import type { SystemContext, SystemModule } from "./systemContracts";

export type ModuleLifecycleState =
  | "idle"
  | "initializing"
  | "initialized"
  | "disposing"
  | "failed"
  | "disposed";

export class ModuleLifecycleError extends AggregateError {
  readonly operation: "initialize" | "dispose";
  readonly moduleId: string | undefined;

  constructor(
    operation: "initialize" | "dispose",
    moduleId: string | undefined,
    errors: readonly unknown[]
  ) {
    const subject = moduleId ? `module "${moduleId}"` : "one or more modules";
    super(errors, `Failed to ${operation} ${subject}.`);
    this.name = "ModuleLifecycleError";
    this.operation = operation;
    this.moduleId = moduleId;
  }
}

export class ModuleLifecycle<Context extends SystemContext> {
  private currentState: ModuleLifecycleState = "idle";
  private activeModules: SystemModule<Context>[] = [];
  private readonly context: Context;

  constructor(context: Context) {
    this.context = context;
  }

  get state(): ModuleLifecycleState {
    return this.currentState;
  }

  async initialize(modules: readonly SystemModule<Context>[]): Promise<void> {
    if (this.currentState !== "idle") {
      throw new Error(`Cannot initialize modules while lifecycle is ${this.currentState}.`);
    }

    this.currentState = "initializing";
    let failedModuleId: string | undefined;

    try {
      for (const module of modules) {
        failedModuleId = module.id;
        this.activeModules.push(module);
        await module.initialize(this.context);
      }
      this.currentState = "initialized";
    } catch (error) {
      const cleanupErrors = await this.disposeActiveModules();
      this.currentState = cleanupErrors.length === 0 ? "idle" : "failed";
      throw new ModuleLifecycleError("initialize", failedModuleId, [
        error,
        ...cleanupErrors,
      ]);
    }
  }

  async dispose(): Promise<void> {
    if (this.currentState === "disposed") {
      return;
    }
    if (this.currentState === "initializing" || this.currentState === "disposing") {
      throw new Error(`Cannot dispose modules while lifecycle is ${this.currentState}.`);
    }

    this.currentState = "disposing";
    const cleanupErrors = await this.disposeActiveModules();
    if (cleanupErrors.length > 0) {
      this.currentState = "failed";
      throw new ModuleLifecycleError("dispose", undefined, cleanupErrors);
    }
    this.currentState = "disposed";
  }

  private async disposeActiveModules(): Promise<unknown[]> {
    const remainingModules: SystemModule<Context>[] = [];
    const errors: unknown[] = [];

    for (const module of [...this.activeModules].reverse()) {
      try {
        await module.dispose();
      } catch (error) {
        errors.push(
          new ModuleLifecycleError("dispose", module.id, [error])
        );
        remainingModules.unshift(module);
      }
    }

    this.activeModules = remainingModules;
    return errors;
  }
}
