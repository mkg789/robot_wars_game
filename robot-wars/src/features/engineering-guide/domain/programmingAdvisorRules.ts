import { validateElectricalAssembly } from "../../electrical/electricalApi";
import type {
  ProgramInstruction,
  ProgramValidationIssue,
  SensorDescriptor,
  VisualRobotProgram,
} from "../../programming/programmingApi";
import {
  getPoweredWheelAssemblies,
  validateDrivetrain,
  type DrivetrainConfiguration,
  type FoundationConfig,
  type RobotConnection,
  type RobotPart,
} from "../../robot-builder/mechanicalApi";
import type { EngineeringFinding } from "../types/engineeringGuide.types";

export const PROGRAMMING_ADVISOR_THRESHOLDS = {
  minWaypointAcceptanceRadiusM: 0.02,
  duplicateWaypointDistanceM: 0.01,
} as const;

export interface ProgramIssueAdvice {
  readonly code: string;
  readonly category: string;
  readonly title: string;
  readonly consequence: string;
  readonly correctiveAction: string;
}

export function classifyProgramValidationIssue(
  issue: ProgramValidationIssue
): ProgramIssueAdvice {
  const msg = issue.message;

  if (msg.includes("No ultrasonic distance sensor installed")) {
    return {
      code: "program-sensor-missing",
      category: "Sensor Compatibility",
      title: "Ultrasonic sensor not installed",
      consequence:
        "Ultrasonic read and conditional branch blocks return unavailable status and always take fallback paths.",
      correctiveAction:
        "Install an ultrasonic or ToF distance sensor in the Workshop or Electrical workspace.",
    };
  }
  if (msg.includes("unpowered or faulted")) {
    return {
      code: "program-sensor-unavailable",
      category: "Sensor Compatibility",
      title: "Ultrasonic sensor unpowered or faulted",
      consequence:
        "Distance queries fail during execution because the installed sensor has no valid energized power path.",
      correctiveAction:
        "Wire sensor power and ground return in the Electrical workspace and resolve active faults.",
    };
  }
  if (msg.includes("Obstacle avoidance requires a ready Ultrasonic or ToF sensor")) {
    return {
      code: "program-avoidance-sensor-missing",
      category: "Navigation & Avoidance",
      title: "Obstacle avoidance lacks ready distance sensor",
      consequence:
        "Obstacle avoidance blocks or faults closed-loop navigation immediately when no ultrasonic/ToF sensor is ready.",
      correctiveAction:
        "Install and power an ultrasonic or ToF distance sensor, or disable obstacle avoidance.",
    };
  }
  if (msg.includes("wheel encoders")) {
    return {
      code: "program-encoders-unavailable",
      category: "Sensor Compatibility",
      title: "Closed-loop control requires ready wheel encoders",
      consequence:
        "Odometry-dependent motion and waypoint navigation fail immediately without ready encoder feedback.",
      correctiveAction:
        "Install and power wheel encoders in your drive assembly before executing closed-loop blocks.",
    };
  }
  if (msg.includes("Slowdown distance") || msg.includes("Detection distance")) {
    return {
      code: "program-avoidance-invalid-distances",
      category: "Navigation & Avoidance",
      title: "Invalid obstacle avoidance distance ordering",
      consequence:
        "Reactive obstacle avoidance rejects non-monotonic thresholds (requires safety < slowdown <= detection).",
      correctiveAction:
        "Adjust avoidance thresholds so Safety Distance < Slowdown Distance <= Detection Distance.",
    };
  }
  if (msg.includes("empty Then and Else branches")) {
    return {
      code: "program-empty-branches",
      category: "Control Flow",
      title: "Conditional block has empty branches",
      consequence:
        "Evaluating this branch performs no actions regardless of whether the condition is true or false.",
      correctiveAction:
        "Add instructions to at least one branch or remove the unused conditional block.",
    };
  }
  if (msg.includes("Repeat block body is empty")) {
    return {
      code: "program-empty-repeat",
      category: "Control Flow",
      title: "Repeat loop body is empty",
      consequence: "Loop iterations perform no operations during execution.",
      correctiveAction:
        "Add instructions inside the repeat loop or remove the empty loop.",
    };
  }
  if (msg.includes("Repeat count should be between 1 and 50")) {
    return {
      code: "program-repeat-count-range",
      category: "Control Flow",
      title: "Repeat loop count outside supported range",
      consequence:
        "Counts under 1 skip the body; counts above 50 risk long bounded execution.",
      correctiveAction: "Set the repeat count to an integer between 1 and 50.",
    };
  }
  if (msg.includes("clamped cleanly")) {
    return {
      code: "program-motor-power-clamped",
      category: "Actuator & Drivetrain",
      title: "Motor power exceeds [-1, 1] normalized range",
      consequence:
        "Commanded power outside [-1, 1] saturates at full throttle, reducing proportional speed authority.",
      correctiveAction:
        "Keep motor power values within [-1.0, 1.0].",
    };
  }

  return {
    code: `program-${issue.severity}`,
    category: "Program Validation",
    title:
      issue.severity === "error"
        ? "Invalid visual program instruction"
        : "Visual program warning",
    consequence:
      issue.severity === "error"
        ? "Execution cannot run safely until this instruction configuration error is corrected."
        : "Execution may fall back, clamp values, or fail at runtime due to this condition.",
    correctiveAction:
      "Open the highlighted block in the Program Builder and fix its configuration.",
  };
}

