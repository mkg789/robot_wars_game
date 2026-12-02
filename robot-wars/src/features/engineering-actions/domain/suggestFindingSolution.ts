import {
  getElectricalCatalogueItem,
  resolvePartElectricalSpec,
} from "../../electrical/electricalApi";
import type { EngineeringFinding } from "../../engineering-guide/engineeringGuideApi";
import type {
  EngineeringAction,
  EngineeringActionContext,
  EngineeringFindingSolution,
  EngineeringRecommendedWorkspace,
} from "../types/engineeringActions.types";
import {
  defaultEngineeringActionRegistry,
  type EngineeringActionRegistry,
} from "./actionRegistry";

function resolveRecommendedWorkspace(
  finding: EngineeringFinding
): EngineeringRecommendedWorkspace {
  if (finding.domain === "electrical") return "Electrical";
  if (finding.domain === "programming") return "Program Builder";
  if (finding.domain === "simulation") {
    if (finding.target?.instructionId) return "Program Builder";
    if (finding.code.includes("battery") || finding.code.includes("fuse") || finding.code.includes("electrical")) {
      return "Electrical";
    }
    return "Simulation";
  }
  return "Workshop";
}

function resolveAffectedTargets(
  finding: EngineeringFinding,
  context: EngineeringActionContext
): readonly string[] {
  const targets: string[] = [];
  const seen = new Set<string>();
  const partsById = new Map(context.parts.map((p) => [p.id, p]));
  const elecConnsById = new Map(
    context.electricalConnections.map((c) => [c.id, c])
  );

  const pushUnique = (label: string) => {
    if (!seen.has(label)) {
      seen.add(label);
      targets.push(label);
    }
  };

  const partIds = [
    finding.target?.partId,
    finding.target?.relatedPartId,
    ...(finding.target?.affectedPartIds ?? []),
  ].filter((id): id is string => Boolean(id));

  for (const id of partIds) {
    const part = partsById.get(id);
    pushUnique(part ? `${part.name} (${part.type})` : id);
  }

  if (finding.target?.connectionId) {
    const elecConn = elecConnsById.get(finding.target.connectionId);
    if (elecConn) {
      const src = partsById.get(elecConn.sourcePartId)?.name ?? elecConn.sourcePartId;
      const dst = partsById.get(elecConn.targetPartId)?.name ?? elecConn.targetPartId;
      pushUnique(`Wire: ${src} → ${dst} (${elecConn.connectionType})`);
    } else {
      pushUnique(`Connection: ${finding.target.connectionId}`);
    }
  }

  if (finding.target?.interfaceId) {
    pushUnique(`Interface: ${finding.target.interfaceId}`);
  }
  if (finding.target?.pinId) {
    pushUnique(`Pin: ${finding.target.pinId}`);
  }
  if (finding.target?.instructionId) {
    const block = context.visualProgram?.instructions.find(
      (instr) => instr.id === finding.target?.instructionId
    );
    pushUnique(
      block
        ? `Instruction: ${block.kind} (${block.id})`
        : `Instruction: ${finding.target.instructionId}`
    );
  }
  if (finding.target?.sensorId) {
    pushUnique(`Sensor: ${finding.target.sensorId}`);
  }
  if (finding.target?.subsystem && targets.length === 0) {
    pushUnique(`Subsystem: ${finding.target.subsystem}`);
  }

  return targets;
}

function buildWhyItIsHappening(finding: EngineeringFinding): string {
  const parts: string[] = [];
  if (finding.conditionEvaluated) {
    parts.push(`Check triggered: ${finding.conditionEvaluated}.`);
  }
  if (finding.metrics) {
    const metricEntries = Object.entries(finding.metrics)
      .slice(0, 4)
      .map(([k, v]) => `${k}: ${String(v)}`)
      .join(", ");
    if (metricEntries) {
      parts.push(`Measured values: ${metricEntries}.`);
    }
  }
  if (parts.length > 0) {
    return `${finding.explanation} ${parts.join(" ")}`;
  }
  return finding.explanation;
}

