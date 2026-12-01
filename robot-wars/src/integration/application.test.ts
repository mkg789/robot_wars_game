import { describe, expect, it, vi } from "vitest";
import { createRobotWarsApplication } from "./application";

interface Events {
  "module.ready": { id: string };
}

describe("Robot Wars application composition", () => {
  it("composes the foundation and initializes a registered lightweight module", async () => {
    const context = {
      applicationName: "Robot Wars",
      environment: "test",
    } as const;
    const application = createRobotWarsApplication<typeof context, Events>(
      context
    );
    const initialize = vi.fn();
    const dispose = vi.fn();

    application.registerModule({ id: "example", initialize, dispose });
    await application.initialize();
    application.events.publish("module.ready", { id: "example" });
    await application.dispose();

    expect(initialize).toHaveBeenCalledWith(context);
    expect(dispose).toHaveBeenCalledOnce();
    expect(application.state).toBe("disposed");
    expect(application.listModules()).toHaveLength(1);
  });

  it("does not allow module changes after initialization starts", async () => {
    const application = createRobotWarsApplication({
      applicationName: "Robot Wars",
    });
    application.registerModule({
      id: "example",
      initialize: () => undefined,
      dispose: () => undefined,
    });
    await application.initialize();

    expect(() =>
      application.registerModule({
        id: "late",
        initialize: () => undefined,
        dispose: () => undefined,
      })
    ).toThrow("Cannot change registered modules");

    await application.dispose();
  });
});
