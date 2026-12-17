import type {
  ClosedLoopMotionState,
  RobotControlApi,
  RobotControlRoutine,
  RobotProgramStepContext,
  WaypointNavigationState,
} from "../types/control.types";
import type { SimulationWorld } from "../../simulation/logic/simulationWorld";
import type { SensorDescriptor } from "../types/sensor.types";
import type {
  IfRoboticsConditionInstruction,
  IfUltrasonicInstruction,
  ProgramInstruction,
  ProgramInstructionKind,
  ProgramTraceHistoryEntry,
  ProgramValidationIssue,
  RoboticsBranchCondition,
  TraceSensorStatus,
  VisualProgramExecutionTrace,
  VisualRobotProgram,
} from "../types/programWorkspace.types";

export const EMPTY_VISUAL_TRACE: VisualProgramExecutionTrace = Object.freeze({
  activeInstructionId: null,
  completedInstructionIds: [],
  skippedInstructionIds: [],
  failedInstructionId: null,
  repeatProgressById: {},
  lastSensorSummary: null,
  lastSensorStatus: null,
  lastBranchOutcome: null,
  statusMessage: null,
  errorMessage: null,
  history: [],
});

let idCounter = 0;
export function nextInstructionId(prefix = "instr"): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function createDefaultInstruction(
  kind: ProgramInstructionKind
): ProgramInstruction {
  const id = nextInstructionId(kind);
  switch (kind) {
    case "drive":
      return { id, kind: "drive", direction: "forward", power: 0.6, durationSeconds: 1.5 };
    case "turn":
      return { id, kind: "turn", direction: "right", power: 0.5, durationSeconds: 0.8 };
    case "set-motors":
      return { id, kind: "set-motors", leftPower: 0.5, rightPower: 0.5 };
    case "stop":
      return { id, kind: "stop", target: "robot" };
    case "wait":
      return { id, kind: "wait", durationSeconds: 1.0 };
    case "read-ultrasonic":
      return { id, kind: "read-ultrasonic" };
    case "if-ultrasonic":
      return {
        id,
        kind: "if-ultrasonic",
        operator: "below",
        thresholdMeters: 0.9,
        thenInstructions: [
          {
            id: nextInstructionId("stop"),
            kind: "stop",
            target: "robot",
          },
        ],
        elseInstructions: [],
      };
    case "repeat":
      return {
        id,
        kind: "repeat",
        count: 3,
        bodyInstructions: [
          {
            id: nextInstructionId("drive"),
            kind: "drive",
            direction: "forward",
            power: 0.5,
            durationSeconds: 1.0,
          },
        ],
      };
    case "set-twist-velocity":
      return {
        id,
        kind: "set-twist-velocity",
        linearVelocityMps: 0.6,
        angularVelocityRadPerSec: 0,
      };
    case "track-velocity":
      return {
        id,
        kind: "track-velocity",
        linearVelocityMps: 0.6,
        angularVelocityRadPerSec: 0,
        durationSeconds: 1.5,
      };
    case "drive-distance":
      return {
        id,
        kind: "drive-distance",
        distanceMeters: 1.0,
        maxLinearSpeedMps: 0.9,
        timeoutSeconds: 10,
      };
    case "turn-to-heading":
      return {
        id,
        kind: "turn-to-heading",
        targetHeadingDegrees: 90,
        maxAngularSpeedRadPerSec: 2.5,
        timeoutSeconds: 8,
      };
    case "turn-by-angle":
      return {
        id,
        kind: "turn-by-angle",
        deltaAngleDegrees: 90,
        maxAngularSpeedRadPerSec: 2.5,
        timeoutSeconds: 8,
      };
    case "navigate-waypoint":
      return {
        id,
        kind: "navigate-waypoint",
        xMeters: 1.2,
        zMeters: 0,
        acceptanceRadiusMeters: 0.15,
        maxLinearSpeedMps: 0.85,
        timeoutSeconds: 20,
      };
    case "navigate-waypoints":
      return {
        id,
        kind: "navigate-waypoints",
        waypoints: [
          { xMeters: 1.0, zMeters: 0, label: "WP-1" },
          { xMeters: 1.0, zMeters: 0.8, label: "WP-2" },
        ],
        acceptanceRadiusMeters: 0.15,
        maxLinearSpeedMps: 0.85,
        timeoutSeconds: 25,
      };
    case "configure-obstacle-avoidance":
      return {
        id,
        kind: "configure-obstacle-avoidance",
        enabled: true,
        safetyDistanceMeters: 0.5,
        slowdownDistanceMeters: 1.0,
        detectionDistanceMeters: 1.6,
        maxAvoidanceAttempts: 3,
      };
    case "cancel-motion":
      return {
        id,
        kind: "cancel-motion",
      };
    case "if-robotics-condition":
      return {
        id,
        kind: "if-robotics-condition",
        condition: "obstacle-detected",
        thenInstructions: [
          {
            id: nextInstructionId("cancel-motion"),
            kind: "cancel-motion",
          },
        ],
        elseInstructions: [],
      };
  }
}

type ConditionalInstruction =
  | IfUltrasonicInstruction
  | IfRoboticsConditionInstruction;

function isConditionalInstruction(
  instr: ProgramInstruction
): instr is ConditionalInstruction {
  return (
    instr.kind === "if-ultrasonic" ||
    instr.kind === "if-robotics-condition"
  );
}

function cloneWithFreshIds(instr: ProgramInstruction): ProgramInstruction {
  const freshId = nextInstructionId(instr.kind);
  if (isConditionalInstruction(instr)) {
    return {
      ...instr,
      id: freshId,
      thenInstructions: instr.thenInstructions.map(cloneWithFreshIds),
      elseInstructions: instr.elseInstructions.map(cloneWithFreshIds),
    };
  }
  if (instr.kind === "repeat") {
    return {
      ...instr,
      id: freshId,
      bodyInstructions: instr.bodyInstructions.map(cloneWithFreshIds),
    };
  }
  if (instr.kind === "navigate-waypoints") {
    return {
      ...instr,
      id: freshId,
      waypoints: instr.waypoints.map((wp) => ({ ...wp })),
    };
  }
  return { ...instr, id: freshId };
}

export function insertInstruction(
  instructions: readonly ProgramInstruction[],
  instruction: ProgramInstruction,
  index?: number
): ProgramInstruction[] {
  const next = [...instructions];
  if (index === undefined || index < 0 || index > next.length) {
    next.push(instruction);
  } else {
    next.splice(index, 0, instruction);
  }
  return next;
}

export function removeInstruction(
  instructions: readonly ProgramInstruction[],
  id: string
): ProgramInstruction[] {
  return instructions
    .filter((item) => item.id !== id)
    .map((item) => {
      if (isConditionalInstruction(item)) {
        return {
          ...item,
          thenInstructions: removeInstruction(item.thenInstructions, id),
          elseInstructions: removeInstruction(item.elseInstructions, id),
        };
      }
      if (item.kind === "repeat") {
        return {
          ...item,
          bodyInstructions: removeInstruction(item.bodyInstructions, id),
        };
      }
      return item;
    });
}

