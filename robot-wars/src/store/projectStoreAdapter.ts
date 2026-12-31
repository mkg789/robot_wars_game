import {
  parseAndValidateRobotProject,
  serializeRobotProject,
  stringifyRobotProject,
} from "../features/persistence/logic/projectSerialization";
import { loadSavedVisualPrograms } from "../features/programming/logic/programPersistence";
import type {
  ProjectLoadResult,
  RobotWarsProject,
} from "../features/persistence/types/project.types";
import type { MultirotorHoverTestSummary } from "../features/simulation/types/simulationMultirotor.types";
import { useRobotStore, type RobotStore } from "./robotStore";

function buildSerializeInput(
  state: RobotStore,
  latestFlightTest?: MultirotorHoverTestSummary | null
) {
  const savedPrograms = loadSavedVisualPrograms();
  return {
    projectName: state.projectName,
    createdAtIso: state.projectCreatedAtIso,
    stage: state.stage,
    foundationId: state.foundationId,
    foundation: state.foundation,
    parts: state.parts,
    connections: state.connections,
    electricalConnections: state.electricalConnections,
    drivetrain: state.drivetrain,
    hiddenPartIds: state.hiddenPartIds,
    selectedId: state.selectedId,
    selectedArenaId: state.selectedArenaId,
    ...(latestFlightTest ? { latestFlightTest } : {}),
    visualProgram: state.visualProgram,
    savedPrograms: savedPrograms.length > 0 ? savedPrograms : undefined,
  };
}

export function exportProjectFromStore(
  state: RobotStore = useRobotStore.getState(),
  latestFlightTest?: MultirotorHoverTestSummary | null
): RobotWarsProject {
  return serializeRobotProject(buildSerializeInput(state, latestFlightTest));
}

export function exportProjectJsonFromStore(
  state: RobotStore = useRobotStore.getState(),
  latestFlightTest?: MultirotorHoverTestSummary | null
): string {
  return stringifyRobotProject(buildSerializeInput(state, latestFlightTest));
}

export function importProjectIntoStore(
  rawJsonOrObject: string | unknown
): ProjectLoadResult {
  const parsed = parseAndValidateRobotProject(rawJsonOrObject);
  if (parsed.success && parsed.project) {
    useRobotStore.getState().loadProjectState(parsed);
  }
  return parsed;
}
