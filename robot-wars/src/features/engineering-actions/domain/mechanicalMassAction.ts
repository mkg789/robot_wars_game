import {
  electricalGuideAdapter,
} from "../../engineering-guide/engineeringGuideApi";
import {
  validateMotorReplacementElectricalCompatibility,
} from "../../electrical/electricalApi";
import {
  buildReplacementMotorPart,
  compileRobotPerformanceProfile,
  compileRobotStabilityProfile,
  generateMotorMountZones,
  motorCatalogue,
  prepareStructuralPartReplacement,
  realignMotorWheelConnections,
  structuralCatalogue,
  syncAssemblyTransforms,
  validateRobotAssembly,
  wheelCatalogue,
  type MotorCatalogueId,
  type MotorDefinition,
  type RobotConnection,
  type RobotPart,
  type StructuralDefinition,
} from "../../robot-builder/mechanicalApi";
import { MECHANICAL_ADVISOR_THRESHOLDS } from "../../engineering-guide/domain/mechanicalAdvisorRules";
import type { EngineeringFinding } from "../../engineering-guide/engineeringGuideApi";
import type {
  ActionValidationResult,
  EngineeringActionContext,
  EngineeringActionHandler,
  EngineeringActionProposal,
  MechanicalComponentReplacementChange,
} from "../types/engineeringActions.types";
import { createDronePropParityProposal } from "./droneQuickFixActions";
import { computeAssemblyActionFingerprint } from "./stateFingerprint";

const SUPPORTED_CODES = new Set([
  "excessive-mass-for-drivetrain",
  "heavy-mass-to-thrust-ratio",
]);

/**
 * Compatible structural category transitions that preserve physical form and
 * load-bearing role (e.g., longitudinal beams/rails share chassis-frame role,
 * whereas beams/crossbars must never be replaced with spacers or brackets).
 */
const COMPATIBLE_STRUCTURAL_CATEGORIES: Readonly<
  Record<string, readonly string[]>
> = {
  beam: ["beam", "rail"],
  rail: ["rail", "beam"],
  crossbar: ["crossbar"],
  bracket: ["bracket"],
  plate: ["plate"],
  spacer: ["spacer"],
  bumper: ["bumper"],
};

interface ReplacementCandidate {
  readonly replacementKind: "structural" | "drivetrain-motor";
  readonly targetPartIds: readonly string[];
  readonly targetNames: readonly string[];
  readonly beforeCatalogueId?: string;
  readonly afterCatalogueId: string;
  readonly beforeProfile: {
    readonly totalMassKg: number;
    readonly pushToWeight: number;
  };
  readonly afterProfile: {
    readonly totalMassKg: number;
    readonly pushToWeight: number;
  };
  readonly warnings: readonly string[];
  readonly fullyResolves: boolean;
}

export function isCatalogueStructuralPart(part: RobotPart): boolean {
  if (
    !part.structuralCatalogueId ||
    part.id.startsWith("foundation-") ||
    part.id === "foundation-chassis" ||
    part.type === "Motor" ||
    part.type === "Wheel" ||
    part.type === "Battery" ||
    part.type === "Controller" ||
    part.meshAssetId ||
    part.importedEngineering ||
    part.customInertiaKgM2
  ) {
    return false;
  }
  const definition = structuralCatalogue.find(
    (item) => item.id === part.structuralCatalogueId
  );
  if (!definition) return false;
  const currentMass = part.massKg ?? part.mass ?? 0;
  return Math.abs(currentMass - definition.massKg) <= 0.001;
}