export function duplicateInstruction(
  instructions: readonly ProgramInstruction[],
  id: string
): ProgramInstruction[] {
  const next: ProgramInstruction[] = [];
  for (const item of instructions) {
    if (item.id === id) {
      next.push(item, cloneWithFreshIds(item));
      continue;
    }
    if (isConditionalInstruction(item)) {
      next.push({
        ...item,
        thenInstructions: duplicateInstruction(item.thenInstructions, id),
        elseInstructions: duplicateInstruction(item.elseInstructions, id),
      });
    } else if (item.kind === "repeat") {
      next.push({
        ...item,
        bodyInstructions: duplicateInstruction(item.bodyInstructions, id),
      });
    } else {
      next.push(item);
    }
  }
  return next;
}

export function moveInstruction(
  instructions: readonly ProgramInstruction[],
  id: string,
  direction: "up" | "down"
): ProgramInstruction[] {
  const idx = instructions.findIndex((i) => i.id === id);
  if (idx !== -1) {
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (swapIdx < 0 || swapIdx >= instructions.length) return [...instructions];
    const next = [...instructions];
    [next[idx], next[swapIdx]] = [next[swapIdx], next[idx]];
    return next;
  }

  return instructions.map((item) => {
    if (isConditionalInstruction(item)) {
      return {
        ...item,
        thenInstructions: moveInstruction(item.thenInstructions, id, direction),
        elseInstructions: moveInstruction(item.elseInstructions, id, direction),
      };
    }
    if (item.kind === "repeat") {
      return {
        ...item,
        bodyInstructions: moveInstruction(item.bodyInstructions, id, direction),
      };
    }
    return item;
  });
}

export function updateInstruction(
  instructions: readonly ProgramInstruction[],
  id: string,
  updater: (current: ProgramInstruction) => ProgramInstruction
): ProgramInstruction[] {
  return instructions.map((item) => {
    if (item.id === id) {
      return updater(item);
    }
    if (isConditionalInstruction(item)) {
      return {
        ...item,
        thenInstructions: updateInstruction(item.thenInstructions, id, updater),
        elseInstructions: updateInstruction(item.elseInstructions, id, updater),
      };
    }
    if (item.kind === "repeat") {
      return {
        ...item,
        bodyInstructions: updateInstruction(item.bodyInstructions, id, updater),
      };
    }
    return item;
  });
}

