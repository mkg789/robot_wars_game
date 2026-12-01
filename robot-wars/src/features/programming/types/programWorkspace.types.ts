import type { NavigationWaypoint } from "./control.types";

export type InstructionCategory = "movement" | "sensor" | "logic";

export interface DriveInstruction {
  readonly id: string;
  readonly kind: "drive";
  readonly direction: "forward" | "backward";
  readonly power: number;
  readonly durationSeconds: number;
}

export interface TurnInstruction {
  readonly id: string;
  readonly kind: "turn";
  readonly direction: "left" | "right";
  readonly power: number;
  readonly durationSeconds: number;
}

export interface SetMotorsInstruction {
  readonly id: string;
  readonly kind: "set-motors";
  readonly leftPower: number;
  readonly rightPower: number;
}

export interface StopInstruction {
  readonly id: string;
  readonly kind: "stop";
  readonly target: "robot" | "both" | "left" | "right";
}

export interface WaitInstruction {
  readonly id: string;
  readonly kind: "wait";
  readonly durationSeconds: number;
}

export interface ReadUltrasonicInstruction {
  readonly id: string;
  readonly kind: "read-ultrasonic";
  readonly sensorId?: string;
}

export interface IfUltrasonicInstruction {
  readonly id: string;
  readonly kind: "if-ultrasonic";
  readonly operator: "below" | "above";
  readonly thresholdMeters: number;
  readonly sensorId?: string;
  readonly thenInstructions: readonly ProgramInstruction[];
  readonly elseInstructions: readonly ProgramInstruction[];
}

export interface SetTwistVelocityInstruction {
  readonly id: string;
  readonly kind: "set-twist-velocity";
  readonly linearVelocityMps: number;
  readonly angularVelocityRadPerSec: number;
}

export interface TrackVelocityInstruction {
  readonly id: string;
  readonly kind: "track-velocity";
  readonly linearVelocityMps: number;
  readonly angularVelocityRadPerSec: number;
  readonly durationSeconds: number;
}

export interface DriveDistanceInstruction {
  readonly id: string;
  readonly kind: "drive-distance";
  readonly distanceMeters: number;
  readonly maxLinearSpeedMps?: number;
  readonly timeoutSeconds?: number;
  readonly continueOnFailure?: boolean;
}

export interface TurnToHeadingInstruction {
  readonly id: string;
  readonly kind: "turn-to-heading";
  readonly targetHeadingDegrees: number;
  readonly maxAngularSpeedRadPerSec?: number;
  readonly timeoutSeconds?: number;
  readonly continueOnFailure?: boolean;
}

export interface TurnByAngleInstruction {
  readonly id: string;
  readonly kind: "turn-by-angle";
  readonly deltaAngleDegrees: number;
  readonly maxAngularSpeedRadPerSec?: number;
  readonly timeoutSeconds?: number;
  readonly continueOnFailure?: boolean;
}

export interface NavigateWaypointInstruction {
  readonly id: string;
  readonly kind: "navigate-waypoint";
  readonly xMeters: number;
  readonly zMeters: number;
  readonly acceptanceRadiusMeters?: number;
  readonly maxLinearSpeedMps?: number;
  readonly timeoutSeconds?: number;
  readonly continueOnFailure?: boolean;
}

export interface NavigateWaypointsInstruction {
  readonly id: string;
  readonly kind: "navigate-waypoints";
  readonly waypoints: readonly NavigationWaypoint[];
  readonly acceptanceRadiusMeters?: number;
  readonly maxLinearSpeedMps?: number;
  readonly timeoutSeconds?: number;
  readonly continueOnFailure?: boolean;
}

export interface ConfigureObstacleAvoidanceInstruction {
  readonly id: string;
  readonly kind: "configure-obstacle-avoidance";
  readonly enabled: boolean;
  readonly safetyDistanceMeters?: number;
  readonly slowdownDistanceMeters?: number;
  readonly detectionDistanceMeters?: number;
  readonly maxAvoidanceAttempts?: number;
}