export function isCompatibleStructuralReplacement(
  part: RobotPart,
  candidate: StructuralDefinition
): boolean {
  const sourceDef = part.structuralCatalogueId
    ? structuralCatalogue.find((item) => item.id === part.structuralCatalogueId)
    : undefined;
  const sourceCategory = part.structuralCategory ?? sourceDef?.category;
  const sourceRole =
    part.engineeringSpec?.category === "structural"
      ? part.engineeringSpec.role
      : sourceDef?.engineeringSpec.role;
  const candidateRole = candidate.engineeringSpec.role;

  if (!sourceCategory || !sourceRole || !candidateRole) {
    return false;
  }
  if (sourceRole !== candidateRole) {
    return false;
  }
  const allowedCategories = COMPATIBLE_STRUCTURAL_CATEGORIES[sourceCategory];
  return Boolean(allowedCategories?.includes(candidate.category));
}

function candidateHasNoNewAssemblyErrors(
  parts: readonly RobotPart[],
  connections: readonly RobotConnection[],
  context: EngineeringActionContext
): boolean {
  const report = validateRobotAssembly({
    parts: [...parts],
    connections: [...connections],
    foundation: context.foundation,
    drivetrain: context.drivetrain,
  });
  return report.diagnostics.every((diagnostic) => diagnostic.severity !== "error");
}

function profileParts(
  context: EngineeringActionContext,
  parts: readonly RobotPart[],
  connections: readonly RobotConnection[] = context.connections
) {
  const stability = compileRobotStabilityProfile(
    [...parts],
    [...connections],
    context.drivetrain
  );
  const performance = compileRobotPerformanceProfile(
    [...parts],
    [...connections],
    context.drivetrain,
    stability
  );
  return {
    stability,
    performance,
  };
}

function validateStructuralReplacementCandidate(params: {
  readonly part: RobotPart;
  readonly definition: StructuralDefinition;
  readonly context: EngineeringActionContext;
}): {
  readonly valid: boolean;
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
  readonly beforeProfile?: { readonly totalMassKg: number; readonly pushToWeight: number };
  readonly afterProfile?: { readonly totalMassKg: number; readonly pushToWeight: number };
} {
  const { part, definition, context } = params;
  const issues: string[] = [];
  const warnings: string[] = [];

  if (!isCatalogueStructuralPart(part)) {
    issues.push(
      `"${part.name}" is not an unmodified catalogue-backed structural part.`
    );
    return { valid: false, issues, warnings };
  }

  if (definition.id === part.structuralCatalogueId) {
    issues.push(`"${part.name}" already uses catalogue item "${definition.name}".`);
    return { valid: false, issues, warnings };
  }

  if (!isCompatibleStructuralReplacement(part, definition)) {
    issues.push(
      `"${definition.name}" (${definition.category}/${definition.engineeringSpec.role ?? "unknown"}) is not structurally compatible with "${part.name}".`
    );
    return { valid: false, issues, warnings };
  }

  const currentMass = part.massKg ?? part.mass ?? 0;
  if (definition.massKg >= currentMass) {
    issues.push(
      `"${definition.name}" (${definition.massKg} kg) does not reduce mass below "${part.name}" (${currentMass} kg).`
    );
    return { valid: false, issues, warnings };
  }

  const plan = prepareStructuralPartReplacement({
    originalPart: part,
    definition,
    parts: context.parts,
    connections: context.connections,
    foundation: context.foundation,
  });

  if (!plan.parentCompatible) {
    issues.push(
      plan.parentIssue ??
        `Replacing "${part.name}" with "${definition.name}" violates parent mounting interface compatibility.`
    );
    return { valid: false, issues, warnings };
  }

  if (plan.replacementImpact.brokenCount > 0) {
    issues.push(
      `Replacing "${part.name}" with "${definition.name}" breaks ${plan.replacementImpact.brokenCount} child attachment(s).`
    );
    return { valid: false, issues, warnings };
  }

  if (
    !candidateHasNoNewAssemblyErrors(plan.parts, plan.connections, context)
  ) {
    issues.push(
      `Replacing "${part.name}" with "${definition.name}" introduces mechanical assembly validation errors.`
    );
    return { valid: false, issues, warnings };
  }

  const baseline = profileParts(context, context.parts, context.connections);
  const beforePwr = baseline.performance.pushToWeightRatio ?? Number.NaN;
  const candidateProfile = profileParts(context, plan.parts, plan.connections);
  const afterPwr = candidateProfile.performance.pushToWeightRatio ?? Number.NaN;

  if (!Number.isFinite(beforePwr) || !Number.isFinite(afterPwr) || afterPwr <= beforePwr) {
    issues.push(
      `Replacing "${part.name}" with "${definition.name}" does not improve drivetrain push-to-weight ratio.`
    );
    return { valid: false, issues, warnings };
  }

  if (plan.replacementImpact.warningCount > 0) {
    warnings.push(
      `${plan.replacementImpact.warningCount} child attachment(s) carry sizing or fit advisories.`
    );
  }

  return {
    valid: true,
    issues: [],
    warnings,
    beforeProfile: {
      totalMassKg: baseline.performance.totalMassKg,
      pushToWeight: beforePwr,
    },
    afterProfile: {
      totalMassKg: candidateProfile.performance.totalMassKg,
      pushToWeight: afterPwr,
    },
  };
}