export function validateVisualProgram(
  program: VisualRobotProgram,
  installedSensors?: readonly SensorDescriptor[]
): readonly ProgramValidationIssue[] {
  const issues: ProgramValidationIssue[] = [];

  if (program.instructions.length === 0) {
    issues.push({
      severity: "warning",
      message: "Routine has no instructions yet.",
    });
    return issues;
  }

  const readyUltrasonic = installedSensors?.some(
    (s) =>
      (s.sensorKind === "ultrasonic" || s.sensorKind === "tof-distance") &&
      s.availability === "ready"
  );
  const anyUltrasonicInstalled = installedSensors?.some(
    (s) => s.sensorKind === "ultrasonic" || s.sensorKind === "tof-distance"
  );

  const anyEncoderInstalled = installedSensors?.some(
    (s) => s.sensorKind === "encoder"
  );
  const readyEncoder = installedSensors?.some(
    (s) => s.sensorKind === "encoder" && s.availability === "ready"
  );

  const checkOptionalPositive = (
    val: number | undefined,
    instrId: string,
    label: string
  ) => {
    if (val !== undefined && (!Number.isFinite(val) || val <= 0)) {
      issues.push({
        severity: "error",
        instructionId: instrId,
        message: `${label} must be positive and finite.`,
      });
    }
  };

  const inspectList = (list: readonly ProgramInstruction[]) => {
    for (const instr of list) {
      switch (instr.kind) {
        case "drive":
        case "turn":
          if (!Number.isFinite(instr.durationSeconds) || instr.durationSeconds <= 0) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: `${instr.kind === "drive" ? "Drive" : "Turn"} duration must be greater than 0 seconds.`,
            });
          }
          if (!Number.isFinite(instr.power) || Math.abs(instr.power) > 1) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Motor power outside [-1, 1] will be clamped cleanly.",
            });
          }
          break;
        case "wait":
          if (!Number.isFinite(instr.durationSeconds) || instr.durationSeconds <= 0) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Wait duration must be greater than 0 seconds.",
            });
          }
          break;
        case "set-motors":
          if (
            !Number.isFinite(instr.leftPower) ||
            !Number.isFinite(instr.rightPower)
          ) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Set Motors power values must be finite numbers.",
            });
          } else if (
            Math.abs(instr.leftPower) > 1 ||
            Math.abs(instr.rightPower) > 1
          ) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Set Motors power outside [-1, 1] will be clamped cleanly.",
            });
          }
          break;
        case "read-ultrasonic":
        case "if-ultrasonic":
          if (installedSensors) {
            const boundSensor = instr.sensorId
              ? installedSensors.find((s) => s.sensorId === instr.sensorId)
              : undefined;
            if (instr.sensorId && !boundSensor) {
              issues.push({
                severity: "warning",
                instructionId: instr.id,
                message: `Selected distance sensor "${instr.sensorId}" is no longer installed.`,
              });
            } else if (
              instr.sensorId &&
              boundSensor &&
              boundSensor.availability !== "ready"
            ) {
              issues.push({
                severity: "warning",
                instructionId: instr.id,
                message: `Selected distance sensor "${boundSensor.name}" is unpowered or faulted.`,
              });
            } else if (!anyUltrasonicInstalled) {
              issues.push({
                severity: "warning",
                instructionId: instr.id,
                message: "No ultrasonic distance sensor installed on robot.",
              });
            } else if (!readyUltrasonic) {
              issues.push({
                severity: "warning",
                instructionId: instr.id,
                message: "Ultrasonic sensor is currently unpowered or faulted.",
              });
            }
          }
          if (instr.kind === "if-ultrasonic") {
            if (!Number.isFinite(instr.thresholdMeters) || instr.thresholdMeters <= 0) {
              issues.push({
                severity: "error",
                instructionId: instr.id,
                message: "Distance threshold must be a positive finite distance (m).",
              });
            }
            if (
              instr.thenInstructions.length === 0 &&
              instr.elseInstructions.length === 0
            ) {
              issues.push({
                severity: "warning",
                instructionId: instr.id,
                message: "Conditional block has empty Then and Else branches.",
              });
            }
            inspectList(instr.thenInstructions);
            inspectList(instr.elseInstructions);
          }
          break;
        case "repeat":
          if (
            !Number.isFinite(instr.count) ||
            !Number.isInteger(instr.count) ||
            instr.count < 1 ||
            instr.count > 50
          ) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Repeat count must be a whole number between 1 and 50.",
            });
          }
          if (instr.bodyInstructions.length === 0) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Repeat block body is empty.",
            });
          }
          inspectList(instr.bodyInstructions);
          break;
        case "set-twist-velocity":
          if (
            !Number.isFinite(instr.linearVelocityMps) ||
            !Number.isFinite(instr.angularVelocityRadPerSec)
          ) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Twist velocity targets must be finite.",
            });
          }
          break;
        case "track-velocity":
          if (
            !Number.isFinite(instr.linearVelocityMps) ||
            !Number.isFinite(instr.angularVelocityRadPerSec)
          ) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Track velocity targets must be finite.",
            });
          }
          checkOptionalPositive(instr.durationSeconds, instr.id, "Track velocity duration");
          if (installedSensors && (!anyEncoderInstalled || !readyEncoder)) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Closed-loop velocity tracking requires active wheel encoders.",
            });
          }
          break;
        case "drive-distance":
          if (!Number.isFinite(instr.distanceMeters)) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Drive distance target must be finite.",
            });
          }
          checkOptionalPositive(instr.maxLinearSpeedMps, instr.id, "Max linear speed");
          checkOptionalPositive(instr.timeoutSeconds, instr.id, "Motion timeout");
          if (installedSensors && (!anyEncoderInstalled || !readyEncoder)) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Drive Distance requires ready wheel encoders for odometry.",
            });
          }
          break;
        case "turn-to-heading":
          if (!Number.isFinite(instr.targetHeadingDegrees)) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Target heading (deg) must be finite.",
            });
          }
          checkOptionalPositive(instr.maxAngularSpeedRadPerSec, instr.id, "Max angular speed");
          checkOptionalPositive(instr.timeoutSeconds, instr.id, "Turn timeout");
          if (installedSensors && (!anyEncoderInstalled || !readyEncoder)) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Turn To Heading requires ready wheel encoders for odometry.",
            });
          }
          break;
        case "turn-by-angle":
          if (!Number.isFinite(instr.deltaAngleDegrees)) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Relative turn angle (deg) must be finite.",
            });
          }
          checkOptionalPositive(instr.maxAngularSpeedRadPerSec, instr.id, "Max angular speed");
          checkOptionalPositive(instr.timeoutSeconds, instr.id, "Turn timeout");
          if (installedSensors && (!anyEncoderInstalled || !readyEncoder)) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Turn By Angle requires ready wheel encoders for odometry.",
            });
          }
          break;
        case "navigate-waypoint":
          if (!Number.isFinite(instr.xMeters) || !Number.isFinite(instr.zMeters)) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Waypoint X/Z coordinates must be finite.",
            });
          }
          checkOptionalPositive(instr.acceptanceRadiusMeters, instr.id, "Acceptance radius");
          checkOptionalPositive(instr.maxLinearSpeedMps, instr.id, "Max linear speed");
          checkOptionalPositive(instr.timeoutSeconds, instr.id, "Navigation timeout");
          if (installedSensors && (!anyEncoderInstalled || !readyEncoder)) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Waypoint Navigation requires ready wheel encoders for odometry.",
            });
          }
          break;
        case "navigate-waypoints":
          if (instr.waypoints.length === 0) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Waypoint route must include at least 1 waypoint.",
            });
          }
          instr.waypoints.forEach((wp, wpIdx) => {
            if (!Number.isFinite(wp.xMeters) || !Number.isFinite(wp.zMeters)) {
              issues.push({
                severity: "error",
                instructionId: instr.id,
                message: `Waypoint #${wpIdx + 1} X/Z coordinates must be finite.`,
              });
            }
          });
          checkOptionalPositive(instr.acceptanceRadiusMeters, instr.id, "Acceptance radius");
          checkOptionalPositive(instr.maxLinearSpeedMps, instr.id, "Max linear speed");
          checkOptionalPositive(instr.timeoutSeconds, instr.id, "Navigation timeout");
          if (installedSensors && (!anyEncoderInstalled || !readyEncoder)) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Waypoint Route requires ready wheel encoders for odometry.",
            });
          }
          break;
        case "configure-obstacle-avoidance": {
          checkOptionalPositive(instr.safetyDistanceMeters, instr.id, "Safety distance");
          checkOptionalPositive(instr.slowdownDistanceMeters, instr.id, "Slowdown distance");
          checkOptionalPositive(instr.detectionDistanceMeters, instr.id, "Detection distance");
          if (
            instr.maxAvoidanceAttempts !== undefined &&
            (!Number.isFinite(instr.maxAvoidanceAttempts) ||
              !Number.isInteger(instr.maxAvoidanceAttempts) ||
              instr.maxAvoidanceAttempts <= 0)
          ) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Max avoidance attempts must be a positive whole number.",
            });
          }
          if (
            instr.safetyDistanceMeters !== undefined &&
            instr.slowdownDistanceMeters !== undefined &&
            instr.slowdownDistanceMeters <= instr.safetyDistanceMeters
          ) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Slowdown distance must be greater than safety distance.",
            });
          }
          if (
            instr.slowdownDistanceMeters !== undefined &&
            instr.detectionDistanceMeters !== undefined &&
            instr.detectionDistanceMeters < instr.slowdownDistanceMeters
          ) {
            issues.push({
              severity: "error",
              instructionId: instr.id,
              message: "Detection distance must be >= slowdown distance.",
            });
          }
          if (instr.enabled && installedSensors && (!anyUltrasonicInstalled || !readyUltrasonic)) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Obstacle avoidance requires a ready Ultrasonic or ToF sensor.",
            });
          }
          break;
        }
        case "cancel-motion":
          break;
        case "if-robotics-condition":
          if (
            (instr.condition === "obstacle-detected" ||
              instr.condition === "obstacle-blocked") &&
            installedSensors &&
            (!anyUltrasonicInstalled || !readyUltrasonic)
          ) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: `Condition "${instr.condition}" requires a ready Ultrasonic or ToF sensor.`,
            });
          }
          if (
            instr.thenInstructions.length === 0 &&
            instr.elseInstructions.length === 0
          ) {
            issues.push({
              severity: "warning",
              instructionId: instr.id,
              message: "Robotics condition block has empty Then and Else branches.",
            });
          }
          inspectList(instr.thenInstructions);
          inspectList(instr.elseInstructions);
          break;
      }
    }
  };

  inspectList(program.instructions);
  return issues;
}

interface ExecutionFrame {
  readonly list: readonly ProgramInstruction[];
  index: number;
  repeatOwnerId?: string;
  totalRepeats?: number;
  remainingRepeats?: number;
}

const MAX_TRACE_HISTORY = 40;

const compiledVisualProgramSignatures = new WeakMap<RobotControlRoutine, string>();

/**
 * Produces a canonical structural signature for a VisualRobotProgram's executable content
 * (`id` and `instructions`), ignoring display-only metadata like `name` or `updatedAtIso`.
 */
export function getVisualProgramSignature(program: VisualRobotProgram): string {
  return JSON.stringify({
    id: program.id,
    instructions: program.instructions,
  });
}

export function isCompiledVisualProgramRoutine(
  routine: RobotControlRoutine | null | undefined
): boolean {
  return Boolean(routine && compiledVisualProgramSignatures.has(routine));
}

export function doesRoutineMatchVisualProgram(
  routine: RobotControlRoutine | null | undefined,
  program: VisualRobotProgram
): boolean {
  if (!routine) return false;
  const sig = compiledVisualProgramSignatures.get(routine);
  return sig !== undefined && sig === getVisualProgramSignature(program);
}

/** Runs `program` from the beginning after compiling a fresh routine into `world`. */
export function runVisualProgramRoutine(
  world: SimulationWorld,
  program: VisualRobotProgram,
  onTrace?: (trace: VisualProgramExecutionTrace) => void
): boolean {
  const routine = compileVisualProgramToRoutine(program, onTrace);
  world.setProgramRoutine(routine);
  return world.startProgram();
}

/**
 * Steps the active compiled routine once. Reuses existing VM state if `world` already holds
 * a non-idle routine matching `program` (e.g. after switching views and returning).
 */
