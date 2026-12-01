import { describe, expect, it, vi } from "vitest";
import type { RobotControlRoutine } from "../features/robotics/roboticsApi";
import { SIMULATION_ARENA_PRESETS, SimulationWorld } from "../features/simulation/simulationApi";
import { buildCompiledCatalogueRobot } from "../features/simulation/logic/simulationScenarioTestHelpers";
import { createRobotWarsApplication } from "./application";
import { createProgrammingRuntimeCapability } from "./robotRuntimeDomainAdapters";
import type { RobotRuntimeEvents, RuntimeValidationReport } from "./robotRuntimeContracts";

const validReport: RuntimeValidationReport = {
  valid: true,
  diagnostics: [],
};

describe("Robot Runtime application composition", () => {
  it("executes a prepared program in the composed SimulationWorld and disposes it", async () => {
    const world = new SimulationWorld({
      robotConfig: buildCompiledCatalogueRobot(),
      arena: SIMULATION_ARENA_PRESETS[0].arena,
    });
    const routine: RobotControlRoutine = {
      id: "complete-on-first-tick",
      name: "Complete on first tick",
      description: "Test-only routine",
      onTick: (_context, control) => control.completeProgram(),
    };
    const application = createRobotWarsApplication<
      { applicationName: string },
      RobotRuntimeEvents
    >({ applicationName: "Robot Wars" });
    const runtime = application.createRuntime("simulation-program", {
      mechanical: {
        prepare: () => undefined,
        validate: async () => validReport,
      },
      electrical: {
        validate: async () => validReport,
      },
      simulation: {
        compile: async () => world.getRobotConfig(),
        initialize: () => undefined,
        start: () => world.start(),
        stop: () => {
          world.stopRobot();
        },
        dispose: () => world.dispose(),
      },
      programming: createProgrammingRuntimeCapability(world, () => routine),
    });
    const completedEvents: unknown[] = [];
    runtime.events.subscribe("runtime.completed", (event) => {
      completedEvents.push(event);
    });

    await application.initialize();
    expect((await runtime.prepare()).ok).toBe(true);
    expect((await runtime.validate()).ok).toBe(true);
    expect((await runtime.compile()).ok).toBe(true);
    expect((await runtime.initialize()).ok).toBe(true);
    expect(world.getControlState().binding.canDrive).toBe(true);
    const execution = runtime.execute();
    await vi.waitFor(() => {
      expect(runtime.state).toBe("executing");
    });
    expect(world.getControlState().programStatus).toBe("running");
    world.stepFrame(0.05);

    expect(await execution).toEqual({
      ok: true,
      value: { status: "completed" },
    });
    expect(world.getControlState().programStatus).toBe("completed");
    expect(completedEvents).toHaveLength(1);

    await application.dispose();
    expect(application.state).toBe("disposed");
    expect(runtime.state).toBe("disposed");
  });
});
