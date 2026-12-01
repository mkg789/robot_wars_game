import type { RobotControlRoutine } from "../features/robotics/roboticsApi";
import {
  compileSimulationConfig,
  type SimulationRobotConfig,
} from "../features/simulation/simulationApi";
import type {
  RobotProgramControllerState,
} from "../features/programming/programmingApi";
import type {
  SimulationLifecycleStatus,
  SimulationWorldListener,
} from "../features/simulation/simulationApi";
import type {
  RuntimeRobotAssemblySnapshot,
} from "./robotRuntimeDomainCapabilities";
import type {
  ProgrammingRuntimeContract,
  SimulationRuntimeContract,
} from "./robotRuntimeContracts";

export interface SimulationRuntimeWorld {
  getRobotConfig(): SimulationRobotConfig;
  getLifecycleStatus(): SimulationLifecycleStatus;
  getLastError(): string | null;
  subscribe(listener: SimulationWorldListener): () => void;
  start(): void;
  stopRobot(): unknown;
}

export interface ProgrammingRuntimeWorld {
  getControlState(): Pick<RobotProgramControllerState, "programStatus" | "lastError">;
  subscribe(listener: SimulationWorldListener): () => void;
  setProgramRoutine(routine: RobotControlRoutine | null): void;
  startProgram(): boolean;
  pauseProgram(): boolean;
  resumeProgram(): boolean;
  stopProgram(): void;
}

export function createSimulationRuntimeCapability(
  world: SimulationRuntimeWorld,
  getSnapshot: () => RuntimeRobotAssemblySnapshot
): SimulationRuntimeContract<SimulationRobotConfig> {
  let unsubscribe: (() => void) | undefined;
  let observedStatus = world.getLifecycleStatus();

  return {
    compile: async () => {
      const result = compileSimulationConfig(getSnapshot());
      if (!result.success || !result.config) {
        throw new Error(
          result.errors.length > 0
            ? result.errors.join("; ")
            : "Simulation configuration compilation failed."
        );
      }
      return result.config;
    },
    initialize: async (compilation) => {
      if (!sameSimulationConfig(compilation, world.getRobotConfig())) {
        throw new Error(
          "The active simulation world does not match the compiled robot configuration."
        );
      }
      if (!unsubscribe) {
        unsubscribe = world.subscribe((status) => {
          observedStatus = status;
        });
      }
    },
    start: async () => {
      if (observedStatus === "error") {
        throw new Error(world.getLastError() ?? "The simulation is in an error state.");
      }
      world.start();
      observedStatus = world.getLifecycleStatus();
      if (observedStatus === "error") {
        throw new Error(world.getLastError() ?? "The simulation failed to start.");
      }
    },
    stop: async () => {
      world.stopRobot();
      if (world.getLifecycleStatus() === "error") {
        throw new Error(world.getLastError() ?? "The simulation failed while stopping.");
      }
    },
    dispose: async () => {
      unsubscribe?.();
      unsubscribe = undefined;
    },
  };
}

export function createProgrammingRuntimeCapability(
  world: ProgrammingRuntimeWorld,
  compileRoutine: () => RobotControlRoutine
): ProgrammingRuntimeContract<RobotControlRoutine> {
  return {
    compile: async () => compileRoutine(),
    initialize: async (routine) => {
      world.setProgramRoutine(routine);
    },
    execute: async () =>
      new Promise<void>((resolve, reject) => {
        let unsubscribe: () => void = () => {};
        let stopPolling: () => void = () => {};
        let settled = false;
        const finish = (error?: Error) => {
          if (settled) return;
          settled = true;
          unsubscribe();
          stopPolling();
          if (error) reject(error);
          else resolve();
        };
        const inspect = () => {
          const state = world.getControlState();
          if (state.programStatus === "completed") {
            finish();
          } else if (state.programStatus === "stopped") {
            finish(new Error("Program execution was stopped outside runtime control."));
          } else if (state.programStatus === "fault") {
            finish(new Error(state.lastError ?? "Program execution failed."));
          } else if (state.programStatus === "idle") {
            finish(new Error("Program execution returned to idle unexpectedly."));
          }
        };

        unsubscribe = world.subscribe(inspect);
        const pollHandle = setInterval(inspect, 16);
        stopPolling = () => clearInterval(pollHandle);
        try {
          if (!world.startProgram()) {
            const state = world.getControlState();
            finish(
              new Error(state.lastError ?? "The program could not be started.")
            );
            return;
          }
          inspect();
        } catch (error) {
          finish(
            error instanceof Error ? error : new Error(String(error))
          );
        }
      }),
    pause: async () => {
      if (!world.pauseProgram()) {
        throw new Error("The active program cannot be paused in its current state.");
      }
    },
    resume: async () => {
      if (!world.resumeProgram()) {
        throw new Error("The active program cannot be resumed in its current state.");
      }
    },
    stop: async () => {
      world.stopProgram();
    },
    dispose: async () => {
      const status = world.getControlState().programStatus;
      if (status === "running" || status === "paused") {
        world.stopProgram();
      }
    },
  };
}

function sameSimulationConfig(
  left: SimulationRobotConfig,
  right: SimulationRobotConfig
): boolean {
  return JSON.stringify(left) === JSON.stringify(right);
}
