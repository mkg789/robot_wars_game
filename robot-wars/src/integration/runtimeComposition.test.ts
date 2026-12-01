import { describe, expect, it } from "vitest";
import { createRobotWarsApplication } from "./application";

describe("runtime application composition", () => {
  it("disposes a runtime with allocated resources even if the app was not initialized", async () => {
    const application = createRobotWarsApplication({
      applicationName: "Robot Wars",
    });
    const disposed: string[] = [];
    const runtime = application.createRuntime("arena-2", {
      mechanical: {
        prepare: () => undefined,
        validate: async () => ({ valid: true, diagnostics: [] }),
      },
      electrical: {
        validate: async () => ({ valid: true, diagnostics: [] }),
      },
      simulation: {
        compile: async () => "simulation-artifact",
        initialize: () => undefined,
        start: () => undefined,
        stop: () => undefined,
        dispose: () => {
          disposed.push("simulation");
        },
      },
      programming: {
        compile: async () => "program-artifact",
        initialize: () => undefined,
        execute: () => undefined,
        stop: () => undefined,
        dispose: () => {
          disposed.push("programming");
        },
      },
    });

    await runtime.prepare();
    await runtime.validate();
    await runtime.compile();
    await application.dispose();

    expect(runtime.state).toBe("disposed");
    expect(disposed).toEqual(["programming", "simulation"]);
  });

  it("creates a runtime as an application-managed module and disposes it with the app", async () => {
    const application = createRobotWarsApplication({
      applicationName: "Robot Wars",
    });
    const calls: string[] = [];
    const runtime = application.createRuntime("arena-1", {
      mechanical: {
        prepare: () => {
          calls.push("prepare");
        },
        validate: async () => ({ valid: true, diagnostics: [] }),
      },
      electrical: {
        validate: async () => ({ valid: true, diagnostics: [] }),
      },
      simulation: {
        compile: async () => "simulation-artifact",
        initialize: () => {
          calls.push("simulation-initialize");
        },
        start: () => undefined,
        stop: () => {
          calls.push("simulation-stop");
        },
        dispose: () => {
          calls.push("simulation-dispose");
        },
      },
      programming: {
        compile: async () => "program-artifact",
        initialize: () => {
          calls.push("program-initialize");
        },
        execute: () => undefined,
        stop: () => {
          calls.push("program-stop");
        },
        dispose: () => {
          calls.push("program-dispose");
        },
      },
    });

    expect(application.listModules()).toHaveLength(1);
    expect(() => application.unregisterModule("robot-runtime:arena-1")).toThrow(
      "Runtime-managed modules"
    );
    await application.initialize();
    expect((await runtime.prepare()).ok).toBe(true);
    expect((await runtime.validate()).ok).toBe(true);
    expect((await runtime.compile()).ok).toBe(true);
    expect((await runtime.initialize()).ok).toBe(true);
    await application.dispose();

    expect(runtime.state).toBe("disposed");
    expect(calls).toEqual([
      "prepare",
      "simulation-initialize",
      "program-initialize",
      "program-stop",
      "simulation-stop",
      "program-dispose",
      "simulation-dispose",
    ]);
  });
});