function collectAllInstructions(
  list: readonly ProgramInstruction[]
): readonly ProgramInstruction[] {
  const out: ProgramInstruction[] = [];
  const visit = (items: readonly ProgramInstruction[]) => {
    for (const item of items) {
      out.push(item);
      if (
        item.kind === "if-ultrasonic" ||
        item.kind === "if-robotics-condition"
      ) {
        visit(item.thenInstructions);
        visit(item.elseInstructions);
      } else if (item.kind === "repeat") {
        visit(item.bodyInstructions);
      }
    }
  };
  visit(list);
  return out;
}

const MOTION_INSTRUCTION_KINDS = new Set<ProgramInstruction["kind"]>([
  "drive",
  "turn",
  "set-motors",
  "set-twist-velocity",
  "track-velocity",
  "drive-distance",
  "turn-to-heading",
  "turn-by-angle",
  "navigate-waypoint",
  "navigate-waypoints",
]);

const CLOSED_LOOP_MOTION_KINDS = new Set<ProgramInstruction["kind"]>([
  "track-velocity",
  "drive-distance",
  "turn-to-heading",
  "turn-by-angle",
  "navigate-waypoint",
  "navigate-waypoints",
]);

const NAVIGATION_KINDS = new Set<ProgramInstruction["kind"]>([
  "navigate-waypoint",
  "navigate-waypoints",
]);

const ACTUATION_OVERWRITE_KINDS = new Set<ProgramInstruction["kind"]>([
  "drive",
  "turn",
  "set-motors",
  "set-twist-velocity",
  "stop",
  "cancel-motion",
  "track-velocity",
  "drive-distance",
  "turn-to-heading",
  "turn-by-angle",
  "navigate-waypoint",
  "navigate-waypoints",
]);

function isNonZeroInstantDriveCommand(instr: ProgramInstruction): boolean {
  if (instr.kind === "set-motors") {
    return (
      (Number.isFinite(instr.leftPower) && instr.leftPower !== 0) ||
      (Number.isFinite(instr.rightPower) && instr.rightPower !== 0)
    );
  }
  if (instr.kind === "set-twist-velocity") {
    return (
      (Number.isFinite(instr.linearVelocityMps) &&
        instr.linearVelocityMps !== 0) ||
      (Number.isFinite(instr.angularVelocityRadPerSec) &&
        instr.angularVelocityRadPerSec !== 0)
    );
  }
  return false;
}