function validateMotorReplacementCandidate(params: {
  readonly targetMotors: readonly RobotPart[];
  readonly definition: MotorDefinition;
  readonly context: EngineeringActionContext;
}): {
  readonly valid: boolean;
  readonly issues: readonly string[];
  readonly warnings: readonly string[];
  readonly beforeProfile?: { readonly totalMassKg: number; readonly pushToWeight: number };
  readonly afterProfile?: { readonly totalMassKg: number; readonly pushToWeight: number };
} {
  const { targetMotors, definition, context } = params;
  const issues: string[] = [];
  const warnings: string[] = [];

  if (targetMotors.length === 0) {
    issues.push("No drivetrain motors are targeted for replacement.");
    return { valid: false, issues, warnings };
  }

  const baseline = profileParts(context, context.parts, context.connections);
  if (baseline.performance.pushForceLimiter !== "motor-torque") {
    issues.push(
      "Drivetrain push force is not limited by motor torque; motor upgrade cannot improve traction-limited push force."
    );
    return { valid: false, issues, warnings };
  }

  const beforePwr = baseline.performance.pushToWeightRatio ?? Number.NaN;
  if (!Number.isFinite(beforePwr)) {
    issues.push("Baseline drivetrain push-to-weight ratio is unavailable.");
    return { valid: false, issues, warnings };
  }

  const mountZones = context.foundation
    ? generateMotorMountZones(context.foundation)
    : [];

  for (const motor of targetMotors) {
    if (motor.type !== "Motor" || !motor.mountingZoneId || !motor.motorCatalogueId) {
      issues.push(`Motor "${motor.name}" lacks a valid catalogue mounting zone.`);
      return { valid: false, issues, warnings };
    }
    const zone = mountZones.find((item) => item.id === motor.mountingZoneId);
    if (!zone || !zone.accepts.includes(definition.id as MotorCatalogueId)) {
      issues.push(
        `Mounting zone "${motor.mountingZoneId}" does not accept "${definition.name}".`
      );
      return { valid: false, issues, warnings };
    }

    for (const connection of context.connections) {
      if (
        connection.type === "Motor-Wheel" &&
        (connection.parentId ?? connection.sourceId) === motor.id
      ) {
        const wheelId = connection.childId ?? connection.targetId;
        const wheel = context.parts.find((part) => part.id === wheelId);
        const wheelDefinition = wheel?.wheelCatalogueId
          ? wheelCatalogue.find((item) => item.id === wheel.wheelCatalogueId)
          : undefined;
        if (
          !wheelDefinition ||
          !wheelDefinition.compatibleMotorIds.includes(definition.id)
        ) {
          issues.push(
            `Attached wheel "${wheel?.name ?? wheelId}" is incompatible with "${definition.name}".`
          );
          return { valid: false, issues, warnings };
        }
      }
    }
  }

  const motorIds = new Set(targetMotors.map((motor) => motor.id));
  const nextParts = context.parts.map((part) =>
    motorIds.has(part.id) && part.type === "Motor"
      ? buildReplacementMotorPart(part, definition)
      : part
  );
  const nextConnections = realignMotorWheelConnections(
    nextParts,
    context.connections,
    motorIds
  );
  const syncedParts = syncAssemblyTransforms(nextParts, nextConnections);

  const electricalCheck = validateMotorReplacementElectricalCompatibility({
    preParts: context.parts,
    postParts: syncedParts,
    motorIds,
    electricalConnections: context.electricalConnections,
  });
  if (!electricalCheck.valid) {
    issues.push(...electricalCheck.issues);
    return { valid: false, issues, warnings };
  }

  if (context.electricalConnections.length > 0) {
    const preElecFindings = electricalGuideAdapter.analyze({
      parts: context.parts,
      connections: context.connections,
      electricalConnections: context.electricalConnections,
      foundation: context.foundation,
      drivetrain: context.drivetrain,
      visualProgram: context.visualProgram ?? null,
    });
    const postElecFindings = electricalGuideAdapter.analyze({
      parts: syncedParts,
      connections: nextConnections,
      electricalConnections: context.electricalConnections,
      foundation: context.foundation,
      drivetrain: context.drivetrain,
      visualProgram: context.visualProgram ?? null,
    });
    const preElecProblems = preElecFindings.filter(
      (f) => f.kind === "error" || f.kind === "warning"
    ).length;
    const postElecProblems = postElecFindings.filter(
      (f) => f.kind === "error" || f.kind === "warning"
    ).length;
    if (postElecProblems > preElecProblems) {
      issues.push(
        "Motor replacement introduces new electrical or driver limit warnings."
      );
      return { valid: false, issues, warnings };
    }
  }

  if (!candidateHasNoNewAssemblyErrors(syncedParts, nextConnections, context)) {
    issues.push(
      `Replacing motors with "${definition.name}" introduces mechanical assembly validation errors.`
    );
    return { valid: false, issues, warnings };
  }

  const candidateProfile = profileParts(context, syncedParts, nextConnections);
  const afterPwr = candidateProfile.performance.pushToWeightRatio ?? Number.NaN;
  if (!Number.isFinite(afterPwr) || afterPwr <= beforePwr) {
    issues.push(
      `Replacing motors with "${definition.name}" does not improve drivetrain push-to-weight ratio.`
    );
    return { valid: false, issues, warnings };
  }

  return {
    valid: true,
    issues: [],
    warnings,
    beforeProfile: {
      totalMassKg: baseline.performance.totalMassKg,
      pushToWeight: beforePwr,
    },
    afterProfile: {
      totalMassKg: candidateProfile.performance.totalMassKg,
      pushToWeight: afterPwr,
    },
  };
}

