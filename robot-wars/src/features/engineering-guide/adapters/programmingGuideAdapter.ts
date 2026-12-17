import {
  resolveRobotSensors,
  validateVisualProgram,
} from "../../programming/programmingApi";
import {
  classifyProgramValidationIssue,
  evaluateControlFlowAndNavigation,
  evaluateProgramActuatorCompatibility,
  evaluateTargetedSensorReferences,
} from "../domain/programmingAdvisorRules";
import type {
  EngineeringDomainAnalyzerPort,
  EngineeringFinding,
  EngineeringGuideInput,
} from "../types/engineeringGuide.types";

export class ProgrammingGuideAdapter implements EngineeringDomainAnalyzerPort {
  readonly id = "programming-guide-adapter";
  readonly domain = "programming" as const;

  analyze(input: EngineeringGuideInput): readonly EngineeringFinding[] {
    const findings: EngineeringFinding[] = [];
    const snapshot = input.precomputedSnapshot;
    const sensors =
      snapshot?.getSensors() ??
      resolveRobotSensors({
        parts: input.parts,
        electricalConnections: input.electricalConnections,
        trippedFuseIds: input.trippedFuseIds,
        isBatteryCutoff: input.isBatteryCutoff,
      });

    let readySensorCount = 0;
    for (const sensor of sensors) {
      if (sensor.availability === "ready") {
        readySensorCount += 1;
        continue;
      }

      if (
        sensor.availability === "unavailable-electrical-fault" ||
        sensor.availability === "unavailable-unpowered"
      ) {
        findings.push({
          id: `prog:sensor-unavailable:${sensor.sensorId}`,
          code: sensor.availability,
          domain: "programming",
          kind: "warning",
          verificationStatus: "verified",
          category: "Sensor Compatibility",
          title: `${sensor.name} sensor unavailable`,
          explanation:
            sensor.availabilityReason ??
            `Sensor "${sensor.name}" (${sensor.sensorKind}) is unpowered or has an electrical fault.`,
          consequence:
            "Autonomous routines querying this sensor will fail or take fallback branches until power/wiring is restored.",
          correctiveAction:
            "Wire sensor power and return paths or clear electrical faults in the Electrical workspace.",
          target: {
            partId: sensor.sensorId,
            sensorId: sensor.sensorId,
          },
        });
      } else if (sensor.availability === "unavailable-unsupported") {
        findings.push({
          id: `prog:sensor-unsupported:${sensor.sensorId}`,
          code: "unavailable-unsupported",
          domain: "programming",
          kind: "info",
          verificationStatus: "unverified",
          category: "Sensor Compatibility",
          title: `${sensor.name} readout unverified`,
          explanation:
            sensor.availabilityReason ??
            `Sensor kind "${sensor.sensorKind}" does not have runtime readout verification yet.`,
          consequence:
            "Programs referencing this sensor cannot be verified for live runtime readout.",
          target: {
            partId: sensor.sensorId,
            sensorId: sensor.sensorId,
          },
        });
      }
    }

    if (readySensorCount > 0) {
      findings.push({
        id: "prog:sensors-ready",
        code: "sensors-ready",
        domain: "programming",
        kind: "passed",
        verificationStatus: "verified",
        category: "Sensor Compatibility",
        title: `${readySensorCount} sensor(s) ready for control logic`,
        explanation: `Resolved ${readySensorCount} powered, ready sensor(s) available to the visual program.`,
        metrics: {
          readySensorCount,
        },
      });
    }

    const program = input.visualProgram;
    if (!program || program.instructions.length === 0) {
      findings.push({
        id: "prog:no-program",
        code: "visual-program-empty",
        domain: "programming",
        kind: "info",
        verificationStatus: "unverified",
        category: "Program Validation",
        title: "No visual program instructions configured",
        explanation:
          "Add blocks in the Programming workspace to validate autonomous instructions against installed sensors.",
        consequence:
          "Autonomous control behavior cannot be validated until at least one instruction block is defined.",
        correctiveAction:
          "Open Simulation → Program Builder to add drive, sensor, or waypoint instructions.",
      });
      return findings;
    }

    const rawIssues = validateVisualProgram(program, sensors);
    const targetedSensorIssues = rawIssues.filter((issue) =>
      issue.message.startsWith("Selected distance sensor")
    );
    const issues =
      targetedSensorIssues.length > 0
        ? rawIssues.filter(
            (issue) => !issue.message.startsWith("Selected distance sensor")
          )
        : rawIssues;
    for (let i = 0; i < issues.length; i += 1) {
      const issue = issues[i];
      const advice = classifyProgramValidationIssue(issue);
      findings.push({
        id: `prog:issue:${issue.instructionId ?? "program"}:${i}`,
        code: advice.code,
        domain: "programming",
        kind: issue.severity === "error" ? "error" : "warning",
        verificationStatus: "verified",
        category: advice.category,
        title: advice.title,
        explanation: issue.message,
        consequence: advice.consequence,
        correctiveAction: advice.correctiveAction,
        target: issue.instructionId
          ? { instructionId: issue.instructionId }
          : undefined,
      });
    }

    // EG-4 Deterministic Programming Advisor rules
    const advisorFindings = [
      ...evaluateTargetedSensorReferences({
        program,
        sensors,
        existingIssues: issues,
      }),
      ...evaluateProgramActuatorCompatibility({
        program,
        parts: input.parts,
        connections: input.connections,
        electricalConnections: input.electricalConnections,
        foundation: input.foundation,
        drivetrain: input.drivetrain,
        trippedFuseIds: input.trippedFuseIds,
        precomputedSnapshot: snapshot,
      }),
      ...evaluateControlFlowAndNavigation({
        program,
        sensors,
        existingIssues: issues,
      }),
    ];
    findings.push(...advisorFindings);

    const hasAdvisorRisk = advisorFindings.some(
      (f) => f.kind === "error" || f.kind === "warning"
    );

    if (issues.length === 0 && !hasAdvisorRisk) {
      findings.push({
        id: `prog:valid:${program.id}`,
        code: "visual-program-valid",
        domain: "programming",
        kind: "passed",
        verificationStatus: "verified",
        category: "Program Validation",
        title: "Visual program validation passed",
        explanation: `Validated ${program.instructions.length} instruction(s) in "${program.name}" against resolved sensor availability.`,
        metrics: {
          instructionCount: program.instructions.length,
        },
      });
    }

    return findings;
  }
}

export const programmingGuideAdapter = new ProgrammingGuideAdapter();