export function evaluateTargetedSensorReferences(params: {
  readonly program: VisualRobotProgram;
  readonly sensors: readonly SensorDescriptor[];
  readonly existingIssues: readonly ProgramValidationIssue[];
}): readonly EngineeringFinding[] {
  const { program, sensors, existingIssues } = params;
  const findings: EngineeringFinding[] = [];
  const all = collectAllInstructions(program.instructions);
  const issueIds = new Set(
    existingIssues
      .map((i) => i.instructionId)
      .filter((id): id is string => Boolean(id))
  );

  for (const instr of all) {
    if (instr.kind !== "read-ultrasonic" && instr.kind !== "if-ultrasonic") {
      continue;
    }
    if (!instr.sensorId || instr.sensorId.trim().length === 0) {
      continue;
    }

    const matched = sensors.find((s) => s.sensorId === instr.sensorId);
    if (!matched) {
      findings.push({
        id: `prog:advisor:sensor-id-missing:${instr.id}`,
        code: "program-sensor-id-not-found",
        domain: "programming",
        kind: "error",
        verificationStatus: "verified",
        category: "Sensor Compatibility",
        title: `Referenced sensor "${instr.sensorId}" is not installed`,
        explanation: `${instr.kind === "read-ultrasonic" ? "Read Ultrasonic" : "If Ultrasonic"} targets sensor ID "${instr.sensorId}", which does not match any installed sensor on this robot.`,
        consequence:
          "Sensor lookup fails on every step and forces conditional branches into fallback behavior.",
        correctiveAction:
          "Clear the custom sensor ID to auto-select an installed ultrasonic sensor, or pick a valid installed sensor ID.",
        target: {
          instructionId: instr.id,
          sensorId: instr.sensorId,
        },
      });
      continue;
    }

    if (
      matched.sensorKind !== "ultrasonic" &&
      matched.sensorKind !== "tof-distance"
    ) {
      findings.push({
        id: `prog:advisor:sensor-kind-mismatch:${instr.id}`,
        code: "program-sensor-kind-mismatch",
        domain: "programming",
        kind: "error",
        verificationStatus: "verified",
        category: "Sensor Compatibility",
        title: `Targeted sensor "${matched.name}" is not a distance sensor`,
        explanation: `Instruction targets "${matched.name}" (${matched.sensorKind}), whereas ultrasonic distance reads require an ultrasonic or ToF distance sensor.`,
        consequence:
          "Runtime distance lookup rejects incompatible sensor kinds.",
        correctiveAction:
          "Select an ultrasonic or ToF distance sensor on this block.",
        target: {
          instructionId: instr.id,
          partId: matched.sensorId,
          sensorId: matched.sensorId,
        },
      });
      continue;
    }

    if (matched.availability !== "ready" && !issueIds.has(instr.id)) {
      findings.push({
        id: `prog:advisor:targeted-sensor-unready:${instr.id}`,
        code: "program-targeted-sensor-unavailable",
        domain: "programming",
        kind: "warning",
        verificationStatus: "verified",
        category: "Sensor Compatibility",
        title: `Targeted sensor "${matched.name}" is unavailable`,
        explanation:
          matched.availabilityReason ??
          `Explicitly targeted sensor "${matched.name}" has status "${matched.availability}".`,
        consequence:
          "Reading this specific sensor fails even if another distance sensor is installed elsewhere on the robot.",
        correctiveAction:
          "Power and connect this sensor in the Electrical workspace or switch to an available sensor ID.",
        target: {
          instructionId: instr.id,
          partId: matched.sensorId,
          sensorId: matched.sensorId,
        },
      });
    }
  }

  return findings;
}