function resolveStructuralCandidate(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): ReplacementCandidate | null {
  const targetIds = new Set(
    [finding.target?.partId, ...(finding.target?.affectedPartIds ?? [])].filter(
      (id): id is string => Boolean(id)
    )
  );

  const candidates = context.parts
    .filter(
      (part) =>
        (targetIds.size === 0 || targetIds.has(part.id)) &&
        isCatalogueStructuralPart(part)
    )
    .sort(
      (a, b) =>
        (b.massKg ?? b.mass ?? 0) - (a.massKg ?? a.mass ?? 0) ||
        a.id.localeCompare(b.id)
    );

  const threshold =
    finding.code === "excessive-mass-for-drivetrain"
      ? MECHANICAL_ADVISOR_THRESHOLDS.minPushToWeightWarning
      : MECHANICAL_ADVISOR_THRESHOLDS.minPushToWeightSuggestion;

  let best: ReplacementCandidate | null = null;
  for (const part of candidates) {
    const currentMass = part.massKg ?? part.mass ?? 0;
    const options = structuralCatalogue
      .filter(
        (item) =>
          item.id !== part.structuralCatalogueId &&
          item.massKg < currentMass &&
          isCompatibleStructuralReplacement(part, item)
      )
      .sort((a, b) => a.massKg - b.massKg);

    for (const definition of options) {
      const check = validateStructuralReplacementCandidate({
        part,
        definition,
        context,
      });
      if (!check.valid || !check.beforeProfile || !check.afterProfile) {
        continue;
      }

      const candidate: ReplacementCandidate = {
        replacementKind: "structural",
        targetPartIds: [part.id],
        targetNames: [part.name],
        beforeCatalogueId: part.structuralCatalogueId,
        afterCatalogueId: definition.id,
        beforeProfile: check.beforeProfile,
        afterProfile: check.afterProfile,
        warnings: check.warnings,
        fullyResolves: check.afterProfile.pushToWeight >= threshold,
      };
      if (
        !best ||
        (candidate.fullyResolves && !best.fullyResolves) ||
        (candidate.fullyResolves === best.fullyResolves &&
          candidate.afterProfile.pushToWeight >
            best.afterProfile.pushToWeight)
      ) {
        best = candidate;
      }
    }
  }
  return best;
}

