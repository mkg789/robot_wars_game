import { describe, expect, it, vi } from "vitest";
import type { RobotControlRoutine } from "../features/robotics/roboticsApi";
import { buildCompiledCatalogueRobot } from "../features/simulation/logic/simulationScenarioTestHelpers";
import type { RobotProgramStatus } from "../features/programming/programmingApi";
import type { SimulationRobotConfig } from "../features/simulation/simulationApi";
import {
  createProgrammingRuntimeCapability,
  createSimulationRuntimeCapability,
  type ProgrammingRuntimeWorld,
  type SimulationRuntimeWorld,
} from "./robotRuntimeDomainAdapters";
import type { RuntimeRobotAssemblySnapshot } from "./robotRuntimeDomainCapabilities";
import type { SimulationLifecycleStatus } from "../features/simulation/simulationApi";

function createRoutine(): RobotControlRoutine {
  return {
    id: "test-routine",
    name: "Test routine",
    description: "Test routine",
    onTick: () => undefined,
  };
}

function createProgrammingWorld() {
  let programStatus: RobotProgramStatus = "idle";
  let lastError: string | null = null;
  const listeners = new Set<(status: SimulationLifecycleStatus) => void>();
  const notify = () => {
    for (const listener of listeners) listener("running");
  };
  const world: ProgrammingRuntimeWorld = {
    getControlState: () => ({ programStatus, lastError }),
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    setProgramRoutine: vi.fn(() => {
      programStatus = "idle";
    }),
    startProgram: vi.fn(() => {
      programStatus = "running";
      notify();
      return true;
    }),
    pauseProgram: vi.fn(() => {
      programStatus = "paused";
      notify();
      return true;
    }),
    resumeProgram: vi.fn(() => {
      programStatus = "running";
      notify();
      return true;
    }),
    stopProgram: vi.fn(() => {
      programStatus = "stopped";
      notify();
    }),
  };
  return {
    world,
    setProgramStatus: (status: RobotProgramStatus, error: string | null = null) => {
      programStatus = status;
      lastError = error;
      notify();
    },
  };
}

function createSimulationWorld(config: SimulationRobotConfig): SimulationRuntimeWorld {
  let status: SimulationLifecycleStatus = "ready";
  const listeners = new Set<(next: SimulationLifecycleStatus) => void>();
  const stopRobot = vi.fn();
  return {
    getRobotConfig: () => config,
    getLifecycleStatus: () => status,
    getLastError: () => null,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    start: () => {
      status = "running";
      for (const listener of listeners) listener(status);
    },
    stopRobot,
  };
}

const emptySnapshot: RuntimeRobotAssemblySnapshot = {
  parts: [],
  connections: [],
  electricalConnections: [],
  foundation: null,
  drivetrain: null,
};

describe("Robot Runtime domain adapters", () => {
  it("uses compiled simulation configuration and reports missing configuration", async () => {
    const world = createSimulationWorld(buildCompiledCatalogueRobot());
    const capability = createSimulationRuntimeCapability(
      world,
      () => emptySnapshot
    );

    await expect(capability.compile()).rejects.toThrow(
      "Assembly contains no components."
    );
  });

  it("binds simulation lifecycle operations to the existing simulation world", async () => {
    const world = createSimulationWorld(buildCompiledCatalogueRobot());
    const capability = createSimulationRuntimeCapability(
      world,
      () => emptySnapshot
    );

    await capability.initialize(world.getRobotConfig());
    await capability.start();
    expect(world.getLifecycleStatus()).toBe("running");
    await capability.stop();
    expect(world.stopRobot).toHaveBeenCalledOnce();
    await capability.dispose();
  });

  it("executes, pauses, resumes, stops, and surfaces program faults through the world", async () => {
    const { world, setProgramStatus } = createProgrammingWorld();
    const routine = createRoutine();
    const capability = createProgrammingRuntimeCapability(world, () => routine);

    expect(await capability.compile()).toBe(routine);
    await capability.initialize(routine);
    const execution = capability.execute();

    expect(world.startProgram).toHaveBeenCalledOnce();
    await capability.pause?.();
    expect(world.getControlState().programStatus).toBe("paused");
    await capability.resume?.();
    expect(world.getControlState().programStatus).toBe("running");
    setProgramStatus("completed");
    await expect(execution).resolves.toBeUndefined();

    const failedExecution = capability.execute();
    setProgramStatus("fault", "VM execution fault.");
    await expect(failedExecution).rejects.toThrow("VM execution fault.");
    await capability.stop();
    expect(world.stopProgram).toHaveBeenCalledOnce();
  });
});