export function evaluateProgramActuatorCompatibility(params: {
  readonly program: VisualRobotProgram;
  readonly parts: readonly RobotPart[];
  readonly connections: readonly RobotConnection[];
  readonly electricalConnections: readonly import("../../electrical/electricalApi").ElectricalConnection[];
  readonly foundation: FoundationConfig | null;
  readonly drivetrain: DrivetrainConfiguration | null;
  readonly trippedFuseIds?: readonly string[];
  readonly precomputedSnapshot?: import("./wholeRobotSnapshot").PrecomputedEngineeringSnapshot;
}): readonly EngineeringFinding[] {
  const {
    program,
    parts,
    connections,
    electricalConnections,
    foundation,
    drivetrain,
    trippedFuseIds,
    precomputedSnapshot,
  } = params;
  if (parts.length === 0) {
    return [];
  }

  const all = collectAllInstructions(program.instructions);
  const firstMotionInstr = all.find((instr) =>
    MOTION_INSTRUCTION_KINDS.has(instr.kind)
  );
  if (!firstMotionInstr) {
    return [];
  }

  const findings: EngineeringFinding[] = [];
  const mutableParts = [...parts];
  const mutableConnections = [...connections];

  const drivetrainValid = drivetrain
    ? (precomputedSnapshot?.getDrivetrainValidation() ??
      validateDrivetrain(drivetrain, mutableParts, mutableConnections, foundation))
    : {
        isValid: false,
        errors: ["No differential drivetrain mapping configured."],
      };

  const poweredAssemblies =
    precomputedSnapshot?.getPoweredWheelAssemblies() ??
    getPoweredWheelAssemblies(mutableParts, mutableConnections, foundation);

  if (!drivetrainValid.isValid || poweredAssemblies.length === 0) {
    findings.push({
      id: "prog:advisor:drivetrain-unavailable",
      code: "program-drivetrain-unavailable",
      domain: "programming",
      kind: "warning",
      verificationStatus: "verified",
      category: "Actuator & Drivetrain",
      title: "Program commands motion without a valid drivetrain",
      explanation: `Program includes motion/navigation instructions (starting at ${firstMotionInstr.kind}), but the robot lacks a complete differential drivetrain (${drivetrainValid.errors[0] ?? "no mounted powered wheel pairs"}).`,
      consequence:
        "Drive, turn, and closed-loop navigation commands cannot drive the chassis reliably during simulation.",
      correctiveAction:
        "Install motors and wheels on left and right sides and map them in Workshop Step 7 (Drivetrain).",
      target: {
        instructionId: firstMotionInstr.id,
        subsystem: "wheelsAndDrivetrain",
      },
    });
    return findings;
  }

  // Check Stop("left" | "right") side targets
  for (const instr of all) {
    if (
      instr.kind === "stop" &&
      (instr.target === "left" || instr.target === "right")
    ) {
      const sideAssignments = drivetrain![instr.target].filter(Boolean);
      if (sideAssignments.length === 0) {
        findings.push({
          id: `prog:advisor:stop-side-missing:${instr.id}`,
          code: "stop-target-side-missing",
          domain: "programming",
          kind: "warning",
          verificationStatus: "verified",
          category: "Actuator & Drivetrain",
          title: `Stop targets "${instr.target}" motors, which has no assigned drive assemblies`,
          explanation: `Drivetrain ${instr.target} channel has no mapped powered motor-wheel pairs.`,
          consequence:
            "Stopping an unconfigured drivetrain side has no physical braking effect.",
          correctiveAction: `Assign ${instr.target} drive motors in Drivetrain or set Stop target to "robot".`,
          target: {
            instructionId: instr.id,
            subsystem: "wheelsAndDrivetrain",
          },
        });
      }
    }
  }

  // When electrical wiring is present, verify programmed drivetrain motors can energize
  if (electricalConnections.length > 0 && drivetrain) {
    const elecReport =
      precomputedSnapshot?.getElectricalReport() ??
      validateElectricalAssembly({
        parts,
        electricalConnections,
        trippedFuseIds,
      });
    const consumerStates = elecReport.powerAnalysis?.consumerStates;
    if (consumerStates) {
      const assignedMotorIds = Array.from(
        new Set(
          [...drivetrain.left, ...drivetrain.right]
            .map((a) => a?.motorId)
            .filter((id): id is string => Boolean(id))
        )
      );
      const unpoweredMotorIds = assignedMotorIds.filter((motorId) => {
        const st = consumerStates[motorId];
        return !st || !st.energized || st.hasPathFault;
      });

      if (unpoweredMotorIds.length > 0) {
        findings.push({
          id: "prog:advisor:motors-unpowered",
          code: "program-actuators-unpowered",
          domain: "programming",
          kind: "warning",
          verificationStatus: "verified",
          category: "Actuator & Drivetrain",
          title: `${unpoweredMotorIds.length} programmed drive motor(s) lack energized electrical power`,
          explanation: `Program commands drivetrain motion, but ${unpoweredMotorIds.length} mapped motor(s) lack a fault-free energized power path in the Electrical workspace.`,
          consequence:
            "Unpowered drive motors generate zero torque, causing stalled drives and closed-loop timeouts.",
          correctiveAction:
            "Complete battery → switch/fuse → ESC/driver → motor power and ground connections in the Electrical workspace.",
          target: {
            instructionId: firstMotionInstr.id,
            partId: unpoweredMotorIds[0],
            affectedPartIds: unpoweredMotorIds,
          },
        });
      }
    }
  }

  return findings;
}