function resolveMotorCandidate(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): ReplacementCandidate | null {
  const threshold =
    finding.code === "excessive-mass-for-drivetrain"
      ? MECHANICAL_ADVISOR_THRESHOLDS.minPushToWeightWarning
      : MECHANICAL_ADVISOR_THRESHOLDS.minPushToWeightSuggestion;

  const motors = context.parts.filter(
    (part) =>
      part.type === "Motor" &&
      Boolean(part.mountingZoneId) &&
      Boolean(part.motorCatalogueId)
  );
  if (motors.length === 0) return null;

  const motorIds = motors.map((motor) => motor.id);
  let best: ReplacementCandidate | null = null;

  for (const definition of motorCatalogue) {
    const check = validateMotorReplacementCandidate({
      targetMotors: motors,
      definition,
      context,
    });
    if (!check.valid || !check.beforeProfile || !check.afterProfile) {
      continue;
    }

    const candidate: ReplacementCandidate = {
      replacementKind: "drivetrain-motor",
      targetPartIds: motorIds,
      targetNames: motors.map((motor) => motor.name),
      beforeCatalogueId: motors.map((motor) => motor.motorCatalogueId).join(","),
      afterCatalogueId: definition.id,
      beforeProfile: check.beforeProfile,
      afterProfile: check.afterProfile,
      warnings: check.warnings,
      fullyResolves: check.afterProfile.pushToWeight >= threshold,
    };
    if (
      !best ||
      (candidate.fullyResolves && !best.fullyResolves) ||
      (candidate.fullyResolves === best.fullyResolves &&
        (candidate.afterProfile.pushToWeight >
          best.afterProfile.pushToWeight ||
          (candidate.afterProfile.pushToWeight ===
            best.afterProfile.pushToWeight &&
            candidate.afterProfile.totalMassKg <
              best.afterProfile.totalMassKg)))
    ) {
      best = candidate;
    }
  }
  return best;
}

function findCandidate(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): ReplacementCandidate | null {
  const structural = resolveStructuralCandidate(finding, context);
  if (structural) return structural;
  return resolveMotorCandidate(finding, context);
}

