import { describe, expect, it, vi } from "vitest";
import { SystemBus, SystemEventDispatchError } from "./systemBus";

interface Events {
  "robot.started": { robotId: string };
}

describe("SystemBus", () => {
  it("publishes typed events to subscribers and supports cleanup", () => {
    const bus = new SystemBus<Events>();
    const listener = vi.fn();
    const unsubscribe = bus.subscribe("robot.started", listener);

    bus.publish("robot.started", { robotId: "robot-1" });
    unsubscribe();
    unsubscribe();
    bus.publish("robot.started", { robotId: "robot-2" });

    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({ robotId: "robot-1" });
  });

  it("continues notifying listeners and reports failures after dispatch", () => {
    const bus = new SystemBus<Events>();
    const failure = new Error("listener failed");
    const secondListener = vi.fn();
    bus.subscribe("robot.started", () => {
      throw failure;
    });
    bus.subscribe("robot.started", secondListener);

    expect(() =>
      bus.publish("robot.started", { robotId: "robot-1" })
    ).toThrow(SystemEventDispatchError);
    expect(secondListener).toHaveBeenCalledWith({ robotId: "robot-1" });
  });
});