export interface CancelMotionInstruction {
  readonly id: string;
  readonly kind: "cancel-motion";
}

export type RoboticsBranchCondition =
  | "motion-completed"
  | "motion-failed"
  | "navigation-completed"
  | "navigation-failed"
  | "obstacle-detected"
  | "obstacle-blocked";

export interface IfRoboticsConditionInstruction {
  readonly id: string;
  readonly kind: "if-robotics-condition";
  readonly condition: RoboticsBranchCondition;
  readonly thenInstructions: readonly ProgramInstruction[];
  readonly elseInstructions: readonly ProgramInstruction[];
}

export interface RepeatInstruction {
  readonly id: string;
  readonly kind: "repeat";
  readonly count: number;
  readonly bodyInstructions: readonly ProgramInstruction[];
}

export type ProgramInstruction =
  | DriveInstruction
  | TurnInstruction
  | SetMotorsInstruction
  | StopInstruction
  | WaitInstruction
  | ReadUltrasonicInstruction
  | IfUltrasonicInstruction
  | SetTwistVelocityInstruction
  | TrackVelocityInstruction
  | DriveDistanceInstruction
  | TurnToHeadingInstruction
  | TurnByAngleInstruction
  | NavigateWaypointInstruction
  | NavigateWaypointsInstruction
  | ConfigureObstacleAvoidanceInstruction
  | CancelMotionInstruction
  | IfRoboticsConditionInstruction
  | RepeatInstruction;

export type ProgramInstructionKind = ProgramInstruction["kind"];

export interface VisualRobotProgram {
  readonly version: 1;
  readonly id: string;
  readonly name: string;
  readonly updatedAtIso: string;
  readonly instructions: readonly ProgramInstruction[];
}

export interface ProgramValidationIssue {
  readonly severity: "error" | "warning";
  readonly instructionId?: string;
  readonly message: string;
}

export type ProgramTraceOutcome =
  | "active"
  | "completed"
  | "skipped"
  | "fault";

export type TraceSensorStatus = "normal" | "unavailable" | "error";

export interface ProgramTraceHistoryEntry {
  readonly id: string;
  readonly instructionId: string;
  readonly instructionKind: ProgramInstructionKind;
  readonly title: string;
  readonly paramsSummary: string;
  readonly outcome: ProgramTraceOutcome;
  readonly details: string;
  readonly timestampSeconds: number;
  readonly motorPower: {
    readonly left: number;
    readonly right: number;
  };
  readonly sensorValueSummary?: string;
  readonly sensorStatus?: TraceSensorStatus;
}

export interface VisualProgramExecutionTrace {
  readonly activeInstructionId: string | null;
  readonly completedInstructionIds: readonly string[];
  readonly skippedInstructionIds: readonly string[];
  readonly failedInstructionId: string | null;
  readonly repeatProgressById: Readonly<
    Record<string, { readonly currentIteration: number; readonly totalIterations: number }>
  >;
  readonly lastSensorSummary: string | null;
  readonly lastSensorStatus: TraceSensorStatus | null;
  readonly lastBranchOutcome: string | null;
  readonly statusMessage: string | null;
  readonly errorMessage: string | null;
  readonly history: readonly ProgramTraceHistoryEntry[];
}

export function getInstructionCategory(
  kind: ProgramInstructionKind
): InstructionCategory {
  switch (kind) {
    case "drive":
    case "turn":
    case "set-motors":
    case "stop":
    case "set-twist-velocity":
    case "track-velocity":
    case "drive-distance":
    case "turn-to-heading":
    case "turn-by-angle":
    case "navigate-waypoint":
    case "navigate-waypoints":
    case "cancel-motion":
      return "movement";
    case "read-ultrasonic":
    case "configure-obstacle-avoidance":
      return "sensor";
    case "wait":
    case "if-ultrasonic":
    case "if-robotics-condition":
    case "repeat":
      return "logic";
  }
}
