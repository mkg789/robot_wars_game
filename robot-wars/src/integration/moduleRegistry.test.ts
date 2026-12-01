import { describe, expect, it } from "vitest";
import { DuplicateModuleError, ModuleRegistry } from "./moduleRegistry";
import type { SystemModule } from "./systemContracts";

function createModule(id: string): SystemModule {
  return {
    id,
    initialize: () => undefined,
    dispose: () => undefined,
  };
}

describe("ModuleRegistry", () => {
  it("registers, retrieves, lists, and unregisters modules", () => {
    const registry = new ModuleRegistry();
    const module = createModule("example");

    registry.register(module);

    expect(registry.get("example")).toBe(module);
    expect(registry.list()).toEqual([module]);
    expect(registry.unregister("example")).toBe(true);
    expect(registry.get("example")).toBeUndefined();
    expect(registry.unregister("example")).toBe(false);
  });

  it("rejects duplicate module ids", () => {
    const registry = new ModuleRegistry();
    registry.register(createModule("example"));

    expect(() => registry.register(createModule("example"))).toThrow(
      DuplicateModuleError
    );
  });
});