export function stepOrResumeVisualProgram(
  world: SimulationWorld,
  program: VisualRobotProgram,
  onTrace?: (trace: VisualProgramExecutionTrace) => void
) {
  const activeRoutine = world.getActiveRoutine();
  const status = world.getControlState().programStatus;
  if (!doesRoutineMatchVisualProgram(activeRoutine, program) || status === "idle") {
    const routine = compileVisualProgramToRoutine(program, onTrace);
    world.setProgramRoutine(routine);
  }
  return world.stepProgram();
}

/** Stops the active program on `world` while preserving its execution trace snapshot. */
export function stopVisualProgramRoutine(
  world: SimulationWorld,
  onTrace?: (trace: VisualProgramExecutionTrace) => void
): void {
  world.stopProgram();
  const updatedTrace = world.getControlState().executionTrace;
  if (updatedTrace) {
    onTrace?.(updatedTrace);
  }
}

/** Resets `world` simulation state and clears visual execution trace cleanly. */
export function resetVisualProgramSession(
  world: SimulationWorld,
  onTrace?: (trace: VisualProgramExecutionTrace) => void
): void {
  world.reset();
  onTrace?.(EMPTY_VISUAL_TRACE);
}

/**
 * Invalidates the active compiled visual routine on `world` whenever its executable source
 * (`id` / `instructions`) no longer matches `program`.
 */
export function invalidateStaleVisualProgramRoutine(
  world: SimulationWorld,
  program: VisualRobotProgram,
  onTrace?: (trace: VisualProgramExecutionTrace) => void
): boolean {
  const activeRoutine = world.getActiveRoutine();
  if (
    isCompiledVisualProgramRoutine(activeRoutine) &&
    !doesRoutineMatchVisualProgram(activeRoutine, program)
  ) {
    world.setProgramRoutine(null);
    onTrace?.(EMPTY_VISUAL_TRACE);
    return true;
  }
  return false;
}

function formatInstructionTitle(instr: ProgramInstruction): string {
  switch (instr.kind) {
    case "drive":
      return `Drive ${instr.direction}`;
    case "turn":
      return `Turn ${instr.direction}`;
    case "set-motors":
      return "Set Motors";
    case "stop":
      return `Stop (${instr.target})`;
    case "wait":
      return "Wait";
    case "read-ultrasonic":
      return "Read Ultrasonic";
    case "if-ultrasonic":
      return "If Ultrasonic";
    case "repeat":
      return "Repeat Loop";
    case "set-twist-velocity":
      return "Set Twist Velocity";
    case "track-velocity":
      return "Track Target Velocity";
    case "drive-distance":
      return "Drive Distance";
    case "turn-to-heading":
      return "Turn To Heading";
    case "turn-by-angle":
      return "Turn By Angle";
    case "navigate-waypoint":
      return "Navigate Waypoint";
    case "navigate-waypoints":
      return "Navigate Route";
    case "configure-obstacle-avoidance":
      return "Obstacle Avoidance";
    case "cancel-motion":
      return "Cancel Motion / Nav";
    case "if-robotics-condition":
      return `If ${instr.condition}`;
  }
}

function formatInstructionParams(instr: ProgramInstruction): string {
  switch (instr.kind) {
    case "drive":
    case "turn":
      return `pwr=${instr.power.toFixed(2)}, ${instr.durationSeconds.toFixed(2)}s`;
    case "set-motors":
      return `L=${instr.leftPower.toFixed(2)}, R=${instr.rightPower.toFixed(2)}`;
    case "stop":
      return instr.target;
    case "wait":
      return `${instr.durationSeconds.toFixed(2)}s`;
    case "read-ultrasonic":
      return instr.sensorId ?? "default";
    case "if-ultrasonic":
      return `${instr.operator} ${instr.thresholdMeters.toFixed(2)}m`;
    case "repeat":
      return `×${instr.count}`;
    case "set-twist-velocity":
      return `v=${instr.linearVelocityMps.toFixed(2)} m/s, ω=${instr.angularVelocityRadPerSec.toFixed(2)} rad/s`;
    case "track-velocity":
      return `v=${instr.linearVelocityMps.toFixed(2)}, ω=${instr.angularVelocityRadPerSec.toFixed(2)}, ${instr.durationSeconds.toFixed(2)}s`;
    case "drive-distance":
      return `d=${instr.distanceMeters.toFixed(2)}m`;
    case "turn-to-heading":
      return `θ=${instr.targetHeadingDegrees.toFixed(1)}°`;
    case "turn-by-angle":
      return `Δθ=${instr.deltaAngleDegrees.toFixed(1)}°`;
    case "navigate-waypoint":
      return `(${instr.xMeters.toFixed(2)}, ${instr.zMeters.toFixed(2)})`;
    case "navigate-waypoints":
      return `${instr.waypoints.length} waypoints`;
    case "configure-obstacle-avoidance":
      return instr.enabled ? "enabled" : "disabled";
    case "cancel-motion":
      return "stop & cancel";
    case "if-robotics-condition":
      return instr.condition;
  }
}

function collectNestedIds(list: readonly ProgramInstruction[]): string[] {
  const out: string[] = [];
  for (const item of list) {
    out.push(item.id);
    if (isConditionalInstruction(item)) {
      out.push(...collectNestedIds(item.thenInstructions));
      out.push(...collectNestedIds(item.elseInstructions));
    } else if (item.kind === "repeat") {
      out.push(...collectNestedIds(item.bodyInstructions));
    }
  }
  return out;
}

/**
 * Compiles a VisualRobotProgram into a deterministic RobotControlRoutine
 * compatible with RobotControlController and SimulationWorld fixed-timestep physics.
 */
