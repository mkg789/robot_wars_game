export {
  createDefaultInstruction,
  compileVisualProgramToRoutine,
  doesRoutineMatchVisualProgram,
  duplicateInstruction,
  getVisualProgramSignature,
  invalidateStaleVisualProgramRoutine,
  insertInstruction,
  isCompiledVisualProgramRoutine,
  moveInstruction,
  removeInstruction,
  resetVisualProgramSession,
  runVisualProgramRoutine,
  stepOrResumeVisualProgram,
  stopVisualProgramRoutine,
  updateInstruction,
  validateVisualProgram,
  EMPTY_VISUAL_TRACE,
} from "./logic/programWorkspaceCompiler";
export {
  createEmptyVisualProgram,
  createStarterPresets,
  deleteSavedVisualProgram,
  loadSavedVisualPrograms,
  saveVisualProgram,
} from "./logic/programPersistence";
export { resolveRobotSensors } from "./logic/sensorResolver";
export { BUILTIN_CONTROL_ROUTINES } from "./data/builtInPrograms";
export type {
  InstructionCategory,
  ProgramInstruction,
  ProgramInstructionKind,
  ProgramValidationIssue,
  VisualProgramExecutionTrace,
  VisualRobotProgram,
} from "./types/programWorkspace.types";
export type {
  MotorChannelTarget,
  RobotControlApi,
  RobotControlRoutine,
  RobotProgramControllerState,
  RobotProgramStatus,
} from "./types/control.types";
export type {
  RobotSensorsSnapshot,
  SensorAvailabilityStatus,
  SensorDescriptor,
  SupportedSensorKind,
} from "./types/sensor.types";
