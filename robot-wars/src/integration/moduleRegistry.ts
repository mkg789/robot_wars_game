import type { SystemContext, SystemModule } from "./systemContracts";

export class DuplicateModuleError extends Error {
  readonly moduleId: string;

  constructor(moduleId: string) {
    super(`A module with id "${moduleId}" is already registered.`);
    this.name = "DuplicateModuleError";
    this.moduleId = moduleId;
  }
}

export class ModuleRegistry<Context extends SystemContext = SystemContext> {
  private readonly modules = new Map<string, SystemModule<Context>>();

  register(module: SystemModule<Context>): void {
    if (this.modules.has(module.id)) {
      throw new DuplicateModuleError(module.id);
    }
    this.modules.set(module.id, module);
  }

  get(moduleId: string): SystemModule<Context> | undefined {
    return this.modules.get(moduleId);
  }

  unregister(moduleId: string): boolean {
    return this.modules.delete(moduleId);
  }

  list(): readonly SystemModule<Context>[] {
    return [...this.modules.values()];
  }
}
