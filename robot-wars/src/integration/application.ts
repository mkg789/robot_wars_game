import { ModuleLifecycle, type ModuleLifecycleState } from "./moduleLifecycle";
import { ModuleRegistry } from "./moduleRegistry";
import { RobotRuntime } from "./robotRuntime";
import type {
  RobotRuntimeDependencies,
  RobotRuntimeResult,
} from "./robotRuntimeContracts";
import { SystemBus } from "./systemBus";
import type { SystemContext, SystemModule } from "./systemContracts";

export class IntegrationApplication<
  Context extends SystemContext,
  Events extends object
> {
  readonly events = new SystemBus<Events>();
  private readonly moduleRegistry = new ModuleRegistry<Context>();
  private readonly lifecycle: ModuleLifecycle<Context>;
  private readonly runtimeModuleIds = new Set<string>();
  private readonly runtimes: Array<{
    dispose(): Promise<RobotRuntimeResult<void>>;
  }> = [];
  readonly context: Context;

  constructor(context: Context) {
    this.context = context;
    this.lifecycle = new ModuleLifecycle(context);
  }

  get state(): ModuleLifecycleState {
    return this.lifecycle.state;
  }

  registerModule(module: SystemModule<Context>): void {
    this.assertModulesCanChange();
    this.moduleRegistry.register(module);
  }

  getModule(moduleId: string): SystemModule<Context> | undefined {
    return this.moduleRegistry.get(moduleId);
  }

  unregisterModule(moduleId: string): boolean {
    this.assertModulesCanChange();
    if (this.runtimeModuleIds.has(moduleId)) {
      throw new Error("Runtime-managed modules cannot be unregistered directly.");
    }
    return this.moduleRegistry.unregister(moduleId);
  }

  createRuntime<SimulationCompilation, ProgramCompilation>(
    runtimeId: string,
    dependencies: RobotRuntimeDependencies<
      SimulationCompilation,
      ProgramCompilation
    >
  ): RobotRuntime<SimulationCompilation, ProgramCompilation> {
    this.assertModulesCanChange();
    const runtime = new RobotRuntime(runtimeId, dependencies);
    const moduleId = `robot-runtime:${runtimeId}`;
    this.registerModule({
      id: moduleId,
      initialize: () => undefined,
      dispose: async () => {
        const result = await runtime.dispose();
        if (!result.ok) {
          throw result.error;
        }
      },
    });
    this.runtimeModuleIds.add(moduleId);
    this.runtimes.push(runtime);
    return runtime;
  }

  listModules(): readonly SystemModule<Context>[] {
    return this.moduleRegistry.list();
  }

  initialize(): Promise<void> {
    return this.lifecycle.initialize(this.moduleRegistry.list());
  }

  async dispose(): Promise<void> {
    if (this.lifecycle.state === "idle") {
      const errors: unknown[] = [];
      for (const runtime of [...this.runtimes].reverse()) {
        const result = await runtime.dispose();
        if (!result.ok) {
          errors.push(result.error);
        }
      }
      if (errors.length > 0) {
        throw new AggregateError(
          errors,
          "One or more composed runtimes failed to dispose."
        );
      }
    }
    await this.lifecycle.dispose();
  }

  private assertModulesCanChange(): void {
    if (this.lifecycle.state !== "idle") {
      throw new Error(
        `Cannot change registered modules while lifecycle is ${this.lifecycle.state}.`
      );
    }
  }
}

export function createRobotWarsApplication<
  Context extends SystemContext,
  Events extends object = Record<never, never>
>(context: Context): IntegrationApplication<Context, Events> {
  return new IntegrationApplication<Context, Events>(context);
}