export function evaluateControlFlowAndNavigation(params: {
  readonly program: VisualRobotProgram;
  readonly sensors: readonly SensorDescriptor[];
  readonly existingIssues: readonly ProgramValidationIssue[];
}): readonly EngineeringFinding[] {
  const { program, sensors, existingIssues } = params;
  const findings: EngineeringFinding[] = [];

  const anyDistanceSensorInstalled = sensors.some(
    (s) => s.sensorKind === "ultrasonic" || s.sensorKind === "tof-distance"
  );
  const existingIssuesOnId = new Set(
    existingIssues
      .map((i) => i.instructionId)
      .filter((id): id is string => Boolean(id))
  );

  // Track cumulative static state along lexical execution order
  interface StaticExecutionContext {
    hasAvoidanceEnabledBefore: boolean;
    hasClosedLoopMotionBefore: boolean;
    hasNavigationBefore: boolean;
  }

  const walkSequence = (
    list: readonly ProgramInstruction[],
    ctx: StaticExecutionContext,
    isTopLevel: boolean
  ): {
    readonly hasMotionInOrAfter: boolean;
  } => {
    let anyMotionSeen = false;

    for (let i = 0; i < list.length; i += 1) {
      const instr = list[i];

      // 1. Repeat loop bounds / unreachable loop body
      if (instr.kind === "repeat") {
        if (!Number.isFinite(instr.count)) {
          findings.push({
            id: `prog:advisor:unbounded-loop:${instr.id}`,
            code: "unbounded-loop",
            domain: "programming",
            kind: "error",
            verificationStatus: "verified",
            category: "Control Flow",
            title: "Repeat loop count is non-finite",
            explanation:
              "Repeat loop count is NaN or infinite, so bounded loop termination cannot be proven.",
            consequence:
              "Loop execution is malformed or cannot guarantee bounded completion.",
            correctiveAction:
              "Set the repeat count to a finite integer between 1 and 50.",
            target: { instructionId: instr.id },
          });
        } else if (instr.count < 1 && instr.bodyInstructions.length > 0) {
          findings.push({
            id: `prog:advisor:unreachable-loop:${instr.id}`,
            code: "unreachable-loop-body",
            domain: "programming",
            kind: "warning",
            verificationStatus: "verified",
            category: "Control Flow",
            title: "Repeat loop body is unreachable",
            explanation: `Repeat count is ${instr.count} (< 1), so its ${instr.bodyInstructions.length} nested instruction(s) will never execute.`,
            consequence:
              "Dead code inside the repeat block is skipped on every run.",
            correctiveAction:
              "Increase repeat count to at least 1 or remove the unused repeat block.",
            target: { instructionId: instr.id },
          });
        }

        const bodyRes = walkSequence(instr.bodyInstructions, ctx, false);
        if (bodyRes.hasMotionInOrAfter) {
          anyMotionSeen = true;
        }
      }

      // 2. Provably unreachable robotics conditional Then branches
      if (instr.kind === "if-robotics-condition") {
        let missingPrerequisiteMsg: string | null = null;
        if (
          (instr.condition === "navigation-completed" ||
            instr.condition === "navigation-failed") &&
          !ctx.hasNavigationBefore
        ) {
          missingPrerequisiteMsg = `Condition "${instr.condition}" checks waypoint navigation status, but no Navigate Waypoint/Route instruction executes before it.`;
        } else if (
          (instr.condition === "motion-completed" ||
            instr.condition === "motion-failed") &&
          !ctx.hasClosedLoopMotionBefore
        ) {
          missingPrerequisiteMsg = `Condition "${instr.condition}" checks closed-loop motion status, but no closed-loop motion or navigation instruction precedes it.`;
        } else if (
          instr.condition === "obstacle-blocked" &&
          !ctx.hasAvoidanceEnabledBefore
        ) {
          missingPrerequisiteMsg = `Condition "obstacle-blocked" requires obstacle avoidance to be enabled beforehand via Configure Obstacle Avoidance.`;
        } else if (
          instr.condition === "obstacle-detected" &&
          !ctx.hasAvoidanceEnabledBefore &&
          !anyDistanceSensorInstalled
        ) {
          missingPrerequisiteMsg = `Condition "obstacle-detected" has neither enabled obstacle avoidance beforehand nor an installed ultrasonic/ToF sensor.`;
        }

        if (missingPrerequisiteMsg && instr.thenInstructions.length > 0) {
          findings.push({
            id: `prog:advisor:unreachable-branch:${instr.id}`,
            code: "unreachable-robotics-branch",
            domain: "programming",
            kind: "warning",
            verificationStatus: "verified",
            category: "Control Flow",
            title: `Then branch of "If ${instr.condition}" is unreachable`,
            explanation: `${missingPrerequisiteMsg} Its ${instr.thenInstructions.length} Then instruction(s) cannot trigger.`,
            consequence:
              "Branch recovery or follow-up actions inside Then are dead code under current program flow.",
            correctiveAction:
              "Place the prerequisite motion, navigation, or obstacle avoidance configuration block before this conditional.",
            target: { instructionId: instr.thenInstructions[0].id },
          });
        }

        const thenRes = walkSequence(instr.thenInstructions, { ...ctx }, false);
        const elseRes = walkSequence(instr.elseInstructions, { ...ctx }, false);
        if (thenRes.hasMotionInOrAfter || elseRes.hasMotionInOrAfter) {
          anyMotionSeen = true;
        }
      }

      if (instr.kind === "if-ultrasonic") {
        const thenRes = walkSequence(instr.thenInstructions, { ...ctx }, false);
        const elseRes = walkSequence(instr.elseInstructions, { ...ctx }, false);
        if (thenRes.hasMotionInOrAfter || elseRes.hasMotionInOrAfter) {
          anyMotionSeen = true;
        }
      }

      // 3. Instantaneous non-zero motor/twist commands with provable 0ms duration
      if (isNonZeroInstantDriveCommand(instr)) {
        const nextInstr = i + 1 < list.length ? list[i + 1] : null;
        const overwrittenImmediately =
          nextInstr !== null && ACTUATION_OVERWRITE_KINDS.has(nextInstr.kind);
        const endsTopLevelImmediately = isTopLevel && nextInstr === null;

        if (overwrittenImmediately || endsTopLevelImmediately) {
          findings.push({
            id: `prog:advisor:zero-duration-instant:${instr.id}`,
            code: "instant-command-zero-duration",
            domain: "programming",
            kind: "warning",
            verificationStatus: "verified",
            category: "Control Flow",
            title: `Instantaneous ${instr.kind} command runs for 0 seconds`,
            explanation: endsTopLevelImmediately
              ? `${instr.kind} executes at the end of the routine with no Wait block, so the program completes immediately on the same tick.`
              : `${instr.kind} does not pause execution and is immediately followed by ${nextInstr!.kind} with no Wait duration between them.`,
            consequence:
              "Motors receive the command for a single zero-time evaluation step and do not drive the robot.",
            correctiveAction:
              "Insert a Wait block after this command or replace it with a timed Drive / Turn / Track Velocity instruction.",
            target: { instructionId: instr.id },
          });
        }
      }

      // 4. Obstacle avoidance attempts & trailing configuration check
      if (instr.kind === "configure-obstacle-avoidance") {
        if (
          instr.maxAvoidanceAttempts !== undefined &&
          (!Number.isFinite(instr.maxAvoidanceAttempts) ||
            !Number.isInteger(instr.maxAvoidanceAttempts) ||
            instr.maxAvoidanceAttempts < 1)
        ) {
          findings.push({
            id: `prog:advisor:avoidance-attempts:${instr.id}`,
            code: "invalid-avoidance-attempts",
            domain: "programming",
            kind: "error",
            verificationStatus: "verified",
            category: "Navigation & Avoidance",
            title: "Invalid max avoidance attempts setting",
            explanation: `maxAvoidanceAttempts (${String(instr.maxAvoidanceAttempts)}) must be a positive finite integer.`,
            consequence:
              "Obstacle avoidance recovery attempts cannot be bounded or evaluated deterministically.",
            correctiveAction:
              "Set max avoidance attempts to a positive integer (e.g., 1 to 10).",
            target: { instructionId: instr.id },
          });
        }

        ctx.hasAvoidanceEnabledBefore = instr.enabled;

        if (instr.enabled && isTopLevel) {
          const remainingMotion = collectAllInstructions(
            list.slice(i + 1)
          ).some((later) => MOTION_INSTRUCTION_KINDS.has(later.kind));
          if (!remainingMotion && !existingIssuesOnId.has(instr.id)) {
            findings.push({
              id: `prog:advisor:avoidance-after-motion:${instr.id}`,
              code: "obstacle-avoidance-no-following-motion",
              domain: "programming",
              kind: "suggestion",
              verificationStatus: "verified",
              category: "Navigation & Avoidance",
              title: "Obstacle avoidance enabled with no subsequent motion",
              explanation:
                "Configure Obstacle Avoidance is enabled, but no drive, closed-loop motion, or navigation block runs after it.",
              consequence:
                "Avoidance configuration only governs motion/navigation instructions that execute afterward.",
              correctiveAction:
                "Place Configure Obstacle Avoidance above your navigation or drive instructions.",
              target: { instructionId: instr.id },
            });
          }
        }
      }

      // 5. Closed-loop & waypoint navigation parameter quality rules
      if (
        instr.kind === "drive-distance" &&
        Number.isFinite(instr.distanceMeters) &&
        instr.distanceMeters === 0
      ) {
        findings.push({
          id: `prog:advisor:zero-distance:${instr.id}`,
          code: "zero-displacement-motion",
          domain: "programming",
          kind: "suggestion",
          verificationStatus: "verified",
          category: "Navigation & Avoidance",
          title: "Drive Distance target is 0.00 m",
          explanation:
            "A target distance of 0 meters is already within positional tolerance.",
          consequence:
            "The block completes immediately without translating the robot.",
          correctiveAction:
            "Set a non-zero target distance (meters) or remove the no-op block.",
          target: { instructionId: instr.id },
        });
      }

      if (
        instr.kind === "turn-by-angle" &&
        Number.isFinite(instr.deltaAngleDegrees) &&
        instr.deltaAngleDegrees === 0
      ) {
        findings.push({
          id: `prog:advisor:zero-turn:${instr.id}`,
          code: "zero-displacement-motion",
          domain: "programming",
          kind: "suggestion",
          verificationStatus: "verified",
          category: "Navigation & Avoidance",
          title: "Turn By Angle delta is 0.0 deg",
          explanation:
            "A relative turn delta of 0 degrees completes immediately without rotating.",
          consequence: "The turn block acts as a no-op.",
          correctiveAction:
            "Specify a non-zero turn angle in degrees or remove the block.",
          target: { instructionId: instr.id },
        });
      }

      if (
        (instr.kind === "navigate-waypoint" ||
          instr.kind === "navigate-waypoints") &&
        instr.acceptanceRadiusMeters !== undefined &&
        Number.isFinite(instr.acceptanceRadiusMeters) &&
        instr.acceptanceRadiusMeters > 0 &&
        instr.acceptanceRadiusMeters <
          PROGRAMMING_ADVISOR_THRESHOLDS.minWaypointAcceptanceRadiusM
      ) {
        findings.push({
          id: `prog:advisor:tight-acceptance:${instr.id}`,
          code: "tight-waypoint-acceptance-radius",
          domain: "programming",
          kind: "suggestion",
          verificationStatus: "verified",
          category: "Navigation & Avoidance",
          title: "Very tight waypoint acceptance radius",
          explanation: `Acceptance radius ${(instr.acceptanceRadiusMeters * 100).toFixed(1)} cm is under ${(PROGRAMMING_ADVISOR_THRESHOLDS.minWaypointAcceptanceRadiusM * 100).toFixed(0)} cm.`,
          consequence:
            "Tight tolerances smaller than wheel slip and odometry drift can cause circular orbiting or navigation timeouts.",
          correctiveAction:
            "Increase waypoint acceptance radius to at least 0.05–0.15 m for reliable convergence.",
          metrics: {
            acceptanceRadiusMeters: instr.acceptanceRadiusMeters,
          },
          target: { instructionId: instr.id },
        });
      }

      if (instr.kind === "navigate-waypoints" && instr.waypoints.length >= 2) {
        for (let wpIdx = 1; wpIdx < instr.waypoints.length; wpIdx += 1) {
          const prev = instr.waypoints[wpIdx - 1];
          const curr = instr.waypoints[wpIdx];
          if (
            Number.isFinite(prev.xMeters) &&
            Number.isFinite(prev.zMeters) &&
            Number.isFinite(curr.xMeters) &&
            Number.isFinite(curr.zMeters)
          ) {
            const dist = Math.hypot(
              curr.xMeters - prev.xMeters,
              curr.zMeters - prev.zMeters
            );
            if (
              dist < PROGRAMMING_ADVISOR_THRESHOLDS.duplicateWaypointDistanceM
            ) {
              findings.push({
                id: `prog:advisor:dup-waypoint:${instr.id}:${wpIdx}`,
                code: "duplicate-consecutive-waypoint",
                domain: "programming",
                kind: "suggestion",
                verificationStatus: "verified",
                category: "Navigation & Avoidance",
                title: `Route contains duplicate consecutive waypoint (#${wpIdx} & #${wpIdx + 1})`,
                explanation: `Waypoints #${wpIdx} and #${wpIdx + 1} sit ${(dist * 100).toFixed(1)} cm apart.`,
                consequence:
                  "Consecutive identical waypoints add redundant route transitions with zero net travel.",
                correctiveAction:
                  "Remove the duplicate waypoint or separate the coordinates cleanly.",
                target: { instructionId: instr.id },
              });
              break;
            }
          }
        }
      }

      // Update forward context after evaluating this instruction
      if (MOTION_INSTRUCTION_KINDS.has(instr.kind)) {
        anyMotionSeen = true;
      }
      if (CLOSED_LOOP_MOTION_KINDS.has(instr.kind)) {
        ctx.hasClosedLoopMotionBefore = true;
      }
      if (NAVIGATION_KINDS.has(instr.kind)) {
        ctx.hasNavigationBefore = true;
      }
    }

    return { hasMotionInOrAfter: anyMotionSeen };
  };

  walkSequence(
    program.instructions,
    {
      hasAvoidanceEnabledBefore: false,
      hasClosedLoopMotionBefore: false,
      hasNavigationBefore: false,
    },
    true
  );

  return findings;
}
