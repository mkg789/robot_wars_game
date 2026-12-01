import { describe, expect, it, vi } from "vitest";
import {
  ModuleLifecycle,
  ModuleLifecycleError,
} from "./moduleLifecycle";
import type { SystemContext, SystemModule } from "./systemContracts";

const context: SystemContext = { applicationName: "Robot Wars" };

function createModule(
  id: string,
  initialize: SystemModule["initialize"] = () => undefined,
  dispose: SystemModule["dispose"] = () => undefined
): SystemModule {
  return { id, initialize, dispose };
}

describe("ModuleLifecycle", () => {
  it("initializes in order and disposes in reverse order", async () => {
    const calls: string[] = [];
    const modules = [
      createModule("first", () => {
        calls.push("init:first");
      }, () => {
        calls.push("dispose:first");
      }),
      createModule("second", () => {
        calls.push("init:second");
      }, () => {
        calls.push("dispose:second");
      }),
    ];
    const lifecycle = new ModuleLifecycle(context);

    await lifecycle.initialize(modules);
    expect(lifecycle.state).toBe("initialized");
    await lifecycle.dispose();

    expect(calls).toEqual([
      "init:first",
      "init:second",
      "dispose:second",
      "dispose:first",
    ]);
    expect(lifecycle.state).toBe("disposed");
    await lifecycle.dispose();
  });

  it("rolls back attempted modules after initialization fails", async () => {
    const initializeFailure = new Error("initialization failed");
    const failingDispose = vi.fn();
    const lifecycle = new ModuleLifecycle(context);
    const modules = [
      createModule("first", () => undefined, () => undefined),
      createModule("second", () => {
        throw initializeFailure;
      }, failingDispose),
      createModule("third"),
    ];

    await expect(lifecycle.initialize(modules)).rejects.toMatchObject({
      name: "ModuleLifecycleError",
      operation: "initialize",
      moduleId: "second",
    });
    expect(failingDispose).toHaveBeenCalledOnce();
    expect(lifecycle.state).toBe("idle");
  });

  it("retains failed cleanup for a later dispose retry", async () => {
    const dispose = vi
      .fn<() => void | Promise<void>>()
      .mockRejectedValueOnce(new Error("temporary cleanup failure"))
      .mockResolvedValueOnce();
    const lifecycle = new ModuleLifecycle(context);
    await lifecycle.initialize([createModule("retryable", undefined, dispose)]);

    await expect(lifecycle.dispose()).rejects.toBeInstanceOf(
      ModuleLifecycleError
    );
    expect(lifecycle.state).toBe("failed");
    await lifecycle.dispose();
    expect(dispose).toHaveBeenCalledTimes(2);
    expect(lifecycle.state).toBe("disposed");
  });
});