function buildManualSteps(
  finding: EngineeringFinding,
  workspace: EngineeringRecommendedWorkspace,
  affectedTargets: readonly string[]
): readonly string[] {
  const steps: string[] = [];
  const primaryTarget = affectedTargets[0] ?? "the highlighted subsystem";

  if (finding.correctiveAction) {
    steps.push(finding.correctiveAction);
  }

  if (finding.domain === "mechanical") {
    if (
      finding.code === "motor-missing-wheel" ||
      finding.code === "wheel-unattached" ||
      finding.code === "drivetrain-invalid"
    ) {
      steps.push(
        `Open Workshop → Drivetrain / Wheels and mount or map ${primaryTarget} explicitly.`
      );
    } else if (finding.code === "missing-foundation") {
      steps.push("Select and confirm a chassis foundation in Workshop before adding parts.");
    } else if (
      finding.code === "component-overlap" ||
      finding.code === "tight-clearance"
    ) {
      steps.push(
        `Inspect ${primaryTarget} in Workshop Inspector and adjust coordinates or clearances to eliminate physical interference.`
      );
    } else {
      steps.push(`Open ${workspace} and inspect ${primaryTarget} in the Assembly Tree / Inspector.`);
    }
  } else if (finding.domain === "electrical") {
    if (finding.code === "electrical-wiring-missing") {
      steps.push(
        "Open Electrical Workspace and wire the battery power output, switches/fuses, motor drivers, motors, and common ground."
      );
    } else if (
      finding.code === "voltage-mismatch" ||
      finding.code === "current-limit-exceeded" ||
      finding.code === "rail-current-exceeded"
    ) {
      steps.push(
        `Open Electrical Workspace to inspect ${primaryTarget}, choose a matching voltage regulator/supply or higher-rated component, and verify connected wires.`
      );
    } else {
      steps.push(
        `Open Electrical Workspace to update wiring or verified specifications for ${primaryTarget}.`
      );
    }
  } else if (finding.domain === "programming") {
    steps.push(
      `Open Program Builder${finding.target?.instructionId ? ` and review instruction "${finding.target.instructionId}"` : " to inspect the highlighted logic block"}.`
    );
    if (
      finding.code.includes("sensor") ||
      finding.code.includes("ultrasonic") ||
      finding.code.includes("encoder") ||
      finding.code.includes("imu")
    ) {
      steps.push(
        "If the referenced sensor is missing or unwired, install it in Workshop and wire VCC/GND/signal lines in Electrical."
      );
    }
  } else {
    if (finding.origin === "runtime") {
      steps.push(
        "Reset the simulation session after adjusting speed limits, obstacle clearance, battery capacity, or controller routines."
      );
    } else {
      steps.push(
        "Resolve blocking hardware or electrical prerequisites in Workshop / Electrical, then restart Simulation."
      );
    }
  }

  return Array.from(new Set(steps));
}

function explainUnavailability(params: {
  readonly finding: EngineeringFinding;
  readonly context: EngineeringActionContext;
  readonly workspace: EngineeringRecommendedWorkspace;
  readonly allowAutomaticActions: boolean;
}): string {
  const { finding, context, workspace, allowAutomaticActions } = params;

  if (!allowAutomaticActions) {
    return "Automatic edits are disabled in Simulation view so live physics state is never altered unexpectedly. Apply fixes in Workshop or Electrical.";
  }

  if (finding.domain === "programming" || finding.domain === "simulation") {
    return `Automatic Quick Fix is currently restricted to safe mechanical and electrical hardware actions; update this issue in ${workspace}.`;
  }

  if (finding.verificationStatus === "unverified") {
    return "Required component engineering or electrical specifications are missing/unverified; Robot Wars will not guess parameters to auto-modify this item.";
  }

  const targetPartId = finding.target?.partId;
  const targetPart = targetPartId
    ? context.parts.find((p) => p.id === targetPartId)
    : undefined;

  if (targetPart) {
    if (
      targetPart.id === "foundation-chassis" ||
      targetPart.id.startsWith("foundation-")
    ) {
      return `"${targetPart.name}" is part of the structural foundation anchor and is locked against automatic changes.`;
    }
    if (targetPart.type === "Motor" || targetPart.type === "Wheel") {
      return `"${targetPart.name}" is a drivetrain motor/wheel component; adjust drivetrain layout explicitly in Workshop.`;
    }
    if (
      finding.domain === "mechanical" &&
      (finding.code === "high-center-of-mass" ||
        finding.code === "off-center-com-bias" ||
        finding.code === "lateral-weight-imbalance")
    ) {
      const hasDriveChildren = context.connections.some((c) => {
        const pId = c.parentId ?? c.sourceId;
        const cId = c.childId ?? c.targetId;
        const child = context.parts.find((p) => p.id === cId);
        return (
          pId === targetPart.id &&
          (child?.type === "Motor" || child?.type === "Wheel")
        );
      });
      if (hasDriveChildren) {
        return `"${targetPart.name}" supports mounted drivetrain hardware and cannot be shifted automatically.`;
      }
      return `"${targetPart.name}" is already at the closest safe position within its mounting footprint; widen the wheel stance or adjust hardware layout manually.`;
    }
  }

  if (finding.domain === "electrical") {
    if (
      finding.code === "voltage-mismatch" ||
      finding.code === "current-limit-exceeded" ||
      finding.code === "rail-current-exceeded" ||
      finding.code === "driver-peak-current-exceeded" ||
      finding.code === "rail-peak-current-demand" ||
      finding.code === "rail-current-headroom-tight"
    ) {
      const candidateParts = [
        finding.target?.partId,
        finding.target?.relatedPartId,
      ]
        .filter((id): id is string => Boolean(id))
        .map((id) => context.parts.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));

      const hasCataloguePart = candidateParts.some((p) =>
        Boolean(p.electricalCatalogueId && getElectricalCatalogueItem(p.electricalCatalogueId))
      );
      if (!hasCataloguePart) {
        return "Affected part was not installed from the Electrical Catalogue or lacks a verified catalogue mapping for drop-in replacement.";
      }
      return "No drop-in replacement in the Electrical Catalogue solves this issue while preserving all existing wires and terminal mappings safely.";
    }

    if (finding.code === "missing-power-connection") {
      const targetSpec = targetPart
        ? resolvePartElectricalSpec(targetPart)
        : null;
      const inputCount =
        targetSpec?.interfaces.filter((i) => i.role === "power-input").length ??
        0;
      if (inputCount > 1) {
        return "Component exposes multiple power input interfaces; auto-wiring rejects ambiguous terminal selection.";
      }
      return "Either zero or multiple compatible power sources match this input; wire the intended supply rail manually in Electrical Workspace.";
    }

    if (finding.code === "missing-ground-reference") {
      return "Multiple or zero unambiguous ground reference terminals exist in the circuit; select the target ground bus manually.";
    }
  }

  return `No safe automatic fix handler covers "${finding.code}"; review the manual correction steps for ${workspace}.`;
}