function validateCandidate(
  proposal: EngineeringActionProposal,
  context: EngineeringActionContext
): ActionValidationResult {
  const change = proposal.changes.find(
    (item): item is MechanicalComponentReplacementChange =>
      item.kind === "mechanical-component-replacement"
  );
  if (!change) {
    return {
      valid: false,
      issues: ["Mechanical component replacement change is missing."],
      warnings: [],
      blockingReason: "Replacement change could not be resolved.",
    };
  }

  if (change.replacementKind === "structural") {
    const part = context.parts.find(
      (item) => item.id === change.targetPartIds[0]
    );
    if (!part) {
      return {
        valid: false,
        issues: ["The structural replacement target no longer exists."],
        warnings: [],
        blockingReason: "Structural replacement target is unavailable.",
      };
    }
    const definition = structuralCatalogue.find(
      (item) => item.id === change.afterCatalogueId
    );
    if (!definition) {
      return {
        valid: false,
        issues: ["The proposed structural catalogue item no longer exists."],
        warnings: [],
        blockingReason: "Replacement catalogue item is unavailable.",
      };
    }
    const check = validateStructuralReplacementCandidate({
      part,
      definition,
      context,
    });
    if (!check.valid) {
      return {
        valid: false,
        issues: check.issues,
        warnings: [],
        blockingReason: check.issues[0],
      };
    }
    return {
      valid: true,
      issues: [],
      warnings: proposal.preview.warnings,
    };
  }

  const allMotors = context.parts.filter(
    (part) =>
      part.type === "Motor" &&
      Boolean(part.mountingZoneId) &&
      Boolean(part.motorCatalogueId)
  );
  const targetMotors = context.parts.filter(
    (part) => part.type === "Motor" && change.targetPartIds.includes(part.id)
  );
  if (
    change.targetPartIds.length === 0 ||
    targetMotors.length !== change.targetPartIds.length ||
    targetMotors.length !== allMotors.length
  ) {
    return {
      valid: false,
      issues: [
        "Drivetrain motor targets changed or do not cover all powered motors symmetrically.",
      ],
      warnings: [],
      blockingReason: "Motor replacement targets are invalid or asymmetric.",
    };
  }

  const motorDefinition = motorCatalogue.find(
    (item) => item.id === change.afterCatalogueId
  );
  if (!motorDefinition) {
    return {
      valid: false,
      issues: ["The proposed motor catalogue item no longer exists."],
      warnings: [],
      blockingReason: "Replacement motor is unavailable.",
    };
  }

  const check = validateMotorReplacementCandidate({
    targetMotors,
    definition: motorDefinition,
    context,
  });
  if (!check.valid) {
    return {
      valid: false,
      issues: check.issues,
      warnings: [],
      blockingReason: check.issues[0],
    };
  }

  return {
    valid: true,
    issues: [],
    warnings: proposal.preview.warnings,
  };
}