export function compileVisualProgramToRoutine(
  program: VisualRobotProgram,
  onTrace?: (trace: VisualProgramExecutionTrace) => void
): RobotControlRoutine {
  let stack: ExecutionFrame[] = [];
  let activeTimerRemaining = 0;
  let activeTimedId: string | null = null;
  let activeTimedInstr: ProgramInstruction | null = null;
  let activeTimedMotors: { readonly left: number; readonly right: number } | null = null;
  let activeAsyncInstr: ProgramInstruction | null = null;
  let completedIds: string[] = [];
  let skippedIds: string[] = [];
  let repeatProgressById: Record<
    string,
    { readonly currentIteration: number; readonly totalIterations: number }
  > = {};
  let lastSensorSummary: string | null = null;
  let lastSensorStatus: TraceSensorStatus | null = null;
  let lastBranchOutcome: string | null = null;
  let history: ProgramTraceHistoryEntry[] = [];
  let traceCounter = 0;
  let currentLeft = 0;
  let currentRight = 0;
  let latestTimestamp = 0;

  const pushHistory = (entry: Omit<ProgramTraceHistoryEntry, "id">) => {
    traceCounter += 1;
    history = [
      ...history.slice(-(MAX_TRACE_HISTORY - 1)),
      { ...entry, id: `trace-${traceCounter}` },
    ];
  };

  const emitTrace = (
    api: RobotControlApi | null,
    activeInstructionId: string | null,
    statusMessage: string | null
  ) => {
    const snapshot: VisualProgramExecutionTrace = {
      activeInstructionId,
      completedInstructionIds: [...completedIds],
      skippedInstructionIds: [...skippedIds],
      failedInstructionId: null,
      repeatProgressById: { ...repeatProgressById },
      lastSensorSummary,
      lastSensorStatus,
      lastBranchOutcome,
      statusMessage,
      errorMessage: null,
      history: [...history],
    };
    onTrace?.(snapshot);
    api?.reportExecutionTrace?.(snapshot);
  };

  const resetVm = () => {
    stack =
      program.instructions.length > 0
        ? [{ list: program.instructions, index: 0 }]
        : [];
    activeTimerRemaining = 0;
    activeTimedId = null;
    activeTimedInstr = null;
    activeTimedMotors = null;
    activeAsyncInstr = null;
    completedIds = [];
    skippedIds = [];
    repeatProgressById = {};
    lastSensorSummary = null;
    lastSensorStatus = null;
    lastBranchOutcome = null;
    history = [];
    currentLeft = 0;
    currentRight = 0;
    latestTimestamp = 0;
  };

  const markCompleted = (id: string) => {
    if (!completedIds.includes(id)) {
      completedIds.push(id);
    }
    if (skippedIds.includes(id)) {
      skippedIds = skippedIds.filter((sid) => sid !== id);
    }
  };

  const markSkipped = (list: readonly ProgramInstruction[]) => {
    for (const item of list) {
      if (!skippedIds.includes(item.id)) {
        skippedIds.push(item.id);
      }
      pushHistory({
        instructionId: item.id,
        instructionKind: item.kind,
        title: formatInstructionTitle(item),
        paramsSummary: formatInstructionParams(item),
        outcome: "skipped",
        details: "Branch not taken",
        timestampSeconds: latestTimestamp,
        motorPower: { left: currentLeft, right: currentRight },
      });
      if (isConditionalInstruction(item)) {
        markSkipped(item.thenInstructions);
        markSkipped(item.elseInstructions);
      } else if (item.kind === "repeat") {
        markSkipped(item.bodyInstructions);
      }
    }
  };

  const finishActiveTimedBlock = (api: RobotControlApi) => {
    if (!activeTimedId || !activeTimedInstr) return;
    if (
      activeTimedInstr.kind === "drive" ||
      activeTimedInstr.kind === "turn"
    ) {
      const stopRes = api.stopMotors("both");
      currentLeft = stopRes.leftPower;
      currentRight = stopRes.rightPower;
    } else if (activeTimedInstr.kind === "track-velocity") {
      api.cancelMotion("Velocity hold duration completed.");
      const stopRes = api.stopRobot();
      currentLeft = stopRes.leftPower;
      currentRight = stopRes.rightPower;
    }
    markCompleted(activeTimedId);
    pushHistory({
      instructionId: activeTimedInstr.id,
      instructionKind: activeTimedInstr.kind,
      title: formatInstructionTitle(activeTimedInstr),
      paramsSummary: formatInstructionParams(activeTimedInstr),
      outcome: "completed",
      details: "Timed instruction finished",
      timestampSeconds: latestTimestamp,
      motorPower: { left: currentLeft, right: currentRight },
    });
    const top = stack[stack.length - 1];
    if (top) top.index += 1;
    activeTimedId = null;
    activeTimedInstr = null;
    activeTimedMotors = null;
    activeTimerRemaining = 0;
  };

  const advanceCompletedFrames = (): "ready" | "rewound" | "done" => {
    while (stack.length > 0) {
      const top = stack[stack.length - 1];
      if (top.index < top.list.length) {
        return "ready";
      }
      if (top.repeatOwnerId && top.remainingRepeats && top.remainingRepeats > 1) {
        top.remainingRepeats -= 1;
        top.index = 0;
        const resetIds = new Set(collectNestedIds(top.list));
        completedIds = completedIds.filter((id) => !resetIds.has(id));
        skippedIds = skippedIds.filter((id) => !resetIds.has(id));
        const total = top.totalRepeats ?? top.remainingRepeats;
        const curIter = total - top.remainingRepeats + 1;
        repeatProgressById[top.repeatOwnerId] = {
          currentIteration: curIter,
          totalIterations: total,
        };
        return "rewound";
      }
      if (top.repeatOwnerId) {
        markCompleted(top.repeatOwnerId);
      }
      stack.pop();
    }
    return "done";
  };

  const evaluateRoboticsBranchCondition = (
    condition: RoboticsBranchCondition,
    api: RobotControlApi,
    ctx?: RobotProgramStepContext
  ): boolean => {
    const motion = ctx?.motion ?? api.getMotionState();
    const nav = ctx?.navigation ?? api.getNavigationState();
    const av = ctx?.avoidance ?? api.getObstacleAvoidanceState();
    switch (condition) {
      case "motion-completed":
        return motion.status === "completed";
      case "motion-failed":
        return motion.status === "failed" || motion.status === "timed-out";
      case "navigation-completed":
        return nav.status === "completed";
      case "navigation-failed":
        return nav.status === "failed";
      case "obstacle-blocked":
        return av.status === "blocked";
      case "obstacle-detected": {
        if (av.enabled) {
          return (
            av.forwardObstacleDistanceMeters !== null &&
            (av.status === "slowing" ||
              av.status === "stopped" ||
              av.status === "avoiding" ||
              av.status === "blocked")
          );
        }
        const read = api.readUltrasonic();
        return Boolean(
          read.ok &&
            read.data?.inRange &&
            read.data.distanceMeters <= 1.2
        );
      }
    }
  };

  const MAX_INSTANT_STEPS_PER_TICK = 2000;

  const stepInstructionPointer = (
    api: RobotControlApi,
    isSingleStep: boolean
  ): "yield" | "done" => {
    let guardSteps = 0;
    while (stack.length > 0 && guardSteps < MAX_INSTANT_STEPS_PER_TICK) {
      guardSteps += 1;
      const frameStatus = advanceCompletedFrames();
      if (frameStatus === "done") {
        return "done";
      }
      if (frameStatus === "rewound") {
        continue;
      }

      const top = stack[stack.length - 1];
      const instr = top.list[top.index];
      switch (instr.kind) {
        case "drive": {
          if (!Number.isFinite(instr.durationSeconds) || instr.durationSeconds <= 0) {
            emitTrace(api, instr.id, "Invalid drive duration");
            throw new Error(
              `Drive instruction "${instr.id}" has invalid duration (${String(instr.durationSeconds)}).`
            );
          }
          const sign = instr.direction === "backward" ? -1 : 1;
          const rawPower = Number.isFinite(instr.power) ? instr.power : 0;
          const pwr = Math.max(0, Math.min(1, Math.abs(rawPower))) * sign;
          const dur = Math.max(0.01, instr.durationSeconds);
          const res = api.setDifferentialPower(pwr, pwr);
          currentLeft = res.leftPower;
          currentRight = res.rightPower;
          activeTimedId = instr.id;
          activeTimedInstr = instr;
          activeTimedMotors = { left: res.leftPower, right: res.rightPower };
          activeTimerRemaining = dur;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "active",
            details: `Driving ${instr.direction} (${pwr.toFixed(2)})`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Driving ${instr.direction} at ${pwr.toFixed(2)}`);
          return "yield";
        }
        case "turn": {
          if (!Number.isFinite(instr.durationSeconds) || instr.durationSeconds <= 0) {
            emitTrace(api, instr.id, "Invalid turn duration");
            throw new Error(
              `Turn instruction "${instr.id}" has invalid duration (${String(instr.durationSeconds)}).`
            );
          }
          const rawPower = Number.isFinite(instr.power) ? instr.power : 0;
          const mag = Math.max(0, Math.min(1, Math.abs(rawPower)));
          const dur = Math.max(0.01, instr.durationSeconds);
          const leftP = instr.direction === "right" ? mag : -mag;
          const rightP = instr.direction === "right" ? -mag : mag;
          const res = api.setDifferentialPower(leftP, rightP);
          currentLeft = res.leftPower;
          currentRight = res.rightPower;
          activeTimedId = instr.id;
          activeTimedInstr = instr;
          activeTimedMotors = { left: res.leftPower, right: res.rightPower };
          activeTimerRemaining = dur;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "active",
            details: `Turning ${instr.direction} (${mag.toFixed(2)})`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Turning ${instr.direction} at ${mag.toFixed(2)}`);
          return "yield";
        }
        case "wait": {
          if (!Number.isFinite(instr.durationSeconds) || instr.durationSeconds <= 0) {
            emitTrace(api, instr.id, "Invalid wait duration");
            throw new Error(
              `Wait instruction "${instr.id}" has invalid duration (${String(instr.durationSeconds)}).`
            );
          }
          const dur = Math.max(0.01, instr.durationSeconds);
          activeTimedId = instr.id;
          activeTimedInstr = instr;
          activeTimedMotors = null;
          activeTimerRemaining = dur;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "active",
            details: `Waiting ${dur.toFixed(2)}s`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Waiting ${dur.toFixed(2)}s`);
          return "yield";
        }
        case "set-motors": {
          const res = api.setDifferentialPower(instr.leftPower, instr.rightPower);
          currentLeft = res.leftPower;
          currentRight = res.rightPower;
          markCompleted(instr.id);
          top.index += 1;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: `Set L=${currentLeft.toFixed(2)} R=${currentRight.toFixed(2)}`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Set motors L=${currentLeft.toFixed(2)} R=${currentRight.toFixed(2)}`);
          if (isSingleStep) return "yield";
          continue;
        }
        case "stop": {
          const res =
            instr.target === "robot"
              ? api.stopRobot()
              : api.stopMotors(instr.target);
          currentLeft = res.leftPower;
          currentRight = res.rightPower;
          markCompleted(instr.id);
          top.index += 1;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: `Stopped ${instr.target}`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Stopped ${instr.target}`);
          if (isSingleStep) return "yield";
          continue;
        }
        case "read-ultrasonic": {
          const res = api.readUltrasonic(instr.sensorId);
          lastSensorStatus = res.ok
            ? "normal"
            : res.status === "unavailable-electrical-fault"
              ? "error"
              : "unavailable";
          lastSensorSummary =
            res.ok && res.data
              ? `${res.sensorName ?? "Ultrasonic"}: ${res.data.distanceCm.toFixed(1)} cm${res.data.inRange ? "" : " (max)"}`
              : `Ultrasonic unavailable (${res.reason ?? res.status})`;
          markCompleted(instr.id);
          top.index += 1;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: lastSensorSummary,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
            sensorValueSummary: lastSensorSummary,
            sensorStatus: lastSensorStatus,
          });
          emitTrace(api, instr.id, lastSensorSummary);
          if (isSingleStep) return "yield";
          continue;
        }
        case "if-ultrasonic": {
          if (!Number.isFinite(instr.thresholdMeters) || instr.thresholdMeters <= 0) {
            emitTrace(api, instr.id, "Invalid ultrasonic threshold");
            throw new Error(
              `If-Ultrasonic instruction "${instr.id}" has invalid distance threshold (${String(instr.thresholdMeters)}).`
            );
          }
          const res = api.readUltrasonic(instr.sensorId);
          let branch = false;
          if (res.ok && res.data) {
            lastSensorStatus = "normal";
            const dist = res.data.distanceMeters;
            branch =
              instr.operator === "below"
                ? dist < instr.thresholdMeters
                : dist > instr.thresholdMeters;
            lastSensorSummary = `${res.sensorName ?? "Ultrasonic"}: ${dist.toFixed(2)} m (${branch ? "TRUE" : "FALSE"})`;
            lastBranchOutcome = `IF ${branch ? "TRUE" : "FALSE"} (${dist.toFixed(2)}m ${instr.operator} ${instr.thresholdMeters.toFixed(2)}m) -> ${branch ? "THEN" : "ELSE"}`;
          } else {
            lastSensorStatus =
              res.status === "unavailable-electrical-fault" ? "error" : "unavailable";
            lastSensorSummary = `Ultrasonic unavailable (${res.status})`;
            lastBranchOutcome = `IF unavailable (${res.status}) -> ELSE`;
          }
          markCompleted(instr.id);
          top.index += 1;
          const chosenList = branch ? instr.thenInstructions : instr.elseInstructions;
          const skippedList = branch ? instr.elseInstructions : instr.thenInstructions;
          if (skippedList.length > 0) {
            markSkipped(skippedList);
          }
          if (chosenList.length > 0) {
            stack.push({ list: chosenList, index: 0 });
          }
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: lastBranchOutcome,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
            sensorValueSummary: lastSensorSummary,
            sensorStatus: lastSensorStatus,
          });
          emitTrace(api, instr.id, lastBranchOutcome);
          if (isSingleStep) return "yield";
          continue;
        }
        case "repeat": {
          const count = Math.max(
            0,
            Math.min(50, Math.floor(Number.isFinite(instr.count) ? instr.count : 0))
          );
          top.index += 1;
          if (count > 0 && instr.bodyInstructions.length > 0) {
            repeatProgressById[instr.id] = {
              currentIteration: 1,
              totalIterations: count,
            };
            stack.push({
              list: instr.bodyInstructions,
              index: 0,
              repeatOwnerId: instr.id,
              totalRepeats: count,
              remainingRepeats: count,
            });
          } else {
            markCompleted(instr.id);
          }
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: `Enter loop ×${count}`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Repeat ×${count}`);
          if (isSingleStep) return "yield";
          continue;
        }
        case "set-twist-velocity": {
          if (
            !Number.isFinite(instr.linearVelocityMps) ||
            !Number.isFinite(instr.angularVelocityRadPerSec)
          ) {
            throw new Error(
              `Twist velocity instruction "${instr.id}" requires finite velocities.`
            );
          }
          const res = api.setTwistVelocity(
            instr.linearVelocityMps,
            instr.angularVelocityRadPerSec
          );
          currentLeft = res.leftThrottle;
          currentRight = res.rightThrottle;
          markCompleted(instr.id);
          top.index += 1;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: `Twist v=${res.achievedLinearVelocityMps.toFixed(2)} m/s, ω=${res.achievedAngularVelocityRadPerSec.toFixed(2)} rad/s`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Set twist v=${res.achievedLinearVelocityMps.toFixed(2)} m/s`);
          if (isSingleStep) return "yield";
          continue;
        }
        case "track-velocity": {
          if (
            !Number.isFinite(instr.linearVelocityMps) ||
            !Number.isFinite(instr.angularVelocityRadPerSec) ||
            !Number.isFinite(instr.durationSeconds) ||
            instr.durationSeconds <= 0
          ) {
            throw new Error(
              `Track velocity instruction "${instr.id}" has invalid target or duration.`
            );
          }
          const motionState = api.trackVelocity(
            instr.linearVelocityMps,
            instr.angularVelocityRadPerSec
          );
          if (!motionState.isActive && motionState.status === "failed") {
            const msg =
              motionState.failureReason ??
              "Closed-loop velocity tracking failed to initialize.";
            emitTrace(api, instr.id, msg);
            throw new Error(msg);
          }
          const dur = Math.max(0.01, instr.durationSeconds);
          activeTimedId = instr.id;
          activeTimedInstr = instr;
          activeTimedMotors = null;
          activeTimerRemaining = dur;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "active",
            details: `Tracking v=${motionState.targetLinearVelocityMps.toFixed(2)} m/s, ω=${motionState.targetAngularVelocityRadPerSec.toFixed(2)} rad/s`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Tracking target velocity (${dur.toFixed(2)}s)`);
          return "yield";
        }
        case "drive-distance":
        case "turn-to-heading":
        case "turn-by-angle": {
          let state: ClosedLoopMotionState;
          if (instr.kind === "drive-distance") {
            state = api.driveDistance(instr.distanceMeters, {
              ...(instr.maxLinearSpeedMps !== undefined
                ? { maxLinearSpeedMps: instr.maxLinearSpeedMps }
                : {}),
              ...(instr.timeoutSeconds !== undefined
                ? { timeoutSeconds: instr.timeoutSeconds }
                : {}),
            });
          } else if (instr.kind === "turn-to-heading") {
            state = api.turnToHeading(
              (instr.targetHeadingDegrees * Math.PI) / 180,
              {
                ...(instr.maxAngularSpeedRadPerSec !== undefined
                  ? { maxAngularSpeedRadPerSec: instr.maxAngularSpeedRadPerSec }
                  : {}),
                ...(instr.timeoutSeconds !== undefined
                  ? { timeoutSeconds: instr.timeoutSeconds }
                  : {}),
              }
            );
          } else {
            state = api.turnByAngle(
              (instr.deltaAngleDegrees * Math.PI) / 180,
              {
                ...(instr.maxAngularSpeedRadPerSec !== undefined
                  ? { maxAngularSpeedRadPerSec: instr.maxAngularSpeedRadPerSec }
                  : {}),
                ...(instr.timeoutSeconds !== undefined
                  ? { timeoutSeconds: instr.timeoutSeconds }
                  : {}),
              }
            );
          }

          if (state.status === "completed") {
            markCompleted(instr.id);
            top.index += 1;
            pushHistory({
              instructionId: instr.id,
              instructionKind: instr.kind,
              title: formatInstructionTitle(instr),
              paramsSummary: formatInstructionParams(instr),
              outcome: "completed",
              details: "Target already within tolerance",
              timestampSeconds: latestTimestamp,
              motorPower: { left: 0, right: 0 },
            });
            emitTrace(api, instr.id, `${formatInstructionTitle(instr)} completed`);
            if (isSingleStep) return "yield";
            continue;
          }
          if (state.status === "failed" || state.status === "timed-out") {
            const msg =
              state.failureReason ??
              state.warnings[0] ??
              `${formatInstructionTitle(instr)} failed (${state.status}).`;
            if (instr.continueOnFailure) {
              pushHistory({
                instructionId: instr.id,
                instructionKind: instr.kind,
                title: formatInstructionTitle(instr),
                paramsSummary: formatInstructionParams(instr),
                outcome: "fault",
                details: msg,
                timestampSeconds: latestTimestamp,
                motorPower: { left: 0, right: 0 },
              });
              top.index += 1;
              emitTrace(api, instr.id, msg);
              if (isSingleStep) return "yield";
              continue;
            }
            emitTrace(api, instr.id, msg);
            throw new Error(msg);
          }
          activeAsyncInstr = instr;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "active",
            details: `Started ${formatInstructionTitle(instr)}`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Running ${formatInstructionTitle(instr)}`);
          return "yield";
        }
        case "navigate-waypoint":
        case "navigate-waypoints": {
          const navOpts = {
            ...(instr.acceptanceRadiusMeters !== undefined
              ? { acceptanceRadiusMeters: instr.acceptanceRadiusMeters }
              : {}),
            ...(instr.maxLinearSpeedMps !== undefined
              ? { maxLinearSpeedMps: instr.maxLinearSpeedMps }
              : {}),
            ...(instr.timeoutSeconds !== undefined
              ? { timeoutSeconds: instr.timeoutSeconds }
              : {}),
          };
          const navState: WaypointNavigationState =
            instr.kind === "navigate-waypoint"
              ? api.navigateToWaypoint(
                  { xMeters: instr.xMeters, zMeters: instr.zMeters },
                  navOpts
                )
              : api.navigateWaypoints(instr.waypoints, navOpts);

          if (navState.status === "completed") {
            markCompleted(instr.id);
            top.index += 1;
            pushHistory({
              instructionId: instr.id,
              instructionKind: instr.kind,
              title: formatInstructionTitle(instr),
              paramsSummary: formatInstructionParams(instr),
              outcome: "completed",
              details: "Waypoint(s) already inside acceptance radius",
              timestampSeconds: latestTimestamp,
              motorPower: { left: 0, right: 0 },
            });
            emitTrace(api, instr.id, `${formatInstructionTitle(instr)} completed`);
            if (isSingleStep) return "yield";
            continue;
          }
          if (navState.status === "failed") {
            const msg =
              navState.failureReason ??
              navState.warnings[0] ??
              `${formatInstructionTitle(instr)} failed.`;
            if (instr.continueOnFailure) {
              pushHistory({
                instructionId: instr.id,
                instructionKind: instr.kind,
                title: formatInstructionTitle(instr),
                paramsSummary: formatInstructionParams(instr),
                outcome: "fault",
                details: msg,
                timestampSeconds: latestTimestamp,
                motorPower: { left: 0, right: 0 },
              });
              top.index += 1;
              emitTrace(api, instr.id, msg);
              if (isSingleStep) return "yield";
              continue;
            }
            emitTrace(api, instr.id, msg);
            throw new Error(msg);
          }
          activeAsyncInstr = instr;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "active",
            details: `Navigating ${navState.totalWaypoints} waypoint(s)`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Navigating (${navState.totalWaypoints} wp)`);
          return "yield";
        }
        case "configure-obstacle-avoidance": {
          const avState = api.configureObstacleAvoidance({
            enabled: instr.enabled,
            ...(instr.safetyDistanceMeters !== undefined
              ? { safetyDistanceMeters: instr.safetyDistanceMeters }
              : {}),
            ...(instr.slowdownDistanceMeters !== undefined
              ? { slowdownDistanceMeters: instr.slowdownDistanceMeters }
              : {}),
            ...(instr.detectionDistanceMeters !== undefined
              ? { detectionDistanceMeters: instr.detectionDistanceMeters }
              : {}),
            ...(instr.maxAvoidanceAttempts !== undefined
              ? { maxAvoidanceAttempts: instr.maxAvoidanceAttempts }
              : {}),
          });
          if (avState.status === "blocked" && avState.failureReason) {
            emitTrace(api, instr.id, avState.failureReason);
            throw new Error(avState.failureReason);
          }
          markCompleted(instr.id);
          top.index += 1;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: `Avoidance ${instr.enabled ? "enabled" : "disabled"}`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, `Obstacle avoidance ${instr.enabled ? "ON" : "OFF"}`);
          if (isSingleStep) return "yield";
          continue;
        }
        case "cancel-motion": {
          api.cancelNavigation("Cancelled by visual program.");
          api.cancelMotion("Cancelled by visual program.");
          const stopRes = api.stopRobot();
          currentLeft = stopRes.leftPower;
          currentRight = stopRes.rightPower;
          markCompleted(instr.id);
          top.index += 1;
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: "Cancelled motion/navigation and stopped",
            timestampSeconds: latestTimestamp,
            motorPower: { left: 0, right: 0 },
          });
          emitTrace(api, instr.id, "Cancelled active motion/navigation");
          if (isSingleStep) return "yield";
          continue;
        }
        case "if-robotics-condition": {
          const branch = evaluateRoboticsBranchCondition(instr.condition, api);
          lastBranchOutcome = `IF ${instr.condition} -> ${branch ? "TRUE (THEN)" : "FALSE (ELSE)"}`;
          markCompleted(instr.id);
          top.index += 1;
          const chosenList = branch ? instr.thenInstructions : instr.elseInstructions;
          const skippedList = branch ? instr.elseInstructions : instr.thenInstructions;
          if (skippedList.length > 0) {
            markSkipped(skippedList);
          }
          if (chosenList.length > 0) {
            stack.push({ list: chosenList, index: 0 });
          }
          pushHistory({
            instructionId: instr.id,
            instructionKind: instr.kind,
            title: formatInstructionTitle(instr),
            paramsSummary: formatInstructionParams(instr),
            outcome: "completed",
            details: lastBranchOutcome,
            timestampSeconds: latestTimestamp,
            motorPower: { left: currentLeft, right: currentRight },
          });
          emitTrace(api, instr.id, lastBranchOutcome);
          if (isSingleStep) return "yield";
          continue;
        }
      }
    }

    if (stack.length > 0) {
      emitTrace(api, null, "Yielding synchronous instruction batch");
      return "yield";
    }
    return "done";
  };

  const routine: RobotControlRoutine = {
    id: program.id,
    name: program.name,
    description: `Visual routine (${program.instructions.length} top-level step${program.instructions.length === 1 ? "" : "s"})`,
    onStart: (api) => {
      resetVm();
      emitTrace(api, null, "Program started");
    },
    onResume: (api) => {
      if (
        activeTimedId &&
        activeTimedMotors &&
        (activeTimedInstr?.kind === "drive" || activeTimedInstr?.kind === "turn")
      ) {
        const res = api.setDifferentialPower(
          activeTimedMotors.left,
          activeTimedMotors.right
        );
        currentLeft = res.leftPower;
        currentRight = res.rightPower;
      }
      emitTrace(api, activeTimedId, "Program resumed");
    },
    onTick: (ctx, api) => {
      latestTimestamp = ctx.timeSeconds;
      if (ctx.motion?.lastResolution) {
        currentLeft = ctx.motion.lastResolution.leftThrottle;
        currentRight = ctx.motion.lastResolution.rightThrottle;
      }

      if (activeAsyncInstr !== null) {
        const asyncInstr = activeAsyncInstr;
        const isNav =
          asyncInstr.kind === "navigate-waypoint" ||
          asyncInstr.kind === "navigate-waypoints";
        const status = isNav
          ? ctx.navigation?.status
          : ctx.motion?.status;
        const failureReason = isNav
          ? ctx.navigation?.failureReason
          : ctx.motion?.failureReason;

        if (status === "running" || status === "navigating") {
          if (ctx.isSingleStep) {
            emitTrace(
              api,
              asyncInstr.id,
              `Stepping ${formatInstructionTitle(asyncInstr)}`
            );
          }
          return;
        }

        const top = stack[stack.length - 1];
        if (status === "completed") {
          markCompleted(asyncInstr.id);
          if (top) top.index += 1;
          pushHistory({
            instructionId: asyncInstr.id,
            instructionKind: asyncInstr.kind,
            title: formatInstructionTitle(asyncInstr),
            paramsSummary: formatInstructionParams(asyncInstr),
            outcome: "completed",
            details: `${formatInstructionTitle(asyncInstr)} completed`,
            timestampSeconds: latestTimestamp,
            motorPower: { left: 0, right: 0 },
          });
          activeAsyncInstr = null;
          currentLeft = 0;
          currentRight = 0;
          if (ctx.isSingleStep) {
            const frameState = advanceCompletedFrames();
            if (frameState === "done") {
              api.completeProgram();
              emitTrace(api, null, "Routine completed");
            } else {
              emitTrace(
                api,
                null,
                `Completed ${formatInstructionTitle(asyncInstr)}`
              );
            }
            return;
          }
        } else if (status === "failed" || status === "timed-out") {
          const msg =
            failureReason ??
            (status === "timed-out"
              ? `${formatInstructionTitle(asyncInstr)} timed out.`
              : `${formatInstructionTitle(asyncInstr)} failed.`);
          const allowContinue =
            "continueOnFailure" in asyncInstr &&
            asyncInstr.continueOnFailure === true;
          activeAsyncInstr = null;
          currentLeft = 0;
          currentRight = 0;
          if (allowContinue) {
            if (top) top.index += 1;
            pushHistory({
              instructionId: asyncInstr.id,
              instructionKind: asyncInstr.kind,
              title: formatInstructionTitle(asyncInstr),
              paramsSummary: formatInstructionParams(asyncInstr),
              outcome: "fault",
              details: msg,
              timestampSeconds: latestTimestamp,
              motorPower: { left: 0, right: 0 },
            });
            emitTrace(api, asyncInstr.id, msg);
            if (ctx.isSingleStep) {
              const frameState = advanceCompletedFrames();
              if (frameState === "done") {
                api.completeProgram();
                emitTrace(api, null, "Routine completed");
              }
              return;
            }
          } else {
            emitTrace(api, asyncInstr.id, msg);
            throw new Error(msg);
          }
        } else {
          // Cancelled / idle
          activeAsyncInstr = null;
          if (top) top.index += 1;
          currentLeft = 0;
          currentRight = 0;
        }
      }

      if (activeTimedId !== null) {
        if (
          activeTimedInstr?.kind === "track-velocity" &&
          (ctx.motion?.status === "failed" || ctx.motion?.status === "timed-out")
        ) {
          const msg =
            ctx.motion.failureReason ??
            "Closed-loop velocity tracking failed during execution.";
          emitTrace(api, activeTimedId, msg);
          throw new Error(msg);
        }
        if (ctx.isSingleStep) {
          const finishedInstr = activeTimedInstr;
          finishActiveTimedBlock(api);
          const frameState = advanceCompletedFrames();
          if (frameState === "done") {
            api.completeProgram();
            emitTrace(api, null, "Routine completed");
          } else {
            emitTrace(
              api,
              null,
              finishedInstr
                ? `Completed ${formatInstructionTitle(finishedInstr)}`
                : "Completed timed instruction"
            );
          }
          return;
        }
        activeTimerRemaining -= ctx.dtSeconds;
        if (activeTimerRemaining > 1e-6) {
          return;
        }
        finishActiveTimedBlock(api);
      }

      const outcome = stepInstructionPointer(api, Boolean(ctx.isSingleStep));
      if (outcome === "done") {
        api.completeProgram();
        emitTrace(api, null, "Routine completed");
      }
    },
    onStop: (api) => {
      stack = [];
      activeTimerRemaining = 0;
      activeTimedId = null;
      activeTimedInstr = null;
      activeTimedMotors = null;
      activeAsyncInstr = null;
      currentLeft = 0;
      currentRight = 0;
      emitTrace(api, null, "Stopped by user");
    },
  };
  compiledVisualProgramSignatures.set(
    routine,
    getVisualProgramSignature(program)
  );
  return routine;
}