export function suggestFindingSolution(params: {
  readonly finding: EngineeringFinding;
  readonly context: EngineeringActionContext;
  readonly registry?: EngineeringActionRegistry;
  readonly allowAutomaticActions?: boolean;
}): EngineeringFindingSolution {
  const {
    finding,
    context,
    registry = defaultEngineeringActionRegistry,
    allowAutomaticActions = true,
  } = params;

  const workspace = resolveRecommendedWorkspace(finding);
  const affectedTargets = resolveAffectedTargets(finding, context);
  const availableActions: readonly EngineeringAction[] =
    allowAutomaticActions && finding.kind !== "passed"
      ? registry.resolveActionsForFinding(finding, context)
      : [];

  if (finding.kind === "passed") {
    return {
      findingId: finding.id,
      findingCode: finding.code,
      domain: finding.domain,
      summary: `Passed verification: ${finding.title}`,
      whatIsWrong: "No defect detected — this engineering check passed.",
      whyItIsHappening: buildWhyItIsHappening(finding),
      impactOnRobot:
        finding.consequence ??
        "Verified subsystem behavior operates within expected limits.",
      recommendedCorrection: "No corrective action is needed.",
      manualSteps: [],
      affectedTargets,
      recommendedWorkspace: workspace,
      automationStatus: "informational-passed",
      availableActions: [],
    };
  }

  const hasAuto = availableActions.length > 0;
  const recommendedCorrection = hasAuto
    ? `Automatic Quick Fix available (${availableActions[0].title}). Review the Before/After preview before approving.${finding.correctiveAction ? ` Manual alternative: ${finding.correctiveAction}` : ""}`
    : finding.correctiveAction ??
      `Inspect ${affectedTargets[0] ?? "the affected component"} in ${workspace} and resolve the underlying configuration condition.`;

  return {
    findingId: finding.id,
    findingCode: finding.code,
    domain: finding.domain,
    summary: hasAuto
      ? `Automatic fix ready for "${finding.title}"`
      : `Manual intervention needed for "${finding.title}"`,
    whatIsWrong: finding.title,
    whyItIsHappening: buildWhyItIsHappening(finding),
    impactOnRobot:
      finding.consequence ??
      "Unresolved diagnostics may degrade physical stability, electrical reliability, or control accuracy.",
    recommendedCorrection,
    manualSteps: buildManualSteps(finding, workspace, affectedTargets),
    affectedTargets,
    recommendedWorkspace: workspace,
    automationStatus: hasAuto ? "automatic-available" : "manual-only",
    ...(hasAuto
      ? {}
      : {
          unavailabilityReason: explainUnavailability({
            finding,
            context,
            workspace,
            allowAutomaticActions,
          }),
        }),
    availableActions,
  };
}