export const mechanicalMassActionHandler: EngineeringActionHandler = {
  kind: "mechanical-replace-component",
  domain: "mechanical",
  supportsFinding(finding) {
    if (finding.domain === "mechanical" && finding.code === "drone-prop-parity-mismatch") {
      return true;
    }
    return (
      finding.domain === "mechanical" &&
      SUPPORTED_CODES.has(finding.code) &&
      finding.verificationStatus !== "unverified"
    );
  },
  createProposal(finding, context) {
    if (finding.code === "drone-prop-parity-mismatch") {
      return createDronePropParityProposal(finding, context);
    }
    if (!SUPPORTED_CODES.has(finding.code)) return null;
    if (finding.verificationStatus === "unverified") return null;
    const candidate = findCandidate(finding, context);
    if (!candidate) return null;

    const change: MechanicalComponentReplacementChange = {
      kind: "mechanical-component-replacement",
      replacementKind: candidate.replacementKind,
      targetPartIds: candidate.targetPartIds,
      targetNames: candidate.targetNames,
      beforeCatalogueId: candidate.beforeCatalogueId,
      afterCatalogueId: candidate.afterCatalogueId,
      beforeTotalMassKg: candidate.beforeProfile.totalMassKg,
      afterTotalMassKg: candidate.afterProfile.totalMassKg,
      beforePushToWeight: candidate.beforeProfile.pushToWeight,
      afterPushToWeight: candidate.afterProfile.pushToWeight,
    };

    const replacementName =
      candidate.replacementKind === "structural"
        ? (structuralCatalogue.find(
            (item) => item.id === candidate.afterCatalogueId
          )?.name ?? candidate.afterCatalogueId)
        : (motorCatalogue.find(
            (item) => item.id === candidate.afterCatalogueId
          )?.name ?? candidate.afterCatalogueId);

    const warnings = [...candidate.warnings];
    if (!candidate.fullyResolves) {
      warnings.push(
        `This change is partial: push-to-weight is expected to improve from ${candidate.beforeProfile.pushToWeight.toFixed(3)} to ${candidate.afterProfile.pushToWeight.toFixed(3)} but may remain below the finding threshold. Additional weight reduction or drivetrain upgrades may be required.`
      );
    }

    const previewWarnings = warnings;
    const proposalId = `mechanical-mass-${finding.id}-${candidate.targetPartIds.join("-")}`;
    const actionId = `mechanical-mass-action-${candidate.replacementKind}`;
    return {
      proposalId,
      actionId,
      findingId: finding.id,
      findingCode: finding.code,
      domain: "mechanical",
      kind: "mechanical-replace-component",
      title:
        candidate.replacementKind === "structural"
          ? `Replace ${candidate.targetNames.join(", ")} with lighter ${replacementName}`
          : `Upgrade powered motors to symmetric ${replacementName}`,
      explanation:
        candidate.replacementKind === "structural"
          ? `Replace the selected catalogue-backed structural component with ${replacementName} while preserving compatible attachments.`
          : `Replace every powered drivetrain motor symmetrically with ${replacementName}, preserving compatible mounted wheels, mounting zones, and valid electrical wiring.`,
      stateFingerprint: computeAssemblyActionFingerprint(context),
      changes: [change],
      affectedPartIds: [...candidate.targetPartIds],
      affectedConnectionIds: [],
      validation: {
        valid: true,
        issues: [],
        warnings: previewWarnings,
      },
      isApplicable: true,
      preview: {
        beforeSummary: [
          {
            label: "Total Mass (kg)",
            value: candidate.beforeProfile.totalMassKg.toFixed(3),
          },
          {
            label: "Push-to-Weight",
            value: candidate.beforeProfile.pushToWeight.toFixed(3),
          },
        ],
        afterSummary: [
          {
            label: "Total Mass (kg)",
            value: candidate.afterProfile.totalMassKg.toFixed(3),
          },
          {
            label: "Push-to-Weight",
            value: candidate.afterProfile.pushToWeight.toFixed(3),
          },
          {
            label: "Replacement target",
            value: `${candidate.targetNames.join(", ")} → ${replacementName}`,
          },
        ],
        warnings: previewWarnings,
        affectedConnections: [],
      },
      createdAtIso: new Date().toISOString(),
    };
  },
  validateProposal(proposal, context) {
    if (proposal.findingCode === "drone-prop-parity-mismatch") {
      return {
        valid: proposal.isApplicable && proposal.validation.valid,
        issues: [...proposal.validation.issues],
        warnings: [...proposal.validation.warnings],
        blockingReason: proposal.validation.blockingReason,
      };
    }
    return validateCandidate(proposal, context);
  },
  applyProposal(proposal, port) {
    const change = proposal.changes.find(
      (item): item is MechanicalComponentReplacementChange =>
        item.kind === "mechanical-component-replacement"
    );
    if (!change) {
      return {
        success: false,
        error: "Mechanical component replacement change is missing.",
      };
    }
    if (change.replacementKind === "structural") {
      return port.replaceStructuralPart(
        change.targetPartIds[0],
        change.afterCatalogueId
      );
    }
    return port.replaceDrivetrainMotors(
      change.targetPartIds,
      change.afterCatalogueId
    );
  },
};
